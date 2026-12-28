import { renderWorkspaceController } from "./workspace_controller.js";
import { countLabel, countUnit } from "../state/count_label.js";
import {
  COPY_STATUS_MARKUP,
  copyableValueMarkup,
  copyButtonMarkup,
  glossaryNoteMarkup,
  shortValue,
  termMarkup,
  type GlossaryTerm,
} from "../state/glossary.js";
import {
  verifiedRuntimeState,
  statusFor,
  journeyFor,
  sandboxSessionPresentation,
  inspectionFailureCause,
  configurationMissing,
  type StatusTone,
} from "../state/workspace_guidance.js";
export { sandboxSessionPresentation } from "../state/workspace_guidance.js";
import { resolve } from "node:path";
import {
  engineLifecycleMarkup,
  type EngineShutdownUiState,
} from "../../runtime/engines/engine_lifecycle_view.js";
import type { ProjectSnapshot } from "../inspection/project_snapshot.js";
import {
  extensionReleasePresentation,
  type ExtensionReleaseEvidence,
} from "../../updates/prompts/extension_release_view.js";
import {
  workspaceActionPlan,
  type WorkspaceActionId,
} from "../actions/action_catalog.js";
import type {
  DecisionDiscoveryItem,
  DetectedDiscoveryItem,
  DiscoveryValue,
  ProjectDiscoveryData,
  SuggestedDiscoveryItem,
} from "../../contracts.js";
import type { WorkspacePreferences } from "../state/workspace_preferences.js";
import {
  DEFAULT_WORKSPACE_PREFERENCES,
  isLoopbackUrl,
} from "../state/workspace_preferences.js";
import type { WorkspaceActivityRecord } from "../state/workspace_activity.js";
import type { WorkspaceTerminalNotice } from "../actions/terminal_compatibility.js";
import {
  resourceManagerMarkup,
  resourcePaginationMarkup,
} from "../../runtime/resources/resource_manager_view.js";
import {
  renderBaselineScopeReview,
  renderAuthenticationReview,
} from "../../review/panels/review_view.js";
import {
  comparisonSubjects,
  compareEnvironmentEvidence,
} from "../../runtime/reports/environment_comparison.js";
import {
  migrationReviewCheckboxId,
  migrationReviewMarkup,
} from "../../migrations/review/migration_view.js";
import {
  openSandboxSessionState,
  renderOperationProgress,
} from "../../runtime/operations/operation_progress.js";
import { workspaceFormDraftIdentity } from "../state/workspace_form_drafts.js";
import {
  failedCandidateNote,
  failedCandidateState,
  failurePlace,
  failurePoint,
  pendingFailedMigration,
} from "../../migrations/failures/failed_migration.js";
import { renderBaselineShapeEvidence } from "../../runtime/reports/shape_view.js";
import {
  appliedToSandboxCount,
  sinceLastRun,
  SINCE_LAST_RUN_NOTES,
} from "../../migrations/review/last_run.js";
import {
  heldCheckedLabel,
  heldDuringOperation,
  operationHoldSentence,
} from "../inspection/held_inspection.js";
import {
  knownWorkspaceTargets,
  resolveWorkspaceViewScope,
  migrationReviewIdentity,
  workspaceExecutionState,
  workspaceScopeSummary,
} from "../state/workspace_view_state.js";
import {
  coreConfigurationControls,
  namedProfileControls,
} from "../../configuration/forms/configuration_view.js";

export interface WorkspaceViewAssets {
  readonly engineShutdownState?: EngineShutdownUiState;
  readonly extensionVersion?: string;
  readonly extensionRelease?: ExtensionReleaseEvidence | undefined;
  readonly formDraftRevision?: number;
  readonly resourceSource: string;
  readonly stylesheetUri: string;
  readonly logoUri: string;
  readonly actionUris: Readonly<Record<WorkspaceActionId, string>>;
  readonly scriptNonce: string;
}

export const WORKSPACE_PAGES = [
  "overview",
  "setup",
  "migrations",
  "runtime",
  "data-auth",
  "configuration",
  "activity",
] as const;

export type WorkspacePage = (typeof WORKSPACE_PAGES)[number];

const WORKSPACE_PAGE_DETAILS: Readonly<
  Record<WorkspacePage, { readonly label: string; readonly glyph: string }>
> = {
  overview: { label: "Overview", glyph: "⌂" },
  setup: { label: "Project setup", glyph: "✦" },
  migrations: { label: "Migrations", glyph: "↗" },
  runtime: { label: "Environments", glyph: "◫" },
  "data-auth": { label: "Data & auth", glyph: "◎" },
  configuration: { label: "Configuration", glyph: "⌘" },
  activity: { label: "Activity & reports", glyph: "≋" },
};

/** The explained words each page uses, in the order its note lists them. */
const PAGE_TERMS: Readonly<Record<WorkspacePage, readonly GlossaryTerm[]>> = {
  overview: [
    "baseline",
    "sandbox",
    "pendingMigrations",
    "proof",
    "target",
    "displayProfile",
    "core",
  ],
  setup: ["core", "baseline", "target", "privacyRules", "productionShaped"],
  migrations: [
    "pendingMigrations",
    "approvalCode",
    "fingerprint",
    "baseline",
    "sandbox",
    "target",
    "displayProfile",
  ],
  runtime: [
    "environment",
    "target",
    "sandbox",
    "verifiedRecord",
    "baseline",
    "approvalCode",
    "fingerprint",
    "displayProfile",
  ],
  "data-auth": ["baseline", "privacyRules", "fingerprint", "target"],
  configuration: ["proof", "baseline", "sandbox", "core"],
  activity: [
    "stage",
    "proof",
    "pendingMigrations",
    "approvalCode",
    "fingerprint",
    "baseline",
    "sandbox",
    "core",
  ],
};

const escapeHtml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const formatCount = (value: number | undefined): string =>
  value === undefined ? "—" : value.toLocaleString("en-US");

const metric = (
  label: string,
  value: string,
  note: string,
  tone: StatusTone = "muted",
  identifier = false,
  sessionLabel = false,
  copyValue?: string,
): string => `
  <article class="metric metric--${tone}${identifier ? " metric--identifier" : ""}">
    <div class="metric__top"><span>${escapeHtml(label)}</span><i aria-hidden="true"></i></div>
    <strong${sessionLabel ? " data-sandbox-session-label" : ""}>${escapeHtml(value)}</strong>
    <small>${escapeHtml(note)}</small>
    ${copyValue ? copyButtonMarkup(copyValue, label.toLowerCase()) : ""}
  </article>`;

const navigationItem = (
  target: WorkspacePage,
  label: string,
  glyph: string,
  activePage: WorkspacePage,
  badge?: string,
): string => `
  <button type="button" class="nav-item nav-item--${target}${activePage === target ? " nav-item--active" : ""}" data-rehearsal-page="${target}"${activePage === target ? ' aria-current="page"' : ""}>
    <span class="nav-item__glyph" aria-hidden="true">${escapeHtml(glyph)}</span>
    <span class="nav-item__label">${escapeHtml(label)}</span>
    ${badge ? `<small>${escapeHtml(badge)}</small>` : ""}
  </button>`;

const actionButton = (
  assets: WorkspaceViewAssets,
  action: WorkspaceActionId,
  label: string,
  tone: "primary" | "secondary" | "danger" = "secondary",
  title?: string,
): string =>
  `<a class="button button--${tone}" href="${escapeHtml(assets.actionUris[action])}"${title ? ` title="${escapeHtml(title)}"` : ""}>${escapeHtml(label)}</a>`;

const REFRESH_SCOPE =
  "Refresh re-reads the configuration, migration files, baseline, sandbox status and readiness. It changes nothing.";

/** When the shown evidence was read; saved migration files refresh it on their own. */
const inspectedAtMarkup = (snapshot: ProjectSnapshot): string => {
  const at = snapshot.inspectedAt ? new Date(snapshot.inspectedAt) : null;
  if (!at || Number.isNaN(at.getTime())) return "";
  const watched = snapshot.migrationDirectories?.length
    ? "Saved migration files refresh it automatically."
    : "Migration files are not watched; use Refresh after changing them.";
  return `<span class="topbar__badge" title="${escapeHtml(`Last inspection ${at.toISOString()}. ${watched} ${REFRESH_SCOPE}`)}">Checked ${escapeHtml(at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }))}</span>`;
};

const actionGroup = (...buttons: readonly string[]): string =>
  `<div class="action-group">${buttons.filter(Boolean).join("")}</div>`;

/** Terminal facts shown in place of passing toasts: refusals and missing shell integration. */
const terminalNoticeMarkup = (
  notice: WorkspaceTerminalNotice | undefined,
  assets: WorkspaceViewAssets,
): string => {
  if (!notice?.refusal && !notice?.compatibility) return "";
  const refusal = notice.refusal
    ? `<div class="source-banner source-banner--warning" role="status"><span class="source-banner__icon" aria-hidden="true">!</span><div><strong>${escapeHtml(notice.refusal.label)} was not started</strong><span>${escapeHtml(notice.refusal.guidance)}</span></div>${notice.refusal.closeAndRetry ? actionButton(assets, "closeTerminalRetry", "Close terminal and retry") : ""}</div>`
    : "";
  const compatibility = notice.compatibility
    ? `<div class="source-banner" role="note"><span class="source-banner__icon" aria-hidden="true">i</span><div><strong>Commands run without shell integration</strong><span>VS Code shell integration is unavailable in this project's terminal. ${escapeHtml(notice.compatibility.cause)} Rehearsal watches Core's activity record to see when each command finishes.</span></div>${actionButton(assets, "shellIntegrationGuide", "Set up shell integration")}</div>`
    : "";
  return `<div class="terminal-notices">${refusal}${compatibility}</div>`;
};

const availableActionButton = (
  snapshot: ProjectSnapshot,
  assets: WorkspaceViewAssets,
  action: WorkspaceActionId,
  label: string,
  tone: "primary" | "secondary" | "danger" = "secondary",
): string => {
  const plan = workspaceActionPlan(snapshot, action);
  if (!plan) return "";
  if (
    plan.kind === "terminal" &&
    !["installPackage", "updatePackage"].includes(action) &&
    ["untrusted", "loading", "package_outdated", "package_missing"].includes(
      snapshot.availability,
    )
  )
    return "";
  if (
    [
      "runRehearsal",
      "migrate",
      "openSandbox",
      "startRuntime",
      "verify",
      "reset",
      "stopRuntime",
      "discardRuntime",
      "identityConnect",
    ].includes(action) &&
    snapshot.readiness?.state !== "READY"
  )
    return "";
  if (
    action === "openSandbox" &&
    (!snapshot.configuration?.application.readinessUrl ||
      !snapshot.configuration.application.startCommand.trim())
  )
    return "";
  if (
    action === "identityConnect" &&
    snapshot.environment?.target !== "supabase"
  )
    return "";
  return actionButton(assets, action, label, tone);
};

