/**
 * The migration Core's last saved run failed on, as the dashboard shows it.
 *
 * Core's saved result names the file, its place among the run's migrations for
 * its target and the statement or line the database tool reported. None of it is
 * SQL. The dashboard marks a candidate only while the same file and digest are
 * still pending, so an edited file is never shown as the one that failed.
 */
import type { SavedRunResult } from "../file/migration_file.js";
import type { ProjectSnapshot } from "../../workspace/inspection/project_snapshot.js";

export interface LastFailedMigration {
  /** The operation whose receipt this failure belongs to; `null` in older results. */
  readonly operationId: string | null;
  /** `null` when an older Core did not record the target. */
  readonly target: string | null;
  readonly filename: string;
  readonly sha256: string;
  /** 1-based among the failed run's migrations for `target`, with `count`. */
  readonly position: number | null;
  readonly count: number | null;
  /** As the database tool reported it: Supabase's statement or psql's line. */
  readonly statement: number | null;
  readonly line: number | null;
}

/** The file a failed `run` stopped on, when Core's saved result names one. */
export const lastFailedMigrationFrom = (
  result: SavedRunResult | null,
): LastFailedMigration | undefined => {
  const failed =
    result?.command === "run" && result.outcome === "failed"
      ? result.failedMigration
      : null;
  if (!result || !failed) return undefined;
  const own =
    failed.target === null
      ? []
      : result.migrations.filter(({ target }) => target === failed.target);
  const listed =
    failed.position === null ? undefined : own[failed.position - 1];
  const placed =
    listed?.filename === failed.filename && listed.sha256 === failed.sha256;
  return {
    operationId: result.operationId,
    target: failed.target,
    filename: failed.filename,
    sha256: failed.sha256,
    position: placed ? failed.position : null,
    count: placed ? own.length : null,
    statement: failed.statement,
    line: failed.line,
  };
};

/** "statement 3" or "line 12" as the database tool reported it, else `null`. */
export const failurePoint = (
  failed: Pick<LastFailedMigration, "statement" | "line">,
): string | null =>
  failed.statement !== null
    ? `statement ${failed.statement}`
    : failed.line !== null
      ? `line ${failed.line}`
      : null;

/** "migration 14 of 14 for primary", "for primary", or `null`. */
export const failurePlace = (failed: LastFailedMigration): string | null => {
  const target = failed.target === null ? "" : ` for ${failed.target}`;
  return failed.position !== null && failed.count !== null
    ? `migration ${failed.position} of ${failed.count}${target}`
    : target
      ? target.trimStart()
      : null;
};

/** "x.sql at statement 1 (migration 14 of 14 for primary)" without markup. */
export const describeFailedMigration = (
  failed: LastFailedMigration,
): string => {
  const point = failurePoint(failed);
  const place = failurePlace(failed);
  return `${failed.filename}${point ? ` at ${point}` : ""}${place ? ` (${place})` : ""}`;
};

export type FailedCandidateState = "failed" | "changed";

/** Whether a pending candidate is the file the last run failed on, unchanged or edited since. */
export const failedCandidateState = (
  failed: LastFailedMigration | undefined,
  candidate: {
    readonly filename: string;
    readonly sha256: string;
    readonly target: string;
  },
): FailedCandidateState | null =>
  !failed ||
  candidate.filename !== failed.filename ||
  (failed.target !== null && candidate.target !== failed.target)
    ? null
    : candidate.sha256 === failed.sha256
      ? "failed"
      : "changed";

/** The note under a marked candidate in the Migrations list. */
export const failedCandidateNote = (
  failed: LastFailedMigration,
  state: FailedCandidateState,
): string => {
  if (state === "changed")
    return "Changed since it failed in the last rehearsal.";
  const point = failurePoint(failed);
  return `Failed${point ? ` at ${point}` : ""} in the last rehearsal. Fix it, then rehearse again.`;
};

/** The pending candidate the last run failed on, if it is still in the candidate set. */
export const pendingFailedMigration = (
  snapshot: Pick<ProjectSnapshot, "lastFailedMigration" | "candidates">,
):
  | {
      readonly migration: LastFailedMigration;
      readonly state: FailedCandidateState;
    }
  | undefined => {
  const failed = snapshot.lastFailedMigration;
  if (!failed) return undefined;
  for (const candidate of snapshot.candidates?.files ?? []) {
    if (typeof candidate === "string") continue;
    const state = failedCandidateState(failed, candidate);
    if (state) return { migration: failed, state };
  }
  return undefined;
};
