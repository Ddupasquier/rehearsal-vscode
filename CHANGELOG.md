# Changelog

## Unreleased

- TypeORM projects on PostgreSQL show in the dashboard, with Core 2.18.0 or later and
  TypeORM 1.1.4 or 0.3.31 with pg 8.23.1. Migrations lists each built migration file,
  such as `1735689600000-AddEmail.js`, and date filters and sorting use the timestamp at
  the start of its name. **Open exact migration input** opens the built file as text;
  the editor never runs it. SQL Insights says plainly that it doesn't read compiled
  JavaScript, as it does for Knex. Before, the dashboard couldn't read a TypeORM
  project's migrations. The
  [workbench guide](https://github.com/Ddupasquier/rehearsal-vscode/blob/main/docs/extension-guide.md#typeorm-migrations)
  lists the limits.
- The dashboard uses plain words, and the same ones on every page: **pending
  migrations** for the candidate set, **approval code** for the approval digest,
  **fingerprint** for a SHA-256 or digest, **verified record** for a verified receipt,
  **privacy rules** for the policy and **stage** for a phase. One button, **Verify
  sandbox**, replaces Verify database, Verify project and Verify runtime. **Discard
  sandbox** replaces Discard runtime, and **Review changes** and **Review plan** replace
  "Review exact configuration diff" and "Review exact plan".
- A word with a dotted underline explains itself when you hover over it, and every page
  ends with **Words on this page**, a note with the same explanations that opens with
  the keyboard. The
  [workbench guide](https://github.com/Ddupasquier/rehearsal-vscode/blob/main/docs/extension-guide.md#words-the-dashboard-uses)
  lists the same words.
- A long fingerprint shows its first 12 characters with a **Copy** button for the whole
  value. Migrations shows the approval code once, above the list. Before, the page
  showed it twice, once as all 64 characters.
- The Markdown report and the comparison in Activity & reports use the same words. In
  the JSON report, field names and each comparison fact's `key` stay as they were. The
  text a person reads inside it follows the dashboard: each comparison fact's `label`,
  the "(earlier baseline)" label, the comparison's limitation sentences and one
  planned-check sentence.
- The extension is listed as **Rehearsal: test database migrations** instead of
  **Rehearsal DB**, with the tagline "Test database migrations before you deploy" in
  its description and README. Its ID stays `rehearsal-db.rehearsal-db`, so installs,
  settings and updates are unaffected. Plain "Rehearsal" is already another
  extension's name on the Marketplace.
- The README shows the dashboard for the sample project from the Core PostgreSQL
  tutorial, and links that tutorial.
- A count of one is written in the singular: **1 table**, **1 row**, **1 asset**,
  **1 container**, **1 baseline version**, **1 of 1 target**. Before, the dashboard, the
  Rehearsal view, the review panels and the confirmation prompts kept the plural, as in
  **1 tables**. The Rehearsal view also groups large counts the way the dashboard does
  (**1,204 rows**).
- The Marketplace icon, README logo and dashboard logo use Rehearsal's new icon, a pale
  tile that stays clear on dark backgrounds. The old icon's navy half faded into dark
  themes.
- Automatic updates accept the small Rehearsal logo that the next release adds to the
  dashboard, so updating to that release works with automatic updates on.
- A project that has Core installed and no settings file yet is told **This project is
  not set up yet**, on Overview and in the Rehearsal view, with **Open guided setup** as
  the main action. Before, Overview said **Setup needs attention** and repeated terminal
  commands beside the button. If Core refuses a command because the settings file is
  missing, the dashboard gives the same guidance instead of naming an error code.
- Overview's Readiness tile says **1 check needs attention** when one check fails.
- The Marketplace page of each release shows the README images of that release.
  Before, every published version loaded its images from whatever the `main` branch
  held, so replacing an image there changed the page of releases already published.

## 1.4.5 — Rehearse an applied SQLite migration again

- **Rehearse This Migration after a passing run on SQLite** offers **Reset and rehearse
  all N**, as it already does for PostgreSQL and Supabase. Before, it said the file was
  not a pending migration.
- Overview's next step offers the same rerun for SQLite when nothing is waiting because
  the sandbox already has every migration.

## 1.4.4 — A plain-language README and guide

- The README, which is also the Marketplace page, is rewritten for developers new to
  Rehearsal: what Starter does, what it works with, what to install first, and a first
  rehearsal step by step.
- The [workbench guide](https://github.com/Ddupasquier/rehearsal-vscode/blob/main/docs/extension-guide.md)
  is rewritten the same way and walks through the first rehearsal in VS Code.
- The extension itself is unchanged from 1.4.3.

## 1.4.3 — Easier reset, clearer Activity and a steadier status bar

- **Reset sandbox** is easier to find: Sandbox maintenance now follows the project's
  database targets on Environments instead of sitting below every other project's
  containers, volumes and images.
- While a command holds the project lock, Overview's Database tile shows the last
  checked runtime state marked on hold, as Environments does, instead of "Not
  inspected".
- When Core reports a command ended, Activity stops showing it as running at once,
  instead of after the project check that follows.
- With a migration open, the status bar keeps showing that migration's last
  rehearsal result after a reset or verify. With none open, it shows the project's
  last command.
- After a passing run, Overview offers **Reset and rehearse all N** when nothing is
  waiting because the sandbox already has every migration.
- The guide warns that links other database extensions add above migration files
  run against their own connection, not Rehearsal's sandbox.

## 1.4.2 — Rehearsing again, Reduce Motion and on-hold values

- **Rehearse This Migration after a passing run** offers **Reset and rehearse all N**
  instead of saying the file is not pending. The sandbox already has every migration,
  so rehearsing one again restores the baseline and runs them all, as the Migrations
  page does.
- The dashboard now follows VS Code's own **Reduce Motion** setting
  (`workbench.reduceMotion`), not only the operating system's: the page transition,
  the spinner and the navigation chevron stop moving.
- While a command holds the project lock, the Application card keeps its last local
  address marked on hold instead of asking for the terminal's address.
- Activity shows Core's last progress event and the event list in local time instead
  of UTC timestamps.
- Overview reads "Review your pending migrations" when more than one is waiting.

## 1.4.1 — Dashboard after a baseline draft

- After a baseline draft, the dashboard no longer fails its project check with
  "Operation kind is unsupported" until 20 more operations have run. Core records a
  draft in the project's recent operation history, and the extension now accepts it.

## 1.4.0 — Live migration counts and failed-migration names

- The Migrations list opens with **Waiting first**: the migrations waiting to run come
  before the rest, each group in migration order, so a single pending migration no
  longer sits at the bottom of a long history. **Migration order** and the other sorts
  remain, and your choice is remembered for the project.
- After VS Code accepts an extension update, the header badge reads
  "Extension 1.1.0 · 1.1.1 installed · reload to use" instead of pairing two versions
  without saying which one is running. After the reload it shows the one version.
- **A new migration shows up without Refresh**: saving, adding or removing a file in a
  migration folder inside the workspace re-checks the project, so the waiting count is
  current. The top bar shows when the project was last checked, and Refresh says what
  it re-reads.
- **Rehearse again without a manual reset**: when nothing is waiting because the
  sandbox already has every migration, the Migrations page offers **Reset and rehearse
  all N**, which restores the baseline and applies them again in one step.
- After a run, the Migrations list marks each waiting migration as new since the last
  run, changed since it, or a replay of a file the last run applied.
- **Panels during an operation**: while a command holds the project lock, Environments
  and the engine panel keep the values last checked before it started, marked on hold
  with their time, instead of showing them as unavailable or the engine as unsupported.
  Environment controls return when the project is checked again. VM shutdown also waits
  for a command started from the editor. When an action must first ask Core whether the
  last command finished, it shows that check, and operation progress names its time as
  Core's last progress event.
- **Terminals without shell integration**: when the project's terminal has no VS Code
  shell integration, for example a profile that starts the shell with `-c`, Rehearsal
  follows each command through Core's activity record. The next action no longer waits
  for the terminal to be closed by hand, and runs over five minutes are seen finishing.
  The dashboard says that shell integration is unavailable, names the likely cause and
  links VS Code's setup instructions.
- An action that cannot start now says it was not started and why, in place of its
  confirmation and on the dashboard, instead of a passing notification. When an
  unconfirmed terminal is the reason, **Close terminal and retry** closes it and offers
  the action again. A terminal Rehearsal opened but sent nothing to, such as a deferred
  automatic update's, is closed.
- **The failed migration, named**: when Core's saved result names the migration a run
  failed on, the run's receipt in Activity & reports shows the file, its place in the
  run and the statement or line the database reported. The Migrations list marks that
  candidate, and Overview's next step reads "Fix _file_, then rehearse again" until
  the file changes. The status bar tooltip names the statement or line too. Supabase
  failures need Core 2.11.0 or later. SQL stays withheld.

## 1.3.0 — Knex migrations

- **Knex migrations**: with Core 2.10.0 or later, review Knex 3.3.0 / pg 8.23.1
  PostgreSQL migrations and format 5 baselines in their filename order. **Open exact
  migration input** opens the reviewed `.cjs` file as text; the editor never runs
  JavaScript, and Core runs migrations in its isolated worker. Knex keeps no checksums
  of applied files, so the dashboard says plainly that today's files cannot prove which
  bytes ran before.

## 1.2.1 — SQLite edits after a rehearsal

- Editing a SQLite migration after rehearsing it no longer breaks the dashboard or
  **Rehearse This Migration**. Rehearsal stops using a SQLite sandbox once one of its
  migrations changes, and the project check used to fail on that, so the dashboard
  showed an error and the command said Rehearsal was not ready. The project now stays
  ready, the SQLite file reads "rebuilds on next run", and the next rehearsal rebuilds
  the sandbox from the baseline.

## 1.2.0 — Rehearse from the editor

- **Rehearse This Migration**: open a pending migration and start a rehearsal from
  the editor title bar or the Explorer context menu. The command uses the existing
  **Run Rehearsal** confirmation, which now names the file and its position, and
  always runs the complete candidate set with its exact digest. It works with plain
  SQL folders, Prisma 7 and Drizzle migrations.
- With Core 2.7.0 or later, a status bar item shows whether the open migration
  passed, failed, changed since its last rehearsal or has not been rehearsed. With
  no migration open, it shows the project's last result. It updates after runs
  started in VS Code or in a terminal, and opens the dashboard when selected.
- "Show equivalent CLI command" hints for doctor, explain, baseline, candidates,
  status and open now include the same `--config` the dashboard's terminal actions
  pass, so a copied command reads the configuration the extension inspected. Paths
  with spaces or quotes are shell-quoted.
- The update-check question on project opening is now a notification instead of a
  dialog, and still lists what is contacted and what is never sent. **Not Now** asks
  again a week later; only **Don't Ask Again** stops asking. Previously both turned
  update notices off for good. **Rehearsal: Configure Update Checks** still asks in a
  dialog.
- The dashboard's Core badge now says what actually happened (checking, not
  installed, not inspected, check timed out, check cancelled or check failed). It no
  longer reports "not installed" after Restricted Mode, a timeout or a crash.
- When Rehearsal isn't installed, the Projects view now says so, matching the
  dashboard. With no folder open, the view shows an **Open Folder** button.
- The dashboard has one name everywhere: **Rehearsal Dashboard**.
- A failed project check now says why: the dashboard and Projects view show the cause,
  exit code and a next step for every failure. Rehearsal's own error text stays in the
  output channel, which also logs the last lines Core wrote to stderr with credentials
  and tokens masked. A Core crash with no result is reported as a failed process
  rather than malformed JSON.
- The "Get started with Rehearsal" walkthrough appears in VS Code again. Its steps
  now include the media VS Code requires, the first step has an Open Folder button,
  and the folder and dashboard steps are checked off when you do them. The dashboard
  step now calls it the Rehearsal Dashboard, like the rest of the extension.

## 1.1.1 — SQLite 3.54.1

- Review SQLite projects on VS Code 1.149, whose Node.js bundles SQLite 3.54.1, with
  Core 2.7.0 or later. Starter accepts the SQLite versions Core qualifies (3.53.4 and
  3.54.1); other versions stay refused.
- Keep existing SQLite baselines usable after VS Code or Node.js updates SQLite. A
  baseline created with one qualified SQLite version no longer blocks the overview on
  another.
- "Show equivalent CLI command" hints now show `npx @rehearsal-db/core …`. Outside a
  project that installs Rehearsal, a bare `npx rehearsal` can fetch an unrelated npm
  package. Terminal actions are unchanged.

## 1.1.0 — Offline review

- With compatible Core 2.6, keep validated PostgreSQL and Supabase configuration,
  baseline and migration metadata available before runtime setup is complete.
- Keep **NOT READY**, live database state and recorded proof distinct. Runtime
  actions remain unavailable until readiness is proven; older Core versions retain
  their existing setup guidance. SQLite keeps its separate readiness checks.

## 1.0.0 — Stable Starter

- Graduate Starter from the product-wide Preview label while retaining the free
  license, best-effort support and existing compatibility limits.
- Follow stable extension updates; Prisma 8 RC and WSL 2 retain their separate
  qualification limits.

## 0.1.33 — Update notices

- Make available CLI and extension updates clear in the update notice, with links
  to their release notes and update instructions.

## 0.1.32 — Clearer documentation

- Shorten the README and workbench guide, consolidate reference information, and
  remove internal development records from public documentation.
- Clarify privacy, support and release guidance; identify the Prisma 8 integration
  as an RC profile alongside retained Prisma 7 support.
- Add privacy regression coverage to the existing documentation checks.
  Runtime behavior and dependencies are unchanged from 0.1.31.

## 0.1.31 — Prisma 8 compiled graph review

- Add separate negotiated Prisma 8 rc.25 graph identities and format 7 baseline review alongside existing Prisma Migrate 7.10.1 and Drizzle support.
- Preserve Core-verified graph order and bind the reviewed baseline prefix to current candidate evidence. Hash identities are never displayed as timestamp versions.
- Keep SQL Insights and direct SQL navigation unavailable for compiled operations. Core owns execution; the editor does not load Prisma configuration or author TypeScript.
- Require Core 2.4.0 and its independent Prisma 8 capability. Existing Prisma 7.10.1, Drizzle and SQLite workflows retain their separate contracts; qualified host scope is recorded with each release.

## 0.1.30 — Documentation and support links

- Repair the Marketplace's Detailed guide link and use public documentation links
  that also work from the installed extension README.
- Refresh bundled privacy, security and support links, retaining the free Starter
  license, no-telemetry boundary and existing platform qualification limits.
- Runtime behavior and dependencies are unchanged from 0.1.29.

## 0.1.29 — SQLite file workflows

- Target Core 2.3.0 for SQLite capabilities, versioned baselines and opaque owned-file status
  independently from PostgreSQL/Supabase features. SQLite views avoid container,
  Auth/Storage and PostgreSQL-only inspection.
- Describe SQLite enable/pause/discard as file lifecycle operations. Preserve
  actionable readiness failures when VS Code's runtime lacks the qualified binding;
  no Node installation or runtime switch occurs automatically.
- Show the confirmed SQLite target in Configuration while keeping static discovery
  suggestions separate. Existing PostgreSQL/Supabase contracts retain their meanings.
- Keep missing or invalid configuration in setup guidance with capability-aware Core.
  Read discovery and Doctor before configuration-dependent capabilities or container inspection.
- Preserve PostgreSQL/Supabase readiness and resource guidance with their existing Doctor reports.

## 0.1.28 — Update recovery

- Explain blocked automatic extension updates and open the relevant native Extensions
  or Settings view, with a path back to Rehearsal.
- Recover abandoned reservations only with current ownership and loaded-installation
  proof; preserve live, malformed, changed and uncertain installation state.
- Preserve rewritten or replaced temporary VSIX and lock files using both content
  hashes and file identity, including rapid same-size changes on Windows.
- Keep Core and extension update consent separate, verify official artifact origin,
  and retain recovery after uncertain installer outcomes.

- Make shipped Starter capabilities easier to discover in the README, with links
  to the complete released-capability catalog and separate public roadmap.
- Require README and documentation updates with every release, and verify the
  published pages before marking a release complete.

## 0.1.27 — Drizzle journal review

- Review explicit PostgreSQL Drizzle Kit 0.31.11 / ORM 0.45.4 / pg 8.23.1 journal identities and format 4 baselines through the public Core contract. Preserve journal order and exact SQL bytes without rewriting migrations.
- Open exact reviewed SQL inputs and optional static findings with current candidate/identity/hash checks. Older or unsupported Core contracts refuse native review with update guidance.
- Keep native migration execution in Core. The reviewed native editor scope is PostgreSQL 17 on Ubuntu 24.04 x64 with Node 24 and VS Code 1.143.0; other SDK/host combinations remain unqualified.

## 0.1.26 — Native migration review

- Understand opt-in Core Prisma 7.10.1/PostgreSQL migration paths and format 3
  baselines while preserving strict SQL history validation.
- Keep source navigation bound to the full native path and exact reviewed bytes;
  the extension continues to use Core for migration execution.
- Qualify native Prisma review for PostgreSQL 17 on Ubuntu 24.04 x64 with Node 24
  and VS Code 1.143.0; other SDK/host combinations remain unqualified. Core 2.0.x
  and earlier do not provide this native migration capability.

## 0.1.25 — VM shutdown and Back navigation

- Target core 2.0.0 for the new engine controls. Review its changed default lifecycle
  behavior before a manual upgrade from 1.x; automatic CLI updates never cross majors.
- Keep primary button boundaries visible in high-contrast themes.
- Add a persistent VM state and shutdown control, separate from stopping project
  services. Review every affected workload and confirm the whole-VM shutdown before
  dispatch; database volumes, baselines and recovery files are not selected for deletion.
- Keep VM reviews beside the dashboard to preserve unsaved forms, including projects
  without a validated configuration. Back to Rehearsal returns to the original editor
  group and remains unavailable while apply is pending.
- Initially qualify VM shutdown for macOS arm64 with Colima 0.10.3, its VZ backend
  and default profile. Other setups show explicit unsupported or unknown guidance;
  confirmed shutdown requires both the stopped profile and verified VM process exit.

## 0.1.24 — Migration Insights and environment comparisons

- Add optional, free static Migration Insights with core 1.2.0: bounded destructive
  SQL warnings, explicit unknown coverage and exact unchanged-file navigation to
  lexical findings. No warning is a syntax-validity or safety verdict. Analysis
  starts no database, edits no SQL and never applies a migration.
- Keep ordinary review/rehearsal available when optional analysis is absent or
  unavailable. Refuse stale, changed, redirected or dirty source inputs and bound
  repeated navigation requests.
- Accept core-owned impact-measurement Activity receipts without treating a
  read-only measurement as a migration or application-proof result. Actual
  aggregate measurement remains the explicitly confirmed core CLI workflow.
- Compare current/retained environment evidence and export reviewed JSON or Markdown
  to an explicitly chosen destination. Preserve cancellation, unsupported/unknown
  evidence, data and existing files; historical receipts are not fresh verification.
- Retain the free Starter license, independent automatic-update consent and existing
  platform boundaries. Native Windows database execution, new hosted services and
  paid features are not added by this release.
- Patch a development-only publishing-tool authentication dependency; no Azure SDK
  or new network behavior is added to the installed extension.

## 0.1.23 — Configuration review recovery

- Identify invalid structured fields and numeric ranges before opening a review.
  Keep native form constraints and editor validation aligned; never echo proposed
  values or raw provider errors.
- Explain stale configuration reviews without reverting saved or unsaved edits.
  Disable Apply, focus Close, and direct the user to refresh and review current source.
- Retain complete core validation, exact-diff consent, file-identity checks and generic
  redaction for unknown failures. No database action or automatic retry is added.

## 0.1.22 — Actionable migration failures and a clearer tutorial handoff

- Show core-owned, redacted migration failure explanations and recovery suggestions
  in Activity after refresh or reopening the dashboard. Distinguish recognized syntax,
  schema, constraint, permission and connection failures from genuinely unknown causes;
  do not parse terminal output or expose SQL, row values or provider details.
- Open an exactly matching, project-local attempted migration input from its failed
  receipt. Recheck trust, file identity and bytes; refuse changed or dirty files and
  symlink redirects. An attempted input is not a proven SQL error location, and no line
  or column is guessed. SQL is shown only in the native editor, not copied into reports.
- Explain external npm package links with a specific repair action instead of a generic
  project-check failure. Install a project-local copy with `--install-links` or a reviewed
  package, then refresh; do not reset the baseline or weaken the repository boundary.
- Separate active Rehearsal commands, recorded run/proof outcomes and a database that
  simply remains running. Historical proof is not fresh verification of current bytes.
- Give database-only tutorial projects database verification/review next steps rather
  than requiring an application launch. Recognize configured CLI proof independently
  from HTTP readiness, and retain unknown, failed and unconfigured states honestly.
- Target core 1.0.2 for the new diagnostic receipts and tutorial failure/fix guidance.
  Older supported cores retain their existing contract and cannot supply those new
  details. macOS/Linux support and the Windows WSL 2 compatibility-preview boundary
  are unchanged; native Windows database execution is not newly supported.

## 0.1.21 — Native Windows dispatch correction

- Refuse foreground project commands on native Windows before terminal creation or
  dispatch, including while inspection is loading or a ready-state shortcut is visible.
  An older core package cannot bypass that extension-host boundary; use the documented
  WSL 2 Linux workspace instead.
- Supersede the immutable 0.1.20 GitHub preview without changing its bytes, tag or
  checksum. The canonical extension identity and free Starter license remain unchanged.

## 0.1.20 — Platform compatibility candidate

- Distinguish native Windows from a Windows desktop running the extension in a WSL 2
  Linux host. Refuse native Windows inspection before a CLI child launches, with an
  actionable Linux-workspace/Remote-WSL path instead of unsafe cleanup assumptions.
- Verify compiled adapter behavior on real Linux/macOS Intel/macOS ARM/Windows Node
  runners, retaining actual POSIX process tests and a genuine Windows refusal canary.
  Preserve existing protected check names; no new publication authority or branch gate.
- Document the WSL compatibility preview, Linux-filesystem requirement and separate
  native-editor/database evidence limits. Other remote, mobile and unlisted systems are
  not silently relabeled supported by a passing Node or controller test.

## 0.1.19 — Canonical Rehearsal DB identity

- Use Marketplace display name **Rehearsal DB** and canonical extension ID
  `rehearsal-db.rehearsal-db`, retaining the Rehearsal workbench brand and free Starter
  terms. Canonical GitHub assets are named `rehearsal-db-0.1.19.vsix`.
- Require a one-time explicit migration from `rehearsal-db.rehearsal`: finish commands,
  save work, uninstall the legacy extension, reload, then install the verified canonical
  package. Canonical activation refuses while VS Code still reports the legacy ID;
  inactive is not evidence that an extension is disabled.
- Validate automatic updates against only the canonical artifact name and embedded
  identity. Legacy 0.1.18 remains available with unchanged bytes and checksums; its old
  artifact-name filter does not automatically rename or replace the installation.
- Preserve project configuration, keys, baselines, database data and shared user settings.
  Do not copy private per-extension view state, activity history or metadata-check consent,
  and do not automatically remove or disable an existing installation.

## 0.1.18 — Free Starter preview with automatic updates and usability fixes

This release includes the previously local 0.1.13–0.1.17 improvements below.

- Add separate, initially off extension and CLI automatic-update checkboxes to a readable
  update prompt, with machine-scoped user settings and explicit revocation.
- Verify official VSIX bytes, checksum, identity and compatibility before VS Code installs
  them; preserve the running editor session and never force reload.
- Update compatible registry-backed npm CLI packages only with separate consent, exact
  dependency/lock identity, idle coordination and install scripts disabled.
- Confirm reviewed configuration saves from exact on-disk bytes, including editor
  auto-save and hidden-document closure, without reapplying an already saved edit.
- Open the bundled Starter license in both packaged VSIX and source installations.

## 0.1.17 — Readable review candidate

- Keep configuration diffs readable in a non-modal review tab with explicit Apply,
  Cancel, saved state and Return to project; no dialog covers the diff.
- Count only actual name/protection changes and retain unchanged literal formatting.
- Preserve bounded, source-bound form drafts and focus when returning from review.
- Give image cleanup and long-running environment reviews the same readable details
  before their existing final destructive confirmation.
- Clarify database and Storage data loss in whole-project discard confirmation.

## 0.1.16 — Resource spacing candidate

- Keep inventory actions in one wrapping group so adjacent rows retain their gap.
- Fit baseline identifier backgrounds to their content while preserving narrow-card
  wrapping; use the correct singular version count.
- Separate empty-state recovery buttons from their explanatory text.

## 0.1.15 — Resource pagination candidate

- Paginate environments, data volumes, images and other-project containers instead
  of showing the full engine inventory in one long page. Start with five cards per
  list, with independent page controls and a 5/10/25 page-size choice.
- Bound target summaries and retained baseline versions with the same independent
  paging controls, including baseline evidence in Data & auth.
- Filter and sort the complete inventory before paging; preserve selections and
  environment drafts across pages. Bulk image selection affects the current page
  only, with off-page selections explicitly counted and cleanup protections intact.

## 0.1.14 — Terminal startup candidate

- Allow up to five seconds for native shell integration, dispatching as soon as it
  arrives and rechecking it after final authorization before using compatibility mode.
- Distinguish a running command, unavailable completion evidence and a finishing
  project refresh in recovery guidance and bounded diagnostics. Unknown completion
  still cannot authorize terminal reuse.

## 0.1.13 — Active sandbox and terminal candidate

- Distinguish sandbox startup, hands-on use, cleanup and missing phase evidence.
  Explain that project inspection is on hold rather than the application paused.
- Open an explicitly entered loopback application address from Overview without
  another CLI command, invented port or stale configuration claim.
- Patch session-state text and progress in place, retaining address input, focus,
  navigation and scroll. A five-minute monitoring limit no longer becomes a false
  project failure; one actual inspection reconciles the session without more polling.
- Reuse the extension-owned project terminal after a confirmed exit and directory
  check. Busy, unknown-exit and manually occupied terminals remain protected.
- Keep cancellation bound to the exact activity and shell execution, and prevent an
  abandoned project inspection from overwriting newer active-operation evidence.

## 0.1.12 — Released version-header preview

- Show the loaded extension version at the top right, separately from the project's
  Rehearsal core version. Confirmed newer releases show installed → newest.
- Keep update availability visibly unknown until an existing consented release
  check succeeds; checking, offline and failed checks never imply currentness.
- Update only the version badge when release evidence changes, preserving navigation,
  focus, scroll and form state without flashing or reloading the dashboard.
- Keep the badge visible in compact windows. Existing opt-in checks, explicit
  installation approval, free Starter terms and core safety boundaries are unchanged.

## 0.1.11 — Released active-session guidance preview

- Explain that project checks are paused while an operation owns the workspace,
  rather than treating temporarily unavailable facts as missing setup or a failed
  baseline. Persistent sandbox sessions direct users to their owning terminal.
- Preserve unknown facts, the complete free Starter grant, existing safety controls
  and command contracts.

## 0.1.10 — Released Free Starter preview

- License every included editor feature indefinitely at no charge for personal and
  commercial development, without an account, payment card, trial or activation.
- Match the manifest, support information and release checks to free Starter use.
  Future optional Pro terms cannot reduce the rights granted for this version;
  previously accepted orders and Rehearsal core's MIT license remain unchanged.
- Separate and wrap the baseline-scope counts in Data & auth instead of running
  the included-table, excluded-table and schema totals together.
- Keep the existing editor features and runtime/safety behavior unchanged.
  Marketplace publication, paid offers and billing remain separate decisions.

## 0.1.9 — Released technical preview

- Disable unavailable comparison controls and explain loading, operation recovery,
  missing evidence and a single available entry without implying equality.
- Compare distinct entries by default and preserve the displayed case of exact
  candidate identifiers.
- Distinguish busy, idle, unsafe and unavailable activity indicators instead of
  showing unsafe or missing activity as successful or idle.
- Package only approved public runtime files and reject unexpected archive paths
  before installation, keeping generated test evidence and private fixtures local.

## 0.1.8 — Superseded technical preview candidate

- Offer consent-based update reminders separately from minimum CLI compatibility,
  with manual checks, daily opening-session checks and defer/skip/disable choices.
- Review exact core dependency updates through the existing project terminal flow;
  preserve custom candidates and open VSIX release guidance rather than silently
  replacing a global extension installation.
- Clarify customer installation and dashboard access, and bind configuration-review
  evidence to the exact tested core artifact and refusal categories.

## 0.1.7 — Technical preview candidate

- Refuse baseline scope evidence whose provider disagrees with its separately
  reviewed target, including independent baseline inspection responses.
- Refuse migration views whose target, baseline, ordered files, counts or digests
  disagree with the separately inspected candidate set. Historical entries must
  precede the complete candidate or applied suffix.
- Use one filter/sort implementation for the workbench and installed-contract
  checks. Disclose the 1,000-checkmark memory limit without truncating migrations
  or changing their execution order.
- Sort by descriptive migration name independently of its version prefix, and
  retain keyboard focus on review checkboxes through a project refresh.
- Reject raw URL control characters and empty query/fragment delimiters in local
  endpoint input; browser, readiness and provider callback fields stay separate.
- Validate compiled webview initialization after every maintained build check,
  including helpers serialized from CommonJS output.

## 0.1.6 — 2026-10-16

- Keep terminal outcomes tied to the exact Rehearsal shell execution, not another
  command in the same terminal. Missing exit evidence remains visibly unverified
  across reloads instead of disappearing from activity history, including older receipts.
- Coalesce repeated cancellation requests and recheck terminal ownership and
  workspace trust after approval, before closing anything.
- Label the CLI's confirmed cancellation exit code `130` as cancelled rather than failed.
- Abort pending cleanup-observation reads when workspace trust or presence is lost.
- Recheck the project, dashboard, trust and inspection before exporting a report.
  Exports require a chosen local file, coalesce repeated requests, and show safe
  recovery guidance if the destination cannot be written.
- Keep one configuration review active per project and verify the exact document
  again after saving. Changes made by another editor action are never silently
  reverted or announced as the approved result.
- Refuse expression-based default exports, including operators, property access
  and extra wrapper arguments, instead of editing the wrong literal object.

## 0.1.5 — 2026-10-15

- Complete environment selection with core-owned presence, receipt-compatibility and
  long-running review classifications. Inspection stays read-only; age does not prove
  inactivity and writer-version differences do not prove runtime incompatibility.
- Correct retained-data labels: stopping after a run does not make database or Storage
  volumes temporary. Missing verification no longer means an environment was never created.
- Preserve explicitly selected configured targets when runtime status is unavailable,
  and cover complete reviewed profile saving and multi-root selection isolation.
- Keep safe, core-owned environment and profile inspection available before baseline
  readiness, without bypassing endpoint guards or claiming a verified runtime.

## 0.1.4 — Environment provenance and evidence bounds

- Adds optional per-target runtime provenance to **Inspect environment**: recorded
  restore-writer version, baseline generation and data checksum, candidate migration
  digest, and configured loopback ports. The inspecting package version is separate;
  legacy receipts remain unknown rather than borrowing current values.
- Labels receipt facts as recorded, not freshly verified. Configured ports are not
  listening-port checks, and container/volume timestamps do not prove user inactivity.
  Named profiles remain views of configured targets, not additional database copies.
- Preserves aggregate evidence while bounding export detail to 1,000 readiness checks,
  32 runtime targets and 1,000 baseline generations. Exports identify omitted detail
  instead of silently truncating it.
- Clarifies public GitHub source and VSIX prerelease availability. Marketplace
  publication, billing and a paid launch remain separate approval gates.

## 0.1.3 — Resource and evidence workbench candidate

- Adds browsable environments, persistent volumes, shared images and other projects,
  with search, sorting, protection, friendly labels and exact image-cleanup review.
- Adds ordered migration history, filterable review checklists, named display profiles,
  and structured configuration proposals. View selection never changes execution scope.
- Reviews privacy, authentication and sampled-baseline evidence; compares aggregate
  environments and exports bounded, redacted reports to an explicit destination.
- Shows core-owned stages and receipts. Live observation is bounded to editor-started
  actions and stops on completion, disposal, trust loss or timeout.
- Fixes dashboard flashing during live operations: progress updates in place without
  reloading the page or resetting navigation, focus, scroll or expanded evidence.
- Opens a newly selected workbench page at its top, without jumping on same-page
  selections or live progress updates.
- Makes small colored labels readable in light themes using separate adaptive text
  tokens; chart colors, status dots and focus indicators keep their original colors.
- Keeps cancellation above live progress instead of burying it below receipt history.
- Rechecks project trust, configuration identity and local-file ownership throughout
  configuration approval; changed or redirected files refuse without being saved.
- Opens configuration reviews as bounded, read-only in-memory diffs, without unsaved
  Untitled tabs. Insertions no longer make unchanged following settings look replaced.
- Proposes only changed simple-form values, preserving absent default settings. Restoring
  a form clears its draft state without discarding another form's unsaved changes.
- Preserves eligible selections, focus and unsaved forms across refreshes; hides filtered
  content correctly and guides missing application launch settings.
- Applies the configured inspection timeout to version checks too, avoiding a hidden
  five-second cutoff on slow filesystems.
- Keeps browser-address edits separate from reviewed application health-check URLs.
- Adds reviewed foreground idle controls; your application must supply the explicit
  activity signal. Missing signals do not trigger shutdown.
- Retires owned inspection descendants even when their launcher exits first.
- Refreshes automatically when an explicitly selected custom-named config changes;
  replacing that selection disposes its old watchers.
- Starts report export in the current workspace with a bounded, path-safe filename.
- Requires VS Code 1.101 or newer for its Node.js 22 extension host.

Native-host accessibility and commercial release approval remain separate gates. No
telemetry, hosted control plane, automatic billing or individual volume deletion is added.

## 0.1.2 — Automatic dashboard entry

- Opens the Rehearsal dashboard automatically once for a trusted single-folder project.
- Adds an explicit **Open Rehearsal dashboard** action at the top of the Projects view and
  replaces the ambiguous layout toolbar icon with a dashboard button.
- Adds `rehearsal.openDashboardAutomatically` for users who prefer manual opening.
- Replaces clipped compact tabs with an accessible navigation menu that works with mouse
  and keyboard input, preserves focus, and keeps every destination usable in narrow editors.
- Improves the tablet breakpoint and minimum-width summary layout so labels and status text
  remain readable instead of being truncated.

## 0.1.1 — Automatic project refresh

- Automatically refreshes the project Tree View and open workbench when another terminal
  changes the project manifest, package-manager lockfile, installed Rehearsal package, or
  known configuration file.
- Coalesces package-manager write bursts and disposes project watchers when folders close.
- Removes the need to reload the VS Code window after updating `@rehearsal-db/core`.

## 0.1.0 — Commercial preview candidate

- Added the project-aware Environment Workbench with seven focused destinations.
- Added safe project discovery, readiness, baseline, migration, runtime, and activity views.
- Added migration search, filtering, sorting, review state, and exact-digest context.
- Added target/profile views, retained baseline generations, and loopback app controls.
- Added bounded configuration proposals with exact diff and concurrent-edit protection.
- Added privacy-safe Markdown/JSON reports and extension-owned cancellation.
- Added explicit core update guidance and isolated packaged-install verification.
- Added bundled privacy, support, and license documents plus local editor-state reset.

This preview does not add telemetry, hosted database access, billing, or automatic license
activation. Rehearsal core remains a separate MIT-licensed package and safety engine.
