<p align="center">
  <img src="media/rehearsal-readme.png" width="96" height="96" alt="Rehearsal logo" />
</p>

<h1 align="center">Rehearsal DB for VS Code</h1>

<p align="center"><strong>Try your database migrations on realistic sample data before you deploy them.</strong></p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=rehearsal-db.rehearsal-db"><img alt="VS Code Marketplace version" src="https://img.shields.io/visual-studio-marketplace/v/rehearsal-db.rehearsal-db?style=flat-square&label=Marketplace&labelColor=1c2a34&color=287b5c" /></a>
</p>

A migration is a file that changes your database's structure, such as adding a column
or making a field required. A migration can work on your nearly empty development
database and still fail in production, where real rows get in the way.

Rehearsal DB helps you catch that first, from a dashboard in VS Code. It builds a
throwaway copy of your database on your own computer, fills it with safe sample data,
runs the migrations you approve and checks the result. A rehearsal never touches your
real database.

## What you can do

- **See where you stand.** The dashboard shows which migrations are waiting to be tried
  and suggests the next step.
- **Rehearse with one button.** Every run starts fresh from the same sample data, so one
  run never spoils the next.
- **Find the problem quickly.** When a plain SQL migration fails, you see which file, its
  place in the run and the statement or line the database reported.
- **Rehearse from the file you're editing**, and see its last result in the status bar.
- **Try your app by hand** against the rehearsed database.
- **Keep your computer tidy.** See what Rehearsal is running, and preview any cleanup
  before you confirm it.
- **Share what happened** in a report you export and review yourself.

## What it works with

| What       | Support                                                                  |
| ---------- | ------------------------------------------------------------------------ |
| Databases  | PostgreSQL, Supabase and SQLite files                                    |
| Migrations | Plain SQL with any of them; on PostgreSQL, also Prisma, Drizzle and Knex |
| Computers  | macOS and Linux; Windows through WSL 2, as a preview                     |

Each tool has its own limits. The
[compatibility reference](https://github.com/Ddupasquier/rehearsal-db/blob/main/COMPATIBILITY.md)
has the exact versions.

## Before you start

You'll need:

- **VS Code 1.101 or later** on macOS or Linux. On Windows, follow
  [Windows setup](https://ddupasquier.github.io/rehearsal-db/getting-started/#windows-use-a-wsl-2-linux-workspace)
  to work inside WSL 2.
- **Node.js 22, 24 or 26** for your project. Run `node --version` in VS Code's terminal
  to check.
- **For PostgreSQL or Supabase:** Docker, or another Docker-compatible engine, running
  on your computer. `docker info` should finish without an error. Rehearsal doesn't
  download images during a rehearsal, so download the database image once first:

  ```sh
  docker pull postgres:17-alpine
  ```

  Supabase projects also need the supported
  [Supabase CLI](https://github.com/Ddupasquier/rehearsal-db/blob/main/COMPATIBILITY.md),
  which downloads its own images the first time it starts.

- **For SQLite:** nothing else.

## Get started

1. **Install Rehearsal DB** from the
   [Marketplace](https://marketplace.visualstudio.com/items?itemName=rehearsal-db.rehearsal-db).
   The publisher is **rehearsal-db**.
2. **Open your app's folder** in VS Code: the one with `package.json` and your
   migrations. If VS Code asks whether you trust the folder's authors and it's your own
   project, trust it. Rehearsal doesn't run anything in an untrusted folder.
3. **Open the dashboard.** It usually opens on its own. If it doesn't, open the Command
   Palette (<kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd> on macOS,
   <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd> on Linux) and choose
   **Rehearsal: Open Dashboard**.
4. **Follow Next best step** at the top of the dashboard. If your project doesn't use
   Rehearsal yet, it offers **Install Rehearsal**, which adds the free
   `@rehearsal-db/core` package to your project. Then **Open guided setup** walks you
   through creating a settings file and your sample data in VS Code's terminal.
5. **Run your first rehearsal.** Once migrations are waiting, Next best step offers
   **Review migrations** and **Run rehearsal**. Look over the list, then choose
   **Run rehearsal** and confirm. The run happens in the terminal, and the dashboard
   shows whether it passed.

Looking around the dashboard only reads your project. Apart from automatic updates you
turn on yourself, anything that installs a package or changes a database asks you
first.

New to migrations? The
[hands-on tutorial](https://ddupasquier.github.io/rehearsal-db/tutorial/) lets you
break and fix one in a throwaway example project.

## Free and private

Starter is the free edition of Rehearsal DB. Everything included in Starter is yours
**indefinitely at no charge** for personal or commercial development. You don't need an
account, a card or a trial. The Rehearsal engine it uses, Core, is open source under the
MIT license.

The extension has no telemetry. It checks for new releases only if you agree, and
automatic updates for the extension and for Core are separate choices, both off until
you turn them on. An update never runs a migration or forces VS Code to reload.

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
[Support](https://github.com/Ddupasquier/rehearsal-vscode/blob/main/SUPPORT.md) ·
[Contributing](https://github.com/Ddupasquier/rehearsal-vscode/blob/main/docs/extension-guide.md#contributing-and-local-development)
