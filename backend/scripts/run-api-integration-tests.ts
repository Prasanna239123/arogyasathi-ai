import assert from "node:assert/strict";

const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";

interface ApiTestResult {
  id: string;
  name: string;
  status: "PASS" | "FAIL";
  details?: string;
}

const results: ApiTestResult[] = [];

async function testApi(id: string, name: string, fn: () => Promise<string | void>) {
  try {
    const details = await fn();
    results.push({ id, name, status: "PASS", details: details || undefined });
    console.log(`  [PASS] ${id} — ${name}${details ? ` (${details})` : ""}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ id, name, status: "FAIL", details: msg });
    console.error(`  [FAIL] ${id} — ${name}: ${msg}`);
  }
}

async function loginAs(email: string, password = "DemoPass123!"): Promise<string> {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Login failed for ${email} with status ${res.status}`);
  const data = (await res.json()) as { token: string };
  assert.ok(data.token, "Expected session token");
  return data.token;
}

async function main() {
  console.log(`\n=== AROGYASATHI AI — LIVE HTTP INTEGRATION SUITE (${BASE_URL}) ===\n`);

  await testApi("API-01", "GET /api/health & /api/ready return healthy database & RAG readiness", async () => {
    const hRes = await fetch(`${BASE_URL}/api/health`);
    assert.equal(hRes.status, 200);
    const h = (await hRes.json()) as { ok: boolean; approvedDocuments: number; indexedChunks: number };
    assert.equal(h.ok, true);
    assert.ok(h.approvedDocuments >= 3);
    assert.ok(h.indexedChunks >= 5);

    const rRes = await fetch(`${BASE_URL}/api/ready`);
    assert.equal(rRes.status, 200);
    const r = (await rRes.json()) as { ready: boolean };
    assert.equal(r.ready, true);
    return `approvedDocs=${h.approvedDocuments}, chunks=${h.indexedChunks}`;
  });

  await testApi("API-02", "Unauthorized requests to protected patient records return 401", async () => {
    const res = await fetch(`${BASE_URL}/api/patients`);
    assert.equal(res.status, 401);
  });

  const workerToken = await loginAs("asha@arogyasathi.demo");
  const supervisorToken = await loginAs("supervisor@arogyasathi.demo");
  const reviewerToken = await loginAs("reviewer@arogyasathi.demo");
  const adminToken = await loginAs("admin@arogyasathi.demo");

  await testApi("API-03", "RBAC enforcement blocks health_worker from protocol approval & CSV export (403)", async () => {
    const csvRes = await fetch(`${BASE_URL}/api/supervisor/export?type=patients`, {
      headers: { Authorization: `Bearer ${workerToken}` },
    });
    assert.equal(csvRes.status, 403);

    const docRes = await fetch(`${BASE_URL}/api/documents/1`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${workerToken}`,
      },
      body: JSON.stringify({ approvalStatus: "approved" }),
    });
    assert.equal(docRes.status, 403);
  });

  await testApi("API-04", "Household & Patient CRUD + Visit auto-triggers deterministic safety alert", async () => {
    const hRes = await fetch(`${BASE_URL}/api/households`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${workerToken}`,
      },
      body: JSON.stringify({
        headName: "Integration Test Head (Synthetic)",
        village: "Nalgonda Test Village",
        address: "House 9-99",
        riskCategory: "high",
      }),
    });
    assert.equal(hRes.status, 201);
    const { household } = (await hRes.json()) as { household: { id: number } };

    const pRes = await fetch(`${BASE_URL}/api/patients`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${workerToken}`,
      },
      body: JSON.stringify({
        householdId: household.id,
        fullName: "Integration Test Mother (Synthetic)",
        age: 25,
        category: "maternal",
        riskLevel: "high",
        preferredLanguage: "te",
      }),
    });
    assert.equal(pRes.status, 201);
    const { patient } = (await pRes.json()) as { patient: { id: number } };

    // Record visit with emergency symptom -> must auto-trigger deterministic safety alert!
    const vRes = await fetch(`${BASE_URL}/api/visits`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${workerToken}`,
      },
      body: JSON.stringify({
        patientId: patient.id,
        visitType: "antenatal",
        status: "completed",
        scheduledAt: new Date().toISOString(),
        vitalsJson: { systolicBp: 150, temperatureC: 39.0 },
        symptomsText: "blurred vision and vaginal bleeding",
      }),
    });
    assert.equal(vRes.status, 201);
    const vJson = (await vRes.json()) as { triggeredAlerts: Array<{ id: number; severity: string }> };
    assert.ok(vJson.triggeredAlerts.length >= 2, "Expected emergency + urgent alerts triggered");

    // Supervisor resolves alert
    const alertId = vJson.triggeredAlerts[0].id;
    const resolveRes = await fetch(`${BASE_URL}/api/safety/alerts/${alertId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${supervisorToken}`,
      },
      body: JSON.stringify({ status: "resolved", reviewNotes: "Integration test verified" }),
    });
    assert.equal(resolveRes.status, 200);

    // Cleanup synthetic test records
    await fetch(`${BASE_URL}/api/patients/${patient.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    await fetch(`${BASE_URL}/api/households/${household.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    return `Auto-triggered ${vJson.triggeredAlerts.length} alerts & supervisor resolved`;
  });

  await testApi("API-05", "Offline Sync Push: idempotency deduplication & optimistic version conflict detection", async () => {
    const opId = `sync-test-${Date.now()}`;
    const pushBody = {
      operations: [
        {
          operationId: opId,
          entityType: "household",
          action: "create",
          payload: {
            headName: "Offline Sync Household (Synthetic)",
            village: "Offline Village",
            address: "House OF-1",
          },
        },
      ],
    };

    const first = await fetch(`${BASE_URL}/api/sync/push`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${workerToken}` },
      body: JSON.stringify(pushBody),
    });
    assert.equal(first.status, 200);
    const firstJson = (await first.json()) as { results: Array<{ status: string; entityId: number }> };
    assert.equal(firstJson.results[0].status, "completed");
    const createdId = firstJson.results[0].entityId;

    // Push identical operationId again -> must deduplicate!
    const second = await fetch(`${BASE_URL}/api/sync/push`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${workerToken}` },
      body: JSON.stringify(pushBody),
    });
    const secondJson = (await second.json()) as {
      results: Array<{ status: string; deduplicated?: boolean }>;
    };
    assert.equal(secondJson.results[0].status, "completed");
    assert.equal(secondJson.results[0].deduplicated, true);

    // Push stale expectedVersion -> must report conflict (never silent overwrite)!
    const conflictOpId = `sync-conflict-${Date.now()}`;
    const conflictRes = await fetch(`${BASE_URL}/api/sync/push`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${workerToken}` },
      body: JSON.stringify({
        operations: [
          {
            operationId: conflictOpId,
            entityType: "household",
            action: "update",
            entityId: createdId,
            expectedVersion: 99,
            payload: { notes: "Conflicting offline edit" },
          },
        ],
      }),
    });
    const conflictJson = (await conflictRes.json()) as { results: Array<{ status: string }> };
    assert.equal(conflictJson.results[0].status, "conflict");

    // Cleanup
    await fetch(`${BASE_URL}/api/households/${createdId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    return "Idempotency & conflict detection verified";
  });

  await testApi("API-06", "POST /api/ai/evaluate runs 7-case multilingual RAG benchmark with 100% pass & 1.0 citation validity", async () => {
    const res = await fetch(`${BASE_URL}/api/ai/evaluate`, {
      method: "POST",
      headers: { Authorization: `Bearer ${supervisorToken}` },
    });
    assert.equal(res.status, 200);
    const evalJson = (await res.json()) as {
      totalCases: number;
      passedCases: number;
      citationValidityScore: number;
    };
    assert.equal(evalJson.passedCases, evalJson.totalCases);
    assert.equal(evalJson.citationValidityScore, 1.0);
    return `${evalJson.passedCases}/${evalJson.totalCases} passed, citationValidity=${evalJson.citationValidityScore}`;
  });

  await testApi("API-07", "Protocol upload, duplicate rejection, reviewer approval & indexing workflow", async () => {
    const content = `Unique Temp Protocol ${Date.now()}: Promote clean boiled drinking water for community sanitation.`;
    const upRes = await fetch(`${BASE_URL}/api/documents`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${workerToken}` },
      body: JSON.stringify({
        title: "Temp API Protocol Upload",
        filename: "temp-api-protocol.md",
        language: "en",
        content,
        approvalStatus: "approved", // worker attempts direct approval -> must be downgraded to pending_review!
      }),
    });
    assert.equal(upRes.status, 201);
    const upJson = (await upRes.json()) as {
      document: { id: number; approvalStatus: string; indexingStatus: string };
    };
    assert.equal(upJson.document.approvalStatus, "pending_review");
    assert.equal(upJson.document.indexingStatus, "skipped_unapproved");

    // Duplicate upload -> 409
    const dupRes = await fetch(`${BASE_URL}/api/documents`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${workerToken}` },
      body: JSON.stringify({
        title: "Temp API Protocol Upload Dup",
        filename: "temp-api-protocol-dup.md",
        language: "en",
        content,
      }),
    });
    assert.equal(dupRes.status, 409);

    // Protocol reviewer approves -> indexed cleanly
    const appRes = await fetch(`${BASE_URL}/api/documents/${upJson.document.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${reviewerToken}` },
      body: JSON.stringify({ approvalStatus: "approved" }),
    });
    assert.equal(appRes.status, 200);
    const appJson = (await appRes.json()) as { indexing: { indexed: boolean; chunkCount: number } };
    assert.equal(appJson.indexing.indexed, true);
    assert.ok(appJson.indexing.chunkCount >= 1);

    // Cleanup
    await fetch(`${BASE_URL}/api/documents/${upJson.document.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${reviewerToken}` },
    });
    return "Downgrade, duplicate 409, approval & indexing verified";
  });

  await testApi("API-08", "Supervisor real DB analytics & role-protected CSV export return valid data", async () => {
    const anRes = await fetch(`${BASE_URL}/api/supervisor/analytics`, {
      headers: { Authorization: `Bearer ${supervisorToken}` },
    });
    assert.equal(anRes.status, 200);
    const an = (await anRes.json()) as { totals: { patients: number; households: number } };
    assert.ok(an.totals.patients >= 1);
    assert.ok(an.totals.households >= 1);

    const csvRes = await fetch(`${BASE_URL}/api/supervisor/export?type=patients`, {
      headers: { Authorization: `Bearer ${supervisorToken}` },
    });
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.ok(csvText.includes("patientCode"));
    assert.ok(!csvText.includes("passwordHash"));
    return `patients=${an.totals.patients}, CSV bytes=${csvText.length}`;
  });

  const passed = results.filter((r) => r.status === "PASS").length;
  const failed = results.filter((r) => r.status === "FAIL").length;
  console.log(`\n=== HTTP INTEGRATION SUMMARY: ${passed} PASSED, ${failed} FAILED (Total: ${results.length}) ===\n`);

  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Fatal API integration test error:", err);
  process.exit(1);
});
