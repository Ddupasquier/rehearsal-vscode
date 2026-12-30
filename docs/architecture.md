# Architecture decisions

**Audience: extension contributors.** This guide owns module responsibilities and
implementation contracts. User workflows belong to the [workbench guide](extension-guide.md),
public CLI verification to [CLI contracts](cli-contract-report.md), and delivery
controls to the [release runbook](commercial-release-runbook.md).

- [Repository layout](#repository-layout)
- [Identity and runtime foundation](#product-identity)
- [UI and accessibility](#editor-experience-and-accessibility)
- [Runtime and updates](#runtime-boundary)
- [Static Migration Insights](#optional-static-migration-insights)
- [Storage and exports](#trust-privacy-and-storage)
- [Native migration adapters](#drizzle-journal-review-candidate)

## Repository layout

Source folders identify the product area first, then the responsibility within it:

| Product area         | Child folder  | Responsibility                                                            |
| -------------------- | ------------- | ------------------------------------------------------------------------- |
| `src/workspace/`     | `inspection/` | Project discovery, snapshot assembly and refresh scheduling               |
|                      | `tree/`       | Native Projects tree model and provider                                   |
|                      | `dashboard/`  | Dashboard lifecycle, rendering, live DOM updates and bundled documents    |
|                      | `actions/`    | Reviewed action catalog and dispatch                                      |
|                      | `state/`      | Local preferences, activity history, form drafts and view state           |
| `src/runtime/`       | `transport/`  | CLI child transport, supported host runtime and loopback endpoints        |
|                      | `operations/` | Active-operation monitoring, progress and completion                      |
|                      | `engines/`    | Core-owned engine status and reviewed VM shutdown contracts and views     |
|                      | `resources/`  | Resource inventory contracts, filters and pagination rendering            |
|                      | `reports/`    | Environment comparisons, verification exports and baseline shape evidence |
| `src/migrations/`    | `review/`     | Migration-plan validation, display filtering and review rows              |
|                      | `source/`     | Exact-input file reading and reviewed source navigation                   |
|                      | `insights/`   | Optional static finding contracts and presentation                        |
|                      | `failures/`   | Recorded failure diagnostics and attempted-input provenance               |
|                      | `native/`     | Qualified native migration identity and tool-binding contracts            |
| `src/updates/`       | `advisory/`   | Optional release metadata checks and Core compatibility                   |
|                      | `automatic/`  | Separate update opt-ins, scheduling and verified extension installation   |
|                      | `identity/`   | Extension identity, legacy migration and project installation identity    |
|                      | `prompts/`    | Update review panels, preferences and installed/newest presentation       |
| `src/configuration/` | `editing/`    | Literal-source proposals and reviewed configuration edits                 |
|                      | `forms/`      | Configuration controls and changed-value projection                       |
| `src/review/`        | `contracts/`  | Shared scope/auth review and stale-stop validation                        |
|                      | `panels/`     | Shared approval panel lifecycle and escaped review rendering              |

`src/configuration/configuration_contract.ts` remains the configuration area's shared
metadata and numeric-bounds contract. Tests mirror these child folders under `tests/`;
fixtures and evidence checks live beside the responsibility they verify. Cross-domain
CLI contracts stay in `tests/contracts.test.ts`. Native, build and package verification
tests retain their separate parents.

Within the dashboard, `workspace_view.ts` composes HTML, while `workspace_controller.ts`
serializes its existing browser interaction and domain helpers. The pure
`workspace/state/workspace_guidance.ts` selects status and journey presentation;
it keeps current database state separate from recorded rehearsal and proof evidence.
`workspace/state/count_label.ts` writes a count with its unit in the singular or the
plural for every view rendered by the extension; the packaged browser scripts keep a
singular label beside each plural one for the counts they rewrite.
`workspace/state/glossary.ts` owns the reader-facing names for Rehearsal's pieces and
the one line that explains each; [Dashboard words and fingerprints](#dashboard-words-and-fingerprints)
covers its rules. Existing domain views remain the owners of their specialized markup
and scripts.

| Automation parent       | Responsibility                                          |
| ----------------------- | ------------------------------------------------------- |
| `scripts/build/`        | Compatible flat runtime output                          |
| `scripts/native/`       | Stable native launchers, drivers and synthetic fixtures |
| `scripts/preview/`      | Loopback workspace and theme previews                   |
| `scripts/verification/` | Package, controller, platform and Lab verification      |

Script entry paths stay stable for the independent Lab and existing developer commands;
source nesting does not create forwarding wrappers or another launcher owner.

`src/extension.ts` remains the activation entry point; `src/contracts.ts` owns shared
snapshot types. Tool configuration and public documents keep their conventional paths.
Tests and verification automation are excluded from the installed extension.

Source folders do not change the installed layout: the build compiles TypeScript and
then maps modules, declaration references and source maps to flat `dist/src/` files.
`dist/src/extension.js`, manifest commands and the strict VSIX allowlist stay stable.
The mapper refuses ambiguous names, missing or escaping targets and unsupported module
loads before replacing generated output. It pads rewritten import literals to preserve
subsequent source-map positions and rebases original source paths. Generated output is
never edited manually or used as a second source owner.

## Fresh fixture adapter verification

`scripts/verification/verify-test-lab.ts` inspects an explicitly prepared, parent-owned
Lab workspace. Its private manifest binds the workspace snapshot, PostgreSQL configuration,
expected resource identity and allocated loopback application address to one exact Core
archive. The reviewed Lab parent owns preparation, archive extraction, lifetime and cleanup;
the verifier independently checks the archive hash and every published Core file in both
installations against that parent's bounded payload inventory. npm may install a separate
compatible dependency beneath Core when an application's dependency version differs.
Only a canonical, nonsymlink direct `node_modules` directory is separated from the Core
payload; extra files elsewhere, changed payload bytes and redirected dependency roots
still refuse. Dependency subtrees remain parent-managed and are outside this Core-payload
proof. The adapter's workspace-relative package location must identify that same direct
installation. This is an explicit producer trust boundary, not an independent
archive-extraction proof or a hostile-process sandbox.

The read-only check retains the 10,003-row baseline, active and retained generations,
activity, runtime, resources and discovery assertions, plus clean-room Library setup
guidance. It validates confined canonical storage and baseline links, and neither installs
dependencies nor prepares a runtime. Lab invokes it before PostgreSQL teardown in the two
fresh shaped acceptance rounds. Packaged native UI, rendering/accessibility, installation
and offline behavior have their own checks.

## Product identity

`package.json` owns the version, engine ranges, publisher `rehearsal-db`, and
canonical ID `rehearsal-db.rehearsal-db`. Marketplace uses **Rehearsal: test database
migrations**, because display names must be unique there and plain **Rehearsal** is
taken; workbench labels and commands use **Rehearsal**. `private: true` prevents npm
publication, not VSIX packaging or public GitHub visibility.

The [installation guide](https://ddupasquier.github.io/rehearsal-db/vscode/) owns
channels and installation. The [release runbook](commercial-release-runbook.md)
owns separate artifact, Marketplace, and paid-launch approval.

### Legacy identity migration

Activation checks VS Code's registry before registering commands, watchers, or
schedulers and refuses coexistence with `rehearsal-db.rehearsal`.
`isActive: false` is not evidence that an installed extension is disabled.
Canonical metadata/archive validation accepts only the canonical publisher/name
and `rehearsal-db-<version>.vsix`; the legacy asset filter cannot silently migrate it.

Private identity-scoped storage is not imported. Shared user settings, including
update flags, stay unchanged; configuration, keys, baselines, and runtime data are
outside the migration. The [migration guide](extension-guide.md#move-from-a-preview-through-0118)
owns the explicit uninstall/reload/install flow. Historical artifacts stay immutable.

## Technical foundation

- Strict TypeScript emits CommonJS for desktop VS Code. Manifest engine ranges
  are authoritative; the host supplies the Node used for inspection.
- Native Tree View and commands lead into a framework-free `WebviewPanel`.
  Packaged styles/assets and a fresh script nonce are the only CSP permissions.
  Restricted command links use opaque, panel-lifetime tokens; absolute workspace
  paths never enter HTML.
- Pure contract/process/state tests use Vitest's bounded workers. Installed-package,
  platform, database, native editor, and accessibility evidence are separate;
  [verification entrypoints](cli-contract-report.md#maintained-verification-entrypoints)
  and the release runbook own those checks.
- macOS/Linux use the POSIX transport. Native Windows refuses before CLI child
  launch. WSL requires the Linux extension host, runtime, and filesystem; it is a
  compatibility preview. [Compatibility](https://github.com/Ddupasquier/rehearsal-db/blob/main/COMPATIBILITY.md)
  owns qualified hosts and narrower database/ORM limits. Unit/controller checks
  do not establish native editor or WSL GUI acceptance.

## Editor experience and accessibility

The seven destinations share semantic HTML, VS Code theme tokens, standard focus
and keyboard behavior, and progressive disclosure. The workbench makes no network
request and owns no independent project state. Every icon has a plain-language
label; color alone never communicates status. English is the reviewed language;
keep user strings extractable.

Layout uses shared spacing, wrapping action groups, and card/container queries.
Controls shrink within their parent; technical values wrap. Check the 300px minimum,
intermediate widths, wide views, text enlargement, themes, keyboard/focus, and
reduced-motion states. Small semantic text uses 25% accent/75% foreground with a
4.5:1 modeled contrast minimum. Rendered/custom-theme acceptance remains separate
from CSS or numeric tests.

A trusted single-folder project opens the dashboard once per host session after
successful inspection. Closing it is respected; multi-root opening stays explicit.
The labeled Tree entry/title action remains available, and
`rehearsal.openDashboardAutomatically` disables automatic opening.

Configuration, image-cleanup, and stale-stop reviews share escaped, non-modal,
read-only review panels. Limits are 16 reviews, 2 MiB each, 8 MiB total; overflow
refuses rather than evicting active reviews. Explicit Apply follows an exact diff;
destructive actions retain their final native confirmation. Unchanged suffixes
align in diffs. VM reviews open Beside; other callers default to Active. Return
navigation is bound to the owning workspace/panel and disabled while apply is pending.

### Dashboard words and fingerprints

Dashboard text uses the names in `workspace/state/glossary.ts`: pending migrations,
approval code, fingerprint, verified record and privacy rules, where Core says
candidates, candidate digest, SHA-256, verified receipt and sanitization policy.
`termMarkup` gives a term its explanation on hover. Each page ends with one collapsed
`glossaryNoteMarkup` note built from that page's `PAGE_TERMS`; it is the keyboard and
screen-reader path, so a term added to a page joins that list. An explanation that
replaces a Core name keeps that name, so readers can match the CLI and Core's
documentation. The [workbench guide](extension-guide.md#words-the-dashboard-uses) repeats
the same sentences.

The renaming is presentation only. Snapshot and report field names, message types,
configuration keys and CLI arguments are unchanged. In the JSON report, only the text a
person reads follows the dashboard: comparison labels, the comparison's limitation
sentences and one planned-check sentence. Text that Core supplies is shown as Core wrote
it, and the diagnosis sentences in `migrations/failures/migration_failure.ts` are a
verbatim contract with Core's output: rewording them here would reject every diagnosis.

A value matching `COPYABLE_VALUE` (one SHA-256, alone, behind `sha256:` or ending an
image reference) renders through `copyableValueMarkup`: its first 12 hexadecimal
characters, the whole value in `title`, and a `data-copy-value` button. The page posts a
closed `copyValue` message that carries only that value. `parseWorkspaceMessage` applies
the same pattern before the host writes `vscode.env.clipboard`, and the host answers
`valueCopied`. The page then labels the matching buttons Copied and says so in
`#copy-status`. It keeps no timer; the next copy or live update restores the label. A
page shows the approval code once: in the reviewed migration list when Core's plan
renders, otherwise in the Migrations heading. Compared fingerprints use the same form,
and one that is equal on both sides is shown once.

`workspaceScopeSummary` in `workspace/state/workspace_view_state.ts` is the only owner of
the sentence that says what the display scope shows. It is self-contained, so
`workspace_controller.ts` embeds its source and the page rewrites the same words.

Live progress updates stay on the allowlist in `workspace_live_update.ts`. For a recent
command's ID it admits one button shape: `type="button"`, a 64-character hexadecimal
`data-copy-value`, and an `aria-label` that reads "Copy the full" and a name. `title` is
admitted on `code` for the same kind of value. Any other button, attribute or value
still refuses the whole update.

### Update reservation ownership

`updates/automatic/extension_update_reservation.ts` owns the exclusive local lock.
Its versioned record binds canonical storage, local owner, nonce, creation identity,
and pre-install versus installer-dispatched phase. Recovery requires a dead owner
and unchanged actively loaded installation before dispatch, or a loaded exact target
proving completion. A newer registry descriptor alone is insufficient. Unknown,
foreign, malformed, replaced, or dispatched-but-rejected state preserves recovery.

Temporary VSIX and lock cleanup requires matching creation/change identity and
recorded SHA-256, not timestamps alone. Changed files and redirects remain untouched.
POSIX reads require the current UID and owner-only mode. Windows binds account,
platform, and storage context without treating mode bits as ACL ownership; held-file
identity checks remain mandatory without assuming POSIX flags.

## Runtime boundary

### Visible VM shutdown

`containerEngineLifecycle: 1` enables configuration-independent `engine status --json`.
`engine_lifecycle_contract.ts` validates bounded status, review, and results;
`engine_lifecycle_view.ts` keeps selected-engine and Colima-profile state separate.
The control remains discoverable with specific guidance when support is unavailable.
An unreachable engine is not evidence of a stopped VM.

Core owns backend qualification, workload/VM identities, coordination, and graceful
digest-bound shutdown. The editor never calls engine tools or selects force, deletion,
or a global context switch. Explicit impact review and final native confirmation
allow one bounded JSON mutation through the process adapter, with fresh manifest/bin,
version, workspace, trust, and activity checks. Its in-flight slot blocks conflicting
terminal dispatch. Timeout/cancellation after dispatch remains uncertain.

Confirmed shutdown requires positive profile-stopped and exact VM-process-absent
evidence. Already-stopped without a process binding is partial evidence. Engine
messages patch only closed state/reason/eligibility fields, retaining form nodes,
focus, and scroll. No polling service or persisted raw result is added.

### Optional release advisories

`update_advisory.ts`, outside passive inspection and the webview, owns consented
npm/GitHub metadata requests. Opening checks coalesce at most daily per opted-in
workspace. Requests have a five-second deadline and 128 KiB response cap; redirects,
cookies, authentication, and project data are excluded. Stable installations receive
no prerelease recommendations. Offline or invalid metadata stays unknown.

The header distinguishes loaded extension, installed Core, and consented newest-version
evidence. Fixed-node updates preserve progress, focus, scroll, navigation, and drafts.
The badge opens review; it fetches or installs nothing by itself. Local hashed workspace
records contain only consent, times, and skipped versions.

The opening consent question is a non-modal notification carrying the full network
disclosure. **Not Now** or closing it asks again at an opening at least seven days
later; only **Don't Ask Again** stops asking. An explicit check while that question is
unanswered asks its own modal question instead of waiting.

Metadata consent never authorizes installation. The non-modal prompt has independent,
initially off extension/CLI choices in machine-scoped user settings. Only explicit Save
or eligible Update saves drafts; Closing, Later, and Skip do not. Project/workspace
settings cannot opt in. Preference drift cancels pending work.

Extension installation verifies fixed official GitHub URLs, bounded archives, SHA-256,
canonical identity/version, and engine compatibility, allowing only the release-assets
HTTPS redirect. Same-release checksums prove integrity, not independent publisher
authentication. Exclusive coordination, fresh idle state, and revocable consent precede
VS Code installation. No forced reload occurs; the loaded badge stays truthful.

Automatic CLI installation requires verified registry/npm origin, unchanged root/hidden
lock and declaration identities, preserved dependency group, compatible series, and
`--save-exact --ignore-scripts --no-audit --no-fund`. New major/0.x minor series, other
package managers, local candidates, ambiguous metadata, dirty dependency documents, and
active/unknown terminals stay manual or deferred. Coordination is project-scoped and
cross-window; Memento alone is not an atomic lock. Final terminal exit and fresh
inspection establish completion, not dispatch. Neither update path runs database work.

Queued deferrals resume on project-evidence changes. A nonoverlapping daily scheduler
runs only while an automatic option is enabled and stops when both are disabled or the
host is disposed. Metadata-only opening consent remains separate. Network disclosure
belongs to [Privacy](../PRIVACY.md); native qualification belongs to the
[release runbook](commercial-release-runbook.md#native-extension-update-recovery).

### Resource inventory

Core owns inspection, resource labels, eligibility, capacity, and cleanup.
`resourceInventory: 1` enables `environments --json`; `resourceManager: 1` additionally
enables the bounded `resources --json` catalog. Missing capabilities show update guidance.
A stopped engine leaves configured resources unavailable rather than guessed absent.
Doctor readiness does not gate independent validated resource facts; endpoint/schema/
version/activity failures never authorize weaker fallback.

Filtering/sorting precedes independent 5/10/25-card pagination. Changed filters reset
pages; refresh clamps indexes. Detached cached rows preserve drafts, disclosures, and
eligible image selections. Bulk selection affects the current page only; off-page
selections remain counted within the 100-image limit. Paging runs no command and cannot
broaden ownership. Labels/protection remain literal Core configuration; expression-based
or ambiguous objects refuse editing.

Provenance schema 1 contains target-local recorded restore writer, baseline identity,
and candidate digest, labeled `recorded-not-reverified`. Configured loopback ports are
not listening probes; legacy or foreign receipts supply no invented facts. Presence,
recorded compatibility, age-based review, and running state stay separate. Writer-version
difference alone is not incompatibility; resource timestamps are not user inactivity.
Profiles are display choices, never new copies or changed execution scope.

Image cleanup requests exact `--images-only` preview, rejects selected runtime/baseline
data, shows IDs/tags/estimates and zero volumes, then delegates digest-bound apply.
Core revalidates references and pins, including for run/reset/discard. Volume deletion
belongs to reviewed environment discard, never a per-volume action. Stop/start retains
sandbox data; approved run/reset can replace it and discard removes it.

### Project inspection

Each trusted workspace owns its controller, package resolution, `cwd`, config path,
watchers, cancellation, and state. Resolve the installed Core package inside that
workspace or normally hoisted within its containing Git repository, never above it or
through a global/private checkout. Manifest reads use bounded regular handles (1 MiB);
the canonical bin stays inside the canonical package. Internal package-manager links
are supported; external local-directory links refuse as `package_link_external`.
The [workbench guide](extension-guide.md#project-setup-and-runtime-review) owns repair.

Inspection launches the validated bin with VS Code's Node, argument arrays, and
`shell: false`. Foreground actions use the project's terminal runtime/manager; no second
Node installation, shell-profile sourcing, alias change, or selector override is added.
The versioned activity/runtime contract requires Core `0.1.0-rc.4` or newer; older
packages stop at version inspection and receive reviewed update guidance.

Watch root/installed manifests, supported locks, known configs, and the bounded explicit
relative config path only. Globs in that path are literal. Coalesce writes into one
trailing refresh; path changes replace watchers and pending reads, workspace removal
disposes them. Updates need no polling, package-manager execution, or window reload.

The [CLI command map](cli-contract-report.md#read-only-command-map) owns invocations and
schema/transport rules. Read Activity before and after parallel queries. Busy, stale,
invalid, racing, or version-changed evidence discards inconsistent project details.
`status.data.runtimeStatus` alone supplies per-target runtime state. `measure impact`
activity is a compatibility reader only: it blocks conflicts while active but adds no
impact invocation/UI or safety verdict. Unknown/argument-bearing kinds refuse.

Current activity, database liveness, and recorded proof are separate. A Run history label
requires the latest unambiguous run receipt; passed CLI proof additionally requires its
completed primary `application-proof` stage. Newer failure cannot borrow older success.
Receipts do not bind proof to current config/baseline/migration bytes. Explicit null
readiness means database-only; missing/malformed metadata does not. Validated
`application.proofCommand` is independent of readiness and optional cleanup metadata.

Diagnoses must match failed receipt IDs and the fixed provider/SQLSTATE mapping;
unknown fields, arbitrary prose, duplicates, or unmatched diagnoses refuse. Attempted
source may identify reviewed input/hash and a safe relative path, never actual SQL
origin or error coordinates. Baseline/ambiguous attribution has no invented link.
The exact-source reader handles at most 2 MiB of confined regular UTF-8 input, rejecting
redirects, identity/hash drift, and dirty documents before opening. Two sequential raw
checks and current workspace/trust/panel/snapshot checks remain mandatory.
Attempted-source positions stay null; SQL never enters webviews, reports, or saved state.

Inspection also reads Core's saved result (`result --json`, Core 2.7.0 or later, never
during offline review). An unreadable or failing read names nothing and does not fail
inspection. The failed file, target, position, and the statement or line the database
tool reported join a receipt only by exact `operationId`. The Migrations list and
Overview mark the file only while the same target, filename and digest are still a
candidate; an edited file reads as changed, never as failed.

Explain and independently inspected baseline privacy scopes must agree with each
reviewed provider. Missing legacy claims remain unknown. Core discovery reports bounded
detected/suggested/human-decision evidence and must attest no project-code execution,
environment-file reads, database contact, or engine startup. Before Core is available,
the labeled limited bootstrap reads only bounded package metadata, known filenames,
locks, and conventional migration directories without following symlinks or running code.

The webview receives only normalized `ProjectSnapshot`, not raw envelopes, credentials,
rows, source URLs, environments, or absolute paths. Closed messages carry bounded view
preferences, validated loopback addresses, report requests, opaque IDs, one fingerprint
to copy, or configuration proposals, never shell text, credentials, arbitrary paths, or
executable operations.

Refresh terminates only owned inspection groups. Resource-scoped command timeouts are
15–300 seconds (90 default); global multi-root refresh allows two projects concurrently.
Tree and dashboard share cancellable loading with the last completed snapshot retained.
Timeouts preserve independently proven facts and offer explicit recovery; placeholders
and unavailable evidence never become inferred success.

### Capability-negotiated offline review

`runtime/reports/command_capabilities_contract.ts` reads exactly
`commandCapabilities: 1`. Its configuration-independent `inspect capabilities --json`
query supplies permission to attempt specific offline reads, never project readiness.
Unknown, older or invalid contracts retain Doctor's existing setup guidance.

On qualified POSIX hosts, a NOT READY project can retain configuration, baseline,
candidate and migration-plan review only after every required offline result and its
version, configuration, privacy scope and migration identities validate. Activity is
checked before and after inspection. SQLite keeps its separate database-capability
contract; the general catalog's container-runtime requirements describe PostgreSQL and
Supabase, not SQLite readiness.

The snapshot remains NOT READY. Offline review exposes no database state, application
URL, runtime mutation or source-navigation control, and recorded receipts cannot become
current proof. Native Windows transport guards and older-Core compatibility remain
unchanged. Installed, rendered, native and accessibility evidence stay separate.

### Operation dispatch

Allowlisted user actions preview the exact public command and affected writes before a
project-scoped terminal launch. Automatic compatible updates use their separate saved
consent and repeated guards. Core owns exact candidate digests, locks, local-only checks,
confirmation, cancellation, recovery, and cleanup. Stale digests refuse; configuration
creation and baseline/source decisions stay in Core's guide.

The plan must match independently read candidates on ordered targets, baseline identities,
digests, counts, and complete file sets. History precedes one complete candidate/applied
suffix. `migration_filter.ts` shares bounded display filtering between host and webview.
Checkmarks never select/reorder execution; at most 1,000 IDs survive refresh, retaining
all rows and exact plan identity. Stable target-scoped IDs restore focus, not approval.

### Optional static Migration Insights

`migrationInsights: 1` plus `migrationReview: 1` permits `inspect insights --json` only
with a trusted, ready, idle plan. `migration_insights.ts` validates closed fixed rules,
severity, summaries, suggestions, coverage, unknown reasons, limits, and safety fields.
Global/target candidate digests, count/order, providers, baseline generations, and file
hashes must match the independently read plan; SQL-bearing fields and arbitrary prose refuse.

| Bound                                         | Limit                                   |
| --------------------------------------------- | --------------------------------------- |
| Optional response                             | 8 MiB                                   |
| Candidates                                    | 1,000                                   |
| Files total / entries per migration directory | 10,000 / 10,000                         |
| File / total input                            | 2 MiB / 16 MiB                          |
| Findings                                      | 5,000                                   |
| Visible findings per migration                | 10, with omission and CLI-report notice |

Absent capability/plan launches no analysis. Invalid, oversized, or unavailable optional
results do not block otherwise-valid actions; package drift or busy final Activity still
invalidates inspection. Unsupported/no-warning results are not syntax or safety verdicts.
Findings stay in memory, outside saved activity/exports, and contain no SQL bodies,
identifiers, row values, or raw provider output.

An opaque source ID binds the full normalized report/finding. Navigation checks current
context and exact unchanged bytes before a bounded UTF-16 lexical position, never an
execution attribution or autofix. The common reader preserves raw UTF-8 including BOM/EOL.
Only this document projection is allowed: remove exactly one leading BOM from checked
raw text, normalize its CRLF/bare CR to LF, and normalize document EOL to LF without
stripping a document BOM. Raw disk SHA/identity and clean-buffer checks still apply.
No second column adjustment is made for the CLI's removed BOM. Other differences or
out-of-range positions refuse. See the [VS Code buffer builder](https://github.com/microsoft/vscode/blob/main/src/vs/editor/common/model/pieceTreeTextBuffer/pieceTreeTextBufferBuilder.ts)
and [mirror](https://github.com/microsoft/vscode/blob/main/src/vs/editor/common/model/mirrorTextModel.ts).

Native/preview handoffs remain bounded, private, synthetic inputs. Preview
`--insights-fixture` feeds plan/report metadata only, never SQL or handoff bytes, through
a no-follow reader and labeled simulated dispatch. Verification evidence and launcher
ownership belong to [CLI contracts](cli-contract-report.md#maintained-verification-entrypoints).
API, browser, and native/editor observations are distinct.

### Operation and configuration concurrency

Source opening has one in-flight slot per workspace-panel owner across failure and
static findings. Repeated clicks are ignored, not queued; `finally`/disposal release
it while stale-context guards remain active. Cancellation closes only an owned terminal
after fresh ownership/workspace/trust confirmation, bound to the captured activity ID
and shell execution. Discovered Activity never grants process ownership.

Terminal completion must match the exact returned shell execution, not another command
or a close event. New terminals wait up to five seconds for integration and re-read it
after asynchronous approval. Without integration, a command sent as quoted text completes
only on public Activity evidence: an operation that started after the send was busy and
is now idle. Core's recent record supplies the outcome; the exit code stays unknown. The
terminal keeps its output but is released, because its directory cannot be verified, so
the next action opens a new one. Without that evidence the command stays Unverified across
reloads. Reuse requires confirmed completion and the exact local directory. Manual,
active, unknown, or pending-completion work blocks reuse; changed/unreported directories
require a new terminal. User terminals are never adopted; disposal does not kill them.
Launch reservations precede asynchronous writes, and final guards repeat before dispatch.
A terminal a launch opened that receives no command is closed and its receipt withdrawn,
unless it was closed, put to other use, untrusted or removed meanwhile. Diagnostics use
fixed integration/dispatch states without arguments or terminal contents.

A blocker known before confirmation replaces the confirmation; a later one is reported
the same way. Both say the action was not started and why, in a modal and a dashboard
notice that lasts until an action starts or the blocking command ends. **Close terminal
and retry** is offered only for an owned terminal whose completion is unconfirmed, warns
that closing stops anything still running, re-derives the blocker and replays the action
from its confirmation. The dashboard names the likely missing-integration cause (the
setting turned off, or a default profile that runs the shell with `-c`) and links VS
Code's manual setup.

Owned active monitoring reads public Activity serially every two seconds for at most
five minutes, allowing 30 seconds for startup evidence. Busy-to-idle triggers one refresh;
end/removal/trust loss/disposal aborts reads and timers. At the limit, one inspection
reconciles state without labeling the operation failed/successful. A command without
shell integration whose operation Activity showed busy is then read every 15 seconds for
up to 55 more minutes; the next action's own Activity read also settles it. Explicit
cancellation has a separate 30-second observer after active monitoring ends. Missing
evidence never proves completion. Newer samples retire stale reads; no daemon or
idle-workspace polling exists.

Only running `interactive-session` phase evidence proves a ready hands-on sandbox;
missing phases stay unknown. Project inspection waits, not the application. Browser
addresses come from explicit validated user input, never guessed ports or terminal
parsing. Opening the browser rechecks trust/workspace and starts no CLI action.

An active-operation safety transition renders once to remove stale controls. Later
same-operation samples patch escaped progress/session text, preserving navigation,
focus, scroll, disclosures, and inputs. Identity/config/inspection/safety changes
invalidate partial updates. Message failure applies only to the current document;
hidden/discarded panels render fresh when shown. Safety takes precedence over drafts.
Explicit page navigation resets scroll while restoring intended focus; same-page/live
updates preserve it.

Configuration edits accept bounded known literals, not arbitrary expressions. The full
default export must be a bare object or one-argument `defineRehearsalConfig` call without
expression suffixes. Shared numeric bounds drive parsing/help/native controls; malformed
values refuse without echoing inputs/provider errors. Core validates the complete file.
Only semantic changes are proposed; untouched displayed defaults add no literals.

One configuration review per workspace covers approval/apply/save. Exact diff, trust,
idle Activity, source fingerprint, canonical identity, and clean-document checks precede
review and save. Concurrent edits disable Apply, preserve saved/unsaved work, and require
fresh review. Auto-save may publish only the reviewed fingerprint; success requires a
bounded byte-exact read from the original canonical regular file and fresh source/dirty/
closed-state checks. Refusal never overwrites or rolls back another editor. These are
drift checks, not an atomic filesystem lock or automatic retry.

Form drafts survive ordinary inspections and review-tab switches only under unchanged
source identity and known controls; password/file/hidden fields and independently sourced
secondary forms are excluded. Drafts remain webview-local, expire after save, and respect
explicit discard and unsafe-state precedence. Browser reset updates the draft guard
after restoration without discarding other forms. Caller-owned bounded recovery guidance
is configuration-specific; other reviews do not inherit it.

Browser URL, readiness endpoint, and provider Auth callback are independent. The editor
accepts explicit unprivileged loopback ports without credentials, query/fragment delimiters,
or raw control/line-separator characters. Percent-encoded path text stays text. Core may
accept a wider URL contract; editor refusal is not evidence of Core refusal. Callbacks
remain Core-derived rather than editable browser fields.

## Trust, privacy, and storage

[Security](../SECURITY.md) owns trust and execution policy; [Privacy](../PRIVACY.md)
owns local data and networking disclosures. No credentials, rows, baseline contents,
source URLs, or raw CLI responses enter editor storage/logs. View preferences and at
most 20 activity receipts use hashed workspace keys; logs contain bounded summaries/codes.
Resource-scoped `rehearsal.configPath` stays workspace-relative;
`rehearsal.inspectionTimeoutSeconds` changes only bounded inspection timeouts. Settings
Sync may carry only the optional relative path and timeout, never update consent.

## Evidence export bounds

Exports contain allowlisted aggregate metadata, never raw snapshots or source data.
Details cap at 1,000 readiness checks, 32 runtime/comparison targets, and 1,000 baseline
generations, with explicit omission counts and unavailable states. A cap never implies
omitted facts passed. One export per workspace owns its save dialog and requires an
explicit local `file:` URI without authority/query/fragment; destinations may lie outside
the workspace. Recheck workspace/panel identity, trust, and exact snapshot before dialog
and write. Failures show fixed guidance rather than paths/raw errors. The asynchronous
write is not atomic against later external changes, and nothing uploads automatically.

## Commercial boundary

The [Starter license](../LICENSE) owns current rights; [edition boundaries](commercial-readiness.md)
and the [release runbook](commercial-release-runbook.md) own distribution requirements.
Core safety/execution is payment-independent. No entitlement, billing, telemetry, or
hosted-license system is implemented. Historical terms and artifacts stay unchanged.

<a id="drizzle-journal-review-candidate"></a>

### Drizzle journal review

`native_migration_contract.ts` validates `drizzleMigrations: 1`, exact PostgreSQL
Kit 0.31.11 / ORM 0.45.4 / pg 8.23.1/default-ledger binding, and `{kind, idx, when, tag}`
identities. Journal milliseconds never become SQL filename versions. Format 4 requires
that binding/cutoff. Core verifies the immutable semantic prefix; editor baseline-history
and review-target binding remain independent. Valid appends/platform changes may alter
producer bytes, while current approval binds the full actual journal/toolchain.

`migration_source_review.ts` owns opaque review-row IDs and closed source schema 2.
`inspect source` receives only target, native identity, raw SQL hash, and complete digest,
never a caller path. Shared context/file/clean-buffer checks precede navigation. Reviewed
file-top input is not attempted failure input; static findings remain lexical. No private
Core/SDK imports, project execution, regeneration, or lifecycle ownership enter the editor.
SQL/Prisma formats 1/2/3 retain their validation.

### Prisma 8 compiled graph review

`prisma8Migrations: 1` is negotiated independently from Prisma 7 and Drizzle capabilities.
The exact Prisma **8.0.0-rc.25** profile is a release candidate; [Compatibility](https://github.com/Ddupasquier/rehearsal-db/blob/main/COMPATIBILITY.md)
owns supported toolchain/host scope. Prisma Migrate **7.10.1** keeps schema-1 PostgreSQL
binding, exact toolchain/lock digests, format 3, and full
`<timestamp>_<ASCII slug>/migration.sql` identities; ordinary SQL retains flat filename
rules and formats 1/2.

Format 7 requires closed `{kind: "prisma8", migrationHash, to}` identity, PostgreSQL,
and the explicit capability. `migration_review.ts` binds rows to complete candidate
digests and Core's ordered semantic prefix. A valid append may change current contract,
storage head, full history digest, and platform toolchain bytes but preserves baseline
profile, represented count, and final represented hash. These checks do not replace
Core's raw manifest/operations/endpoint verification.

Graph rows preserve order and hash search without invented timestamps; date filters
exclude them. Compiled graphs offer no SQL source navigation, SQL Insights, or impact
measurement. Core alone loads the pinned SDK, replays compiled JSON in its owned process,
and verifies the ledger. The editor never evaluates project configuration or migration
TypeScript. Parsing evidence does not qualify another artifact, SDK, or host.

### Knex reviewed-code review

Knex review consumes public `knexMigrations: 1` and format 5 without changing SQL,
Prisma 7, Prisma 8 or Drizzle identities. Format 5 requires that capability, a
PostgreSQL target and a closed `{kind: "knex", name}` cutoff.
`src/migrations/native/knex_migration_contract.ts` owns the pinned Knex 3.3.0 /
pg 8.23.1/default-ledger binding, canonical bounded
code-file receipts and flat `.cjs` filename identities. The editor compares the
public baseline history digest and exact reviewed-code prefix, including unchanged
producer helper receipts and isolation policy; it does not equate appended whole
bundle or platform toolchain hashes. Historical applied-file checksums remain
explicitly unavailable. Ledger times never become migration identity or date filters.

Source schema 2 uses the existing current-review/target/native-identity/raw-hash
binding and Core `inspect source` command. Only this explicit Knex path admits
8 MiB `.cjs` files; existing SQL limits and trust, clean-document, confined-path
and stable raw-read checks remain. The editor reads JavaScript as text and never
loads its SDK or executes project JavaScript. SQL Insights does not analyze Knex
JavaScript. Core doctor owns worker readiness; parsing a binding is not execution
qualification. Core's isolated worker runs the migrations; the Test Lab's `native-editor` Knex
group is the packaged-extension acceptance.

### TypeORM reviewed-code review

TypeORM review consumes public `typeormMigrations: 1` and format 8 the same way, without
changing SQL, Prisma, Drizzle or Knex identities. Format 8 requires that capability, a
PostgreSQL target and a closed `{kind: "typeorm", name}` cutoff.
`src/migrations/native/typeorm_migration_contract.ts` owns the pinned TypeORM 1.1.4 or
0.3.31 / pg 8.23.1 / `public.migrations` binding, bounded code-file receipts and
timestamped `.js`, `.cjs` or `.mjs` filename identities; other top-level files must be a
migration's `.map` or `.d.ts` companions. MySQL and MariaDB bindings are refused.
`matchingIsolatedBaselineReview` checks both tools' baselines with the same prefix rule:
version, driver, provider and isolation policy stay equal, and every baseline code file
keeps its hash and size. Historical applied-file checksums remain explicitly
unavailable. The 13-digit timestamp that starts each file name orders date filters and
sorting; it comes from the file name, not from when a database applied it.

Source navigation reuses the Knex path in `typeorm` mode, with 3,072-byte paths and
8 MiB files read as text. The editor never loads TypeORM or executes project
JavaScript, and SQL Insights does not analyze compiled JavaScript. The Test Lab's
TypeORM editor lane is the packaged-extension acceptance.
