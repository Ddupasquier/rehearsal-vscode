import {
  isNavigableMigrationIdentity,
  migrationSourceReviewId,
} from "../source/migration_source_review.js";
import { describeMigrationCutoff } from "../native/native_migration_contract.js";
import { createHash } from "node:crypto";
import type { ProjectSnapshot } from "../../workspace/inspection/project_snapshot.js";
import type { WorkspacePreferences } from "../../workspace/state/workspace_preferences.js";
import { MIGRATION_REVIEW_PERSISTENCE_LIMIT } from "../../workspace/state/workspace_view_state.js";
import { migrationInsightsMarkup } from "../insights/migration_insights_view.js";
import { sinceLastRun, SINCE_LAST_RUN_NOTES } from "./last_run.js";
import {
  failedCandidateNote,
  failedCandidateState,
} from "../failures/failed_migration.js";
import {
  copyableValueMarkup,
  termMarkup,
} from "../../workspace/state/glossary.js";
import type { MigrationReviewEntry } from "./migration_review.js";

const statusLabels = {
  all: "All statuses",
  candidate: "Waiting",
  represented_by_baseline: "Already in baseline",
  applied_to_current_runtime: "Applied to current sandbox",
} satisfies Record<WorkspacePreferences["migrationStatus"], string>;

const sortLabels = {
  waiting: "Waiting first",
  order: "Migration order",
  name: "Name",
  date: "Version date",
  target: "Target",
} satisfies Record<WorkspacePreferences["migrationSort"], string>;

const escape = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

/**
 * Why a migration runs, or doesn't, in the dashboard's own words. Core's sentence
 * for the same thing names its internals, so the row doesn't repeat it.
 */
const migrationReason = (entry: MigrationReviewEntry): string =>
  entry.required
    ? "Every pending migration runs, in order. Skipping or moving one would change what you approve."
    : entry.status === "applied_to_current_runtime"
      ? "The sandbox already has this migration, so it isn't waiting."
      : "Your baseline already includes this migration, so it isn't waiting.";

/** Stable presentation identity only; never runtime or approval authority. */
export const migrationReviewCheckboxId = (entryId: string): string =>
  `migration-review-${createHash("sha256").update(entryId).digest("hex").slice(0, 24)}`;

