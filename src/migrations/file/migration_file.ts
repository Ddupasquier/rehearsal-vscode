import type { ProjectSnapshot } from "../../workspace/inspection/project_snapshot.js";
import { failurePoint } from "../failures/failed_migration.js";

/**
 * Match an open migration file to the project's candidates and to Rehearsal's
 * last saved result (`rehearsal result --json`, Core 2.7.0 and later).
 *
 * A file is identified by its workspace-relative path ending in the
 * candidate's filename and by the SHA-256 of its saved bytes. Prisma 8
 * candidates are identified by a migration hash, not a file hash, so they are
 * never matched here.
 */

export const SAVED_RESULT_MINIMUM_CORE_VERSION = "2.7.0";
/** Larger files are not hashed; real migration files are far smaller. */
export const MAXIMUM_MIGRATION_FILE_BYTES = 4 * 1024 * 1024;

const SHA256 = /^[a-f0-9]{64}$/u;
const MAXIMUM_FILENAME_LENGTH = 300;
const MAXIMUM_LINE_LENGTH = 2_000;
const MAXIMUM_RESULT_MIGRATIONS = 10_000;
/** Core bounds a failed file's position, statement and line the same way. */
const MAXIMUM_REPORTED_ORDINAL = 1_000_000;

export interface SavedMigration {
  readonly target: string;
  readonly filename: string;
  readonly sha256: string;
}

/**
 * The file a run failed on. Newer Core results add its target, its 1-based
 * position among that target's `migrations`, and the statement or line the
 * database tool reported; older results leave those `null`.
 */
export interface SavedFailedMigration {
  readonly target: string | null;
  readonly filename: string;
  readonly sha256: string;
  readonly position: number | null;
  readonly statement: number | null;
  readonly line: number | null;
}

export interface SavedRunResult {
  readonly command: "run" | "verify" | "reset";
  readonly outcome: "passed" | "failed" | "cancelled";
  readonly line: string;
  readonly finishedAt: string;
  /** The operation whose activity receipt this result belongs to, when recorded. */
  readonly operationId: string | null;
  readonly migrations: readonly SavedMigration[];
  readonly failedMigration: SavedFailedMigration | null;
}

export class SavedResultContractError extends Error {}

const invalid = (detail: string): never => {
  throw new SavedResultContractError(
    `Rehearsal returned an unreadable saved result: ${detail}.`,
  );
};

const record = (value: unknown, label: string): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : invalid(`${label} is not an object`);

const boundedText = (value: unknown, label: string, maximum: number) =>
  typeof value === "string" &&
  value.length > 0 &&
  value.length <= maximum &&
  !/[\x00-\x08\x0b-\x1f\x7f]/u.test(value)
    ? value
    : invalid(`${label} is not bounded text`);

const filename = (value: unknown, label: string): string => {
  const text = boundedText(value, label, MAXIMUM_FILENAME_LENGTH);
  return text.startsWith("/") ||
    text.includes("\\") ||
    text.split("/").some((part) => part === "" || part === "..")
    ? invalid(`${label} is not a relative migration name`)
    : text;
};

const sha256 = (value: unknown, label: string): string =>
  typeof value === "string" && SHA256.test(value)
    ? value
    : invalid(`${label} is not a SHA-256 digest`);

const optional = <T>(
  value: unknown,
  read: (present: unknown) => T,
): T | null => (value === null || value === undefined ? null : read(value));

const ordinal = (label: string) => (value: unknown) =>
  Number.isSafeInteger(value) &&
  (value as number) >= 1 &&
  (value as number) <= MAXIMUM_REPORTED_ORDINAL
    ? (value as number)
    : invalid(`${label} is not a bounded position`);

