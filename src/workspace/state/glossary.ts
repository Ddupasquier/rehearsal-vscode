/**
 * The words the dashboard uses for Rehearsal's pieces, each with one line that
 * explains it. Views name a term through this module so a page, its hover text,
 * its "Words on this page" note and the extension guide agree.
 */

interface GlossaryEntry {
  readonly label: string;
  readonly explanation: string;
}

export const GLOSSARY = {
  pendingMigrations: {
    label: "Pending migrations",
    explanation:
      "The migrations your baseline doesn't include yet. A rehearsal runs all of them, in order. Core calls them candidates.",
  },
  approvalCode: {
    label: "Approval code",
    explanation:
      "A fingerprint of the pending migrations' names and contents. You approve a run by this code, so a changed file needs a new approval. Core calls it the candidate digest.",
  },
  fingerprint: {
    label: "Fingerprint",
    explanation:
      "A code worked out from exact contents (a SHA-256 checksum). If the contents change, the fingerprint changes.",
  },
  baseline: {
    label: "Baseline",
    explanation:
      "The saved starting point every rehearsal begins from: safe sample rows, plus a record of which migrations those rows already include.",
  },
  sandbox: {
    label: "Sandbox",
    explanation:
      "The throwaway local database a rehearsal runs in. Some screens call it the runtime.",
  },
  target: {
    label: "Target",
    explanation:
      "One database Rehearsal manages for this project. Most projects have one.",
  },
  proof: {
    label: "Proof",
    explanation:
      "Your project's test command, which Rehearsal runs against the sandbox after the migrations.",
  },
  verifiedRecord: {
    label: "Verified record",
    explanation:
      "The local record Rehearsal keeps when a sandbox and its exact migrations pass verification. Core calls it a verified receipt.",
  },
  core: {
    label: "Core",
    explanation:
      "The Rehearsal command-line tool: the @rehearsal-db/core package in your project. The extension asks Core to do the work and shows you the results.",
  },
  displayProfile: {
    label: "Display profile",
    explanation:
      "A saved choice of which databases the dashboard shows. It never changes what a rehearsal runs.",
  },
  environment: {
    label: "Environment",
    explanation:
      "One target's sandbox, with the containers and data volumes that hold it.",
  },
  privacyRules: {
    label: "Privacy rules",
    explanation:
      "Your decision for every table and column of sample data: keep the value, replace it with a safe one or leave it out. Core calls them the sanitization policy.",
  },
  productionShaped: {
    label: "Production-shaped data",
    explanation:
      "Sample data made from a copy of real data, with private values replaced or left out. It is optional and needs your explicit approval.",
  },
  stage: {
    label: "Stage",
    explanation:
      "One step of a command, such as restoring the baseline, applying migrations or running the proof.",
  },
} as const satisfies Record<string, GlossaryEntry>;

export type GlossaryTerm = keyof typeof GLOSSARY;

const escape = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

/** A term whose one-line explanation shows on hover. `text` is plain, not HTML. */
export const termMarkup = (key: GlossaryTerm, text?: string): string =>
  `<span class="term" title="${escape(GLOSSARY[key].explanation)}">${escape(text ?? GLOSSARY[key].label)}</span>`;

/**
 * The collapsed note that explains a page's terms. A hover needs a pointer; this
 * gives keyboard and screen reader users the same explanations.
 */
export const glossaryNoteMarkup = (keys: readonly GlossaryTerm[]): string =>
  `<details class="glossary-note"><summary>Words on this page</summary><dl>${keys
    .map(
      (key) =>
        `<div><dt>${escape(GLOSSARY[key].label)}</dt><dd>${escape(GLOSSARY[key].explanation)}</dd></div>`,
    )
    .join("")}</dl></details>`;

/**
 * What the dashboard may ask the editor to copy: one fingerprint, alone, behind
 * `sha256:`, or at the end of an image reference. Nothing else reaches the
 * clipboard.
 */
export const COPYABLE_VALUE =
  /^(?:[a-z0-9][a-z0-9._/:-]{0,180}@)?(?:sha256:)?[a-f0-9]{64}$/u;

export const isCopyableValue = (value: unknown): value is string =>
  typeof value === "string" && COPYABLE_VALUE.test(value);

const SHORT_FINGERPRINT_LENGTH = 12;

/** The first characters of a fingerprint, keeping any `sha256:` or image prefix. */
export const shortValue = (value: string): string =>
  isCopyableValue(value)
    ? `${value.slice(0, value.length - 64 + SHORT_FINGERPRINT_LENGTH)}…`
    : value;

/** The button that copies a whole fingerprint; empty for any other value. */
export const copyButtonMarkup = (value: string, name: string): string =>
  isCopyableValue(value)
    ? `<button type="button" class="copy-value__button" data-copy-value="${escape(value)}" aria-label="Copy the full ${escape(name)}">Copy</button>`
    : "";

/**
 * A long fingerprint, shortened, with the full value on hover and a button that
 * copies it. Any other value is shown whole, as code.
 */
export const copyableValueMarkup = (value: string, name: string): string =>
  isCopyableValue(value)
    ? `<span class="copy-value"><code title="${escape(value)}">${escape(shortValue(value))}</code>${copyButtonMarkup(value, name)}</span>`
    : `<code>${escape(value)}</code>`;

/** Where the page says a copy happened, for people who can't see the button change. */
export const COPY_STATUS_MARKUP =
  '<span id="copy-status" class="visually-hidden" role="status" aria-live="polite"></span>';
