<p align="center">
  <img src="media/rehearsal-readme.png" width="96" height="96" alt="Rehearsal logo" />
</p>

<h1 align="center">Rehearsal for VS Code</h1>

<p align="center"><strong>Test database migrations before you deploy.</strong></p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=rehearsal-db.rehearsal-db"><img alt="VS Code Marketplace version" src="https://img.shields.io/visual-studio-marketplace/v/rehearsal-db.rehearsal-db?style=flat-square&label=Marketplace&labelColor=1c2a34&color=287b5c" /></a>
</p>

Making an email address required can work on an empty table and fail on an older
account with a missing email.

Rehearsal lets you try that change from a dashboard in VS Code. The free **Starter**
extension uses **Core**, the Rehearsal command-line tool in your project. Core builds
a temporary local database from sample data you review, applies the migrations you
approve and runs your tests.

<p align="center">
  <img src="media/rehearsal-dashboard.png" width="787" alt="The Rehearsal dashboard in VS Code for the sample PostgreSQL project from the Core tutorial. It shows Core 2.16.0 and extension 1.4.5, the local container engine running, and the last rehearsal completed. Four tiles read: readiness 15 of 15 checks, a baseline of 1 table, no migrations waiting, and the database stopped." />
</p>

Want to see this with a sample project first? The
[hands-on PostgreSQL tutorial](https://ddupasquier.github.io/rehearsal-db/tutorial/)
downloads the project shown above, with fictional data.

## What you can do

- **Review and run** all pending migrations in order. You can start from the dashboard
  or a supported migration file. The status bar shows the file's last result.
- **Find the problem.** When a plain SQL migration fails, see the file, its place in
  the run and the statement or line the database reported.
- **Try your app** against the rehearsed database. Start another rehearsal from the
  same sample data whenever you want to repeat the test.
- **Manage local resources.** See what's running and preview cleanup before confirming.
- **Share results** by exporting a report you can review before sending.

## What it works with

| What       | Support                                                                             |
| ---------- | ----------------------------------------------------------------------------------- |
| Databases  | PostgreSQL, Supabase and SQLite files                                               |
| Migrations | Plain SQL on all three. PostgreSQL also supports Prisma, Drizzle, Knex and TypeORM. |
| Computers  | macOS, Linux and Windows through WSL 2 (preview)                                    |

Each tool has its own limits. The
[compatibility reference](https://github.com/Ddupasquier/rehearsal-db/blob/main/COMPATIBILITY.md)
has the exact versions.

## Before you start

Use desktop **VS Code 1.101 or later** on macOS or Linux. On Windows, follow
[Windows setup](https://ddupasquier.github.io/rehearsal-db/getting-started/#windows-use-a-wsl-2-linux-workspace)
to work inside WSL 2. Check your Node.js version in VS Code's terminal with
`node --version`.

- **PostgreSQL and Supabase** use Node.js 22, 24 or 26 and a running Docker-compatible
  engine. Check that `docker info` succeeds.
  - **PostgreSQL** needs the local image. Run `docker pull postgres:17-alpine` once.
  - **Supabase** needs a [supported Supabase CLI](https://github.com/Ddupasquier/rehearsal-db/blob/main/COMPATIBILITY.md).
    It downloads its own images on first start.
- **SQLite** needs no Docker. Check the [SQLite requirements](https://ddupasquier.github.io/rehearsal-db/sqlite/#requirements)
  for compatible Node.js 24 or 26 builds, VS Code versions and the system tools
  `lsof` and `ps`. Node.js 22 can't run SQLite rehearsals.

## Get started

1. **Install Rehearsal: test database migrations** from the
   [Marketplace](https://marketplace.visualstudio.com/items?itemName=rehearsal-db.rehearsal-db).
   The publisher is **rehearsal-db**.
2. **Open the folder** containing your app's `package.json` and migrations. Only
   enable Workspace Trust if you trust its authors. Rehearsal runs nothing in an
   untrusted folder.
3. **Open the dashboard.** If it doesn't open automatically, use the Command Palette
   (<kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd> on macOS,
   <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd> on Linux or Windows) and choose
   **Rehearsal: Open Dashboard**. Opening the dashboard only reads your project.
4. **Follow Next best step.** If Core is missing, choose **Install Rehearsal** and
   review the command before adding `@rehearsal-db/core` to your project. Choose
   **Open guided setup** to create your settings and save the sample data in VS Code's
   terminal. At **Stage 4 of 4**, return to the dashboard and choose **Refresh**.
5. **Review and run.** Choose **Review migrations**, check the full list, then choose
   **Run rehearsal** and confirm. The dashboard shows the result. If your sample data
   already includes every migration, there's nothing waiting to run.

Core rejects hosted database targets during ordinary rehearsals and filters inherited
credentials. Check that your app and tests use local settings too, especially if they
load their own `.env` files.

New to migrations? The
[hands-on tutorial](https://ddupasquier.github.io/rehearsal-db/tutorial/) lets you
break and fix one in a throwaway example project.

## Free and private

Everything included in Starter is yours **indefinitely at no charge** for
personal or commercial development. No account, card or trial is required. Core is
open source under the MIT license.

The extension has no telemetry. It checks for releases only with your permission.
Automatic updates for the extension and Core are separate choices, both off by default.
An update never runs migrations or forces VS Code to reload.

Core's interactive commands check npm for updates separately. Set
`REHEARSAL_UPDATE_CHECK=off` to [disable that check](https://ddupasquier.github.io/rehearsal-db/updating/).

## Learn more

- [Extension guide](https://github.com/Ddupasquier/rehearsal-vscode/blob/main/docs/extension-guide.md):
  every dashboard page, button and message, and what to do when something fails.
- [Getting started](https://ddupasquier.github.io/rehearsal-db/getting-started/): set
  up Rehearsal in your own project, step by step.
- [Glossary](https://ddupasquier.github.io/rehearsal-db/glossary/): baseline, sandbox
  and the other words Rehearsal uses, in plain language.
- [Troubleshooting](https://ddupasquier.github.io/rehearsal-db/troubleshooting/):
  fixes for common setup problems.
- [Other ways to install](https://ddupasquier.github.io/rehearsal-db/vscode/): direct
  downloads from GitHub, upgrades and moving from an older preview.

[Privacy](https://github.com/Ddupasquier/rehearsal-vscode/blob/main/PRIVACY.md) ·
[License](https://github.com/Ddupasquier/rehearsal-vscode/blob/main/LICENSE) ·
[Support](https://github.com/Ddupasquier/rehearsal-vscode/blob/main/SUPPORT.md)