/** Parse `rehearsal result --json` data; `null` means no result is saved yet. */
export const parseSavedRunResult = (data: unknown): SavedRunResult | null => {
  const envelope = record(data, "result data");
  if (envelope.state === "absent") return null;
  if (envelope.state !== "present") invalid("state is unknown");
  const result = record(envelope.result, "result");
  const command = result.command;
  if (command !== "run" && command !== "verify" && command !== "reset")
    invalid("command is unknown");
  const outcome = result.outcome;
  if (outcome !== "passed" && outcome !== "failed" && outcome !== "cancelled")
    invalid("outcome is unknown");
  const finishedAt = boundedText(result.finishedAt, "finishedAt", 64);
  if (Number.isNaN(Date.parse(finishedAt))) invalid("finishedAt is not a time");
  if (
    !Array.isArray(result.migrations) ||
    result.migrations.length > MAXIMUM_RESULT_MIGRATIONS
  )
    invalid("migrations is not a bounded list");
  const migrations = (result.migrations as unknown[]).map((entry, index) => {
    const migration = record(entry, `migration ${index}`);
    return {
      target: boundedText(migration.target, "target", 200),
      filename: filename(migration.filename, "filename"),
      sha256: sha256(migration.sha256, "migration sha256"),
    };
  });
  let failedMigration: SavedRunResult["failedMigration"] = null;
  if (result.failure !== null && result.failure !== undefined) {
    const failure = record(result.failure, "failure");
    if (failure.migration !== null && failure.migration !== undefined) {
      const migration = record(failure.migration, "failed migration");
      failedMigration = {
        target: optional(migration.target, (value) =>
          boundedText(value, "failed migration target", 200),
        ),
        filename: filename(migration.filename, "failed migration filename"),
        sha256: sha256(migration.sha256, "failed migration sha256"),
        position: optional(
          migration.position,
          ordinal("failed migration position"),
        ),
        statement: optional(
          migration.statement,
          ordinal("failed migration statement"),
        ),
        line: optional(migration.line, ordinal("failed migration line")),
      };
    }
  }
  return {
    command: command as SavedRunResult["command"],
    outcome: outcome as SavedRunResult["outcome"],
    line: boundedText(result.line, "line", MAXIMUM_LINE_LENGTH),
    finishedAt,
    operationId: optional(result.operationId, (value) =>
      boundedText(value, "operationId", 64),
    ),
    migrations,
    failedMigration,
  };
};

type Candidates = NonNullable<ProjectSnapshot["candidates"]>;

export interface CandidateFile {
  readonly filename: string;
  readonly sha256: string | null;
  readonly target: string;
}

/** Candidates that a saved file can be matched to, in execution order. */
export const candidateFiles = (
  candidates: Candidates | undefined,
): readonly CandidateFile[] =>
  (candidates?.files ?? []).flatMap((file): CandidateFile[] => {
    if (typeof file === "string")
      return [{ filename: file, sha256: null, target: "primary" }];
    if (file.nativeIdentity?.kind === "prisma8") return [];
    return [
      { filename: file.filename, sha256: file.sha256, target: file.target },
    ];
  });

/** Normalize a workspace-relative path to forward slashes without a leading `./`. */
export const normalizeRelativePath = (path: string): string =>
  path.replaceAll("\\", "/").replace(/^(?:\.\/)+/u, "");

/** `prisma/migrations/2024_init/migration.sql` matches `2024_init/migration.sql`. */
export const pathMatchesMigration = (
  relativePath: string,
  migrationFilename: string,
): boolean => {
  const path = normalizeRelativePath(relativePath);
  return path === migrationFilename || path.endsWith(`/${migrationFilename}`);
};

/** Cheap name-only check, used before hashing a file. */
export const isKnownMigrationPath = (
  relativePath: string,
  candidates: Candidates | undefined,
  result: SavedRunResult | null,
): boolean =>
  candidateFiles(candidates).some(({ filename }) =>
    pathMatchesMigration(relativePath, filename),
  ) ||
  (result?.migrations ?? []).some(({ filename }) =>
    pathMatchesMigration(relativePath, filename),
  );