const navigationButton = (page: WorkspacePage, label: string): string =>
  `<button type="button" class="button button--secondary" data-rehearsal-page="${page}">${escapeHtml(label)}</button>`;

const journeyMarkup = (snapshot: ProjectSnapshot): string => `
  <ol class="journey" aria-label="Rehearsal workflow">
    ${journeyFor(snapshot)
      .map(
        (step, index) => `
          <li class="journey__step journey__step--${step.state}">
            <span class="journey__marker">${step.state === "done" ? "✓" : String(index + 1)}</span>
            <span><strong>${escapeHtml(step.label)}</strong><small${step.label === "Run" && openSandboxSessionState(snapshot) !== null ? " data-sandbox-session-label" : ""}>${escapeHtml(step.value)}</small></span>
          </li>`,
      )
      .join("")}
  </ol>`;

const nextStepMarkup = (
  snapshot: ProjectSnapshot,
  assets: WorkspaceViewAssets,
  preferences: WorkspacePreferences,
): string => {
  if (snapshot.availability === "loading") {
    return `
      <p>Rehearsal is checking the installed package, project setup, baseline, migrations, runtime, and local resource ownership.</p>
      <div class="loading-steps" role="status" aria-live="polite">
        <span class="loading-spinner" aria-hidden="true"></span>
        <span><strong>Inspection in progress</strong><small>This is read-only and will never start Docker.</small></span>
      </div>`;
  }
  if (snapshot.availability === "package_missing") {
    return `
      <p>Add Rehearsal using this project's detected package manager. The exact command is shown for approval before it runs.</p>
      ${actionGroup(actionButton(assets, "installPackage", "Install Rehearsal", "primary"), actionButton(assets, "documentation", "Read the guide"))}`;
  }
  if (snapshot.availability === "package_outdated") {
    return `
      <p>This project has ${escapeHtml(snapshot.version ?? "an older Rehearsal release")}. Update to ${escapeHtml(snapshot.compatibility?.minimumVersion ?? "the current supported release")} or newer to unlock the workspace.</p>
      ${actionGroup(actionButton(assets, "updatePackage", "Update Rehearsal", "primary"), actionButton(assets, "showOutput", "Open diagnostics"))}`;
  }
  if (snapshot.availability === "untrusted") {
    return `<p>Review the folder, then enable VS Code Workspace Trust to continue.</p>${actionGroup(actionButton(assets, "manageTrust", "Review Workspace Trust", "primary"))}`;
  }
  if (
    snapshot.availability === "ready" &&
    snapshot.resources?.environments.some(
      (environment) => environment.protected,
    )
  )
    return `<p>A configured environment is protected. Review its policy before a rehearsal, reset, or discard. Starting and stopping still preserve its data.</p>${actionGroup(navigationButton("runtime", "Review protected environments"))}`;
  if (configurationMissing(snapshot)) {
    // First run, not a failure: the same guidance whether Doctor reported the
    // missing file or a later command refused over it.
    return `<p>Rehearsal has no configuration file in this project yet. Guided setup shows the files it would create and asks before writing any of them.</p>${actionGroup(
      availableActionButton(
        snapshot,
        assets,
        "guidedSetup",
        "Open guided setup",
        "primary",
      ),
      navigationButton("setup", "Review project setup"),
      ...(snapshot.error
        ? [
            actionButton(assets, "refresh", "Try again"),
            actionButton(assets, "doctor", "Run Doctor"),
            actionButton(assets, "showOutput", "Open diagnostics"),
          ]
        : []),
    )}`;
  }
  if (snapshot.error) {
    if (snapshot.error.code === "package_link_external")
      return `<p>The workspace Rehearsal package resolves outside its repository. Install a project-local package copy or a reviewed packed candidate, then refresh.</p><ul class="recovery-list"><li>For a local source folder with npm, use <code>--install-links</code> to copy the package instead of creating an external symlink.</li><li>The repository safety boundary remains in place. No database change or editor reset is required.</li></ul>${actionGroup(actionButton(assets, "refresh", "Refresh after installing", "primary"), actionButton(assets, "showOutput", "Open diagnostics"))}`;
    if (snapshot.error.code === "platform_unsupported") {
      return `
        <p>${escapeHtml(snapshot.error.message)}</p>
        <ol class="recovery-list">${snapshot.error.suggestions.map((suggestion) => `<li>${escapeHtml(suggestion)}</li>`).join("")}</ol>
        <p>No inspection process was started. This does not change your files or database.</p>
        ${actionGroup(actionButton(assets, "documentation", "Windows setup guide", "primary"), actionButton(assets, "showOutput", "Open diagnostics"))}`;
    }
    const errorCopy =
      snapshot.error.code === "timeout"
        ? "A read-only project check took longer than the configured limit. Retry it, or increase Rehearsal: Inspection Timeout Seconds for this workspace."
        : "Rehearsal could not safely complete this project check. Retry the inspection or open the bounded diagnostic log.";
    return `
      <p>${escapeHtml(errorCopy)}</p>
      <p class="diagnostic-detail">${escapeHtml(inspectionFailureCause(snapshot.error))}</p>
      ${snapshot.error.suggestions.length ? `<ul class="recovery-list">${snapshot.error.suggestions.map((suggestion) => `<li>${escapeHtml(suggestion)}</li>`).join("")}</ul>` : ""}
      ${actionGroup(actionButton(assets, "refresh", "Try again", "primary"), ...(snapshot.error.code === "timeout" ? [actionButton(assets, "inspectionSettings", "Adjust timeout")] : []), ...(snapshot.version ? [actionButton(assets, "doctor", "Run Doctor"), actionButton(assets, "supportReport", "Support report")] : []), actionButton(assets, "showOutput", "Open diagnostics"))}`;
  }
  if (snapshot.availability === "operation_active") {
    const session = sandboxSessionPresentation(
      openSandboxSessionState(snapshot),
    );
    const applicationUrl = isLoopbackUrl(preferences.applicationUrl)
      ? preferences.applicationUrl
      : "";
    return `<p${session ? " data-sandbox-session-guidance" : ""}>${escapeHtml(session?.guidance ?? "A project operation is running. View its progress or the owning terminal. Wait for it to finish before a fresh project check.")}</p>
      <p class="control-note">Project inspection is on hold while this operation owns the project lock. This does not pause your application.</p>
      ${session ? `<div class="endpoint-editor"><label><span>Application address</span><input id="active-application-url" type="url" value="${escapeHtml(applicationUrl)}" placeholder="Paste the local address from your terminal" aria-describedby="active-application-help" /></label><button id="open-active-application" class="button button--primary" type="button">Open application</button><small id="active-application-help">Use the HTTP(S) loopback address printed in the owning terminal. Opening a browser does not start the app or verify readiness.</small></div>` : ""}
      ${actionGroup(navigationButton("activity", "View operation progress"), actionButton(assets, "showOutput", "Open diagnostics"))}`;
  }
  if (snapshot.availability === "operation_attention") {
    return `<p>Review the interrupted operation before trying another change.</p>${actionGroup(actionButton(assets, "doctor", "Run Doctor", "primary"), actionButton(assets, "supportReport", "Support report"))}`;
  }
  if (
    snapshot.availability === "not_ready" ||
    snapshot.readiness?.state === "NOT READY"
  ) {
    const failed = snapshot.readiness?.checks.find(
      ({ status }) => status === "fail",
    );
    if (snapshot.offlineInspection?.state === "available")
      return `<p>Your baseline and migration metadata are available for read-only review. This is not a completed rehearsal or a running database.</p><p>${escapeHtml(failed?.remediation ?? failed?.detail ?? "Runtime readiness is still not proven.")}</p>${actionGroup(navigationButton("migrations", "Review migrations"), navigationButton("configuration", "Review configuration"), navigationButton("setup", "Review remaining setup"))}`;
    return `<p>${escapeHtml(failed?.remediation ?? failed?.detail ?? "Complete the remaining setup item.")}</p>${actionGroup(navigationButton("setup", "Review project setup"), availableActionButton(snapshot, assets, "guidedSetup", "Open guided setup", "primary"))}`;
  }
  if (
    snapshot.availability !== "ready" ||
    snapshot.readiness?.state !== "READY" ||
    !snapshot.candidates
  )
    return `<p>Project readiness is not yet proven. Refresh the read-only check or review setup before starting a sandbox.</p>${actionGroup(actionButton(assets, "refresh", "Check project", "primary"), navigationButton("setup", "Review project setup"))}`;
  if ((snapshot.candidates?.count ?? 0) > 0) {
    const failed = pendingFailedMigration(snapshot);
    if (failed?.state === "failed") {
      // The heading names the file; this card styles code as a command block.
      const point = failurePoint(failed.migration);
      const place = failurePlace(failed.migration);
      return `<p>It failed${point ? ` at ${escapeHtml(point)}` : ""}${place ? ` (${escapeHtml(place)})` : ""} in the last rehearsal. Edit and save that file, then run the rehearsal again. Activity &amp; reports has the database's explanation.</p>${actionGroup(navigationButton("activity", "View the failure"), navigationButton("migrations", "Review migrations"), availableActionButton(snapshot, assets, "runRehearsal", "Run rehearsal"))}`;
    }
    if (failed?.state === "changed")
      return `<p>${escapeHtml(failed.migration.filename)} changed since it failed in the last rehearsal. Review the pending migrations, then run the rehearsal again.</p>${actionGroup(navigationButton("migrations", "Review migrations"), availableActionButton(snapshot, assets, "runRehearsal", "Run rehearsal", "primary"))}`;
    return `<p>Review the pending migrations before you run them locally. A display profile changes only what you see; a rehearsal still runs every pending migration.</p>${actionGroup(navigationButton("migrations", "Review migrations"), availableActionButton(snapshot, assets, "runRehearsal", "Run rehearsal", "primary"))}`;
  }
  if (snapshot.candidates && verifiedRuntimeState(snapshot) !== "available") {
    const legacy = verifiedRuntimeState(snapshot) === "unknown";
    return `<p>${escapeHtml(
      legacy
        ? "This Rehearsal version cannot prove that a prepared sandbox exists. Create a fresh sandbox, or update the package for precise runtime detection."
        : "Create the disposable sandbox from your verified baseline before opening it for hands-on testing.",
    )}</p>${actionGroup(availableActionButton(snapshot, assets, "runRehearsal", "Create sandbox", "primary"), navigationButton("runtime", "Review runtime"))}`;
  }
  // Nothing waits because the sandbox already has every migration after the
  // baseline: offer the same rerun the Migrations page does.
  const applied =
    snapshot.candidates?.count === 0
      ? appliedToSandboxCount(
          snapshot.migrationReview ?? snapshot.sandboxHistory,
        )
      : 0;
  const rehearseAgain = applied
    ? availableActionButton(
        snapshot,
        assets,
        "runRehearsal",
        `Reset and rehearse all ${applied}`,
      )
    : "";
  const rehearseAgainNote = rehearseAgain
    ? ` Reset and rehearse applies ${applied === 1 ? "the migration" : `all ${formatCount(applied)} migrations`} again from the baseline.`
    : "";
  const open = availableActionButton(
    snapshot,
    assets,
    "openSandbox",
    "Open sandbox",
    "primary",
  );
  if (!open) {
    const execution = workspaceExecutionState(snapshot);
    return `<p>${
      execution.applicationMode === "database_only"
        ? "Your sandbox is configured for database-only testing. Verify the sandbox or review its migrations; no browser application is required."
        : "Your sandbox is prepared. Verify the sandbox; opening your app is optional and needs its own reviewed start command and readiness address."
    }${rehearseAgainNote}</p>${actionGroup(availableActionButton(snapshot, assets, "verify", "Verify sandbox", "primary"), rehearseAgain, navigationButton("migrations", "Review migrations"), ...(execution.applicationMode === "incomplete" ? [navigationButton("configuration", "Review application launch")] : []))}`;
  }
  return `<p>Your project is ready. Open the sandbox for hands-on testing or review the detected project profile.${rehearseAgainNote}</p>${actionGroup(open, rehearseAgain, navigationButton("setup", "Project profile"))}`;
};

