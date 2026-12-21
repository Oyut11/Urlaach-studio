/**
 * Pure, dependency-free project merge helpers shared by client hydration,
 * server persistence (`POST /api/studio-state`), and regression tests.
 *
 * Invariant: A project is NEVER silently dropped during hydration or persistence
 * by a stale browser tab, partial payload, or race condition. A project is only
 * removed when its `id` is explicitly recorded in `deletedProjectIds`.
 */

export type MergeableProject = {
  id: string;
  updatedAt?: number;
  [key: string]: unknown;
};

export function unionStringIds(...lists: Array<readonly unknown[] | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (typeof item === "string" && item && !seen.has(item)) {
        seen.add(item);
        out.push(item);
      }
    }
  }
  return out;
}

function isValidProject(value: unknown): value is MergeableProject {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    typeof (value as { id?: unknown }).id === "string" &&
    Boolean((value as { id: string }).id.trim())
  );
}

function projectUpdatedAt(p: MergeableProject): number {
  return typeof p.updatedAt === "number" && Number.isFinite(p.updatedAt) ? p.updatedAt : 0;
}

/**
 * Merges `existing` and `incoming` project arrays by `id`.
 * - Any project whose `id` is in `deletedProjectIds` is excluded.
 * - Any non-deleted project present in EITHER list is preserved.
 * - When a project exists in both lists, the entry with the higher `updatedAt` wins
 *   (ties prefer `incoming`).
 */
export function mergeProjectsLists<T extends MergeableProject>(
  existing: readonly unknown[] | undefined,
  incoming: readonly unknown[] | undefined,
  deletedProjectIds: readonly string[] = [],
): T[] {
  const deleted = new Set(deletedProjectIds);
  const byId = new Map<string, T>();

  if (Array.isArray(existing)) {
    for (const item of existing) {
      if (!isValidProject(item) || deleted.has(item.id)) continue;
      byId.set(item.id, item as T);
    }
  }

  if (Array.isArray(incoming)) {
    for (const item of incoming) {
      if (!isValidProject(item) || deleted.has(item.id)) continue;
      const prev = byId.get(item.id);
      if (!prev || projectUpdatedAt(item) >= projectUpdatedAt(prev)) {
        byId.set(item.id, item as T);
      }
    }
  }

  return Array.from(byId.values()).sort(
    (a, b) => projectUpdatedAt(b) - projectUpdatedAt(a),
  );
}
