import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { evaluateSafetyRules, persistTriggeredAlerts } from "@/lib/safety/engine";

const evalSchema = z.object({
  patientId: z.number().int().positive().nullable().optional(),
  visitId: z.number().int().positive().nullable().optional(),
  patientCategory: z.string().optional(),
  patientAge: z.number().int().min(0).max(120).optional(),
  vitals: z
    .object({
      temperatureC: z.number().nullable().optional(),
      systolicBp: z.number().nullable().optional(),
      diastolicBp: z.number().nullable().optional(),
      pulseBpm: z.number().nullable().optional(),
      spo2: z.number().nullable().optional(),
      weightKg: z.number().nullable().optional(),
    })
    .optional(),
  symptomsText: z.string().max(2000).default(""),
  language: z.enum(["en", "te", "hi"]).default("en"),
  persist: z.boolean().default(false),
});

export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = evalSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid safety check payload." }, { status: 400 });
    }

    const triggered = await evaluateSafetyRules({
      vitals: parsed.data.vitals,
      symptomsText: parsed.data.symptomsText,
      patientCategory: parsed.data.patientCategory,
      patientAge: parsed.data.patientAge,
      language: parsed.data.language,
    });

    let persistedAlerts: unknown[] = [];
    if (parsed.data.persist && triggered.length > 0) {
      persistedAlerts = await persistTriggeredAlerts({
        triggered,
        patientId: parsed.data.patientId ?? null,
        visitId: parsed.data.visitId ?? null,
        actorId: auth.user.id,
        snapshot: {
          vitals: parsed.data.vitals || {},
          symptomsText: parsed.data.symptomsText,
        },
      });
    }

    return NextResponse.json({
      engine: "deterministic-rule-engine-v1",
      usesLlm: false,
      triggeredCount: triggered.length,
      triggeredRules: triggered,
      persistedAlerts,
      disclaimer: "SYNTHETIC DEMO RULES — NOT FOR CLINICAL USE.",
    });
  } catch {
    return NextResponse.json({ error: "Safety evaluation failed." }, { status: 500 });
  }
}
