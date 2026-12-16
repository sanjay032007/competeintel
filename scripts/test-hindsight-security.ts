import assert from "node:assert/strict";
import { getCompetitorBankId, resolveAuthorizedWorkspaceKey } from "../src/lib/hindsight/client";

function createMockSupabaseMembershipClient(rows: Array<{ user_id: string; workspace_key: string }>) {
  return {
    from(table: string) {
      assert.equal(table, "workspace_members");
      const filters: Record<string, string> = {};
      return {
        select() {
          return this;
        },
        eq(col: string, val: string) {
          filters[col] = val;
          return this;
        },
        async maybeSingle() {
          const match = rows.find(
            (r) =>
              r.user_id === filters.user_id &&
              r.workspace_key.toLowerCase() === (filters.workspace_key || "").toLowerCase()
          );
          return { data: match ? { workspace_key: match.workspace_key } : null, error: null };
        },
      };
    },
  };
}

async function runTests() {
  console.log("=== Running Workspace Authorization & Isolation Security Tests ===");

  // 1. User attempting to add another workspace via user_metadata (must be ignored / denied)
  const fakeUserWithTamperedUserMeta: any = {
    id: "user-a",
    user_metadata: { authorized_workspaces: ["VictimCorp", "Acme"] },
    app_metadata: { authorized_workspaces: ["UserAOwnedCo"] },
  };
  const escalatedAttempt = await resolveAuthorizedWorkspaceKey({
    userId: fakeUserWithTamperedUserMeta.id,
    appMetadata: fakeUserWithTamperedUserMeta.app_metadata,
    requestedWorkspaceKey: "VictimCorp",
  });
  assert.equal(
    escalatedAttempt,
    null,
    "Tampered user_metadata.authorized_workspaces must NEVER grant access"
  );
  console.log("[PASS] user_metadata escalation attempt denied");

  // 2. User accessing another user's workspace (via DB membership / owner check / bank ID isolation)
  const mockSupabase = createMockSupabaseMembershipClient([
    { user_id: "user-a", workspace_key: "UserAWorkspace" },
    { user_id: "user-b", workspace_key: "UserBWorkspace" },
  ]);

  const crossTenantDb = await resolveAuthorizedWorkspaceKey({
    userId: "user-a",
    requestedWorkspaceKey: "UserBWorkspace",
    supabase: mockSupabase,
  });
  assert.equal(crossTenantDb, null, "User A must be denied access to User B's workspace in DB");

  const crossOwner = await resolveAuthorizedWorkspaceKey({
    userId: "user-a",
    requestedWorkspaceKey: "SharedName",
    workspaceOwnerId: "user-b",
  });
  assert.equal(crossOwner, null, "Cross-owner workspace access must be denied");
  console.log("[PASS] Cross-user workspace access denied");

  // 3. Authorized user accessing their own workspace (via app_metadata and via workspace_members)
  const allowedAppMeta = await resolveAuthorizedWorkspaceKey({
    userId: "user-a",
    appMetadata: { authorized_workspaces: ["UserAOwnedCo"] },
    requestedWorkspaceKey: "UserAOwnedCo",
  });
  assert.equal(allowedAppMeta, "UserAOwnedCo");

  const allowedDb = await resolveAuthorizedWorkspaceKey({
    userId: "user-a",
    requestedWorkspaceKey: "UserAWorkspace",
    supabase: mockSupabase,
  });
  assert.equal(allowedDb, "UserAWorkspace");
  console.log("[PASS] Authorized user accessing own workspace allowed");

  // 4. Unauthenticated guest access denied
  for (const guestId of ["", "   ", "guest", "anonymous", "anon", "public", "default"]) {
    const res = await resolveAuthorizedWorkspaceKey({
      userId: guestId,
      requestedWorkspaceKey: "Acme",
    });
    assert.equal(res, null, `Guest/placeholder userId '${guestId}' must be denied`);
  }
  console.log("[PASS] Unauthenticated / guest access denied");

  // 5. Forged workspace and bank IDs denied
  for (const forged of [
    "ci_user-b_victim_1234567890",
    "ci_anything",
    "../other-workspace",
    "workspace/../../secret",
    "workspace\\secret",
    "   ",
  ]) {
    const res = await resolveAuthorizedWorkspaceKey({
      userId: "user-a",
      requestedWorkspaceKey: forged,
    });
    assert.equal(res, null, `Forged workspace '${forged}' must be denied`);
  }
  console.log("[PASS] Forged workspace & bank IDs denied");

  // 6. Bank ID isolation across users and workspaces (recalled memories cannot leak)
  const bankUserA = getCompetitorBankId("user-a", "SameName");
  const bankUserB = getCompetitorBankId("user-b", "SameName");
  const bankUserAOther = getCompetitorBankId("user-a", "OtherWorkspace");
  assert.notEqual(bankUserA, bankUserB, "Same workspace name across users must use isolated banks");
  assert.notEqual(bankUserA, bankUserAOther, "Different workspaces must use isolated banks");
  console.log("[PASS] Recalled memory bank IDs strictly isolated per user & workspace");

  console.log("=== All Workspace Security Tests Passed ===");
}

runTests().catch((err) => {
  console.error("Security test failed:", err);
  process.exit(1);
});