const discoveryValue = (value: DiscoveryValue): string =>
  Array.isArray(value)
    ? value.map((entry) => escapeHtml(String(entry))).join(" · ")
    : escapeHtml(String(value));

const evidenceMarkup = (
  evidence: readonly { readonly source: string; readonly detail: string }[],
): string =>
  evidence.length === 0
    ? '<p class="evidence-empty">No further details were available.</p>'
    : `<ul class="evidence-list">${evidence
        .map(
          ({ source, detail }) =>
            `<li><code>${escapeHtml(source)}</code><span>${escapeHtml(detail)}</span></li>`,
        )
        .join("")}</ul>`;

const detectedRow = (item: DetectedDiscoveryItem): string => `
  <details class="profile-row profile-row--detected">
    <summary>
      <span class="profile-row__signal" aria-hidden="true"></span>
      <span class="profile-row__copy"><strong>${escapeHtml(item.label)}</strong><span>${discoveryValue(item.value)}</span></span>
      <span class="pill">Detected</span>
    </summary>
    <div class="profile-row__details">
      <h4>Why Rehearsal believes this</h4>
      ${evidenceMarkup(item.evidence)}
    </div>
  </details>`;

const suggestedRow = (item: SuggestedDiscoveryItem): string => `
  <details class="profile-row profile-row--suggested">
    <summary>
      <span class="profile-row__signal" aria-hidden="true"></span>
      <span class="profile-row__copy"><strong>${escapeHtml(item.label)}</strong><span>${discoveryValue(item.value)}</span></span>
      <span class="pill">${escapeHtml(item.confidence)} confidence</span>
    </summary>
    <div class="profile-row__details">
      <p>${escapeHtml(item.review)}</p>
      <h4>What this is based on</h4>
      ${evidenceMarkup(item.evidence)}
    </div>
  </details>`;

const decisionRow = (item: DecisionDiscoveryItem): string => `
  <details class="profile-row profile-row--decision">
    <summary>
      <span class="profile-row__signal" aria-hidden="true"></span>
      <span class="profile-row__copy"><strong>${escapeHtml(item.label)}</strong><span>${escapeHtml(item.question)}</span></span>
      <span class="pill">Your decision</span>
    </summary>
    <div class="profile-row__details">
      <p>${escapeHtml(item.reason)}</p>
      ${evidenceMarkup(item.evidence)}
    </div>
  </details>`;

const profileGroup = (
  title: string,
  description: string,
  tone: string,
  rows: readonly string[],
): string => `
  <section class="profile-group profile-group--${tone}">
    <header>
      <div><h3>${escapeHtml(title)}</h3><p>${escapeHtml(description)}</p></div>
      <span class="count-badge">${rows.length}</span>
    </header>
    <div class="profile-list">
      ${rows.length > 0 ? rows.join("") : '<p class="empty-state">Nothing here yet.</p>'}
    </div>
  </section>`;

const projectProfileMarkup = (snapshot: ProjectSnapshot): string => {
  if (!snapshot.discovery) {
    return '<div class="empty-state empty-state--panel">Project discovery becomes available after Rehearsal can safely inspect this workspace.</div>';
  }
  const { profile, source } = snapshot.discovery;
  return `
    <div class="source-banner">
      <span class="source-banner__icon" aria-hidden="true">✦</span>
      <div><strong>${source === "core" ? "Complete project profile" : "Early project profile"}</strong><span>${source === "core" ? "Core put this together from this project's own files." : "A first look the extension made from this project's files. A Core release with project discovery gives the complete profile."}</span></div>
      <span class="pill">Read only</span>
    </div>
    <div class="profile-layout">
      ${profileGroup(
        "Detected",
        "Facts Rehearsal can prove.",
        "detected",
        profile.detected.map(detectedRow),
      )}
      ${profileGroup(
        "Suggested",
        "Likely settings for you to review.",
        "suggested",
        profile.suggested.map(suggestedRow),
      )}
      <div class="profile-layout__wide">
        ${profileGroup(
          "Your decisions",
          "Privacy and safety choices only you can make.",
          "decision",
          profile.decisions.map(decisionRow),
        )}
      </div>
    </div>`;
};

const readinessMarkup = (snapshot: ProjectSnapshot): string => {
  const checks = snapshot.readiness?.checks;
  if (!checks || checks.length === 0) {
    return '<div class="empty-state empty-state--panel">Readiness checks appear after Rehearsal can inspect the installed project.</div>';
  }
  return `<section class="readiness-panel" aria-labelledby="readiness-heading">
    <header><div><small>Safety checklist</small><h2 id="readiness-heading">${snapshot.readiness?.state === "READY" ? "Everything required is ready" : "Finish these setup items"}</h2></div><span class="state-chip">${snapshot.readiness?.passed}/${checks.length} passed</span></header>
    <div class="readiness-list">
      ${checks
        .map(
          (
            check,
          ) => `<article class="readiness-row readiness-row--${escapeHtml(check.status)}">
            <span class="readiness-row__icon" aria-hidden="true">${check.status === "pass" ? "✓" : check.status === "warn" ? "!" : "×"}</span>
            <div><strong>${escapeHtml(check.label)}</strong><p>${escapeHtml(check.detail)}</p>${check.remediation ? `<small><b>Next:</b> ${escapeHtml(check.remediation)}</small>` : ""}</div>
          </article>`,
        )
        .join("")}
    </div>
  </section>`;
};

const candidateMarkup = (
  snapshot: ProjectSnapshot,
  preferences: WorkspacePreferences,
): string => {
  const review = migrationReviewMarkup(snapshot, preferences);
  if (review !== null)
    return `${review}<p class="control-note">Date filters use the date at the start of each migration's version number, not when its file was created. Sorting changes only this list.</p>`;
  if (!snapshot.candidates) {
    return '<div class="empty-state">Pending migrations appear here once setup is complete.</div>';
  }
  if (snapshot.candidates.files.length === 0) {
    return '<div class="empty-state empty-state--success"><strong>You’re all caught up.</strong><span>No migrations are waiting to be rehearsed.</span></div>';
  }
  const migrations = snapshot.candidates.files.map((candidate) => {
    if (typeof candidate !== "string") return candidate;
    const match = /^(\d{14})_(.+)\.sql$/u.exec(candidate);
    return {
      version: match?.[1] ?? "",
      name: match?.[2] ?? candidate,
      filename: candidate,
      sha256: snapshot.candidates!.digest,
      target: "primary",
    };
  });
  const targets = ["all", ...knownWorkspaceTargets(snapshot)];
  return `<div class="migration-workbench">
    <div class="workbench-toolbar" aria-label="Migration filters">
      <label><span>Find migrations</span><input id="migration-search" type="search" value="${escapeHtml(preferences.migrationQuery)}" placeholder="Name, version, or target" /></label>
      <label><span>Target</span><select id="migration-target">${targets.map((target) => `<option value="${escapeHtml(target)}"${preferences.selectedTarget === target ? " selected" : ""}>${escapeHtml(target === "all" ? "All targets" : target)}</option>`).join("")}</select></label>
      <label><span>Status</span><select id="migration-status"><option value="all"${preferences.migrationStatus === "all" ? " selected" : ""}>All statuses</option><option value="candidate"${preferences.migrationStatus === "candidate" ? " selected" : ""}>Waiting</option></select></label>
      <label><span>Sort</span><select id="migration-sort"><option value="waiting"${preferences.migrationSort === "waiting" ? " selected" : ""}>Waiting first</option><option value="order"${preferences.migrationSort === "order" ? " selected" : ""}>Migration order</option><option value="name"${preferences.migrationSort === "name" ? " selected" : ""}>Name</option><option value="date"${preferences.migrationSort === "date" ? " selected" : ""}>Version date</option><option value="target"${preferences.migrationSort === "target" ? " selected" : ""}>Target</option></select></label>
    </div>
    <div class="migration-summary" role="status"><strong id="migration-visible-count">${snapshot.candidates.files.length}</strong> visible · <span id="migration-reviewed-count">0 reviewed</span> · <span>every pending migration still runs, in order</span></div>
    <ul class="migration-list" id="migration-list">${migrations
      .map((migration, index) => {
        // A plain filename carries no file digest, so it cannot be matched.
        const failure =
          typeof snapshot.candidates!.files[index] === "string"
            ? null
            : failedCandidateState(snapshot.lastFailedMigration, migration);
        const since =
          typeof snapshot.candidates!.files[index] === "string" || failure
            ? undefined
            : sinceLastRun(snapshot.lastRunMigrations, migration);
        return `<li data-migration-row data-name="${escapeHtml(migration.filename.toLowerCase())}" data-sort-name="${escapeHtml(migration.name.toLowerCase())}" data-target="${escapeHtml(migration.target)}" data-status="candidate" data-version="${escapeHtml(migration.version ?? "")}" data-order="${index}"><label class="migration-check"><input id="${migrationReviewCheckboxId(`${migration.target}:${migration.version || index}`)}" type="checkbox" data-migration-review="${escapeHtml(`${migration.target}:${migration.version || index}`)}" aria-label="Reviewed ${escapeHtml(migration.filename)}" /><span aria-hidden="true">↗</span><span><code>${escapeHtml(migration.filename)}</code><small>${escapeHtml(migration.target)} · ${escapeHtml(migration.version || "Version unavailable")} · ${escapeHtml(migration.sha256.slice(0, 12))}</small>${failure ? `<small>${escapeHtml(failedCandidateNote(snapshot.lastFailedMigration!, failure))}</small>` : since ? `<small>${SINCE_LAST_RUN_NOTES[since]}</small>` : ""}</span><strong class="field-state ${failure === "failed" ? "field-state--failed" : "field-state--suggested"}">${failure === "failed" ? "failed in last run" : "waiting"}</strong></label></li>`;
      })
      .join("")}</ul>
    <div id="migration-filter-empty" class="empty-state" hidden><strong>No migrations match these filters.</strong><button id="clear-migration-filters" type="button" class="button button--secondary">Clear migration filters</button></div>
    <p class="control-note">The checklist is for your own review and starts unchecked. Rehearsal still runs every pending migration, in order, under the approval code above. A version number doesn't prove when a file was created.</p>
  </div>`;
};