export type RehearseFileDecision =
  | {
      readonly kind: "run";
      readonly filename: string;
      readonly position: number;
      readonly count: number;
    }
  | { readonly kind: "applied"; readonly filename: string }
  | { readonly kind: "stale"; readonly filename: string }
  | { readonly kind: "not_candidate" }
  | { readonly kind: "not_ready" };

/** Decide whether "Rehearse This Migration" can run the current candidate set. */
export const decideRehearseFile = ({
  snapshot,
  relativePath,
  sha256: fileSha256,
}: {
  readonly snapshot: ProjectSnapshot;
  readonly relativePath: string;
  readonly sha256: string;
}): RehearseFileDecision => {
  if (snapshot.availability !== "ready" || !snapshot.candidates)
    return { kind: "not_ready" };
  const files = candidateFiles(snapshot.candidates);
  const index = files.findIndex(({ filename }) =>
    pathMatchesMigration(relativePath, filename),
  );
  const candidate = files[index];
  if (!candidate) return decideAppliedFile(snapshot, relativePath, fileSha256);
  if (candidate.sha256 !== null && candidate.sha256 !== fileSha256)
    return { kind: "stale", filename: candidate.filename };
  return {
    kind: "run",
    filename: candidate.filename,
    position: index + 1,
    count: snapshot.candidates.count,
  };
};

/**
 * After a run, nothing waits: the sandbox already has every migration after the
 * baseline. Rehearsing one of them again means resetting and running them all,
 * which the dashboard offers as "Reset and rehearse all N".
 */
const decideAppliedFile = (
  snapshot: ProjectSnapshot,
  relativePath: string,
  fileSha256: string,
): RehearseFileDecision => {
  if (snapshot.candidates?.count !== 0) return { kind: "not_candidate" };
  const entry = (snapshot.migrationReview ?? snapshot.sandboxHistory)?.targets
    .flatMap(({ entries }) => entries)
    .find(
      ({ filename, status }) =>
        status === "applied_to_current_runtime" &&
        pathMatchesMigration(relativePath, filename),
    );
  if (!entry) return { kind: "not_candidate" };
  if (entry.sha256 !== fileSha256)
    return { kind: "stale", filename: entry.filename };
  return { kind: "applied", filename: entry.filename };
};

export type MigrationFileState =
  | {
      readonly kind: "passed" | "changed";
      readonly filename: string;
      readonly result: SavedRunResult;
    }
  | {
      readonly kind: "failed";
      readonly filename: string;
      readonly result: SavedRunResult;
      /** Which part failed: this file, another migration, or a later step. */
      readonly failedAt:
        | { readonly kind: "this_file" }
        | { readonly kind: "other_migration"; readonly filename: string }
        | { readonly kind: "other_step" };
    }
  | {
      readonly kind: "not_rehearsed";
      readonly filename: string;
      readonly result: SavedRunResult | null;
    };

/** The saved file's state against the last result; `null` when it is not a known migration. */
export const migrationFileState = ({
  relativePath,
  sha256: fileSha256,
  candidates,
  result,
}: {
  readonly relativePath: string;
  readonly sha256: string;
  readonly candidates: Candidates | undefined;
  readonly result: SavedRunResult | null;
}): MigrationFileState | null => {
  const saved = result?.migrations.find(({ filename }) =>
    pathMatchesMigration(relativePath, filename),
  );
  if (result && saved) {
    if (saved.sha256 !== fileSha256)
      return { kind: "changed", filename: saved.filename, result };
    if (result.outcome === "passed")
      return { kind: "passed", filename: saved.filename, result };
    if (result.outcome === "failed") {
      const failed = result.failedMigration;
      return {
        kind: "failed",
        filename: saved.filename,
        result,
        failedAt: !failed
          ? { kind: "other_step" }
          : failed.filename === saved.filename
            ? { kind: "this_file" }
            : { kind: "other_migration", filename: failed.filename },
      };
    }
    return { kind: "not_rehearsed", filename: saved.filename, result };
  }
  const candidate = candidateFiles(candidates).find(({ filename }) =>
    pathMatchesMigration(relativePath, filename),
  );
  return candidate
    ? { kind: "not_rehearsed", filename: candidate.filename, result }
    : null;
};

