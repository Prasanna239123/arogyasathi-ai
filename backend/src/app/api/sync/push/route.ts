import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  households,
  patients,
  visits,
  followUps,
  referrals,
  safetyAlerts,
  safetyAuditLogs,
  syncOperations,
} from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { evaluateSafetyRules, persistTriggeredAlerts } from "@/lib/safety/engine";

const operationSchema = z.object({
  operationId: z.string().min(4).max(120),
  entityType: z.enum(["household", "patient", "visit", "followup", "referral", "safety_alert"]),
  action: z.enum(["create", "update"]),
  entityId: z.number().int().positive().nullable().optional(),
  expectedVersion: z.number().int().positive().optional(),
  forceApply: z.boolean().optional(),
  payload: z.record(z.string(), z.unknown()),
});

const pushSchema = z.object({
  operations: z.array(operationSchema).min(1).max(100),
});

export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = pushSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid sync push batch.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const results = [];

    for (const op of parsed.data.operations) {
      // Idempotency check: if already completed, skip without creating duplicate records!
      const prevOp = await db
        .select()
        .from(syncOperations)
        .where(eq(syncOperations.operationId, op.operationId))
        .limit(1);

      if (prevOp.length > 0 && prevOp[0].status === "completed") {
        results.push({
          operationId: op.operationId,
          status: "completed",
          deduplicated: true,
          entityId: prevOp[0].entityId,
        });
        continue;
      }

      try {
        let serverEntityId: number | null = op.entityId ?? null;
        let conflictRecord: Record<string, unknown> | null = null;

        if (op.entityType === "household") {
          if (op.action === "create") {
            const p = op.payload;
            const [created] = await db
              .insert(households)
              .values({
                householdCode: String(p.householdCode || `HH-OFF-${Date.now().toString().slice(-5)}`),
                headName: String(p.headName || "Unknown Head"),
                village: String(p.village || "Rural Sector"),
                ward: String(p.ward || "Ward 1"),
                address: String(p.address || "Offline Field Entry"),
                phone: String(p.phone || ""),
                assignedWorkerId: auth.user.id,
                riskCategory: (String(p.riskCategory || "low") as "low" | "moderate" | "high" | "critical"),
                waterSource: String(p.waterSource || "Piped Water"),
                notes: String(p.notes || ""),
                clientOperationId: op.operationId,
              })
              .returning();
            serverEntityId = created.id;
          } else if (op.entityId) {
            const existing = await db
              .select()
              .from(households)
              .where(eq(households.id, op.entityId))
              .limit(1);
            if (existing.length === 0) throw new Error("Household not found on server.");
            if (
              op.expectedVersion !== undefined &&
              existing[0].version !== op.expectedVersion &&
              !op.forceApply
            ) {
              conflictRecord = existing[0] as unknown as Record<string, unknown>;
            } else {
              const p = op.payload;
              await db
                .update(households)
                .set({
                  headName: p.headName ? String(p.headName) : existing[0].headName,
                  village: p.village ? String(p.village) : existing[0].village,
                  address: p.address ? String(p.address) : existing[0].address,
                  notes: p.notes !== undefined ? String(p.notes) : existing[0].notes,
                  version: existing[0].version + 1,
                  updatedAt: new Date(),
                })
                .where(eq(households.id, op.entityId));
              serverEntityId = op.entityId;
            }
          }
        } else if (op.entityType === "patient") {
          if (op.action === "create") {
            const p = op.payload;
            const [created] = await db
              .insert(patients)
              .values({
                patientCode: String(p.patientCode || `PAT-OFF-${Date.now().toString().slice(-5)}`),
                householdId: p.householdId ? Number(p.householdId) : null,
                fullName: String(p.fullName || "Offline Patient"),
                age: Number(p.age || 0),
                gender: String(p.gender || "female"),
                phone: String(p.phone || ""),
                category: String(p.category || "general"),
                bloodGroup: String(p.bloodGroup || "Unknown"),
                riskLevel: (String(p.riskLevel || "low") as "low" | "moderate" | "high" | "critical"),
                knownConditions: String(p.knownConditions || ""),
                preferredLanguage: (String(p.preferredLanguage || "en") as "en" | "te" | "hi"),
                clientOperationId: op.operationId,
              })
              .returning();
            serverEntityId = created.id;
          } else if (op.entityId) {
            const existing = await db
              .select()
              .from(patients)
              .where(eq(patients.id, op.entityId))
              .limit(1);
            if (existing.length === 0) throw new Error("Patient not found on server.");
            if (
              op.expectedVersion !== undefined &&
              existing[0].version !== op.expectedVersion &&
              !op.forceApply
            ) {
              conflictRecord = existing[0] as unknown as Record<string, unknown>;
            } else {
              const p = op.payload;
              await db
                .update(patients)
                .set({
                  fullName: p.fullName ? String(p.fullName) : existing[0].fullName,
                  riskLevel: p.riskLevel
                    ? (String(p.riskLevel) as "low" | "moderate" | "high" | "critical")
                    : existing[0].riskLevel,
                  knownConditions:
                    p.knownConditions !== undefined
                      ? String(p.knownConditions)
                      : existing[0].knownConditions,
                  version: existing[0].version + 1,
                  updatedAt: new Date(),
                })
                .where(eq(patients.id, op.entityId));
              serverEntityId = op.entityId;
            }
          }
        } else if (op.entityType === "visit") {
          const p = op.payload;
          if (op.action === "create") {
            const vitalsObj = (p.vitalsJson as Record<string, unknown>) || {};
            const [created] = await db
              .insert(visits)
              .values({
                patientId: Number(p.patientId),
                householdId: p.householdId ? Number(p.householdId) : null,
                workerId: auth.user.id,
                visitType: String(p.visitType || "general_checkup"),
                status: String(p.status || "completed"),
                scheduledAt: p.scheduledAt ? new Date(String(p.scheduledAt)) : new Date(),
                completedAt: String(p.status || "completed") === "completed" ? new Date() : null,
                vitalsJson: vitalsObj,
                symptomsText: String(p.symptomsText || ""),
                notes: String(p.notes || ""),
                clientOperationId: op.operationId,
              })
              .returning();
            serverEntityId = created.id;

            // Evaluate deterministic safety rules on synced offline visit
            const triggered = await evaluateSafetyRules({
              vitals: vitalsObj,
              symptomsText: `${created.symptomsText} ${created.notes}`,
              language: auth.user.preferredLanguage,
            });
            if (triggered.length > 0) {
              await persistTriggeredAlerts({
                triggered,
                patientId: created.patientId,
                visitId: created.id,
                actorId: auth.user.id,
                snapshot: { syncedOffline: true, vitals: vitalsObj, symptomsText: created.symptomsText },
              });
            }
          } else if (op.entityId) {
            const existing = await db.select().from(visits).where(eq(visits.id, op.entityId)).limit(1);
            if (existing.length === 0) throw new Error("Visit not found on server.");
            if (
              op.expectedVersion !== undefined &&
              existing[0].version !== op.expectedVersion &&
              !op.forceApply
            ) {
              conflictRecord = existing[0] as unknown as Record<string, unknown>;
            } else {
              await db
                .update(visits)
                .set({
                  status: p.status ? String(p.status) : existing[0].status,
                  notes: p.notes !== undefined ? String(p.notes) : existing[0].notes,
                  version: existing[0].version + 1,
                  updatedAt: new Date(),
                })
                .where(eq(visits.id, op.entityId));
              serverEntityId = op.entityId;
            }
          }
        } else if (op.entityType === "followup") {
          const p = op.payload;
          if (op.action === "create") {
            const [created] = await db
              .insert(followUps)
              .values({
                patientId: Number(p.patientId),
                visitId: p.visitId ? Number(p.visitId) : null,
                workerId: auth.user.id,
                title: String(p.title || "Offline Follow-up"),
                dueDate: p.dueDate ? new Date(String(p.dueDate)) : new Date(),
                priority: String(p.priority || "medium"),
                status: String(p.status || "pending"),
                notes: String(p.notes || ""),
                clientOperationId: op.operationId,
              })
              .returning();
            serverEntityId = created.id;
          }
        } else if (op.entityType === "referral") {
          const p = op.payload;
          if (op.action === "create") {
            const [created] = await db
              .insert(referrals)
              .values({
                patientId: Number(p.patientId),
                facilityId: Number(p.facilityId),
                workerId: auth.user.id,
                urgency: String(p.urgency || "routine"),
                reason: String(p.reason || "Offline queued referral"),
                status: "pending",
                transportArranged: Boolean(p.transportArranged),
                outcomeNotes: String(p.outcomeNotes || ""),
                clientOperationId: op.operationId,
              })
              .returning();
            serverEntityId = created.id;
          }
        } else if (op.entityType === "safety_alert") {
          const p = op.payload;
          if (op.action === "create") {
            const [created] = await db
              .insert(safetyAlerts)
              .values({
                patientId: p.patientId ? Number(p.patientId) : null,
                ruleCode: String(p.ruleCode || "DEMO-OFFLINE-001"),
                severity: (String(p.severity || "urgent_attention") as
                  | "informational"
                  | "review_required"
                  | "urgent_attention"
                  | "emergency_concern"),
                title: String(p.title || "[SYNTHETIC DEMO] Offline Safety Alert"),
                details: String(p.details || "Recorded offline and synced upon reconnection."),
                status: "open",
                createdById: auth.user.id,
                clientOperationId: op.operationId,
              })
              .returning();
            serverEntityId = created.id;
            await db.insert(safetyAuditLogs).values({
              alertId: created.id,
              actorId: auth.user.id,
              action: "created",
              details: "Synced from offline queue.",
            });
          }
        }

        if (conflictRecord) {
          await db
            .insert(syncOperations)
            .values({
              operationId: op.operationId,
              userId: auth.user.id,
              entityType: op.entityType,
              entityId: op.entityId ?? null,
              action: op.action,
              payloadJson: op.payload,
              status: "conflict",
              conflictDataJson: conflictRecord,
              errorMessage: "Optimistic version mismatch. Manual conflict resolution required.",
            })
            .onConflictDoUpdate({
              target: syncOperations.operationId,
              set: {
                status: "conflict",
                conflictDataJson: conflictRecord,
                processedAt: new Date(),
              },
            });

          results.push({
            operationId: op.operationId,
            status: "conflict",
            serverRecord: conflictRecord,
            message: "Record was modified on the server since last sync.",
          });
        } else {
          await db
            .insert(syncOperations)
            .values({
              operationId: op.operationId,
              userId: auth.user.id,
              entityType: op.entityType,
              entityId: serverEntityId,
              action: op.action,
              payloadJson: op.payload,
              status: "completed",
              conflictDataJson: null,
              errorMessage: "",
            })
            .onConflictDoUpdate({
              target: syncOperations.operationId,
              set: {
                entityId: serverEntityId,
                status: "completed",
                conflictDataJson: null,
                errorMessage: "",
                processedAt: new Date(),
              },
            });

          results.push({
            operationId: op.operationId,
            status: "completed",
            entityId: serverEntityId,
          });
        }
      } catch (opErr) {
        const msg = opErr instanceof Error ? opErr.message : "Sync operation failed.";
        await db
          .insert(syncOperations)
          .values({
            operationId: op.operationId,
            userId: auth.user.id,
            entityType: op.entityType,
            entityId: op.entityId ?? null,
            action: op.action,
            payloadJson: op.payload,
            status: "failed",
            errorMessage: msg,
          })
          .onConflictDoUpdate({
            target: syncOperations.operationId,
            set: {
              status: "failed",
              errorMessage: msg,
              processedAt: new Date(),
            },
          });

        results.push({
          operationId: op.operationId,
          status: "failed",
          error: msg,
        });
      }
    }

    return NextResponse.json({
      processedAt: new Date().toISOString(),
      results,
    });
  } catch {
    return NextResponse.json({ error: "Sync push failed." }, { status: 500 });
  }
}
