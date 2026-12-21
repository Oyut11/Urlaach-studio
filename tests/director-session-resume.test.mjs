import assert from "node:assert/strict";
import test from "node:test";

import {
  findBestDirectorSession,
  hasSubstantiveDirectorFeed,
  pruneEmptyDirectorSessions,
} from "../src/openhiggsfield/director/director-helpers.ts";

const welcomeOnly = [
  { id: "welcome", role: "agent", text: "Welcome", ts: 100 },
];

const realConversation = [
  { id: "welcome", role: "agent", text: "Welcome", ts: 100 },
  { id: "u1", role: "user", text: "Make a 2D animation", ts: 200 },
  { id: "a1", role: "agent", text: "Great idea!", ts: 300 },
];

test("hasSubstantiveDirectorFeed distinguishes real conversations from welcome-only shells", () => {
  assert.equal(hasSubstantiveDirectorFeed([]), false);
  assert.equal(hasSubstantiveDirectorFeed(welcomeOnly), false);
  assert.equal(hasSubstantiveDirectorFeed(realConversation), true);
});

test("findBestDirectorSession skips empty active welcome shell and resumes real conversation", () => {
  const sessions = [
    { id: "dir-empty-new", projectId: "proj-4", feed: welcomeOnly, updatedAt: 500 },
    { id: "dir-real", projectId: "proj-4", feed: realConversation, updatedAt: 400 },
    { id: "dir-empty-old", projectId: "proj-4", feed: welcomeOnly, updatedAt: 300 },
    { id: "dir-other", projectId: "proj-other", feed: realConversation, updatedAt: 900 },
  ];

  // Even when activeDirectorSessionId points to the empty shell, the real conversation wins
  const best = findBestDirectorSession(sessions, "proj-4", "dir-empty-new");
  assert.equal(best?.id, "dir-real");

  // When no active id is passed, the real conversation still wins over newer empty shells
  const bestNoActive = findBestDirectorSession(sessions, "proj-4", null);
  assert.equal(bestNoActive?.id, "dir-real");

  // For a project with no sessions, returns null
  assert.equal(findBestDirectorSession(sessions, "proj-missing", null), null);
});

test("pruneEmptyDirectorSessions removes welcome-only shells when a real conversation exists", () => {
  const sessions = [
    { id: "dir-empty-1", projectId: "proj-4", feed: welcomeOnly, updatedAt: 500 },
    { id: "dir-real", projectId: "proj-4", feed: realConversation, updatedAt: 400 },
    { id: "dir-empty-2", projectId: "proj-4", feed: welcomeOnly, updatedAt: 300 },
    { id: "dir-empty-only-a", projectId: "proj-empty", feed: welcomeOnly, updatedAt: 200 },
    { id: "dir-empty-only-b", projectId: "proj-empty", feed: welcomeOnly, updatedAt: 100 },
  ];

  const pruned = pruneEmptyDirectorSessions(sessions);
  assert.deepEqual(
    pruned.map((s) => s.id),
    ["dir-real", "dir-empty-only-a"],
  );
});