/**
 * The result a migration file's status reads. Core saves only the latest
 * command, so a later reset or verify replaces the last rehearsal; the open
 * file keeps showing that rehearsal's result instead.
 */
export const resultForMigrationFile = (
  latest: SavedRunResult | null,
  lastRehearsal: SavedRunResult | null,
): SavedRunResult | null =>
  latest?.migrations.length ? latest : (lastRehearsal ?? latest);

export interface StatusPresentation {
  readonly text: string;
  readonly tooltip: string;
  readonly accessibilityLabel: string;
}

const finished = (result: SavedRunResult): string => {
  const date = new Date(result.finishedAt);
  return Number.isNaN(date.getTime())
    ? result.finishedAt
    : date.toLocaleString();
};

/** Core's one-line result and when it finished. */
const summary = (result: SavedRunResult): string =>
  `${result.line} · finished ${finished(result)}`;

const OPEN_HINT = "Select to open the Rehearsal dashboard.";

/** Status bar text for the active migration file. */
export const presentMigrationFileState = (
  state: MigrationFileState,
): StatusPresentation => {
  const name = state.filename;
  switch (state.kind) {
    case "passed":
      return {
        text: "$(pass) Rehearsal: passed",
        tooltip: `${name} passed in the last rehearsal.\n${summary(state.result)}\n${OPEN_HINT}`,
        accessibilityLabel: `Rehearsal: ${name} passed in the last rehearsal. ${OPEN_HINT}`,
      };
    case "failed": {
      const point = state.result.failedMigration
        ? failurePoint(state.result.failedMigration)
        : null;
      const where =
        state.failedAt.kind === "this_file"
          ? `${name} failed${point ? ` at ${point}` : ""} in the last rehearsal.`
          : state.failedAt.kind === "other_migration"
            ? `The last rehearsal including ${name} failed at ${state.failedAt.filename}.`
            : `The last rehearsal including ${name} failed.`;
      return {
        text: "$(error) Rehearsal: failed",
        tooltip: `${where}\n${summary(state.result)}\n${OPEN_HINT}`,
        accessibilityLabel: `Rehearsal: ${where} ${OPEN_HINT}`,
      };
    }
    case "changed":
      return {
        text: "$(circle-outline) Rehearsal: changed since last run",
        tooltip: `${name} has changed since it was last rehearsed. Rehearse it again to check the saved version.\n${summary(state.result)}\n${OPEN_HINT}`,
        accessibilityLabel: `Rehearsal: ${name} has changed since it was last rehearsed. ${OPEN_HINT}`,
      };
    case "not_rehearsed": {
      const cancelled = state.result?.outcome === "cancelled";
      const detail = cancelled
        ? `The last rehearsal including ${name} was cancelled.`
        : state.result?.command === "reset"
          ? `${name} has not been rehearsed since the last reset.`
          : `${name} has not been rehearsed yet.`;
      return {
        text: "$(circle-outline) Rehearsal: not rehearsed",
        tooltip: `${detail}\n${OPEN_HINT}`,
        accessibilityLabel: `Rehearsal: ${detail} ${OPEN_HINT}`,
      };
    }
  }
};

/** Status bar text for the project when no migration file is active. */
export const presentProjectResult = (
  result: SavedRunResult,
): StatusPresentation => {
  const outcome =
    result.outcome === "passed"
      ? { icon: "$(pass)", label: "passed" }
      : result.outcome === "failed"
        ? { icon: "$(error)", label: "failed" }
        : { icon: "$(circle-slash)", label: "cancelled" };
  return {
    text: `${outcome.icon} Rehearsal: last ${result.command} ${outcome.label}`,
    tooltip: `Last Rehearsal ${result.command} ${outcome.label}.\n${summary(result)}\n${OPEN_HINT}`,
    accessibilityLabel: `Rehearsal: last ${result.command} ${outcome.label}. ${OPEN_HINT}`,
  };
};
