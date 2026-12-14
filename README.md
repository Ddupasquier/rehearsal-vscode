<p align="center">
  <img src="media/rehearsal-readme.png" width="96" height="96" alt="Rehearsal logo" />
</p>

<h1 align="center">Rehearsal DB for VS Code</h1>

<p align="center"><strong>Test database changes before applying them.</strong></p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=rehearsal-db.rehearsal-db"><img alt="VS Code Marketplace version" src="https://img.shields.io/visual-studio-marketplace/v/rehearsal-db.rehearsal-db?style=flat-square&label=Marketplace&labelColor=1c2a34&color=287b5c" /></a>
</p>

Rehearsal DB helps you review migrations, try them against disposable local data, and
inspect the result without leaving VS Code. It uses your project's Rehearsal CLI
(Core); the dashboard shows readiness, the next useful action, and local resource
status.

## What you can do

- Review SQL, Prisma Migrate **7.10.1**, the pinned **Prisma 8.0.0-rc.25** compiled
  graph profile, Drizzle and **Knex** migrations. Each has its own
  [compatibility limits](https://github.com/Ddupasquier/rehearsal-db/blob/main/COMPATIBILITY.md).
- Rehearse changes, verify a database, or open a hands-on application session.
- Rehearse a migration from its file and see its last result in the status bar.
- See which plain SQL migration a failed run stopped on, its place in the run and the
  statement or line the database reported.
- Browse baselines, compare environment evidence, and export redacted reports.
- Inspect local resources and preview cleanup before confirming changes.
- Use SQLite file workflows without a container VM.

With Rehearsal DB **1.1** or later and Core **2.6** or later, [offline review](https://github.com/Ddupasquier/rehearsal-vscode/blob/main/docs/extension-guide.md#project-setup-and-runtime-review)
keeps validated PostgreSQL/Supabase metadata visible while setup remains **NOT READY**.
Older Core versions retain their existing setup guidance.

Inspection is read-only. Database operations and cleanup retain their review and
confirmation steps. Static SQL warnings help review; they do not prove safety and
are unavailable for Prisma 8 compiled graphs.

## Get started

1. Install [**Rehearsal DB**](https://marketplace.visualstudio.com/items?itemName=rehearsal-db.rehearsal-db)
   from publisher **rehearsal-db** (ID `rehearsal-db.rehearsal-db`).
2. Open your application folder. If it does not already use Rehearsal, run:

   ```sh
   npm install --save-dev @rehearsal-db/core
   ```

3. Open the Command Palette → **Rehearsal: Open Dashboard**.
4. Follow **Next best step** to configure your project and baseline.

Use the [getting-started guide](https://ddupasquier.github.io/rehearsal-db/getting-started/)
for baseline setup and the [workbench guide](https://github.com/Ddupasquier/rehearsal-vscode/blob/main/docs/extension-guide.md)
for daily use. The [installation guide](https://ddupasquier.github.io/rehearsal-db/vscode/)
covers GitHub VSIX downloads, upgrades, and migration from older previews.

## Requirements

Desktop **VS Code 1.101+** on **macOS or Linux**, with project **Node.js 22, 24 or 26**.
Windows uses the **WSL 2 compatibility preview** with the project and tools inside
Linux; native Windows execution is unsupported. Individual database and ORM workflows
have narrower [tested environments](https://github.com/Ddupasquier/rehearsal-db/blob/main/COMPATIBILITY.md).

SQLite workflows need nothing more. PostgreSQL and Supabase workflows need **Docker**
or another Docker-compatible engine running locally; `docker info` should succeed.
Rehearsal never downloads an image during a rehearsal, so pull the PostgreSQL image
once beforehand:

```sh
docker pull postgres:17-alpine
```

Supabase projects also need the supported
[Supabase CLI](https://github.com/Ddupasquier/rehearsal-db/blob/main/COMPATIBILITY.md),
which downloads its own service images the first time it starts.

Prisma 8 support is specifically the release-candidate **8.0.0-rc.25** profile,
alongside retained Prisma Migrate 7.10.1 support. It needs Core **2.4.0** or later and
Rehearsal DB **0.1.31** or later. See the [Prisma 8 workflow](https://github.com/Ddupasquier/rehearsal-vscode/blob/main/docs/extension-guide.md#prisma-8-compiled-graphs)
for its graph restrictions.

Knex **3.3.0** / pg **8.23.1** PostgreSQL migrations need Core **2.10.0** or later and
Rehearsal DB **1.3.0** or later. The editor opens them as text and never runs them;
Core runs them in an isolated worker. See the [Knex workflow](https://github.com/Ddupasquier/rehearsal-vscode/blob/main/docs/extension-guide.md#knex-migrations).
The [capability catalog](https://ddupasquier.github.io/rehearsal-db/capabilities/)
lists current releases and qualification scope.

## Free Starter and privacy

Starter is the free edition of Rehearsal DB. All included Starter features are yours
**indefinitely at no charge** for personal or commercial development. No account,
card, or trial is required. Core is MIT-licensed.

The extension includes no telemetry. Optional release checks need consent; automatic
extension and CLI updates have separate opt-ins, both off by default. Updates never
force an editor reload or run a migration.

[Privacy](https://github.com/Ddupasquier/rehearsal-vscode/blob/main/PRIVACY.md) ·
[License](https://github.com/Ddupasquier/rehearsal-vscode/blob/main/LICENSE) ·
[Support](https://github.com/Ddupasquier/rehearsal-vscode/blob/main/SUPPORT.md) ·
[Contributing](https://github.com/Ddupasquier/rehearsal-vscode/blob/main/docs/extension-guide.md#contributing-and-local-development)
