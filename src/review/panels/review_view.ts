import { describeMigrationCutoff } from "../../migrations/native/native_migration_contract.js";
import type { ProjectSnapshot } from "../../workspace/inspection/project_snapshot.js";
import { countLabel } from "../../workspace/state/count_label.js";
import {
  copyableValueMarkup,
  termMarkup,
} from "../../workspace/state/glossary.js";

const escape = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const count = (value: number): string => value.toLocaleString("en-US");
const state = (value: boolean | null): string =>
  value === null ? "Not determined" : value ? "Enabled" : "Disabled";

export const renderBaselineScopeReview = (
  snapshot: ProjectSnapshot,
): string => {
  if (snapshot.databaseCapabilities?.engine.family === "sqlite")
    return '<div class="empty-state"><strong>Review the SQLite baseline policy</strong><p>SQLite uses its reviewed column decisions and verified baseline. PostgreSQL-specific scope and Supabase Storage reports do not apply. Review the tracked SQLite policy before changing what data is included.</p></div>';
  const review = snapshot.baseline?.review;
  if (!review)
    return `<div class="empty-state"><strong>${snapshot.baseline ? "This Core version doesn't report these details" : "No verified baseline yet"}</strong><p>${snapshot.baseline ? "Update Core to see them here, or read the privacy rules file in your project. Storage and relationship numbers that are missing aren't counted as zero." : "Finish guided setup first. Once your baseline is created, this page shows your privacy rules and totals for the sample data."}</p></div>`;
  const included = review.tables.filter((table) => table.included);
  const schemas = [...new Set(review.tables.map((table) => table.schema))];
  const decisions = [
    [
      "Source permission",
      review.decisions.sourcePermission === "local-inputs-only"
        ? "Local inputs only; no source connection was made."
        : "Source preparation is configured. This local review did not contact or authorize a source.",
    ],
    [
      "Identity handling",
      review.decisions.identityHandling === "reviewed-policy-configured"
        ? "A rule is set for linking your sign-in to a copied account. Each link still needs its own plan from Core, which you review."
        : "No rule is set for linking your sign-in to a copied account.",
    ],
    [
      "Baseline replacement",
      "Replacing the baseline is a separate step that Core asks you to confirm. Looking at this page changes nothing.",
    ],
  ];
  return `<div class="readiness-summary">
      <span>${countLabel(included.length, "included table")}</span>
      <span>${countLabel(review.tables.length - included.length, "excluded table")}</span>
      <span>${countLabel(schemas.length, "schema")}</span>
    </div>
    <dl class="detail-list"><div><dt>Provider</dt><dd>${review.provider}</dd></div><div><dt>${termMarkup("privacyRules")}</dt><dd>Version ${review.policy.version} · tied to this baseline</dd></div><div><dt>Privacy rules ${termMarkup("fingerprint", "fingerprint")}</dt><dd>${copyableValueMarkup(review.policy.sha256, "privacy rules fingerprint")}</dd></div><div><dt>Last migration in the baseline</dt><dd>${escape(describeMigrationCutoff(snapshot.baseline?.migrationCutoff))}</dd></div><div><dt>Relationships</dt><dd>${count(review.relationships.declaredCount)} declared; this check doesn't confirm the database enforces them</dd></div><div><dt>Storage</dt><dd>${countLabel(review.storage.assetCount, "file")} · ${countLabel(review.storage.bytes, "byte")} · ${countLabel(review.storage.buckets.length, "bucket")}</dd></div></dl>
    ${review.relationships.excludedReferenceCount ? `<p class="surface-copy" role="note">Review needed: ${countLabel(review.relationships.excludedReferenceCount, "declared reference points", "declared references point")} to excluded tables. Review the privacy rules, and check those relationships in the sandbox, before you replace the baseline.</p>` : ""}
    <details class="technical-details"><summary>Review allowed and excluded tables</summary><div class="version-list">${review.tables.map((table) => `<article class="version-row"><span><strong>${escape(`${table.schema}.${table.name}`)}</strong><small>${table.included ? "Included" : "Excluded"} · ${countLabel(table.columnCount, "declared column")}</small></span><span><b>${countLabel(table.rowCount, "baseline row")}</b><small>${count(table.transformations.KEEP)} kept · ${count(table.transformations.PSEUDONYMIZE)} pseudonymized · ${count(table.transformations.REPLACE)} replaced · ${count(table.transformations.EXCLUDE)} excluded · ${count(table.transformations.DERIVE)} derived</small></span></article>`).join("")}</div></details>
    ${review.storage.buckets.length ? `<details class="technical-details"><summary>Review Storage buckets</summary><div class="version-list">${review.storage.buckets.map((bucket) => `<article class="version-row"><strong>${escape(bucket.name)}</strong><span>${countLabel(bucket.assetCount, "file")} · ${countLabel(bucket.bytes, "byte")}</span></article>`).join("")}</div></details>` : ""}
    <details class="technical-details"><summary>Your privacy decisions</summary><dl class="detail-list">${decisions.map(([label, detail]) => `<div><dt>${label}</dt><dd>${detail}</dd></div>`).join("")}</dl><p>This page never shows how values are replaced, owner IDs, private rows, credentials or source addresses. To change what is included, edit the privacy rules and review the preparation plan; there is no quick on/off switch here on purpose.</p></details>`;
};

