# Using Rehearsal in VS Code

This guide walks through the Rehearsal dashboard: what each page shows, what each
button does and what to do when something goes wrong. If you haven't installed the
extension yet, start with the [README](../README.md). The
[glossary](https://ddupasquier.github.io/rehearsal-db/glossary/) explains the words
Rehearsal uses.

## On this page

- [Your first rehearsal](#your-first-rehearsal)
- [Find your way around](#find-your-way-around)
- [Rehearse your migrations](#rehearse-your-migrations)
- [When a rehearsal fails](#when-a-rehearsal-fails)
- [Try your app on the sandbox](#try-your-app-on-the-sandbox)
- [Running and stuck commands](#running-and-stuck-commands)
- [Project setup and local resources](#project-setup-and-runtime-review)
- [Stop services or shut down the VM](#stop-services-or-shut-down-the-vm)
- [Compare and export reports](#compare-and-export-reports)
- [SQLite, Prisma 8, Knex and TypeORM](#your-database-and-migration-tool)
- [Versions and updates](#versions-and-updates)
- [Privacy, license and support](#privacy-license-and-support)
- [Give feedback](#give-feedback)

## Your first rehearsal

Start with the [extension requirements](../README.md#before-you-start) for your
database. The dashboard uses a few names for the pieces of a rehearsal.

- **Core** is the Rehearsal command-line tool: the `@rehearsal-db/core` package in your
  project. The extension asks Core to do the work and shows you the results.
- **Baseline** is the saved starting point every rehearsal begins from: safe sample
  rows, plus a record of which migrations those rows already include.
- **Sandbox** is the throwaway local database a rehearsal runs in. Some screens call it
  the **runtime**.
- **Pending migrations** are the ones your baseline doesn't include yet. A rehearsal
  runs all of them, in order. The dashboard also says they're **waiting**. Core calls
  them **candidates**.

[Words the dashboard uses](#words-the-dashboard-uses) explains the rest.

1. **Open your project and the dashboard.** Open the folder with your app's
   `package.json` and migrations. For a trusted single-folder project, the dashboard
   opens once per VS Code session on its own. Otherwise, choose
   **Rehearsal: Open Dashboard** from the Command Palette, or use the **Rehearsal** view
   in the Activity Bar. In a multi-root workspace, choose the project when asked.

   Opening the dashboard only reads your project. It never starts a database or runs a
   migration.

2. **Follow Next best step.** The card at the top of **Overview** names the one thing to
   do next, and its main button does it. While setup isn't finished, you'll see:
   - **Install Rehearsal**, which adds `@rehearsal-db/core` to your project with your
     package manager. You confirm first.
   - **Open guided setup**, which opens Rehearsal's guide in VS Code's terminal. It
     walks you through creating a settings file, deciding how your sample data stays
     safe and creating the baseline.
     [Getting started](https://ddupasquier.github.io/rehearsal-db/getting-started/)
     explains each step.
   - **Review project setup**, which shows what Rehearsal found and what's still
     missing.

   A project with Core installed and no settings file yet says **This project is not
   set up yet**, and **Open guided setup** is the main button. The **Rehearsal** view in
   the Activity Bar offers the same step.

   When the guide says **Stage 4 of 4**, come back to the dashboard and choose
   **Refresh** at the top. If your baseline includes every migration, there may be
   nothing to run yet. **Create sandbox** lets you try your baseline when you don't
   already have a sandbox.

3. **Review and run.** Check that your app and test commands use local settings,
   especially if they load their own `.env` files. Core rejects hosted database targets
   during ordinary rehearsals and filters inherited credentials.

   When migrations are waiting, choose **Review migrations** in **Next best step**.
   Look over the list on **Migrations**, then choose
   **Run rehearsal**. The confirmation says how many migrations will run. Choose
   **Run Rehearsal** to start. Rehearsal resets only this project's sandbox to the
   baseline, applies the waiting migrations in order and checks the result.

4. **Read the result.** The run happens in VS Code's terminal. When it ends, the
   dashboard and the status bar show whether it passed. If it failed, **Activity & reports**
   explains why, and Next best step names the file when Core knows it. See
   [When a rehearsal fails](#when-a-rehearsal-fails).

5. **Try your app.** If your settings say how to start your app, **Open sandbox** starts
   it against the rehearsed database. Open the local address the terminal prints.
   Projects without an app offer **Verify sandbox** instead.

Want to practice first? The
[hands-on tutorial](https://ddupasquier.github.io/rehearsal-db/tutorial/) breaks and
fixes a migration in a throwaway example project.

## Find your way around

| Page               | Use it to                                                                     |
| ------------------ | ----------------------------------------------------------------------------- |
| Overview           | See the next step, whether the project is ready and the latest result.        |
| Project setup      | See what Rehearsal found, what it suggests and the choices only you can make. |
| Migrations         | Search, filter and review every migration, and see which ones are waiting.    |
| Environments       | See the local databases and containers Rehearsal manages, and clean them up.  |
| Data & auth        | See totals for your sample data, privacy rules, Storage and sign-in data.     |
| Configuration      | Change supported settings after reviewing the exact difference.               |
| Activity & reports | Follow running commands, read failures, compare results and export reports.   |

The dashboard keeps three things separate: the command running now, whether the sandbox
database is running, and the last rehearsal's result. A running database doesn't mean
the last rehearsal passed. A past result is a record of that run; it doesn't check
today's settings or migration files.

The dashboard checks your project again on its own about three seconds after you stop
saving, adding or removing files in a migration folder inside the workspace. The top
bar shows when it last checked. **Refresh** reads your settings, migration files,
baseline, sandbox status and readiness again, and changes nothing.

### Words the dashboard uses

A word with a dotted underline has a one-line explanation. Hover over it to read it.
Every page also ends with **Words on this page**, a note that lists the same
explanations and opens with the keyboard.

- **Pending migrations**: The migrations your baseline doesn't include yet. A rehearsal
  runs all of them, in order. Core calls them candidates.
- **Approval code**: A fingerprint of the pending migrations' names and contents. You
  approve a run by this code, so a changed file needs a new approval. Core calls it the
  candidate digest.
- **Fingerprint**: A code worked out from exact contents (a SHA-256 checksum). If the
  contents change, the fingerprint changes.
- **Baseline**: The saved starting point every rehearsal begins from: safe sample rows,
  plus a record of which migrations those rows already include.
- **Sandbox**: The throwaway local database a rehearsal runs in. Some screens call it
  the runtime.
- **Target**: One database Rehearsal manages for this project. Most projects have one.
- **Proof**: Your project's test command, which Rehearsal runs against the sandbox after
  the migrations.
- **Verified record**: The local record Rehearsal keeps when a sandbox and its exact
  migrations pass verification. Core calls it a verified receipt.
- **Core**: The Rehearsal command-line tool: the @rehearsal-db/core package in your
  project. The extension asks Core to do the work and shows you the results.
- **Display profile**: A saved choice of which databases the dashboard shows. It never
  changes what a rehearsal runs.
- **Environment**: One target's sandbox, with the containers and data volumes that hold
  it.
- **Privacy rules**: Your decision for every table and column of sample data: keep the
  value, replace it with a safe one or leave it out. Core calls them the sanitization
  policy.
- **Production-shaped data**: Sample data made from a copy of real data, with private
  values replaced or left out. It is optional and needs your explicit approval.
- **Stage**: One step of a command, such as restoring the baseline, applying migrations
  or running the proof.

A long fingerprint, such as the approval code, shows only its first 12 characters.
**Copy** beside it puts the whole value on your clipboard, and most places show the
whole value when you hover over the short one. **Migrations** shows the approval code
once: above the list.

Some text comes from Core word for word and keeps Core's names: Doctor's readiness
checks, the choices on **Project setup** and a failed run's explanation. The
[glossary](https://ddupasquier.github.io/rehearsal-db/glossary/) explains those.

## Rehearse your migrations

### Which migrations run

A rehearsal restores the baseline, then applies every migration after it, in order. It
never runs one file on its own.

After a run, each waiting migration says whether it's **new** since the last run,
**changed** since it, or a **replay** of a file the last run applied. When nothing is
waiting because the sandbox already has every migration, **Reset and rehearse all N**
runs them again from the baseline. Overview's next step offers it too.

### The Migrations list

- The list opens with **Waiting first**: migrations waiting to run, then the rest, each
  group in migration order.
- Your sort, filters and search are remembered for the project. Sorting changes only
  what you see; Core still runs migrations in order.
- Checkmarks are your own review notes. They never choose, reorder or skip migrations in
  a run. Up to 1,000 checked migrations are remembered after a refresh.
- Display profiles choose which databases to show and, if you like, a browser address.
  They don't create a sandbox or change what runs.

### Rehearse a migration from its file

1. Open a waiting migration and save your edits.
2. Select **Rehearse This Migration** in the editor title bar, or right-click a `.sql`
   file in the Explorer and choose it there.
3. Rehearsal checks that the saved file is one of the project's waiting migrations. If
   the file changed since the last check, it checks the project again first.
4. Confirm. You get the same **Run Rehearsal** confirmation as on Overview, with a note
   naming the file and its position.

Rehearsal still runs every pending migration, in order, under the same approval code.
If the file is already in the sandbox because the last run passed, nothing is waiting,
so Rehearsal offers **Reset and rehearse all N** instead, which restores the baseline
and runs them all again.

This works for plain SQL folders, Prisma 7 migrations and Drizzle migrations. For
Prisma 8 compiled graphs, use Overview.

Other database extensions may add their own links above migration files, such as
**Run on active connection**. Those run the file against that extension's connection,
which may be a real database, not Rehearsal's sandbox. To rehearse, use **Rehearse This
Migration** or the dashboard.

### The status bar

With Core 2.7.0 or later, the status bar shows the open migration's result from the
last rehearsal that included it. A later reset or verify doesn't replace it while
VS Code stays open.

- **passed** or **failed**: the saved file is the version that was last rehearsed. The
  tooltip names the migration or step that failed, and the statement or line when Core
  reports one. When Core can't name a file, as with Prisma 7 and Drizzle, every
  migration in the failed run shows that run's failure without blaming one of them.
- **changed since last run**: the saved file differs from the version that was
  rehearsed.
- **not rehearsed**: the file is waiting but hasn't been rehearsed yet, or not since the
  last reset, or the last rehearsal was cancelled.

With no migration open, the status bar shows the project's last run, verify or reset.
It updates after runs started from the dashboard or from a terminal. Select it to open
the dashboard. It doesn't appear in Restricted Mode.

### Warnings about risky SQL

When your Core supports it, waiting SQL migrations can show warnings about changes that
delete data, statements that change many rows at once, and constraints.
**No warning doesn't mean a migration is safe, or even valid SQL.** Anything the check
can't read stays unknown. How a change affects your data, locks, permissions and
production still needs your own review and testing. Prisma 8 compiled graphs don't get
these warnings.

The check reads your SQL files without running them, contacting a database or starting
anything. Warnings never include SQL text or row values. **Open exact migration at
finding** jumps to the spot, but only when the saved file is unchanged and has no unsaved
edits. A changed, unsaved, missing or redirected file needs a fresh check first.

Each migration shows up to ten warnings, with a note when more were left out. For the
full list, run `npx @rehearsal-db/core inspect insights --json`. If the check isn't
available, you can still review and rehearse as usual.

## When a rehearsal fails

When Core names the migration a run failed on, Overview's next step names that file and
tells you to fix it and rehearse again, until you change the file. The Migrations list
marks it, and the run's entry in **Activity & reports** shows:

- the file
- its place in the run, such as `migration 14 of 14 for primary`
- the statement or line the database reported

SQL text itself is never shown. Core 2.10.0 and earlier name only plain SQL PostgreSQL
and SQLite files, without the place, statement or line. Prisma Migrate and Drizzle apply
migrations with their own tools and don't tell Core which file failed, so their failed
runs name no file.

After a refresh, **Activity & reports** also shows Core's explanation, with sensitive
details removed, and next steps when Core has them. Anything unknown stays marked unknown.
**Open exact migration input** opens the local file Core recorded, only if it hasn't
changed. If it has changed or has unsaved edits, review it again first. The file a run
was applying when it failed isn't proof of exactly where the error is, so the extension
never guesses an error location, rewrites your SQL or retries on its own.

The [hands-on tutorial](https://ddupasquier.github.io/rehearsal-db/tutorial/) shows a
failure and its fix from start to finish.

## Try your app on the sandbox

**Open sandbox** starts the sandbox database and your app so you can try things by
hand. It appears once your settings include how to start your app and the address that
shows it's ready.

While the app runs, Overview shows whether the session is opening, running or closing,
when Core reports it. Otherwise it says **Sandbox session open**. The dashboard pauses
its project checks until the session closes; your app keeps running.

To open the app, paste the local address from the terminal that started it and choose
**Open application**. A saved address is only a preference; it doesn't prove the app is
listening. When you're done, close the app from that same terminal.

## Running and stuck commands

- **Activity & reports** can cancel a command, but only one this extension started, and
  only after you confirm.
- Rehearsal never interrupts another command to reuse its terminal. An action that
  can't start says it was **not started** and why, both in place of its confirmation
  and on the dashboard.
- If the project's terminal holds a command and Rehearsal can't confirm it finished, the
  dashboard offers **Close terminal and retry**. Close it only after that command has
  finished.

### Without shell integration

VS Code's shell integration lets Rehearsal see when a terminal command finishes. Without
it, the dashboard says so, names the likely cause (a terminal profile that starts the
shell with `-c`, or the integration setting turned off) and links VS Code's setup
instructions. Rehearsal then follows each command through Core's activity record: when
it ends, Activity shows Core's outcome, and the next action opens a new terminal. A
command Core never showed as running stays **Unverified**; close its terminal before
you retry.

### How long the dashboard watches

Live progress reads Core's activity every two seconds for five minutes. A command
without shell integration is then read every 15 seconds for up to an hour. Reaching a
limit doesn't stop or reset your app, and it doesn't mark the check as failed.

### While a command is using the project

While a command holds the project lock, the dashboard waits before checking the project
again. Environments, Overview's **Database** tile and the engine panel keep the values
they had before the command started, including your app's local address, marked
**on hold** with the time they were read. Their buttons come back at the next check.
Progress shows when Core last reported it, in local time. When Core reports that the
command ended, Activity stops showing it as running while that check runs. When
Rehearsal first has to ask Core whether a terminal's last command finished, the next
step shows that check while it runs.

<a id="project-setup-and-runtime-review"></a>

## Project setup and local resources

### Project setup

**Detected** values are facts Rehearsal found. **Suggested** values need your review.
**Your decision** marks choices Rehearsal won't guess for you.

On **Configuration**, you can change settings that hold plain values. Choose
**Review changes**, read the exact difference and choose **Apply changes**; **Cancel**
changes nothing. Settings written as code expressions need **Open configuration** and a
manual edit. If the file changes
while you're reviewing, close the review, refresh and review the current file. Your
saved and unsaved edits stay yours; nothing is overwritten.

### Review before the engine is ready

With extension **1.1** or later and Core **2.6** or later, PostgreSQL and Supabase
projects can show their checked settings, baseline and migrations before the local
engine setup is finished. **Offline review available** still means **NOT READY**: it
isn't a finished rehearsal or a running database, and the run buttons stay unavailable.
Older Core versions keep their existing Doctor and setup guidance. SQLite has its own
readiness checks.

### Local resources

**Environments** shows the resources Core manages for you, plus the CPU, memory, disk
and retention information available.

- **Sandbox maintenance** (Preview cleanup, Reset sandbox and Discard sandbox) acts on
  this project's databases. It sits above the machine-wide list.
- **Local Resources** lists environments, volumes, shared images and other projects'
  containers separately. Other projects' containers are read-only here. Search and sort
  cover the whole list. Each list pages on its own, 5, 10 or 25 cards at a time.
- Bulk selection picks the eligible images on the current page. Selections on other
  pages stay counted, and you can clear them before you review.

Cleanup always shows you an exact preview and asks you to confirm. Image cleanup never
selects database volumes; deleting volumes happens only through a reviewed environment
discard. Core enforces your protection settings. Scheduled review settings don't
install a background cleanup service.

What happens to your sandbox data:

| Action                | Sandbox data    |
| --------------------- | --------------- |
| Stop project services | Kept            |
| Approved run or reset | May be replaced |
| Reviewed discard      | Removed         |

**Inspect environment** may show recorded restore versions, which baseline and
migrations a sandbox holds, and the local ports in your settings. Those are records, not
a fresh check, and they don't prove anything is listening; use **Verify sandbox** for a
fresh check.
Numbers Rehearsal couldn't read show as unavailable, not zero. A different version
alone doesn't make a resource incompatible, and age doesn't mean you stopped using it.

### Project package link needs repair

If the dashboard reports **Project package link needs repair**, your project's Core
package points outside the project or its Git repository. Install a copy inside the
project, or a reviewed package file, then refresh. When installing from a local source
folder with npm, `--install-links` copies the package instead of linking to it. Your
baseline and data stay the same; you don't need to reset a database or editor state.

<a id="vm-shutdown--0125-release-candidate"></a>

## Stop services or shut down the VM

On a Mac, Docker usually runs inside a virtual machine (VM) that every project shares.

- **Stop project services** stops this project's services and keeps its sandbox data.
- **Shut Down VM…**, below the dashboard header or as **Rehearsal: Shut Down VM**, stops
  the whole shared VM, including other projects' work. Review the affected workloads
  and confirm. Data volumes, baselines and recovery files are kept.

Shutdown isn't available while a command holds the project lock or a command started
from the editor hasn't finished. It needs a compatible Core and the tested setup: macOS
on Apple Silicon with Colima 0.10.3, the VZ virtual machine type and the default
profile. Other setups show guidance instead.

An engine that can't be reached isn't proof the VM stopped. After a timeout or a cancel,
the result stays uncertain until a fresh check confirms it.

The review opens beside the dashboard. **Back to Rehearsal** returns you to the page and
drafts you had open. It stays disabled while the shutdown is being applied.

## Compare and export reports

In **Activity & reports**, you can compare totals from your current or older baselines.
Facts that weren't recorded stay unavailable. Matching totals don't prove that the
schema, rows or app behave the same.

Compared fingerprints are shortened like the rest; one that matches on both sides is
shown once.

You can export a report as JSON or Markdown to a file you choose. Nothing is uploaded;
review the file before you share it. The Markdown report uses the dashboard's words and
writes fingerprints in full. The JSON report keeps its technical field names, such as
`candidates.digest`; the labels and notes inside it use the dashboard's words. Reports
keep every total but list at most 1,000 readiness checks, 32 databases and 1,000
baseline versions, with a note when more were left out. If the folder's trust or the
project changes while you choose where to save, refresh and export again.

## Your database and migration tool

### SQLite file workflows

SQLite needs no Docker. It requires a supported Node.js 24 or 26 build and the
system tools `lsof` and `ps`. Node.js 22 lacks a required SQLite feature. Check the
[SQLite requirements](https://ddupasquier.github.io/rehearsal-db/sqlite/#requirements)
for supported builds before setup.

The dashboard shows whether the sandbox file is
**enabled** or **paused**. Pausing keeps your sandbox edits and doesn't close another
app's connections to the file. **Discard** is a separate, reviewed step that removes the
file Rehearsal created.

The dashboard reads SQLite through VS Code's built-in Node.js, which can differ from the
one in your terminal. If that version can't open SQLite, the dashboard stays
**NOT READY** and explains why; Rehearsal doesn't install or switch Node.js for you.
PostgreSQL-only analysis, Supabase sign-in and Storage, container cleanup and VM controls
don't apply to SQLite. The
[compatibility reference](https://github.com/Ddupasquier/rehearsal-db/blob/main/COMPATIBILITY.md)
lists the tested setups.

### Prisma 8 compiled graphs

Extension **0.1.31** or later, with Core **2.4.0** or later, supports the exact
Prisma ORM and PostgreSQL **8.0.0-rc.25** toolchain, alongside Prisma Migrate
**7.10.1**. This is a release-candidate profile, not support for every Prisma 8
release. Rehearsal doesn't upgrade your Prisma packages for you.

For now it supports one connected, linear PostgreSQL application-space graph, starting
from an empty database with the default policies. Branches, extension spaces,
migrations with invariants and policy changes aren't supported. The
[configuration reference](https://ddupasquier.github.io/rehearsal-db/configuration/)
and the
[compatibility reference](https://github.com/Ddupasquier/rehearsal-db/blob/main/COMPATIBILITY.md)
list the exact inputs and tested computers. It's tested on Ubuntu 24.04 x64 with
PostgreSQL 17, Node.js 24 and VS Code 1.143.0. Running Prisma 8 on macOS or WSL isn't
tested yet.

The dashboard keeps Core's graph order and its hash for each step. You can search graph
steps by hash. They have no date, so date filters skip them. They use format 7
baselines; Prisma Migrate 7.10.1 keeps SQL history and format 3. Compiled graphs don't
get risky-SQL warnings, impact measurement or a jump to SQL source. Core runs the
rehearsal; the editor never evaluates your Prisma configuration or migration
TypeScript.

### Knex migrations

With Core **2.10.0** or later and extension **1.3.0** or later, the extension reviews
Knex **3.3.0** / pg **8.23.1** PostgreSQL migrations and format 5 baselines.
**Open exact migration input** opens the unchanged `.cjs` file as text; the editor
doesn't load Knex or run JavaScript. Core runs the migrations in its own isolated
worker and handles recovery.

Knex doesn't record checksums of the files it applied, so the editor checks today's
files and can't prove which version ran before. Risky-SQL warnings and impact analysis
don't read JavaScript. Knex migrations have no dates, so date filters don't apply to
them. The
[configuration guide](https://github.com/Ddupasquier/rehearsal-db/blob/main/docs/configuration.md)
lists supported versions and limits.

### TypeORM migrations

With Core **2.18.0** or later and extension **1.6.0** or later, the extension reviews
TypeORM **1.1.4** or **0.3.31** / pg **8.23.1** PostgreSQL migrations and format 8
baselines. The dashboard lists your built JavaScript migrations by file name, such as
`1735689600000-AddEmail.js`, which starts with TypeORM's timestamp. **Open exact
migration input** opens the unchanged built file as text; the editor doesn't load
TypeORM or run JavaScript. Core runs the migrations in its own isolated worker and
handles recovery.

TypeORM doesn't record checksums of the files it applied, so the editor checks today's
built files and can't prove which code ran before. Risky-SQL warnings and impact
analysis don't read compiled JavaScript. Date filters use the timestamp at the start of
each file name. The
[TypeORM walkthrough](https://ddupasquier.github.io/rehearsal-db/typeorm/) covers setup.

## Versions and updates

The extension and Core have separate version numbers. The extension
checks what your installed Core can do before it offers a feature, so a compatible
older Core may be missing newer features without being broken.

| Feature                             | Core            | Extension       |
| ----------------------------------- | --------------- | --------------- |
| Prisma 8.0.0-rc.25 compiled graphs  | 2.4.0 or later  | 0.1.31 or later |
| Review before the engine is ready   | 2.6 or later    | 1.1 or later    |
| Knex 3.3.0 / pg 8.23.1              | 2.10.0 or later | 1.3.0 or later  |
| TypeORM 1.1.4 or 0.3.31 / pg 8.23.1 | 2.18.0 or later | 1.6.0 or later  |

The [capability catalog](https://ddupasquier.github.io/rehearsal-db/capabilities/)
lists published versions, and the
[compatibility reference](https://github.com/Ddupasquier/rehearsal-db/blob/main/COMPATIBILITY.md)
lists exact supported combinations.

### When Core is too old

An incompatible Core shows **Update Rehearsal** with the exact package-manager command
and the files it changes. Approve it to run the command in the project's terminal.
Package updates you make yourself are picked up without reloading VS Code.

Before you upgrade Core from 1.x to 2.x by hand, read the
[upgrade notes](https://github.com/Ddupasquier/rehearsal-db/blob/main/CHANGELOG.md). In
2.x, if your settings don't say otherwise, Rehearsal stops the sandbox after a run or
when your app exits, and keeps its data. You can still choose `keep-until-stop`.
Automatic updates never move Core to a new major version.

### Node.js

The dashboard's read-only checks use VS Code's built-in Node.js. Actions you approve
run in your project's terminal with whatever Node.js it selects. Check
`node --version` and `npm --version` there before you install Core or run a command,
and use the project's own version manager. Rehearsal doesn't install Node.js, change
version-manager settings or swap your runtime for you. See
[Getting started](https://ddupasquier.github.io/rehearsal-db/getting-started/).

<a id="keep-the-canonical-installation-current"></a>

### Keep Rehearsal up to date

Update with the Marketplace **Update** button, a verified download from GitHub, or
**Rehearsal: Check for Updates**. For direct downloads, checksums, upgrades and
rollback, follow the
[installation guide](https://ddupasquier.github.io/rehearsal-db/vscode/). Download only
from [official releases](https://github.com/Ddupasquier/rehearsal-vscode/releases), and
stop if the checksum doesn't match. Save your work before any reload.

The dashboard's **Extension** badge shows the extension version that's running,
separately from **Core**. If Rehearsal hasn't checked, or you're offline, whether an
update exists stays unknown. An installed update may need a reload before it runs; until
then the badge names both versions, for example
**Extension 1.1.0 · 1.1.1 installed · reload to use**. From Starter 0.1.33, a notice
about a newer extension or Core release shows both versions and links to that release's
notes and update steps. Opening a link doesn't install anything or save your update
choices.

#### Update checks

The extension asks for permission to check for new releases when you open a project.
**Not Now** asks again after a week. **Don't Ask Again** stops the prompt. Checking
alone never installs anything.

Core's interactive commands have a separate npm update check. To disable it, set
`REHEARSAL_UPDATE_CHECK=off` or change **Check for updates** in the terminal guide.
See [Releases and updates](https://ddupasquier.github.io/rehearsal-db/updating/).

Automatic updates for the extension and for Core are separate choices, and both start
off. Turn them on from the update prompt, from **Rehearsal: Configure Update Checks**,
or in your user settings:

```json
"rehearsal.automaticUpdates": { "extension": true, "cli": false }
```

Project settings can't turn these on for you. Turning either one off stops its future
automatic updates. Checks happen when you open a project, at most once a day. With an
automatic update turned on, Rehearsal also checks daily while VS Code stays open.

#### What automatic updates do

- Extension updates verify the official package, its checksum, its identity and
  compatibility before installing.
- Core updates through npm keep the package in the same dependency group, pin an exact
  version and turn off install scripts.
- Rehearsal waits when work is running or unknown, dependency files have pending
  changes, another update is running or a download can't be verified.
- Other package managers, prerelease or local packages and major upgrades need you to update
  by hand.
- Updates never run migrations, change how the sandbox starts or stops, or force a
  reload.

[Privacy](../PRIVACY.md) explains the network requests, and [Support](../SUPPORT.md)
covers updates that were interrupted or blocked.

### Move from a preview through 0.1.18

Previews up to 0.1.18 used a different extension ID, `rehearsal-db.rehearsal`. The
current extension won't start while VS Code still has that old ID installed.

1. Finish Rehearsal commands in every project window and save your work. Close any
   sandbox app from the terminal that started it, and wait for it to finish.
2. Uninstall `rehearsal-db.rehearsal` from the Extensions view, then reload the window.
   Don't reset or discard a database, or clear editor state, for this move.
3. Install the official `rehearsal-db.rehearsal-db`, reload if asked, reopen the
   dashboard and review your update choices.

Your project settings, keys, baselines and database and Storage data don't change.
Shared `rehearsal.*` user settings keep their values, including automatic updates. View
preferences, activity history and update-check consent aren't copied, so choose them
again.

To roll back, finish your work, uninstall the current extension, reload and install a
verified legacy VSIX you kept. Never run both IDs together. Older downloads keep their
original terms and checksums.

## Privacy, license and support

Everything included under the [Starter license](../LICENSE) is yours indefinitely at no
charge for personal or commercial development. No account, card, purchase, trial or
activation is needed. Core stays MIT-licensed.

[Privacy](../PRIVACY.md) and [Support](../SUPPORT.md) are also available from the
Command Palette. Starter support is best effort.

What the extension does and doesn't do:

- It uses Core's public command output, and stores no credentials or database rows.
- It runs nothing in a folder VS Code doesn't trust.
- Core owns running databases, keeping projects apart, locks and confirming destructive
  steps.
- The [compatibility reference](https://github.com/Ddupasquier/rehearsal-db/blob/main/COMPATIBILITY.md)
  lists supported setups. Remote and browser hosts not listed there have no tested
  support.

**Rehearsal: Reset Saved Editor State** clears your local view preferences and recent
activity history only. It doesn't change project files, databases or your update
choices.

<a id="contributing-and-local-development"></a>

## Give feedback

[Share how your first rehearsal went](https://github.com/Ddupasquier/rehearsal-db/issues/256)
or [report a problem](https://github.com/Ddupasquier/rehearsal-db/issues).
Use made-up examples and review reports before sharing. Keep credentials, private
URLs, migration files and database rows out of public issues. Report security concerns
[privately](../SECURITY.md).