const targetMarkup = (snapshot: ProjectSnapshot): string => {
  const targets = snapshot.runtime?.targets;
  if (!targets || targets.length === 0) {
    const configured = snapshot.resources?.environments;
    if (configured?.length)
      return `<div class="runtime-list" data-summary-list="targets">${configured.map((entry) => `<article class="runtime-row" data-display-target="${escapeHtml(entry.target)}" data-summary-row="targets" data-summary-target="${escapeHtml(entry.target)}"><span class="runtime-row__icon" aria-hidden="true">DB</span><span class="runtime-row__copy"><strong>${escapeHtml(entry.target)}</strong><small>${escapeHtml(entry.provider)} · no verified record · ${entry.classification?.presence.state === "created" ? "created" : entry.classification?.presence.state === "not-created" ? "not created" : "creation unknown"}</small></span><span class="state-chip">${escapeHtml(entry.state)}</span></article>`).join("")}</div>${resourcePaginationMarkup("targets", "Database targets", "summary")}<p class="control-note">These are the databases your settings name. Rehearsal can't verify them while Doctor has findings to fix, so nothing here means a database is running or verified.</p>`;
    return '<div class="empty-state">No sandbox databases are available yet.</div>';
  }
  return `<div class="runtime-list" data-summary-list="targets">${targets
    .map(({ name, runtimeTarget, state, reason, verifiedRuntimeAvailable }) => {
      const classification = snapshot.resources?.environments.find(
        (entry) => entry.target === name,
      )?.classification;
      const presence =
        runtimeTarget === "sqlite"
          ? verifiedRuntimeAvailable === true
            ? "sandbox file verified"
            : verifiedRuntimeAvailable === false
              ? "sandbox not created"
              : "sandbox file not checked"
          : classification?.presence.state === "created"
            ? "created"
            : classification?.presence.state === "not-created"
              ? "not created"
              : "creation unknown";
      return `
        <article class="runtime-row" data-display-target="${escapeHtml(name)}" data-summary-row="targets" data-summary-target="${escapeHtml(name)}">
          <span class="runtime-row__icon" aria-hidden="true">DB</span>
          <span class="runtime-row__copy"><strong>${escapeHtml(name)}</strong><small>${escapeHtml(runtimeTarget)}${reason ? ` · ${escapeHtml(reason.replaceAll("_", " "))}` : ""} · ${termMarkup("verifiedRecord", verifiedRuntimeAvailable === true ? "verified record saved" : verifiedRuntimeAvailable === false ? "no verified record" : "verified record unknown")} · ${presence}</small></span>
          <span class="state-chip">${escapeHtml(runtimeTarget === "sqlite" && state === "running" ? "file enabled" : runtimeTarget === "sqlite" && state === "stopped" ? "paused" : state)}</span>
        </article>`;
    })
    .join(
      "",
    )}</div>${resourcePaginationMarkup("targets", "Database targets", "summary")}`;
};

const formatGiB = (bytes: number): string =>
  `${(bytes / 1024 ** 3).toFixed(1)} GiB`;

const resourceInventoryMarkup = (
  snapshot: ProjectSnapshot,
  preferences: WorkspacePreferences,
  held = false,
): string => {
  const inventory = snapshot.resources;
  if (!inventory) {
    if (snapshot.databaseCapabilities?.engine.family === "sqlite")
      return `<div class="empty-state">SQLite's sandbox is a file in this project, so there are no containers to list. Pausing keeps the file and doesn't close other apps' connections to it.</div>`;
    return `<div class="empty-state">Update Core to see this project's containers and Docker's capacity here.</div>`;
  }
  const disk = inventory.engine.disk;
  return `<div class="resource-inventory">
    <div class="metrics-grid">
      ${metric("Docker resource inspection", inventory.engine.state === "running" ? "Available" : "Unavailable", inventory.engine.context ?? "Current Docker context")}
      ${metric("Disk used", disk ? `${disk.usedPercent}%` : "Unavailable", disk ? `${formatGiB(disk.availableBytes)} free of ${formatGiB(disk.totalBytes)}` : "This engine does not expose a portable measurement", disk && disk.usedPercent >= 80 ? "warning" : "muted")}
      ${metric("This project's containers", formatCount(inventory.environments.reduce((total, entry) => total + entry.containerCount, 0)), `${formatCount(inventory.environments.reduce((total, entry) => total + entry.runningContainerCount, 0))} running`)}
      ${metric("Cleanup review", formatCount(inventory.stale.stoppedCount), inventory.stale.stoppedCount ? "Stopped environments need an exact preview" : "Nothing stale in this project", inventory.stale.stoppedCount ? "warning" : "success")}
    </div>
    <div class="runtime-list" data-summary-list="resource-targets">${inventory.environments
      .map(
        (
          entry,
        ) => `<article class="runtime-row" data-display-target="${escapeHtml(entry.target)}" data-summary-row="resource-targets" data-summary-target="${escapeHtml(entry.target)}">
          <span class="runtime-row__icon" aria-hidden="true">DB</span>
          <span class="runtime-row__copy"><strong>${escapeHtml(entry.target)}</strong><small>${escapeHtml(entry.provider)} · ${entry.runningContainerCount}/${entry.containerCount} ${countUnit(entry.containerCount, "container")} running · ${countLabel(entry.volumeCount, "volume")}${entry.diskUsageBytes === null ? "" : ` · ${formatGiB(entry.diskUsageBytes)} kept on disk`}${entry.cpuPercent === null ? "" : ` · ${entry.cpuPercent.toFixed(2)}% CPU`}${entry.memoryUsageBytes === null ? "" : ` · ${formatGiB(entry.memoryUsageBytes)} memory`} · stopping and starting keep data; a reset or run you approve can replace it · restart policy: ${escapeHtml(entry.restartPolicies.join(", ") || "none")}${entry.lastActivityAt ? ` · last activity seen ${escapeHtml(entry.lastActivityAt)}` : ""}</small></span>
          <span class="state-chip">${escapeHtml(entry.state)}</span>
        </article>`,
      )
      .join(
        "",
      )}</div>${resourcePaginationMarkup("resource-targets", "Target resource summaries", "summary")}
    ${inventory.engine.resources.length ? `<dl class="facts-list">${inventory.engine.resources.map((entry) => `<div><dt>${escapeHtml(entry.type)}</dt><dd>${escapeHtml(entry.size ?? "Unknown size")}${entry.reclaimable ? ` · ${escapeHtml(entry.reclaimable)} reclaimable` : ""}</dd></div>`).join("")}</dl>` : ""}
    <p class="control-note">Engine totals and shared images cover the whole Docker engine. Target and profile filters narrow only this project's rows; they don't mean this project owns an image or that a rehearsal covers less. Core read these values without changing anything. Cleanup still shows an exact preview and asks you to confirm.</p>
    ${held ? '<p class="control-note">Environment controls return when the operation finishes and the project is checked again.</p>' : resourceManagerMarkup(inventory, preferences)}
  </div>`;
};

const baselineVersionsMarkup = (
  snapshot: ProjectSnapshot,
  listId: "baselines" | "baseline-evidence" = "baselines",
): string => {
  const generations = snapshot.baseline?.generations ?? [];
  if (generations.length === 0) {
    return '<div class="empty-state">No baseline versions are available.</div>';
  }
  return `<div class="version-list" data-summary-list="${listId}">${generations
    .map(
      (
        generation,
      ) => `<article class="version-row${generation.active ? " version-row--active" : ""}" data-summary-row="${listId}">
        <span><strong>${escapeHtml(generation.active ? "Active baseline" : "Earlier baseline")}</strong><code>${escapeHtml(generation.generationId)}</code><small>${escapeHtml(generation.createdAt ?? "Creation time unavailable")}</small></span>
        <span><b>${countLabel(generation.rowCount, "row")}</b><small>${countLabel(generation.tableCount, "table")} · ${countLabel(generation.storageAssetCount, "asset")}</small></span>
      </article>`,
    )
    .join(
      "",
    )}</div>${resourcePaginationMarkup(listId, "Baseline versions", "summary")}`;
};

const discoveryFieldValue = (
  profile: ProjectDiscoveryData | undefined,
  path: string,
): string => {
  const value = profile?.configuration.fields.find(
    (field) => field.path === path,
  )?.value;
  return typeof value === "string" ? value : "";
};

