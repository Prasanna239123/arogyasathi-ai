import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  safetyRules,
  safetyAlerts,
  safetyAuditLogs,
  type VisitVitals,
  type SafetyCondition,
  type SafetySeverity,
  type SupportedLanguage,
} from "@/db/schema";

export interface SafetyEvaluationInput {
  vitals?: VisitVitals;
  symptomsText?: string;
  patientCategory?: string;
  patientAge?: number;
  language?: SupportedLanguage;
}

export interface TriggeredRuleResult {
  ruleId: number;
  ruleCode: string;
  name: string;
  severity: SafetySeverity;
  category: string;
  matchedReason: string;
  recommendedAction: string;
  isSyntheticDemo: boolean;
  disclaimer: string;
}

const DEMO_DISCLAIMER =
  "SYNTHETIC DEMO RULE — NOT FOR CLINICAL USE. Deterministic rule evaluation only; never delays emergency medical escalation.";

function evaluateNumericCondition(
  value: number,
  operator: SafetyCondition["operator"],
  threshold: number
): boolean {
  switch (operator) {
    case "gte":
      return value >= threshold;
    case "gt":
      return value > threshold;
    case "lte":
      return value <= threshold;
    case "lt":
      return value < threshold;
    case "eq":
      return value === threshold;
    default:
      return false;
  }
}

/**
 * 100% deterministic safety rule evaluator.
 * NEVER uses an LLM to decide safety alerts.
 * Evaluates only approved rules stored in PostgreSQL `safety_rules`.
 */
export async function evaluateSafetyRules(
  input: SafetyEvaluationInput
): Promise<TriggeredRuleResult[]> {
  const activeRules = await db
    .select()
    .from(safetyRules)
    .where(eq(safetyRules.approved, true));

  const vitals = input.vitals || {};
  const symptomsLower = (input.symptomsText || "").toLowerCase();
  const lang: SupportedLanguage = input.language || "en";
  const triggered: TriggeredRuleResult[] = [];

  for (const rule of activeRules) {
    const cond = rule.conditionJson;
    if (!cond) continue;

    // Category scope check
    if (
      cond.patientCategories &&
      cond.patientCategories.length > 0 &&
      input.patientCategory &&
      !cond.patientCategories.includes(input.patientCategory)
    ) {
      continue;
    }

    const reasons: string[] = [];
    let vitalMatched = false;
    let symptomMatched = false;
    const hasVitalClause = Boolean(cond.vitalField && cond.operator && cond.threshold !== undefined);
    const hasSymptomClause = Boolean(cond.symptomKeywords && cond.symptomKeywords.length > 0);

    if (hasVitalClause && cond.vitalField && cond.threshold !== undefined) {
      const rawVal = vitals[cond.vitalField];
      if (typeof rawVal === "number" && Number.isFinite(rawVal)) {
        if (evaluateNumericCondition(rawVal, cond.operator, cond.threshold)) {
          vitalMatched = true;
          reasons.push(`${cond.vitalField} (${rawVal}) ${cond.operator} demo threshold ${cond.threshold}`);
        }
      }
    }

    if (hasSymptomClause && cond.symptomKeywords) {
      const matchedKeywords = cond.symptomKeywords.filter((kw) =>
        symptomsLower.includes(kw.toLowerCase())
      );
      if (matchedKeywords.length > 0) {
        symptomMatched = true;
        reasons.push(`Matched indicator: "${matchedKeywords.join(", ")}"`);
      }
    }

    let ruleTriggered = false;
    if (cond.requireAll && hasVitalClause && hasSymptomClause) {
      ruleTriggered = vitalMatched && symptomMatched;
    } else {
      ruleTriggered = vitalMatched || symptomMatched;
    }

    if (ruleTriggered) {
      const action =
        lang === "te"
          ? rule.recommendedActionTe
          : lang === "hi"
            ? rule.recommendedActionHi
            : rule.recommendedActionEn;

      triggered.push({
        ruleId: rule.id,
        ruleCode: rule.ruleCode,
        name: rule.name,
        severity: rule.severity,
        category: rule.category,
        matchedReason: reasons.join(" | "),
        recommendedAction: action,
        isSyntheticDemo: rule.isSyntheticDemo,
        disclaimer: DEMO_DISCLAIMER,
      });
    }
  }

  // Sort most severe first so emergency concerns are always immediate
  const severityRank: Record<SafetySeverity, number> = {
    emergency_concern: 4,
    urgent_attention: 3,
    review_required: 2,
    informational: 1,
  };

  return triggered.sort((a, b) => severityRank[b.severity] - severityRank[a.severity]);
}

export async function persistTriggeredAlerts(params: {
  triggered: TriggeredRuleResult[];
  patientId?: number | null;
  visitId?: number | null;
  actorId: number;
  snapshot: Record<string, unknown>;
}) {
  const createdAlerts = [];
  for (const item of params.triggered) {
    const [inserted] = await db
      .insert(safetyAlerts)
      .values({
        patientId: params.patientId ?? null,
        visitId: params.visitId ?? null,
        ruleId: item.ruleId,
        ruleCode: item.ruleCode,
        severity: item.severity,
        title: `[SYNTHETIC DEMO] ${item.name}`,
        details: `${item.matchedReason}. Guidance: ${item.recommendedAction} (${DEMO_DISCLAIMER})`,
        triggerSnapshotJson: params.snapshot,
        status: "open",
        createdById: params.actorId,
      })
      .returning();

    await db.insert(safetyAuditLogs).values({
      alertId: inserted.id,
      actorId: params.actorId,
      action: "created",
      details: `Deterministic rule ${item.ruleCode} triggered (${item.severity}): ${item.matchedReason}`,
    });

    createdAlerts.push(inserted);
  }
  return createdAlerts;
}
