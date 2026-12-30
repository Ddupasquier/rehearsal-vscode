# Editor-facing CLI contracts and verification

**Audience: extension contributors and release reviewers.** This reference owns
the editor's public-CLI integration and verification entrypoints. It is not an
installation guide or an acceptance ledger. Use the [workbench guide](extension-guide.md)
for the UI, [architecture](architecture.md) for implementation boundaries, and
[official releases](https://github.com/Ddupasquier/rehearsal-vscode/releases) for
artifact-specific evidence. Historical observations remain in Git history and do
not qualify current artifacts.

## Invocation contract

Resolve `@rehearsal-db/core` inside the workspace or its containing Git repository,
validate its manifest and declared bin, and launch it with VS Code's Node runtime.
Never resolve a global package, search above the repository, use private Core
imports, or parse human output. Read-only inspection uses argument arrays and
`shell: false`, the workspace as `cwd`, and a restricted infrastructure environment.
Project commands receive the reviewed relative config path; configuration-independent
Activity and engine commands omit it.

Normal command envelopes use `schemaVersion: 1`, version, command, status, timing,
warnings, and data. The version response has its separate name/version contract.
Malformed, contradictory, unknown, or oversized evidence is unavailable. Stable
error categories and exit mappings matter; an arbitrary nonzero result is not an
accepted refusal.

Ordinary stdout/stderr are independently bounded to 1 MiB. Inspection timeouts
are resource-scoped, 15–300 seconds (90 by default). Optional Insights alone has an
8 MiB response cap. Timeout/cancellation cannot promise a final JSON envelope.
Cancellation terminates only an extension-owned process group; discovered Core
activity never authorizes signalling another operation. Raw stdout is not logged.
When an inspection fails, the output channel records the failure code, message and
exit code, plus at most the last 20 lines (4 KiB) of stderr with URL credentials,
bearer and JSON Web Tokens, Supabase keys, secret-named values and terminal escapes
masked. That tail never enters the webview, saved state, activity receipts or reports.

## Read-only command map

| Need                     | Public command                            | Accepted evidence                                                 |
| ------------------------ | ----------------------------------------- | ----------------------------------------------------------------- |
| Installed package        | `--version --json`                        | Exact name/version                                                |
| Operation barrier        | `activity --json`                         | Busy/idle state, bounded stages and receipts                      |
| Offline read eligibility | `inspect capabilities --json`             | Advertised command requirements, never readiness or current proof |
| Project setup            | `discover --json`                         | Detected facts, suggestions, human decisions                      |
| Readiness                | `doctor --json`                           | Checks and explicit ready/not-ready state                         |
| Reviewed configuration   | `explain --json`                          | Validated config and local environment metadata                   |
| Baseline                 | `inspect baseline --json`                 | Generation, scope, history, aggregate counts                      |
| Candidate set            | `candidates --json`                       | Complete target/file set and exact digest                         |
| Migration plan           | `inspect plan --json`                     | Independently bound ordered review rows                           |
| Runtime                  | `status --json`                           | Per-target structured runtime state                               |
| Last saved result        | `result --json`                           | Outcome, files, digests and the failed file (Core 2.7.0 or later) |
| Resources                | `environments --json`, `resources --json` | Ownership-proven inventory and available metrics                  |
| Static SQL findings      | `inspect insights --json`                 | Exact current-plan-bound lexical warnings                         |
| Reviewed SQL source      | `inspect source … --json`                 | Exact current identity/hash; no caller path                       |
| Database features        | `database capabilities --json`            | Validated engine/backend and feature set                          |
| Engine status            | `engine status --json`                    | Selected endpoint and separate VM state                           |

Optional commands require their explicit manifest capability and valid dependent
contracts. Activity is checked before and after project inspection. Busy, stale,
invalid, or racing activity discards details that could be inconsistent. A package
version alone does not grant a capability. Discovery never executes project code,
reads environment files, contacts databases, or starts an engine.

Current command activity, database liveness, and recorded rehearsal/application
proof remain separate. History is not verification of current files. Missing
configuration, missing proof, or unavailable metrics must not become success.

## Database and migration contracts

SQL formats retain their existing meanings. Review checkmarks and display filters
never select execution scope; current candidates stay bound to Core's exact digest.
Source navigation verifies current capability, trusted idle snapshot, confined
regular-file identity/hash, and a clean native document. The webview supplies an
opaque ID, never an arbitrary path or position.

| Workflow              | Binding and editor behavior                                                                                                               |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Prisma Migrate 7.10.1 | PostgreSQL, exact toolchain/lock binding, format 3 baseline, full nested SQL identities                                                   |
| Drizzle               | Kit 0.31.11 / ORM 0.45.4 / pg 8.23.1, format 4, journal idx/when/tag order, exact semantic prefix                                         |
| Prisma 8 RC           | Exact 8.0.0-rc.25 PostgreSQL toolchain, independent `prisma8Migrations: 1`, format 7, hash-based graph identities                         |
| Knex                  | 3.3.0 / pg 8.23.1, `knexMigrations: 1`, format 5, flat `.cjs` file names, exact reviewed-code prefix, text-only source                    |
| TypeORM               | 1.1.4 or 0.3.31 / pg 8.23.1, `typeormMigrations: 1`, format 8, timestamped built file names, exact reviewed-code prefix, text-only source |
| SQLite                | `sqliteTarget: 1` plus `databaseCapabilities: 1`, format 6, SQLite 3.53.4 or 3.54.1/driver 1/codec 1 binding                              |

Prisma 8 preserves a connected linear application-space graph from empty state
with default policies. Branching, extension spaces, invariant-bearing migrations,
and policy changes are unsupported. The editor binds the represented prefix to
baseline count/cutoff/history and the full current plan. Appended heads or producer
platform bytes may change without changing the represented prefix. Hashes are
not timestamps. Compiled graphs expose no SQL Insights, SQL navigation, or impact
measurement; Core owns SDK loading, bounded execution, cancellation, and ledger
verification. Existing Prisma 7 and Drizzle contracts remain separate.

SQLite readiness is measured in the actual inspection runtime. Configuration/host
failures preserve Doctor's setup guidance before optional capability/resource reads.
SQLite skips container and PostgreSQL-only analysis; enable/pause describes an
owned-file lifecycle, not arbitrary application connections. Cleanup applies only
to owned-file discard. Unknown bindings remain NOT READY without automatic Node
selection.

For SQLite, `inspect plan --json` is read only as sandbox history: which migrations
after the baseline the sandbox already has. That lets **Rehearse This Migration** and
Overview offer **Reset and rehearse all N** after a passing run. The read is optional,
is bound to the candidate set and the active baseline like the PostgreSQL plan, and
does not enable the Migrations review, its source controls or static insights.

Exact host qualification belongs to the [compatibility reference](https://github.com/Ddupasquier/rehearsal-db/blob/main/COMPATIBILITY.md)
and release evidence. Parser tests do not qualify other SDKs or native hosts.

## Diagnostics and static analysis

Migration diagnoses require a matching failed Core receipt and the fixed versioned
classification/remediation contract. Attempted-input provenance does not establish
an exact SQL error location, rollback, successful cleanup, or permission to retry.
SQL and raw provider output stay outside reports and saved editor state.

Static Insights is independent lexical analysis, requiring a complete matching
plan, exact hashes, baseline identities, and explicit coverage/limits. Unknown or
no-warning results do not prove syntax, safe impact, permissions, or production
behavior. Unavailable optional analysis preserves ordinary controls. Source
positions must exist in the verified unchanged document; no autofix or execution
is added. [Architecture](architecture.md#optional-static-migration-insights) owns
analysis bounds and native BOM/EOL projection.

## Operations, resources, and exports

User-triggered operations preview fixed public commands and run in a project-owned
terminal. Completion requires that exact shell execution's exit evidence; a
terminal-close event or idle database lock alone is insufficient. Cancellation
requires current ownership and affects no unrelated command. Core keeps digest,
lock, local-only, destructive-confirmation, and recovery authority.

VM shutdown is the narrow JSON-dispatch exception. Exact workload impact review
and confirmation precede apply. Only matching stopped-profile and exact-process-exit
evidence confirms shutdown; post-dispatch timeout/cancellation remains uncertain.
The engine contract is configuration-independent and never selects force or deletion.

Resource inventories remain Core-owned. Image-only cleanup previews select zero
volumes and revalidate eligibility; volume removal belongs to reviewed environment
discard. Retained runtime provenance is recorded evidence, not fresh verification.
Comparison/export uses aggregate allowlisted metadata with explicit unavailable
and omission states. Export requires a local destination and current trust/panel/
workspace/snapshot checks; no report is uploaded automatically.

## Maintained verification entrypoints

Run commands through the suite's maintained launcher and declared runtime. Use
owned disposable inputs and exact artifact hashes; fixture preparation belongs to
Test Lab. Do not reuse a personal database, private consumer baseline, or unknown
recovery tree. Native launchers retain their existing artifact pins, platform,
resource, process-identity, dirty-document, deadline, and cleanup guards.

The native editor review launchers, including the real-consumer scenario, run on the
pinned Ubuntu 24.04 x64 GitHub runner with its display, available-memory and owned IPC
namespace checks, or outside GitHub on an Apple silicon Mac under normal memory pressure.
On the Mac, owned Code keeps its sockets in the short private profile, as the update
verifier does. A run on either host is evidence for that host only;
[compatibility](https://github.com/Ddupasquier/rehearsal-db/blob/main/COMPATIBILITY.md)
still owns which hosts are qualified.

| Entry point                                                               | Scope                                                                                                                               |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check`                                                           | Types, contract/unit checks, compiled controller, and maintained checks                                                             |
| `npm run docs:check`                                                      | Public Markdown-only formatting and Starter metadata/document checks                                                                |
| `npm run test:lab -- /absolute/core.tgz`                                  | Read-only installed-consumer integration using disposable Lab fixtures                                                              |
| `npm run verify:vsix -- /absolute/candidate.vsix /absolute/previous.vsix` | Exact archive allowlist, README images at the release tag, isolated installation, same-identity upgrade, and uninstall              |
| Previous command with `--rollback`                                        | Reinstall and verify previous reviewed local VSIX before uninstall                                                                  |
| `scripts/native/verify-operation-activity.ts`                             | Installed activity receipts bound to a passing Lab artifact/report                                                                  |
| `scripts/native/verify-editor-review.ts`                                  | Config/baseline comparison and JSON/Markdown rendering                                                                              |
| `scripts/native/verify-workbench-review.ts`                               | Complete migration plan and endpoint/configuration contracts                                                                        |
| `scripts/native/verify-scope-policy-review.ts`                            | Baseline/provider scope, resource policies, and exact refusal classifications                                                       |
| `scripts/native/verify-native-cancellation.ts`                            | Opt-in exact-artifact terminal cancellation and selected workbench scenarios                                                        |
| `scripts/native/verify-native-migration-failure.ts`                       | Native diagnosis/source API and optional private synthetic Insights handoff                                                         |
| `scripts/native/verify-native-real-consumer.ts`                           | Existing native, read-only disposable-consumer scenario                                                                             |
| `scripts/native/verify-automatic-updates.ts`                              | Isolated extension update/recovery lanes; [runbook](commercial-release-runbook.md#native-extension-update-recovery) owns invocation |

The native cancellation launcher has distinct cancellation, workbench-review,
presentation-review, configuration-guidance, and comparison-export scenarios.
Use only artifacts accepted by that scenario; historical pins are not a generic
current-release acceptance route. CLI activity, endpoint, scope/policy, native
source, and provider-execution checks prove different boundaries and cannot
substitute for each other.

Native source companions receive only bounded regular-file handoffs. SQL-bearing
synthetic fixtures remain private. No-report, failed cleanup, unknown editor state,
or dirty work preserves recovery evidence and fails qualification. Successful
cleanup requires matching owned identities; numeric PIDs, age, or a missing process
alone cannot authorize deletion. The fixture owner retains database/lease cleanup
responsibility.

Real native visual/keyboard actions, Save-dialog use, screen-reader behavior,
provider login, physical VM shutdown, and database preservation need their own
observations. A mock, screenshot, coordination acknowledgement, file write, or green
build alone proves none of them. Offline acceptance additionally needs effective,
independently verified network denial. Do not add new gates merely by listing them
here; the [release runbook](commercial-release-runbook.md) owns existing delivery
requirements and evidence reuse.