export const renderAuthenticationReview = (
  snapshot: ProjectSnapshot,
): string => {
  if (snapshot.databaseCapabilities?.engine.family === "sqlite")
    return '<div class="empty-state"><strong>Authentication belongs to your application</strong><p>SQLite has no Supabase Auth or Storage service. Configure and test your application’s identity provider separately; Rehearsal does not infer a sign-in result from the database file.</p></div>';
  const review = snapshot.authenticationReview;
  if (!review)
    return `<div class="empty-state"><strong>Detailed authentication review is unavailable</strong><p>Configured provider names: ${escape(snapshot.environment?.authenticationProviders.join(", ") || "None declared")}. Update to a core that exposes provider-state evidence or review the local provider configuration. No login result is inferred.</p></div>`;
  if (review.target === "postgresql")
    return `<div class="empty-state"><strong>Authentication belongs to your application</strong><p>This PostgreSQL target has no native Supabase Auth service. Use your application's normal provider connection, server-only credentials and local callback. Rehearsal does not invent a login provider.</p></div>`;
  return `<div class="auth-grid">${review.providers.map((provider) => `<article class="control-card"><small>${escape(provider.name === "email" ? "Email / password" : provider.name)}</small><strong>${state(provider.enabled)}</strong><p>${provider.source === "declarative" ? "Detected in reviewed declarative configuration." : provider.source === "template" ? "Detected from public boolean settings in the local Supabase template." : "No unambiguous public declaration was available; missing evidence is not disabled."}</p>${provider.supported ? "" : "<p>Unsupported by Rehearsal’s reviewed provider connection contract. Configure and verify it separately; no equivalent behavior is guessed.</p>"}</article>`).join("")}
    <article class="control-card"><small>Provider callback</small><strong>${escape(review.callback ?? "Not determined")}</strong><p>Core derives this endpoint from the local Auth API. Register it in the provider console; it is not the application's browser or readiness URL. Review application return paths separately. Secrets stay server-owned and never enter this view.</p></article>
    <article class="control-card"><small>Copied-account association</small><strong>${review.identityAssociation === "reviewed-policy-configured" ? "Policy configured" : "Not configured"}</strong><p>Sign in through your normal application first. Core owns the exact identity plan, conflict refusal, idempotence, rollback and any confirmed transfer.</p></article>
    <article class="control-card"><small>TOTP / MFA</small><strong>Enrollment: ${state(review.mfa.totpEnrollment)}<br>Verification: ${state(review.mfa.totpVerification)}</strong><p>These are configuration facts. Your application and RLS must still enforce MFA and account blocks; inspection does not prove enforcement.</p></article></div>
    <details class="technical-details"><summary>Fresh-session verification checklist</summary><ol><li>Open the verified local sandbox and sign in using the ordinary application flow.</li><li>Review and confirm the native identity-association plan only when a policy is configured.</li><li>Repeat association to verify idempotence; verify copied ownership, history and signed files.</li><li>Use a fresh session to check token refresh, role/RLS isolation, account blocking and real AAL1/AAL2 enforcement.</li><li>Restart without reset and verify persistence. After an explicitly approved reset, verify that old sessions are invalidated.</li></ol><p>Real provider consent, chooser and login are manual checks unless separately observed. Merely enabling a provider does not mark any step passed.</p></details>`;
};
