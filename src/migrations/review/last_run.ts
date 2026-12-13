/**
 * How a waiting migration relates to Core's last saved `run`.
 *
 * A run restores the baseline and applies every migration after it, so after a
 * reset or a new file the waiting set repeats files the last run already applied.
 * Core's saved result lists exactly what that run took; comparing against it tells
 * a new or edited file from a replay. Only a saved `run` counts: a later `verify`
 * or `reset` replaces the saved result, and then nothing is marked.
 */
import type { SavedRunResult } from "../file/migration_file.js";
import type { MigrationReviewPlan } from "./migration_review.js";

export interface LastRunMigration {
  readonly target: string;
  readonly filename: string;
  readonly sha256: string;
}

export type SinceLastRun = "new" | "changed" | "replay";

/** The migrations Core's last saved `run` took, whatever its outcome. */
export const lastRunMigrationsFrom = (
  result: SavedRunResult | null,
): readonly LastRunMigration[] | undefined =>
  result?.command === "run"
    ? result.migrations.map(({ target, filename, sha256 }) => ({
        target,
        filename,
        sha256,
      }))
    : undefined;

/** `undefined` when no saved run is known. */
export const sinceLastRun = (
  lastRun: readonly LastRunMigration[] | undefined,
  migration: LastRunMigration,
): SinceLastRun | undefined => {
  if (!lastRun) return undefined;
  const previous = lastRun.find(
    ({ target, filename }) =>
      target === migration.target && filename === migration.filename,
  );
  return !previous
    ? "new"
    : previous.sha256 === migration.sha256
      ? "replay"
      : "changed";
};

export const SINCE_LAST_RUN_NOTES: Readonly<Record<SinceLastRun, string>> = {
  new: "New since the last run.",
  changed: "Changed since the last run.",
  replay: "Applied in the last run; it runs again from the baseline.",
};

/** Migrations after the baseline that the sandbox already has; a run applies them again. */
export const appliedToSandboxCount = (
  plan: MigrationReviewPlan | undefined,
): number =>
  plan?.targets.reduce(
    (total, target) =>
      total +
      target.entries.filter(
        ({ status }) => status === "applied_to_current_runtime",
      ).length,
    0,
  ) ?? 0;
