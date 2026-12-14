# Rehearsal extension guide

This guide explains the VS Code workbench. Start with the [README](../README.md)
for an overview or the [installation guide](https://ddupasquier.github.io/rehearsal-db/vscode/)
for Marketplace, GitHub VSIX, prerequisites, and Windows/WSL setup.

## On this page

- [Open your project](#install-and-open-your-project)
- [Compatibility and updates](#core-compatibility-and-upgrades)
- [Prisma 8 compiled graphs](#prisma-8-compiled-graphs)
- [SQLite files](#sqlite-file-workflows)
- [Move from an older preview](#move-from-a-preview-through-0118)
- [Use the workbench](#what-the-workbench-shows)
- [Rehearse a migration from its file](#rehearse-a-migration-from-its-file)
- [Set up and manage resources](#project-setup-and-runtime-review)
- [Shut down the VM](#vm-shutdown)
- [Contribute](#contributing-and-local-development)
- [License and support](#licensing-and-planned-editions)

## Install and open your project

### Before you start

Use desktop VS Code with a trusted local application folder and a project-local
`@rehearsal-db/core` installation. Container-backed workflows need a supported
local engine; SQLite does not. You do not need this source repository or Test Lab.

The [compatibility reference](https://github.com/Ddupasquier/rehearsal-db/blob/main/COMPATIBILITY.md)
owns exact runtime, database, ORM, and tested-host requirements.

### Windows: use WSL 2

Use **Remote - WSL**, with the extension, project files, Linux Node, and engine
inside the same WSL 2 distribution. Keep the project on its Linux filesystem,
not `/mnt/c`. Follow [Windows setup](https://ddupasquier.github.io/rehearsal-db/getting-started/#windows-use-a-wsl-2-linux-workspace).
WSL is a compatibility preview; native Windows execution is unsupported.

### Install from Marketplace

Install [Rehearsal DB](https://marketplace.visualstudio.com/items?itemName=rehearsal-db.rehearsal-db)
(ID `rehearsal-db.rehearsal-db`) and open your application's folder. Install Core
there if needed:

```sh
npm install --save-dev @rehearsal-db/core
```

Choose **Rehearsal: Open Dashboard** from the Command Palette, then follow
**Next best step**. The dashboard also opens from the Rehearsal sidebar. A trusted
single-folder project opens it once per editor session; turn off
`rehearsal.openDashboardAutomatically` if you prefer manual opening. Multi-root
workspaces require you to choose the project.

### Core compatibility and upgrades

The extension checks the installed Core's versioned capabilities before offering
features. A compatible older Core may lack newer features without being broken.
See the [capability catalog](https://ddupasquier.github.io/rehearsal-db/capabilities/)
for published versions and the
[compatibility reference](https://github.com/Ddupasquier/rehearsal-db/blob/main/COMPATIBILITY.md)
for exact supported combinations. Prisma Migrate **7.10.1** and the pinned
**Prisma 8.0.0-rc.25** profile remain separate workflows.

The PostgreSQL Knex path requires **Knex 3.3.0 and pg 8.23.1**, format 5 baselines and
Core 2.10.0 or later. The editor opens `.cjs` migration
files as text and never runs them; Core runs them in its isolated worker.

An incompatible Core shows **Update Rehearsal** with the exact package-manager
command and affected files. Approve the review to run it in the project terminal.
External package updates are detected without reloading VS Code. Before a manual
1.x → 2.x Core upgrade, read the [upgrade notes](https://github.com/Ddupasquier/rehearsal-db/blob/main/CHANGELOG.md):
omitted lifecycle settings now stop targets after a run or application exit while
preserving data volumes. Explicit `keep-until-stop` remains available. Automatic
CLI updates do not cross major versions.

### Prisma 8 compiled graphs

Rehearsal DB **0.1.31** or later with Core **2.4.0** or later supports the exact Prisma ORM and PostgreSQL
**8.0.0-rc.25** toolchain alongside Prisma Migrate **7.10.1**. This is a
release-candidate profile, not a general stable Prisma 8 compatibility claim.
Rehearsal does not upgrade your Prisma dependencies automatically.

The initial scope is one connected, linear PostgreSQL application-space graph
from empty state with default policies. Branches, extension spaces,
invariant-bearing migrations, and policy changes are unsupported. See
[configuration](https://ddupasquier.github.io/rehearsal-db/configuration/) and
[compatibility](https://github.com/Ddupasquier/rehearsal-db/blob/main/COMPATIBILITY.md)
for exact inputs and tested hosts. The native release qualification is Ubuntu
24.04 x64, PostgreSQL 17, Node 24, and VS Code 1.143.0; macOS and WSL Prisma 8
native execution remain unqualified.

The dashboard preserves Core's graph order and hash identities. Graph rows are
searchable by hash and excluded from date filters because they have no timestamp.
They use format 7 baselines; Prisma Migrate 7.10.1 retains SQL history and format 3.
Compiled graphs do not offer SQL Insights, impact measurement, or direct SQL source
navigation. Core executes the rehearsal; the editor never evaluates Prisma
configuration or migration author TypeScript.

### SQLite file workflows

Configure SQLite using the [SQLite guide](https://ddupasquier.github.io/rehearsal-db/sqlite/).
The dashboard distinguishes **file enabled** from **paused**. Pausing preserves
sandbox edits and does not close another application's SQLite connections.
Discard is the separate reviewed operation that removes the owned file.

Inspection uses VS Code's runtime, which can differ from terminal Node. If its
SQLite binding is unavailable, the dashboard stays **NOT READY** with guidance;
Rehearsal does not install or switch Node. PostgreSQL analysis, Supabase Auth/Storage,
container cleanup, and VM controls do not apply to SQLite. Exact binding and host
qualification lives in the [compatibility reference](https://github.com/Ddupasquier/rehearsal-db/blob/main/COMPATIBILITY.md).

### Direct GitHub installation

For a verified VSIX download, checksum instructions, upgrade, or rollback, use the
[installation guide](https://ddupasquier.github.io/rehearsal-db/vscode/). Download
only from [official releases](https://github.com/Ddupasquier/rehearsal-vscode/releases)
and stop if the checksum differs. Save your work before any requested reload.

### Node setup and runtime selection

Read-only inspection uses VS Code's bundled Node. Reviewed foreground actions use
Node selected in your project terminal. Check `node --version` and `npm --version`
there before installing Core or running a command. Follow the project's existing
runtime selector and the [setup guide](https://ddupasquier.github.io/rehearsal-db/getting-started/).
Rehearsal does not install Node, change version-manager aliases, or replace your
selected runtime automatically.

### Move from a preview through 0.1.18

Older previews use the different ID `rehearsal-db.rehearsal`. The current extension
refuses activation while VS Code still reports that legacy ID.

1. Finish Rehearsal commands in every project window and save your work. Close a
   sandbox application normally from its owning terminal and wait for completion.
2. Uninstall `rehearsal-db.rehearsal` through Extensions, then reload the window.
   Do not reset/discard a database or clear editor state for this migration.
3. Install the official `rehearsal-db.rehearsal-db` package, reload if requested,
   reopen the dashboard, and review update preferences.

Project configuration, keys, baselines, and database/Storage data are unchanged.
Shared `rehearsal.*` user settings keep their values, including automatic-update
flags. Private view preferences, activity receipts, and metadata-check consent are
not copied; choose them again. For rollback, finish work, uninstall the current
identity, reload, and install a retained verified legacy VSIX. Never run both IDs
together. Historical downloads keep their original terms and checksums.

### Keep the canonical installation current

Use Marketplace **Update**, a verified GitHub VSIX, or **Rehearsal: Check for
Updates**. The dashboard's **Extension** badge shows the loaded extension version
separately from **Core**. Unchecked/offline availability remains unknown; an
installed update may need a later reload before it becomes the loaded version. After
VS Code accepts an update Rehearsal installed, the badge names both, for example
**Extension 1.1.0 · 1.1.1 installed · reload to use**, until you reload the window.
From Starter 0.1.33, when a newer CLI or extension release is confirmed, the notice shows both
versions and links to that release's notes and update instructions. Opening a link
does not install anything or save automatic-update preferences.

Optional metadata checks need consent. Checks alone do not authorize installation.
When you open a project, Rehearsal asks once in a notification. **Not Now** asks again
after a week; **Don't Ask Again** stops asking.
The update prompt offers independent extension and CLI automatic-update choices,
both initially off. Save preferences or edit machine-scoped user settings:

```json
"rehearsal.automaticUpdates": { "extension": true, "cli": false }
```

Project settings cannot opt you in. Turning either flag off revokes its future
automatic work. Metadata-only checks occur at project opening, at most daily;
enabled automatic options also check daily while the editor stays open.
**Rehearsal: Configure Update Checks** manages these preferences.

Extension updates verify the official VSIX, checksum, identity, and compatibility.
Compatible registry-backed npm CLI updates preserve the dependency group and pin
an exact version with install scripts disabled. Active/unknown work, dirty
dependency files, concurrent updates, or unverifiable artifacts defer installation.
Other package managers, candidate/local packages, and breaking upgrades need manual
review. Updates never run migrations, change database lifecycle, or force reload.
See [Privacy](../PRIVACY.md) for network disclosures and [Support](../SUPPORT.md)
for interrupted or blocked updates.

## What the workbench shows

| Page               | Use it to                                                                  |
| ------------------ | -------------------------------------------------------------------------- |
| Overview           | Follow the next step, inspect readiness, and start a reviewed workflow.    |
| Project setup      | Review detected facts, suggestions, and decisions you must make.           |
| Migrations         | Search, filter, and review the complete migration plan.                    |
| Environments       | Inspect local ownership, resources, lifecycle, and protection.             |
| Data & auth        | Review aggregate baseline, privacy, Storage, and authentication evidence.  |
| Configuration      | Propose supported settings and inspect an exact diff before saving.        |
| Activity & reports | Follow operations, inspect failures, compare evidence, and export reports. |

Current command activity, database state, and the last rehearsal result are
separate. A running database is not proof of a successful run. Recorded proof is
historical and does not verify today's configuration or migrations. Database-only
projects offer **Verify database** without requiring an application.

Saving, adding or removing a file in a migration folder refreshes the dashboard on
its own once edits pause for three seconds, for folders inside the workspace. The top
bar shows when the project was last checked. **Refresh** re-reads the configuration,
migration files, baseline, sandbox status and readiness, and changes nothing.

After a run, each waiting migration says whether it is new since the last run, changed
since it, or a replay of a file the last run applied: a run restores the baseline and
applies every migration after it. When nothing is waiting because the sandbox already
has every migration, **Reset and rehearse all N** runs them again from the baseline.
Overview's next step offers it too.

The Migrations list opens with **Waiting first**: migrations waiting to run, then the
rest, each group in migration order. Your sort, filters and search are remembered for
the project. Sorting changes only the display; Core still runs migrations in order.
Migration checkmarks record your review; they never select, reorder, or exclude
migrations from execution. Up to 1,000 checked IDs survive refresh. Display
profiles select targets and an optional browser address; they do not create a
runtime or change execution scope.

### Failures and application sessions

After refresh, **Activity & reports** shows Core's redacted migration explanations
and next steps when available. Unknown evidence stays unknown. **Open exact migration
input** opens only the unchanged local file recorded by Core. Changed or dirty
files require fresh review. An attempted input does not prove an exact SQL error
location; the extension never guesses one, rewrites SQL, or retries automatically.
Try the [failure-and-fix tutorial](https://ddupasquier.github.io/rehearsal-db/tutorial/).

When Core's saved result names the migration a run failed on, that run's receipt shows
the file, its place in the run, such as `migration 14 of 14 for primary`, and the
statement or line the database reported. The Migrations list marks the candidate, and
Overview's next step tells you to fix that file, then rehearse again, until you change
it. SQL stays withheld. Core 2.10.0 and earlier name only plain SQL PostgreSQL and
SQLite files, without the position, statement or line. Prisma Migrate and Drizzle
apply migrations with their own tools and give Core no file, so their failed runs
name none.

During a hands-on session, Overview distinguishes opening, running, and closing
when Core provides phase evidence. Missing evidence says **Sandbox session open**.
Project inspection waits until the session closes; the application itself is not
paused. Enter the loopback URL shown by the owning terminal to **Open application**.
A saved address is a preference, not proof the app is listening.

Activity can cancel only a command this extension started, after confirmation.
Rehearsal never interrupts another command to reuse its terminal. An action that
cannot start says it was **not started** and why, in place of its confirmation and
on the dashboard. When the project's terminal holds a command whose completion is
unconfirmed, the dashboard offers **Close terminal and retry**; close it only after
that command has finished.

Without VS Code shell integration in the project's terminal, the dashboard says so,
names the likely cause (a terminal profile that starts the shell with `-c`, or the
integration setting turned off) and links VS Code's setup instructions. Rehearsal
then follows each command through Core's activity record: when it ends, Activity
shows Core's outcome and the next action opens a new terminal. A command Core never
showed running stays **Unverified**; close its terminal before retrying.

Live monitoring reads Core's activity every two seconds for five minutes. A command
without shell integration is then read every 15 seconds for up to an hour. Reaching
a limit does not stop or reset the application or mark the check failed.

While a command holds the project lock, inspection waits for it. Environments,
Overview's Database tile and the engine panel keep the values last checked before it
started, including the application's local address, marked **on hold** with the time
they were read, and their controls return when the project is checked again. Operation
progress shows when Core last reported progress, in local time. When Core reports the
command ended, Activity stops showing it as running while that check runs. When
Rehearsal must first ask Core whether a terminal's last command finished, the next
action shows that check while it runs.

### Rehearse a migration from its file

Open a pending migration and select **Rehearse This Migration** in the editor title
bar, or right-click a `.sql` file in the Explorer. Rehearsal checks that the saved
file is one of the project's pending candidates. It then shows the same **Run
Rehearsal** confirmation as Overview, with a note naming the file and its position.
Rehearsal always runs the complete ordered candidate set with its exact digest,
never one file alone. If the file is already applied to the sandbox because the last
run passed, nothing is waiting; Rehearsal offers the same **Reset and rehearse all N**
confirmation as the Migrations page, which restores the baseline and runs them again.
Save edits first. If the file changed after the last inspection, Rehearsal inspects
the project again before the confirmation. Plain SQL
folders, Prisma 7 migrations and Drizzle migrations are supported. Use Overview for
Prisma 8 compiled graphs.

Other database extensions may add their own links above migration files, such as
**Run on active connection**. Those run the file against that extension's
connection, which may be a real database, not Rehearsal's sandbox. Use **Rehearse
This Migration** or the dashboard to rehearse.

With Core 2.7.0 or later, the status bar shows the open migration's result from the
last rehearsal that included it, read through `rehearsal result`. A later reset or
verify does not replace it while VS Code stays open:

- **passed** or **failed**: the saved file is the version that was last rehearsed.
  The tooltip names the migration or step that failed, and the statement or line
  when Core reports one. When Core names no file, as for Prisma 7 and Drizzle, every
  migration in the failed run shows that run's failure without blaming one.
- **changed since last run**: the saved file differs from the version that was
  rehearsed.
- **not rehearsed**: the file is a candidate but has not been rehearsed yet, or since
  the last reset, or the last rehearsal was cancelled.

With no migration open, the status bar shows the project's last run, verify or reset.
It updates after runs started here or in a terminal. Select it to open the dashboard.
It does not appear in Restricted Mode.

### Knex migrations

With Core 2.10.0 or later, the extension reviews Knex 3.3.0 / pg 8.23.1 PostgreSQL
migrations and format 5 baselines. **Open exact migration input** opens the exact
unchanged `.cjs` file as text; the editor does not load Knex or run JavaScript.

Knex does not record checksums of applied files. The editor checks today's reviewed
files; it cannot prove which bytes ran before. SQL Insights and impact analysis do not
analyze JavaScript. Knex migrations have no timestamps, so date filters do not apply
to them. Core runs migrations in its isolated worker and owns recovery; see its
[configuration guide](https://github.com/Ddupasquier/rehearsal-db/blob/main/docs/configuration.md)
for supported versions and limits.

### Static Migration Insights

When Core advertises the feature, pending SQL migrations show optional static
warnings for destructive changes, broad writes, and constraints. **No detected
warning does not prove safety or valid SQL.** Unsupported or bounded input stays
unknown; data impact, locks, permissions, and production behavior need separate
review and testing. Compiled Prisma 8 graphs do not use this analysis.

Analysis reads local SQL without execution, database contact, or engine startup.
Findings contain no SQL bodies or row values. **Open exact migration at finding**
verifies unchanged bytes and a clean buffer before navigating to a lexical position.
Changed, dirty, missing, or redirected files require fresh inspection.

Each migration shows up to ten findings with an omission notice. The complete
bounded report is available through `rehearsal inspect insights --json`.
Unavailable optional analysis does not block ordinary review or rehearsal.

### Project setup and runtime review

With Rehearsal DB **1.1** or later and Core **2.6** or later, PostgreSQL and Supabase projects
can retain validated configuration, baseline and migration metadata before runtime
setup is complete. **Offline review available** still means **NOT READY**: it is
not a completed rehearsal or a running database, and runtime actions remain unavailable.
Older Core versions keep their existing Doctor and setup guidance. SQLite retains
its separate readiness checks.

**Detected** values are observed facts, **Suggested** values need review, and
**Your decision** marks choices Rehearsal will not guess. Configuration editing
supports known literal values. Review the exact diff and choose **Apply changes**;
Cancel changes nothing. Expression-based fields require **Open configuration**.
If the file changes during review, close it, refresh, and review the current
source. Saved and unsaved edits remain yours; no automatic overwrite occurs.

Environments shows Core-owned resources and available CPU, memory, disk, and
retention evidence. **Sandbox maintenance** (Preview cleanup, Reset sandbox and
Discard runtime) follows this project's database targets, above the machine-wide
inventory. **Local Resources** separates environments, volumes, shared
images, and other projects' read-only containers. Search and sort apply to the
whole inventory. Each list has independent paging (5, 10, or 25 cards). Bulk
selection selects eligible images on the current page; off-page selections remain
counted and can be cleared before review.

Cleanup requires an exact preview and confirmation. Image cleanup never selects
database volumes; volume deletion belongs to reviewed environment discard.
**Stop project services** preserves sandbox data. Approved run/reset may replace
it; reviewed discard removes it. Protection policies remain enforced by Core.
Scheduled review settings do not install a background cleanup service.

**Inspect environment** may show recorded restore versions, baseline/candidate
identities, and configured ports. These are not fresh verification or proof of a
listener. Use **Verify** for current evidence. Missing metrics remain unavailable,
not zero. Presence, recorded compatibility, and age-based review are separate:
version differences alone do not establish incompatibility, and age is not user
inactivity.

If the dashboard reports **Project package link needs repair**, install a
project-local copy or reviewed package, then refresh. For a source-directory npm
install, `--install-links` requests a copy rather than an external symlink. Keep
the same baseline and data; no database reset or editor-state reset is needed.

### Comparisons and reports

Compare available aggregate evidence against current or retained baselines in
**Activity & reports**. Missing facts stay unavailable. Counts alone do not prove
schema, row, or application equivalence.

Export JSON or Markdown to a local file you choose. Review it before sharing;
nothing is uploaded automatically. Reports preserve aggregate counts but cap
details at 1,000 readiness checks, 32 targets, and 1,000 baseline generations,
with omission notices. If project trust or the inspected state changes while
choosing a destination, refresh and export again.

<a id="vm-shutdown--0125-release-candidate"></a>

### VM shutdown

**Shut down VM…** is available below the dashboard header and through
**Rehearsal: Shut Down VM**. It stops the shared VM, including other projects'
workloads. Use **Stop project services** for this project alone. Review affected
workloads and confirm; data volumes, baselines, and recovery files are preserved.
It is unavailable while a command holds the project lock or a command started from
the editor has not finished.

Shutdown requires compatible Core and the qualified macOS Apple Silicon / Colima
0.10.3 / VZ / default-profile setup. Unsupported setups show guidance. An
unreachable engine does not prove a stopped VM; timeout or cancellation after
dispatch remains uncertain until fresh evidence confirms the result.

The review opens beside the dashboard. **Back to Rehearsal** restores the original
page and drafts and stays disabled while apply is pending.

## Contributing and local development

Contributor reference: [architecture](architecture.md), [CLI contracts and
verification](cli-contract-report.md), and [release runbook](commercial-release-runbook.md).
These own implementation boundaries, harness prerequisites, and release controls.

Use the suite's maintained launcher and declared runtime. Run `npm run check` for
code changes or `npm run docs:check` for public Markdown-only changes. Runtime,
dependency, configuration, tooling, and mixed changes retain full checks. Test Lab
checks require an explicit owned fixture or Core tarball; ordinary users need none.

`npm run preview` serves synthetic workbench states at `http://127.0.0.1:4178`.
It never runs Rehearsal commands or touches a project. `?theme=light`,
`?theme=dark-modern`, `?theme=contrast`, and `?theme=contrast-light` select themes.
A browser preview or DOM test does not establish native editor, provider, keyboard,
or assistive-technology acceptance.

For native work, use existing isolated launchers with reviewed artifacts and
explicit fixture ownership. Preserve resource guards and unknown/dirty work;
never use a personal project or rebuild a published VSIX for a documentation edit.

## Licensing and planned editions

All features included under the [Starter license](../LICENSE) are available
indefinitely at no charge for personal or commercial development. No account,
card, purchase, trial, or activation is required. Core remains MIT-licensed.
Future optional Pro additions cannot restrict rights already granted. Pro is not
implemented; existing accepted-order rights and support remain in effect.

Read [Privacy](../PRIVACY.md) and [Support](../SUPPORT.md), also available from the
Command Palette. Starter support is best effort.

## Product boundary

The [compatibility reference](https://github.com/Ddupasquier/rehearsal-db/blob/main/COMPATIBILITY.md)
owns supported environments; unlisted remote/browser hosts have no end-to-end
support claim. The extension uses public CLI JSON, stores no credentials or database
rows, and runs no process in an untrusted workspace. Core owns database execution,
isolation, locks, and destructive confirmations.

**Rehearsal: Reset Saved Editor State** clears local view preferences and bounded
activity receipts only. It does not change project files, database resources, or
separate update preferences.
