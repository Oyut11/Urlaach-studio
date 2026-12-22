import assert from "node:assert/strict";
import test from "node:test";
import { register } from "node:module";

register(new URL("./ts-ext-loader.mjs", import.meta.url));

const { mergeProjectsLists, unionStringIds } = await import("../src/generation/project-merge.ts");

test("never drops an existing project omitted by a stale or partial incoming list", () => {
  const existing = [
    { id: "proj-a", name: "Alpha", updatedAt: 100 },
    { id: "proj-b", name: "Beta", updatedAt: 200 },
  ];
  const staleIncoming = [{ id: "proj-b", name: "Beta", updatedAt: 200 }];

  const merged = mergeProjectsLists(existing, staleIncoming, []);
  assert.deepEqual(
    merged.map((p) => p.id),
    ["proj-b", "proj-a"],
  );
});

test("keeps the newer version when the same project appears on both sides", () => {
  const existing = [{ id: "proj-a", name: "Old Name", updatedAt: 100 }];
  const incoming = [{ id: "proj-a", name: "New Name", updatedAt: 250 }];

  const merged = mergeProjectsLists(existing, incoming, []);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].name, "New Name");

  // Older incoming payload must not regress a newer local project.
  const reversed = mergeProjectsLists(incoming, existing, []);
  assert.equal(reversed[0].name, "New Name");
});

test("removes a project only when its id is explicitly recorded in deletedProjectIds", () => {
  const existing = [
    { id: "proj-a", name: "Alpha", updatedAt: 100 },
    { id: "proj-b", name: "Beta", updatedAt: 200 },
  ];
  const incoming = [{ id: "proj-b", name: "Beta", updatedAt: 200 }];

  const merged = mergeProjectsLists(existing, incoming, ["proj-a"]);
  assert.deepEqual(
    merged.map((p) => p.id),
    ["proj-b"],
  );
});

test("empty incoming list never wipes existing projects", () => {
  const existing = [{ id: "proj-a", name: "Alpha", updatedAt: 100 }];
  const merged = mergeProjectsLists(existing, [], []);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].id, "proj-a");
});

test("unionStringIds deduplicates and ignores invalid entries", () => {
  assert.deepEqual(unionStringIds(["a", "", null, "b"], ["b", "c", undefined]), ["a", "b", "c"]);
});