export const migrationReviewMarkup = (
  snapshot: ProjectSnapshot,
  preferences: WorkspacePreferences,
): string | null => {
  if (!snapshot.migrationReview) return null;
  const plan = snapshot.migrationReview;
  const insights = migrationInsightsMarkup(snapshot);
  const entries = plan.targets.flatMap((target) => target.entries);
  const freshSinceLastRun = snapshot.lastRunMigrations
    ? entries.filter(
        (entry) =>
          entry.status === "candidate" &&
          sinceLastRun(snapshot.lastRunMigrations, entry) !== "replay",
      ).length
    : undefined;
  const allKnex =
    entries.length > 0 &&
    entries.every((entry) => entry.nativeIdentity?.kind === "knex");
  const hasKnex = entries.some(
    (entry) => entry.nativeIdentity?.kind === "knex",
  );
  const hasTypeorm = entries.some(
    (entry) => entry.nativeIdentity?.kind === "typeorm",
  );
  const displayedSortLabels = allKnex
    ? { ...sortLabels, date: "Time unavailable for Knex" }
    : entries.some(
          (entry) =>
            entry.nativeIdentity?.kind === "drizzle" ||
            entry.nativeIdentity?.kind === "typeorm",
        )
      ? { ...sortLabels, date: "Migration time" }
      : sortLabels;
  const sourceNotice =
    snapshot.offlineInspection?.state === "available"
      ? '<p class="control-note">Offline review does not enable source navigation or runtime actions. Review local SQL manually; exact source controls require a fully ready project.</p>'
      : "";
  const persistenceNotice =
    entries.length > MIGRATION_REVIEW_PERSISTENCE_LIMIT
      ? `<p class="control-note">Only the first ${MIGRATION_REVIEW_PERSISTENCE_LIMIT.toLocaleString("en-US")} checkmarks are remembered after a refresh. Checkmarks are your own notes; they are not approval and never change what runs.</p>`
      : "";
  return `<div class="migration-workbench">${entries.some((entry) => entry.nativeIdentity?.kind === "prisma8") ? '<p class="control-note">Prisma 8 migrations use verified graph hashes and graph order. They have no timestamp prefix; date filters exclude these rows. SQL Insights and direct SQL navigation are unavailable for compiled operations.</p>' : ""}<div class="workbench-toolbar" aria-label="Migration filters"><label><span>Find migrations</span><input id="migration-search" type="search" value="${escape(preferences.migrationQuery)}" maxlength="120" placeholder="Name, version, or target" /></label><label><span>Target</span><select id="migration-target"><option value="all">All targets</option>${plan.targets.map((target) => `<option value="${escape(target.name)}"${target.name === preferences.selectedTarget ? " selected" : ""}>${escape(target.name)}</option>`).join("")}</select></label><label><span>Status</span><select id="migration-status">${Object.entries(
    statusLabels,
  )
    .map(
      ([status, label]) =>
        `<option value="${status}"${status === preferences.migrationStatus ? " selected" : ""}>${label}</option>`,
    )
    .join(
      "",
    )}</select></label><label><span>Sort</span><select id="migration-sort">${Object.entries(
    displayedSortLabels,
  )
    .map(
      ([sort, label]) =>
        `<option value="${sort}"${sort === (allKnex && preferences.migrationSort === "date" ? "order" : preferences.migrationSort) ? " selected" : ""}${allKnex && sort === "date" ? " disabled" : ""}>${label}</option>`,
    )
    .join(
      "",
    )}</select></label><label><span>From date</span><input id="migration-from" type="date" value="${allKnex ? "" : preferences.migrationFrom}"${allKnex ? " disabled" : ""} /></label><label><span>Through date</span><input id="migration-to" type="date" value="${allKnex ? "" : preferences.migrationTo}"${allKnex ? " disabled" : ""} /></label><label><span>Warning</span><select id="migration-warning"><option value="all">All entries</option><option value="warnings"${preferences.migrationWarning === "warnings" ? " selected" : ""}>${hasKnex || hasTypeorm ? "Needs review" : "Needs SQL review"}</option></select></label></div>
    <div class="migration-summary" role="status"><strong id="migration-visible-count">${entries.length}</strong> visible · <b>${plan.candidateCount} pending</b>${freshSinceLastRun === undefined ? "" : ` · <b>${freshSinceLastRun} new or changed since the last run</b>`} · <span id="migration-reviewed-count">0 reviewed</span></div>${persistenceNotice}${sourceNotice}${hasKnex ? '<p class="control-note" role="status">Knex historical applied-file checksums are unavailable. Current reviewed bytes do not prove past applied bytes. JavaScript requires Core’s isolated worker and current doctor readiness; the editor never executes it on the host. Knex names provide no migration timestamp.</p>' : ""}${hasTypeorm ? '<p class="control-note" role="status">TypeORM doesn’t record checksums of the files it applied, so today’s built files can’t prove which code ran before. Only Core’s isolated worker runs this compiled JavaScript, after the readiness checks pass; the editor never runs it. Each migration’s time comes from the timestamp at the start of its file name.</p>' : ""}${insights.summary}<p class="approval-code">${termMarkup("approvalCode")} ${copyableValueMarkup(plan.candidateSha256, "approval code")}</p>
    <ul class="migration-list" id="migration-list">${entries
      .map((entry, index) => {
        const failure =
          entry.status === "candidate"
            ? failedCandidateState(snapshot.lastFailedMigration, entry)
            : null;
        const since =
          entry.status === "candidate" && !failure
            ? sinceLastRun(snapshot.lastRunMigrations, entry)
            : undefined;
        return `<li data-migration-row data-name="${escape(entry.filename.toLowerCase())}" data-sort-name="${escape(entry.name.toLowerCase())}" data-target="${escape(entry.target)}" data-status="${entry.status}" data-version="${escape(entry.version ?? "")}" ${entry.nativeIdentity?.kind === "knex" || entry.nativeIdentity?.kind === "typeorm" ? `data-native-kind="${entry.nativeIdentity.kind}" data-native-name="${escape(entry.nativeIdentity.name)}"` : entry.nativeIdentity?.kind === "drizzle" ? `data-native-when="${entry.nativeIdentity.when}" data-native-idx="${entry.nativeIdentity.idx}" data-native-tag="${escape(entry.nativeIdentity.tag)}"` : entry.nativeIdentity?.kind === "prisma8" ? `data-native-hash="${entry.nativeIdentity.migrationHash}" data-native-to="${entry.nativeIdentity.to}"` : ""} data-order="${index}" data-warning="${entry.warnings.length ? "warnings" : "none"}"><label class="migration-check"><input id="${migrationReviewCheckboxId(entry.id)}" type="checkbox" data-migration-review="${escape(entry.id)}" aria-label="Reviewed ${escape(entry.filename)}" /><span aria-hidden="true">↗</span><span><code>${escape(entry.filename)}</code><small>${escape(entry.target)} · ${escape(describeMigrationCutoff(entry.nativeIdentity ?? entry.timestamp))} · ${termMarkup("fingerprint", entry.sha256.slice(0, 12))}</small>${failure ? `<small>${escape(failedCandidateNote(snapshot.lastFailedMigration!, failure))}</small>` : since ? `<small>${SINCE_LAST_RUN_NOTES[since]}</small>` : ""}</span><strong class="field-state ${failure === "failed" ? "field-state--failed" : "field-state--suggested"}">${failure === "failed" ? "Failed in last run" : statusLabels[entry.status]}</strong></label><details class="technical-details"><summary>${entry.required ? "Why it can't be skipped" : "Why it isn't waiting"}</summary><p>${escape(migrationReason(entry))}</p><p>Runs after: ${escape(entry.dependsOn.join(", ") || "nothing; it is the first migration for this target")}</p>${entry.nativeIdentity?.kind === "knex" ? "<p>Historical file checksums are unavailable. JavaScript execution requires Core’s isolated worker; current reviewed code is not historical applied-byte evidence.</p>" : entry.nativeIdentity?.kind === "typeorm" ? "<p>TypeORM doesn’t record checksums of applied files, so this file can’t prove what ran before. Only Core’s isolated worker runs this compiled JavaScript.</p>" : entry.warnings.length ? "<p>Rehearsal doesn't judge whether SQL is safe from a migration's name or order. Read the SQL, or the compiled operations, and test what it does in the sandbox.</p>" : ""}</details>${isNavigableMigrationIdentity(entry.nativeIdentity) && snapshot.availability === "ready" ? `<p><button type="button" class="button button--secondary" data-open-reviewed-migration="${migrationSourceReviewId(plan, entry)}" aria-label="Open exact reviewed ${escape(entry.filename)}">Open exact migration input</button></p>` : ""}${insights.entries.get(entry.id) ?? ""}</li>`;
      })
      .join(
        "",
      )}</ul><div id="migration-filter-empty" class="empty-state" hidden><strong>No migrations match these filters.</strong><button id="clear-migration-filters" type="button" class="button button--secondary">Clear migration filters</button></div><p class="control-note">Checkboxes are your own review notes. Every pending migration still runs, in order; filters and sorting never change what runs or its approval code.</p></div>`;
};