const configurationControlsMarkup = (
  snapshot: ProjectSnapshot,
  preferences: WorkspacePreferences,
): string => {
  const profile = snapshot.discovery?.profile;
  const startCommand =
    snapshot.configuration?.application.startCommand ??
    discoveryFieldValue(profile, "application.startCommand");
  const proofCommand =
    snapshot.configuration?.application.proofCommand ??
    discoveryFieldValue(profile, "application.proofCommand");
  const activeOperation = snapshot.availability === "operation_active";
  const sqlite = snapshot.databaseCapabilities?.engine.family === "sqlite";
  const applicationUrl = activeOperation
    ? isLoopbackUrl(preferences.applicationUrl)
      ? preferences.applicationUrl
      : ""
    : preferences.applicationUrl ||
      snapshot.applicationUrl ||
      (sqlite ? "" : "http://localhost:5175");
  const addressOrigin = preferences.applicationUrl
    ? "Your custom browser address"
    : activeOperation
      ? "Enter the local address from the terminal that started the app"
      : snapshot.applicationUrl
        ? "Saved and checked browser address"
        : sqlite
          ? "Optional application browser address; SQLite needs no database port"
          : "Suggested example — choose your application's address";
  const commandOrigin = snapshot.configuration
    ? "Saved and checked"
    : "Suggested — review the project script before saving";
  return `<form id="configuration-controls" class="configuration-controls">
    <div class="form-grid">
      <label><span>Application URL${sqlite ? " (optional)" : ""}</span><input name="applicationUrl" type="url" value="${escapeHtml(applicationUrl)}"${sqlite ? "" : " required"} /><small>${escapeHtml(addressOrigin)} · local http or https addresses only. This doesn't change the readiness address or a sign-in provider's callback.</small></label>
      ${sqlite ? `<p class="control-note">SQLite keeps every baseline version. Removing old ones isn't available for this target.</p>` : `<label><span>Baseline versions to keep</span><input name="retainBaselineGenerations" type="number" value="${snapshot.configuration?.cleanup?.retainBaselineGenerations ?? 2}" min="1" max="100" /><small>The active baseline is always kept.</small></label>`}
      <label><span>Application start command</span><input name="startCommand" type="text" value="${escapeHtml(startCommand)}" /><small>${escapeHtml(commandOrigin)}. A change is saved only after you review the exact difference and confirm.</small></label>
      <label><span>Application proof command</span><input name="proofCommand" type="text" value="${escapeHtml(proofCommand)}" /><small>${escapeHtml(commandOrigin)}. Use your project's own test command as the proof.</small></label>
      <label><span>After a rehearsal run</span><select name="runPersistence"><option value="keep-until-stop"${snapshot.lifecycle?.run === "keep-until-stop" ? " selected" : ""}>${sqlite ? "Keep sandbox file enabled" : "Keep environment running"}</option><option value="stop-after-run"${snapshot.lifecycle?.run === "stop-after-run" ? " selected" : ""}>${sqlite ? "Pause after proof" : "Stop after proof"}</option></select></label>
      <label><span>When the application closes</span><select name="openPersistence"><option value="keep-until-stop"${snapshot.lifecycle?.open === "keep-until-stop" ? " selected" : ""}>${sqlite ? "Keep sandbox file enabled" : "Keep database running"}</option><option value="stop-on-application-exit"${snapshot.lifecycle?.open === "stop-on-application-exit" ? " selected" : ""}>${sqlite ? "Pause sandbox file" : "Stop the database"}</option></select></label>
    </div>
    <div class="action-group"><button class="button button--primary" type="submit">Review changes</button><button class="button button--secondary" type="reset">Restore form values</button></div>
    <p class="control-note">Readiness address: ${snapshot.configuration?.application.readinessUrl ? `<code>${escapeHtml(snapshot.configuration.application.readinessUrl)}</code> · saved and checked` : "not set"}. Change it under All supported settings below or in the settings file. Sign-in return paths and what you register with a sign-in provider need their own review.</p>
    <p class="control-note">Only the values you change are proposed. Nothing is written until you review the difference and approve it. A setting written as code, or one this form doesn't support, is refused here, not guessed at; use Open configuration to edit it yourself.</p>
  </form>`;
};

/** Plain words for what discovery knows about the settings file or one setting. */
const CONFIGURATION_STATE_LABELS: Readonly<Record<string, string>> = {
  missing: "not found",
  present_unvalidated: "found, not checked here",
  ambiguous: "more than one found",
  suggested: "suggested",
  decision_required: "your decision",
  not_detected: "not found",
};

const configurationStateLabel = (state: string): string =>
  CONFIGURATION_STATE_LABELS[state] ?? state.replaceAll("_", " ");

const configurationMarkup = (
  profile: ProjectDiscoveryData,
  snapshot: ProjectSnapshot,
): string => {
  const sqlite = snapshot.databaseCapabilities?.engine.service === "sqlite";
  const validated = new Map<string, string>([
    [
      "application.startCommand",
      snapshot.configuration?.application.startCommand ?? "",
    ],
    [
      "application.proofCommand",
      snapshot.configuration?.application.proofCommand ?? "",
    ],
    [
      "application.readiness.url",
      snapshot.configuration?.application.readinessUrl ?? "",
    ],
    [
      "cleanup",
      snapshot.configuration?.cleanup
        ? `Retain ${countLabel(snapshot.configuration.cleanup.retainBaselineGenerations, "baseline version")}`
        : "",
    ],
  ]);
  return `
  ${sqlite ? `<p class="control-note">Core confirms this project uses SQLite. The suggestions below haven't been checked yet.</p>` : ""}
  <div class="configuration-table" role="list" aria-label="Proposed Rehearsal configuration">
    ${sqlite ? '<div class="configuration-row" role="listitem"><span><code>runtime.target</code><small>sqlite</small></span><strong class="field-state field-state--present_unvalidated">configured target</strong></div>' : ""}
    ${profile.configuration.fields
      .filter(
        (field) =>
          !sqlite ||
          (field.path !== "runtime.target" &&
            field.path !== "cleanup" &&
            !/^(postgresql|supabase)\./u.test(field.path)),
      )
      .map((field) => {
        const current = validated.get(field.path);
        const isValidated = Boolean(current);
        return `
          <div class="configuration-row" role="listitem">
            <span><code>${escapeHtml(field.path)}</code><small>${isValidated ? escapeHtml(current!) : field.value === undefined ? "No value found" : discoveryValue(field.value)}</small></span>
            <strong class="field-state field-state--${isValidated ? "present_unvalidated" : escapeHtml(field.status)}">${isValidated ? "saved and checked" : escapeHtml(configurationStateLabel(field.status))}</strong>
          </div>`;
      })
      .join("")}
  </div>`;
};

const pageHeader = (
  eyebrow: string,
  title: string,
  description: string,
): string => `
  <header class="page-heading">
    <p>${escapeHtml(eyebrow)}</p>
    <h1 tabindex="-1">${escapeHtml(title)}</h1>
    <span>${escapeHtml(description)}</span>
  </header>`;

/** The topbar Core badge names what is known, never "not installed" without evidence. */
export const coreBadgeText = (
  snapshot: ProjectSnapshot,
  isLoading: boolean,
): string => {
  if (snapshot.version) return snapshot.version;
  if (isLoading) return "checking";
  if (snapshot.availability === "package_missing") return "not installed";
  if (snapshot.availability === "untrusted") return "not inspected";
  switch (snapshot.error?.code) {
    case "platform_unsupported":
      return "not inspected";
    case "package_link_external":
      return "not resolved";
    case "timeout":
      return "check timed out";
    case "cancelled":
      return "check cancelled";
    case undefined:
      return "not inspected";
    default:
      return "check failed";
  }
};

export const renderWorkspaceDocument = (
  snapshot: ProjectSnapshot,
  assets: WorkspaceViewAssets,
  activePage: WorkspacePage = "overview",
  preferences: WorkspacePreferences = DEFAULT_WORKSPACE_PREFERENCES,
  activityHistory: readonly WorkspaceActivityRecord[] = [],
  inspectionState: "loading" | "idle" = "idle",
  terminalNotice?: WorkspaceTerminalNotice,
): string => {
  const extensionRelease = extensionReleasePresentation(
    assets.extensionVersion ?? "unavailable",
    assets.extensionRelease,
  );
  const configuredTargets = knownWorkspaceTargets(snapshot);
  const viewScope = resolveWorkspaceViewScope(
    configuredTargets,
    snapshot.configurationMetadata?.profiles ?? [],
    preferences,
  );
  preferences = {
    ...preferences,
    profile: viewScope.profile as WorkspacePreferences["profile"],
    selectedTarget: viewScope.selectedTarget,
    ...(snapshot.availability === "operation_active" &&
    !isLoopbackUrl(preferences.applicationUrl)
      ? { applicationUrl: "" }
      : {}),
  };
  const permittedAction = (
    action: WorkspaceActionId,
    label: string,
    tone: "primary" | "secondary" | "danger" = "secondary",
  ) => availableActionButton(snapshot, assets, action, label, tone);
  const isLoading =
    inspectionState === "loading" || snapshot.availability === "loading";
  const appliedToSandbox = appliedToSandboxCount(
    snapshot.migrationReview ?? snapshot.sandboxHistory,
  );
  // While an operation holds the lock, panels show the last values, labeled.
  const operationHold =
    snapshot.availability === "operation_active" ||
    snapshot.availability === "operation_attention";
  const held = heldDuringOperation(snapshot);
  const editorOperation = activityHistory.find(
    ({ outcome }) => outcome === "running",
  )?.label;
  const environmentView: ProjectSnapshot = held
    ? {
        ...snapshot,
        ...(held.runtime ? { runtime: held.runtime } : {}),
        ...(held.resources ? { resources: held.resources } : {}),
        ...(held.baseline ? { baseline: held.baseline } : {}),
        ...(held.applicationUrl ? { applicationUrl: held.applicationUrl } : {}),
      }
    : snapshot;
  const guidanceSnapshot = isLoading
    ? ({ ...snapshot, availability: "loading" } as ProjectSnapshot)
    : snapshot;
  const status = statusFor(guidanceSnapshot);
  const pendingFailure = isLoading
    ? undefined
    : pendingFailedMigration(guidanceSnapshot);
  const sqlite = snapshot.databaseCapabilities?.engine.family === "sqlite";
  const sandboxSession = sandboxSessionPresentation(
    openSandboxSessionState(guidanceSnapshot),
  );
  const activeOperation = snapshot.availability === "operation_active";
  const localApplicationUrl = activeOperation
    ? preferences.applicationUrl || held?.applicationUrl || ""
    : preferences.applicationUrl ||
      snapshot.applicationUrl ||
      "http://localhost:5175";
  const readiness = snapshot.readiness;
  const readinessValue = readiness
    ? `${readiness.passed}/${readiness.passed + readiness.failed}`
    : isLoading
      ? "Checking…"
      : snapshot.error
        ? "Not checked"
        : "—";
  const profile = snapshot.discovery?.profile;
  const safeName = escapeHtml(snapshot.workspaceName);
  const candidateCount = snapshot.candidates?.count;
  // The review list shows the approval code itself, so the heading shows it
  // only when there is no list: the page carries the code once.
  const headingApprovalCode =
    snapshot.candidates && !snapshot.migrationReview
      ? `<span class="approval-code">${termMarkup("approvalCode")} ${copyableValueMarkup(snapshot.candidates.digest, "approval code")}</span>`
      : "";
  const targetCount = configuredTargets.length || undefined;
  // Held targets keep their count while an operation pauses inspection.
  const environmentTargetCount = held
    ? knownWorkspaceTargets(environmentView).length || undefined
    : targetCount;
  const decisionCount = profile?.decisions.length;
  const summaryMetrics =
    !isLoading && snapshot.availability === "operation_active"
      ? [
          metric(
            "Readiness",
            "On hold",
            "Readiness inspection resumes after the active operation",
            "active",
          ),
          metric(
            "Baseline",
            "On hold",
            "Baseline inspection resumes after the active operation",
            "active",
          ),
          metric(
            "Migrations",
            "On hold",
            "Migration inspection resumes after the operation",
            "active",
          ),
          // Like Environments, the tile keeps the last runtime state, labeled.
          metric(
            sandboxSession
              ? "Sandbox session"
              : sqlite
                ? "SQLite file"
                : "Database",
            sandboxSession?.label ??
              (held?.runtime
                ? `${held.runtime.state} · on hold`
                : "Not inspected"),
            !sandboxSession && held?.runtime
              ? `Database inspection resumes after the operation; ${heldCheckedLabel(held)}`
              : "Database status is not inspected during the active operation",
            "active",
            false,
            sandboxSession !== null,
          ),
        ].join("")
      : [
          metric(
            "Readiness",
            readinessValue,
            readiness
              ? readiness.failed === 1
                ? "1 check needs attention"
                : `${readiness.failed} checks need attention`
              : isLoading
                ? "Reading readiness checks"
                : snapshot.error
                  ? "Follow the recovery steps below"
                  : "Run the project check to continue",
            readiness?.failed === 0
              ? "success"
              : isLoading
                ? "active"
                : "warning",
          ),
          metric(
            "Baseline",
            snapshot.baseline
              ? formatCount(snapshot.baseline.rowCount)
              : isLoading
                ? "Checking…"
                : snapshot.error
                  ? "Not checked"
                  : "Not verified",
            snapshot.baseline
              ? countLabel(snapshot.baseline.tableCount, "table")
              : isLoading
                ? "Looking for a verified baseline"
                : snapshot.error
                  ? "Inspection did not reach this check"
                  : "Create or verify a baseline to continue",
            snapshot.baseline ? "success" : isLoading ? "active" : "muted",
          ),
          metric(
            "Migrations",
            candidateCount === undefined
              ? isLoading
                ? "Checking…"
                : snapshot.error
                  ? "Not checked"
                  : "—"
              : formatCount(candidateCount),
            candidateCount === undefined
              ? isLoading
                ? "Reading migration history"
                : snapshot.error
                  ? "Inspection did not reach this check"
                  : "Run the project check to continue"
              : candidateCount === 0
                ? "Nothing waiting"
                : "Ready for review",
            candidateCount
              ? "active"
              : candidateCount === 0
                ? "success"
                : isLoading
                  ? "active"
                  : "muted",
          ),
          metric(
            sqlite ? "SQLite file" : "Database",
            (sqlite &&
            snapshot.runtime?.targets.some(
              ({ reason }) => reason === "sqlite_sandbox_stale",
            )
              ? "rebuilds on next run"
              : sqlite && snapshot.runtime?.state === "running"
                ? "file enabled"
                : sqlite && snapshot.runtime?.state === "stopped"
                  ? "paused"
                  : snapshot.runtime?.state) ??
              (isLoading
                ? "Checking…"
                : snapshot.error
                  ? "Not checked"
                  : "Unknown"),
            targetCount === undefined
              ? isLoading
                ? "Reading configured targets"
                : snapshot.error
                  ? "Inspection did not reach this check"
                  : "Run the project check to continue"
              : sqlite
                ? "The sandbox file's state; app connections are separate"
                : `${formatCount(targetCount)} local target${targetCount === 1 ? "" : "s"} · the database's state, not a command's`,
            snapshot.runtime?.state === "running"
              ? "active"
              : isLoading
                ? "active"
                : "muted",
          ),
        ].join("");
  const activePageDetails = WORKSPACE_PAGE_DETAILS[activePage];
  const comparisons = comparisonSubjects(snapshot);
  const activityTone: StatusTone =
    snapshot.activity?.state === "busy"
      ? "active"
      : snapshot.activity?.state === "idle"
        ? "success"
        : snapshot.activity?.state === "stale" ||
            snapshot.activity?.state === "invalid"
          ? "warning"
          : "muted";
  const activityNote =
    snapshot.activity?.operation?.kind ??
    (snapshot.activity?.state === "idle"
      ? "No active operation"
      : snapshot.activity?.state === "busy"
        ? "Operation in progress"
        : snapshot.activity?.state === "stale" ||
            snapshot.activity?.state === "invalid"
          ? "Review operation state"
          : "Activity unavailable");
  const comparisonNotice = isLoading
    ? "Checking comparison evidence. Wait for the project inspection to finish."
    : snapshot.availability === "operation_active"
      ? "Comparison is paused while a project operation is running. Finish the operation or review its owning terminal, then refresh."
      : snapshot.availability === "operation_attention"
        ? "Comparison evidence is unavailable until the interrupted or unsafe operation is reviewed. Open diagnostics, then refresh after resolving it."
        : snapshot.availability === "untrusted"
          ? "Review Workspace Trust before inspecting comparison evidence. No project process has been started."
          : snapshot.availability === "package_missing"
            ? "Install Rehearsal and complete project setup before inspecting comparison evidence."
            : snapshot.availability === "package_outdated"
              ? "Update the project's Rehearsal package before inspecting comparison evidence."
              : snapshot.availability === "error"
                ? "Comparison evidence is unavailable because the project check did not finish safely. Retry the inspection or open diagnostics."
                : comparisons.length === 0
                  ? "No reviewed environment or baseline evidence is available to compare. Review project setup, then refresh. Missing evidence is not equal or verified."
                  : comparisons.length === 1
                    ? "Only one reviewed environment or baseline is available. Comparison needs two distinct entries. Inspect another configured target or earlier baseline, then refresh."
                    : null;
  const comparisonOptions = (selected: number) =>
    comparisons
      .map(
        (item, index) =>
          `<option value="${escapeHtml(item.id)}"${index === selected ? " selected" : ""}>${escapeHtml(item.label)}</option>`,
      )
      .join("") || '<option value="">No comparison evidence available</option>';
  // Bound rendered pairs; large histories use the native exported comparison review.
  const visibleComparisons = comparisons.slice(0, 32);
  const comparisonMatrix = visibleComparisons.flatMap((left) =>
    visibleComparisons.map((right) => compareEnvironmentEvidence(left, right)),
  );
  // Secondary targets do not advertise independent configuration source hashes.
  // Do not retain their drafts under the primary configuration's fingerprint.
  const draftResourceTargets =
    snapshot.resources?.environments
      .filter(
        (environment) =>
          snapshot.configPath &&
          resolve(snapshot.workspaceRoot, environment.configPath) ===
            resolve(snapshot.workspaceRoot, snapshot.configPath),
      )
      .map((environment) => environment.target) ?? [];

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${escapeHtml(assets.resourceSource)}; style-src ${escapeHtml(assets.resourceSource)}; script-src 'nonce-${escapeHtml(assets.scriptNonce)}';" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="stylesheet" href="${escapeHtml(assets.stylesheetUri)}" />
    <title>${safeName} · Rehearsal</title>
  </head>
  <body${isLoading ? ' aria-busy="true"' : ""}>
    <a class="skip-link" href="#main-content">Skip to content</a>
    <div class="app-shell">
      <aside class="sidebar">
        <div class="brand">
          <img src="${escapeHtml(assets.logoUri)}" width="36" height="36" alt="" />
          <span><strong>rehearsal</strong><small>Database change studio</small></span>
        </div>

        <div class="project-switcher">
          <span>Current project</span>
          <strong>${safeName}</strong>
          <small><i class="status-dot status-dot--${status.tone}" aria-hidden="true"></i><span${sandboxSession ? " data-sandbox-session-label" : ""}>${escapeHtml(status.label)}</span></small>
        </div>

        <button id="compact-navigation-trigger" class="compact-nav-trigger" type="button" aria-expanded="false" aria-controls="workspace-navigation" aria-label="Choose Rehearsal page. Current page: ${escapeHtml(activePageDetails.label)}">
          <span class="compact-nav-trigger__glyph" aria-hidden="true">${escapeHtml(activePageDetails.glyph)}</span>
          <span class="compact-nav-trigger__label">${escapeHtml(activePageDetails.label)}</span>
          <span class="compact-nav-trigger__chevron" aria-hidden="true">⌄</span>
        </button>

        <nav id="workspace-navigation" class="primary-nav" aria-label="Rehearsal workspace">
          ${navigationItem("overview", "Overview", "⌂", activePage)}
          ${navigationItem("setup", "Project setup", "✦", activePage, decisionCount ? String(decisionCount) : undefined)}
          ${navigationItem("migrations", "Migrations", "↗", activePage, candidateCount ? String(candidateCount) : undefined)}
          ${navigationItem("runtime", "Environments", "◫", activePage, targetCount ? String(targetCount) : undefined)}
          ${navigationItem("data-auth", "Data & auth", "◎", activePage)}
          ${navigationItem("configuration", "Configuration", "⌘", activePage)}
          ${navigationItem("activity", "Activity & reports", "≋", activePage)}
        </nav>

        <div class="sidebar__footer">
          <span class="local-badge"><i aria-hidden="true"></i>Local workspace</span>
          <p>Nothing changes until you approve it.</p>
        </div>
      </aside>

      <main id="main-content" class="main-content">
        ${COPY_STATUS_MARKUP}
        <div id="inspection-draft-notice" class="source-banner source-banner--warning" role="status" hidden><span>Inspection updated. Your unsaved form values are preserved; review them or discard them to refresh the displayed evidence.</span><button id="discard-form-drafts" type="button" class="button button--secondary">Discard form edits and refresh</button></div>
        <header class="topbar">
          <div class="breadcrumbs"><span>Rehearsal</span><b>/</b><strong>${safeName}</strong></div>
          <div class="topbar__actions">
            <span class="topbar__badge topbar__local">Local only</span>
            <span class="topbar__badge">Core ${escapeHtml(coreBadgeText(snapshot, isLoading))}</span>
            <a id="extension-version" class="topbar__badge topbar__version" href="${escapeHtml(assets.actionUris.checkUpdates)}" title="${escapeHtml(extensionRelease.title)}" data-state="${extensionRelease.state}"><span id="extension-version-label" role="status" aria-live="polite">${escapeHtml(extensionRelease.text)}</span></a>
            ${inspectedAtMarkup(snapshot)}
            ${actionButton(assets, "refresh", "Refresh", "secondary", REFRESH_SCOPE)}
          </div>
        </header>

        ${terminalNoticeMarkup(terminalNotice, assets)}

        ${engineLifecycleMarkup(snapshot, assets.actionUris.shutdownVm, true, assets.engineShutdownState, editorOperation)}

        ${isLoading ? `<div class="inspection-banner" role="status" aria-live="polite"><span class="loading-spinner" aria-hidden="true"></span><span><strong>Checking ${safeName}</strong><small>Re-reading the configuration, migration files, baseline, sandbox status and readiness. Nothing is changed, and existing results remain visible while this finishes.</small></span></div>` : ""}

        <section id="overview" class="workspace-page${activePage === "overview" ? " workspace-page--active" : ""}"${activePage === "overview" ? "" : " hidden"}>
          <div class="overview-heading">
            <div>
              <p class="kicker">PROJECT OVERVIEW</p>
              <h1 tabindex="-1">Know what your database change will do.</h1>
              <span>Rehearsal checks your real project shape in a disposable local environment—before deployment.</span>
            </div>
            <div class="hero-status hero-status--${status.tone}" role="status">
              <i aria-hidden="true"></i>
              <span><strong${sandboxSession ? " data-sandbox-session-label" : ""}>${escapeHtml(status.label)}</strong><small${sandboxSession ? " data-sandbox-session-detail" : ""}>${escapeHtml(status.detail)}</small></span>
            </div>
          </div>

          <div class="metrics-grid" aria-label="Project summary">
            ${summaryMetrics}
          </div>

          <div class="overview-grid">
            <article class="next-step-card">
              <div class="next-step-card__label"><span aria-hidden="true">→</span> Next best step</div>
              <h2${sandboxSession ? " data-sandbox-session-label" : ""}>${sandboxSession ? escapeHtml(status.label) : (candidateCount ?? 0) > 0 ? escapeHtml(pendingFailure?.state === "failed" ? `Fix ${pendingFailure.migration.filename}, then rehearse again` : candidateCount === 1 ? "Review your pending migration" : "Review your pending migrations") : escapeHtml(status.label)}</h2>
              <div>${nextStepMarkup(guidanceSnapshot, assets, preferences)}</div>
            </article>
            <article class="journey-card">
              <div class="card-heading"><span><small>Workflow</small><strong>From setup to proof</strong></span></div>
              ${journeyMarkup(guidanceSnapshot)}
              <p class="control-note">Command results and proof are records of past runs. They don't check settings or migrations you've changed since. A database can keep running after its command ends.</p>
            </article>
          </div>
          ${glossaryNoteMarkup(PAGE_TERMS["overview"])}
        </section>

        <section id="setup" class="workspace-page${activePage === "setup" ? " workspace-page--active" : ""}"${activePage === "setup" ? "" : " hidden"}>
          ${pageHeader("PROJECT SETUP", "Your project, understood", "Rehearsal separates proven facts from helpful suggestions and decisions only you can make.")}
          ${snapshot.availability === "not_ready" || configurationMissing(snapshot) ? actionGroup(actionButton(assets, "guidedSetup", "Open guided setup", "primary"), actionButton(assets, "doctor", "Run Doctor")) : ""}
          ${readinessMarkup(snapshot)}
          ${projectProfileMarkup(snapshot)}
          ${glossaryNoteMarkup(PAGE_TERMS["setup"])}
        </section>

        <section id="migrations" class="workspace-page${activePage === "migrations" ? " workspace-page--active" : ""}"${activePage === "migrations" ? "" : " hidden"}>
          ${pageHeader("MIGRATIONS", "Review what will run", "See which migrations a rehearsal applies before anything touches the sandbox.")}
          <div class="two-column">
            <article class="surface surface--large">
              <div class="surface-heading"><span><small>${termMarkup("pendingMigrations")}</small><h2>${candidateCount === 1 ? "1 migration waiting" : `${formatCount(candidateCount)} migrations waiting`}</h2></span>${headingApprovalCode}</div>
              <p class="control-note" data-scope-summary role="status">${escapeHtml(workspaceScopeSummary(viewScope, configuredTargets.length))}</p>${actionGroup(navigationButton("runtime", "Change display profile"))}
              ${candidateMarkup(snapshot, preferences)}
              ${snapshot.candidates?.count === 0 && appliedToSandbox > 0 ? `<p class="control-note">The sandbox already has all ${formatCount(appliedToSandbox)} migration${appliedToSandbox === 1 ? "" : "s"} after the baseline. Reset and rehearse restores the baseline and applies ${appliedToSandbox === 1 ? "it" : "them"} again.</p>` : ""}
              ${snapshot.candidates ? actionGroup(permittedAction("reviewPlan", "Review plan"), ...(snapshot.candidates.count > 0 ? [permittedAction("runRehearsal", "Run rehearsal", "primary"), permittedAction("migrate", "Apply without reset")] : appliedToSandbox > 0 ? [permittedAction("runRehearsal", `Reset and rehearse all ${appliedToSandbox}`, "primary")] : verifiedRuntimeState(snapshot) === "available" ? [] : [permittedAction("runRehearsal", "Create sandbox", "primary")])) : ""}
            </article>
            <article class="surface">
              <div class="surface-heading"><span><small>Verified baseline</small><h2>${snapshot.baseline ? "Ready" : "Not available"}</h2></span></div>
              <dl class="facts-list">
                <div><dt>Rows</dt><dd>${formatCount(snapshot.baseline?.rowCount)}</dd></div>
                <div><dt>Tables</dt><dd>${formatCount(snapshot.baseline?.tableCount)}</dd></div>
                <div><dt>Migrations</dt><dd>${formatCount(snapshot.baseline?.migrationCount)}</dd></div>
                <div><dt>Integrity</dt><dd>${escapeHtml(snapshot.baseline?.verification.replaceAll("_", " ") ?? "Not verified")}</dd></div>
              </dl>
            </article>
          </div>
          ${glossaryNoteMarkup(PAGE_TERMS["migrations"])}
        </section>

        <section id="runtime" class="workspace-page${activePage === "runtime" ? " workspace-page--active" : ""}"${activePage === "runtime" ? "" : " hidden"}>
          ${pageHeader("ENVIRONMENTS", "Your local resources, under control", "Browse sandboxes, persistent data volumes, and service images. Review exactly what stays and what can safely go.")}
          ${operationHold ? `<div class="source-banner" role="status"><span>${escapeHtml(operationHoldSentence(snapshot))} ${escapeHtml(held ? `Inspection is on hold, so this page shows the values ${heldCheckedLabel(held)}; it is checked again when the operation finishes.` : "Inspection is on hold; this page is checked again when the operation finishes.")}</span>${navigationButton("activity", "View operation progress")}</div>` : ""}
          <div class="two-column">
            <article class="surface surface--large">
              <div class="surface-heading"><span><small>Database targets</small><h2>${escapeHtml(environmentView.runtime ? `${environmentView.runtime.state}${held ? " · on hold" : ""}` : operationHold ? "On hold" : "Unavailable")}</h2></span><span class="state-chip">${formatCount(environmentTargetCount)} ${environmentTargetCount === 1 ? "target" : "targets"}</span></div>
              <div class="environment-controls">
                <label><span>View target</span><select id="environment-target"><option value="all"${preferences.selectedTarget === "all" ? " selected" : ""}>All configured targets</option>${configuredTargets.map((name) => `<option value="${escapeHtml(name)}"${preferences.selectedTarget === name ? " selected" : ""}>${escapeHtml(name)}</option>`).join("")}</select></label>
                <label><span>View profile</span><select id="workspace-profile"><option value="full"${preferences.profile === "full" ? " selected" : ""}>Full project</option><option value="primary"${preferences.profile === "primary" ? " selected" : ""}>Primary target</option><option value="minimal"${preferences.profile === "minimal" ? " selected" : ""}>Project-owned resources</option>${(snapshot.configurationMetadata?.profiles ?? []).map((profile) => `<option value="${escapeHtml(`named:${profile.name}`)}"${preferences.profile === `named:${profile.name}` ? " selected" : ""}>${escapeHtml(profile.name)}</option>`).join("")}</select></label>
              </div>
              <p class="control-note">Choosing a view never changes data. Each environment's own Start, Stop and Review discard buttons act on that one database; a full rehearsal still covers every target.</p>
              <p id="workspace-scope-summary" class="control-note" role="status">${escapeHtml(workspaceScopeSummary(viewScope, configuredTargets.length))}</p>
              ${namedProfileControls(snapshot)}
              ${operationHold && !environmentView.runtime && !environmentView.resources?.environments.length ? '<div class="empty-state">Database targets are checked again when the operation finishes.</div>' : targetMarkup(environmentView)}
              ${snapshot.availability === "ready" ? (verifiedRuntimeState(snapshot) === "available" ? actionGroup(permittedAction("openSandbox", "Open sandbox", "primary"), permittedAction("startRuntime", "Start all targets"), permittedAction("verify", "Verify sandbox"), permittedAction("stopRuntime", "Stop project services")) : actionGroup(permittedAction("runRehearsal", "Create sandbox", "primary"), permittedAction("cleanupPreview", "Inspect local resources"))) : ""}
              ${verifiedRuntimeState(snapshot) === "available" && workspaceExecutionState(snapshot).applicationMode === "database_only" ? `<p class="control-note">This project tests the database only. The proof doesn't need a browser app or a readiness address.</p>` : ""}
            </article>
            <article class="surface">
              <div class="surface-heading"><span><small>Application</small><h2>Local connection</h2></span></div>
              <dl class="facts-list">
                <div><dt>URL</dt><dd>${escapeHtml(activeOperation ? preferences.applicationUrl || (held?.applicationUrl ? `${held.applicationUrl} · on hold` : "Enter the terminal's local address below") : (snapshot.applicationUrl ?? "Not configured"))}</dd></div>
                <div><dt>Activity</dt><dd>${escapeHtml(snapshot.activity?.state ?? "Unavailable")}</dd></div>
                <div><dt>Package</dt><dd>${escapeHtml(snapshot.packageLocation ?? "Not installed")}</dd></div>
              </dl>
              <div class="endpoint-editor"><label><span>Open a local address</span><input id="application-url" type="url" value="${escapeHtml(localApplicationUrl)}" /></label><button id="open-custom-application" class="button button--primary" type="button">Open address</button><small>Only local http or https addresses are accepted, such as localhost.</small></div>
              ${!activeOperation && snapshot.applicationUrl ? actionGroup(permittedAction("openApplication", "Open application", "primary"), permittedAction("identityConnect", "Connect account")) : ""}
            </article>
          </div>
          ${snapshot.availability === "ready" && verifiedRuntimeState(snapshot) === "available" ? `<article class="danger-zone"><div><small>Sandbox maintenance</small><h2>Reset or remove this project's sandbox</h2><p>These act on the whole project and ask you to confirm first. Filtering the view never narrows what gets deleted.</p></div>${actionGroup(permittedAction("cleanupPreview", "Preview cleanup"), permittedAction("reset", "Reset sandbox", "danger"), permittedAction("discardRuntime", "Discard sandbox", "danger"))}</article>` : ""}
          <article class="surface environment-resources">
            <div class="surface-heading"><span><small>Local resources</small><h2>Capacity and ownership</h2></span><span class="state-chip">preview first</span></div>
              ${engineLifecycleMarkup(snapshot, assets.actionUris.shutdownVm, false, assets.engineShutdownState, editorOperation)}
              ${operationHold && !environmentView.resources ? '<div class="empty-state">Containers and Docker capacity are checked again when the operation finishes.</div>' : resourceInventoryMarkup(environmentView, preferences, held !== undefined)}
            ${actionGroup(actionButton(assets, "refresh", "Refresh inventory"), permittedAction("cleanupPreview", "Preview safe cleanup"), ...(snapshot.configurationMetadata ? ['<button id="review-stale-stop" type="button" class="button button--secondary">Review long-running environments</button>'] : []))}
            ${snapshot.configurationMetadata ? `<p class="control-note">This uses the time limit in your settings. An old environment isn't proof nobody is using it; a stop you review keeps all data and leaves the shared engine running.</p>` : ""}
          </article>
          <article class="surface environment-versions">
            <div class="surface-heading"><span><small>Baseline versions</small><h2>Baselines kept on this computer</h2></span><span class="state-chip">${formatCount(environmentView.baseline?.generations?.length)} ${environmentView.baseline?.generations?.length === 1 ? "version" : "versions"}</span></div>
            ${operationHold && !environmentView.baseline?.generations?.length ? '<div class="empty-state">Baseline versions are checked again when the operation finishes.</div>' : baselineVersionsMarkup(environmentView)}
          </article>
          ${glossaryNoteMarkup(PAGE_TERMS["runtime"])}
        </section>

        <section id="data-auth" class="workspace-page${activePage === "data-auth" ? " workspace-page--active" : ""}"${activePage === "data-auth" ? "" : " hidden"}>
          ${pageHeader("DATA & AUTH", "Keep sample data useful and sign-ins safe", "See totals for your sample data, your privacy rules, Storage and sign-in setup. Private values are never shown.")}
          <div class="two-column">
            <article class="surface surface--large">
              <div class="surface-heading"><span><small>${termMarkup("baseline")}</small><h2>${snapshot.baseline ? `${countLabel(snapshot.baseline.rowCount, "row")} across ${countLabel(snapshot.baseline.tableCount, "table")}` : "Unavailable"}</h2></span><span class="state-chip">${escapeHtml(snapshot.baseline?.verification.replaceAll("_", " ") ?? "not verified")}</span></div>
              ${baselineVersionsMarkup(snapshot, "baseline-evidence")}
              ${renderBaselineScopeReview(snapshot)}
              ${renderBaselineShapeEvidence(snapshot.baseline?.shape)}
            </article>
            <article class="surface">
              <div class="surface-heading"><span><small>Your decisions</small><h2>Privacy scope</h2></span></div>
              ${snapshot.discovery ? profileGroup("Review required", "Rehearsal never decides whether data copied from production may be used.", "decision", snapshot.discovery.profile.decisions.map(decisionRow)) : '<div class="empty-state">Privacy decisions are unavailable.</div>'}
            </article>
          </div>
          <article class="surface auth-surface"><div class="surface-heading"><span><small>Authentication</small><h2>Reusable local provider setup</h2></span>${snapshot.environment?.authenticationProviders.length ? '<span class="state-chip">configured</span>' : '<span class="state-chip">review needed</span>'}</div>${renderAuthenticationReview(snapshot)}${actionGroup(permittedAction("identityConnect", "Connect signed-in account", "primary"), permittedAction("openConfig", "Review provider configuration"))}</article>
          ${glossaryNoteMarkup(PAGE_TERMS["data-auth"])}
        </section>

        <section id="configuration" class="workspace-page${activePage === "configuration" ? " workspace-page--active" : ""}"${activePage === "configuration" ? "" : " hidden"}>
          ${pageHeader("CONFIGURATION", "Review before Rehearsal writes", "See which settings are saved, suggested or waiting for your decision.")}
          <div class="source-banner source-banner--warning">
            <span class="source-banner__icon" aria-hidden="true">!</span>
            <div><strong>No changes have been made.</strong><span>Use guided setup to review Rehearsal's exact plan and approve any project-file changes.</span></div>
            <span class="pill">Safe preview</span>
          </div>
          <article class="surface configuration-surface">
            <div class="surface-heading"><span><small>Active configuration</small><h2>${escapeHtml(profile?.configuration.activePath ?? snapshot.configPath ?? "Not detected")}</h2></span><span class="state-chip">${escapeHtml(profile ? configurationStateLabel(profile.configuration.state) : "unavailable")}</span></div>
            ${profile ? configurationMarkup(profile, snapshot) : '<div class="empty-state">Configuration suggestions are not available yet.</div>'}
            ${snapshot.configPath ? configurationControlsMarkup(snapshot, preferences) : ""}
            ${coreConfigurationControls(snapshot)}
            ${actionGroup(...(snapshot.configPath ? [actionButton(assets, "openConfig", "Open configuration", "primary")] : []), ...(snapshot.version && snapshot.availability !== "package_outdated" ? [actionButton(assets, "guidedSetup", "Open guided setup")] : []))}
          </article>
          ${glossaryNoteMarkup(PAGE_TERMS["configuration"])}
        </section>

        <section id="activity" class="workspace-page${activePage === "activity" ? " workspace-page--active" : ""}"${activePage === "activity" ? "" : " hidden"}>
          ${pageHeader("ACTIVITY & REPORTS", "Results you can read and share", "Follow the running command, compare baselines and export a report with private details left out.")}
          ${activityHistory.some(({ outcome }) => outcome === "running") ? actionGroup(actionButton(assets, "cancelOwnedOperation", "Cancel editor-started operation", "danger")) : ""}
          <div id="operation-progress" tabindex="-1">${renderOperationProgress(snapshot)}</div>
          <div class="metrics-grid">
            ${metric("Activity", snapshot.activity?.state ?? "Unavailable", activityNote, activityTone)}
            ${metric("Core", snapshot.version ?? "Not installed", snapshot.compatibility?.state ?? "Compatibility unknown", "muted", true)}
            ${metric("Baseline versions", formatCount(snapshot.baseline?.generations?.length), snapshot.baseline?.generationId ?? "Unavailable")}
            ${metric("Approval code", snapshot.candidates ? shortValue(snapshot.candidates.digest) : "Unavailable", countLabel(snapshot.candidates?.count, "pending migration"), "muted", true, false, snapshot.candidates?.digest)}
          </div>
          <div class="two-column">
            <article class="surface surface--large">
              <div class="surface-heading"><span><small>Compare</small><h2>Compare baselines and environments</h2></span></div>
              <div class="comparison-controls"><label><span>First environment or baseline</span><select id="compare-left" aria-describedby="comparison-result"${comparisonNotice ? " disabled" : ""}>${comparisonOptions(0)}</select></label><label><span>Second environment or baseline</span><select id="compare-right" aria-describedby="comparison-result"${comparisonNotice ? " disabled" : ""}>${comparisonOptions(comparisons.length > 1 ? 1 : 0)}</select></label></div>
              <div id="comparison-result" class="comparison-result" role="status">${escapeHtml(comparisonNotice ?? "Choose two different entries to compare their totals.")}</div>
              ${comparisonNotice ? actionGroup(navigationButton("setup", "Review project setup"), actionButton(assets, "refresh", "Refresh comparison evidence"), actionButton(assets, "showOutput", "Open comparison diagnostics")) : ""}
            </article>
            <article class="surface">
              <div class="surface-heading"><span><small>Export</small><h2>Report without private details</h2></span></div>
              <p class="surface-copy">Reports include versions, fingerprints, totals, completed checks and what wasn't checked. They never include credentials or database rows.</p>
              <div class="action-group"><button class="button button--primary" type="button" data-export-format="markdown">Export Markdown</button><button class="button button--secondary" type="button" data-export-format="json">Export JSON</button></div>
            </article>
          </div>
          <article class="surface"><div class="surface-heading"><span><small>Commands</small><h2>Run Rehearsal's own commands</h2></span></div><p class="surface-copy">Each button runs one fixed Rehearsal command in this project's folder, under Rehearsal's lock, and Core asks you to confirm anything that changes data. There is nowhere to type a command of your own.</p>${actionGroup(permittedAction("reviewPlan", "Review plan"), permittedAction("doctor", "Run Doctor"), permittedAction("verify", "Verify sandbox"), permittedAction("cleanupPreview", "Preview cleanup"), permittedAction("supportReport", "Support report"))}</article>
          <article class="surface activity-history"><div class="surface-heading"><span><small>Started from this window</small><h2>Commands you ran from the dashboard</h2></span><span class="state-chip">${countLabel(activityHistory.length, "entry", "entries")}</span></div>${activityHistory.length ? `<ol>${activityHistory.map((entry) => `<li><span><strong>${escapeHtml(entry.label)}</strong><small>${escapeHtml(entry.startedAt)}</small></span><span class="state-chip">${escapeHtml(entry.outcome)}${entry.exitCode === null ? "" : ` · ${entry.exitCode}`}</span></li>`).join("")}</ol>` : `<div class="empty-state">You haven't started a Rehearsal command from this extension yet.</div>`}${actionGroup('<button id="reset-local-state" class="button button--secondary" type="button">Reset saved editor state</button>')}</article>
          ${glossaryNoteMarkup(PAGE_TERMS["activity"])}
        </section>

        <footer class="product-footer">
          <span><strong>Safe by design.</strong> Core asks before anything changes, keeps everything on this computer and handles its own locks and cleanup.</span>
          ${actionGroup(actionButton(assets, "documentation", "Documentation"), actionButton(assets, "checkUpdates", "Check for updates"), ...(snapshot.version && snapshot.availability !== "package_outdated" ? [actionButton(assets, "supportReport", "Support report")] : []), actionButton(assets, "showOutput", "Diagnostics"))}
        </footer>
      </main>
    </div>
    <script nonce="${escapeHtml(assets.scriptNonce)}">${renderWorkspaceController(
      {
        pages: WORKSPACE_PAGES,
        activePage,
        preferences,
        namedProfiles: snapshot.configurationMetadata?.profiles ?? [],
        configuredTargets,
        comparisonMatrix,
        comparisonNotice,
        reviewIdentity: migrationReviewIdentity(snapshot),
        formDraftIdentity: workspaceFormDraftIdentity(
          snapshot,
          assets.formDraftRevision ?? 0,
        ),
        structuredDraftNames:
          snapshot.configurationMetadata?.fields.map((field) => field.path) ??
          [],
        draftResourceTargets,
      },
    )}</script>
  </body>
</html>`;
};
