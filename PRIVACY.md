# Privacy and data use

Rehearsal for VS Code does not include telemetry, advertising, analytics, or an
extension account. It does not upload database rows, baselines, Storage objects,
credentials, SQL, environment files, project source, or workspace paths.

## Local data

Configuration, policies, baselines, and runtime data stay on your machine. The
extension keeps local view preferences, a validated loopback address, and at most
20 activity receipts containing action labels, timestamps, outcomes, and exit
codes. Workspace identities are hashed. Optional update consent, check/defer times,
and skipped versions also stay local.

Core may supply redacted migration failure explanations with classifications,
SQLSTATE, recovery guidance, and an exact attempted-input filename, digest, and safe
relative path. They exclude SQL, row values, connection strings, and raw provider
output. The extension does not copy diagnoses or raw CLI responses into saved
activity receipts.

When a project inspection fails, the Rehearsal output channel logs the failure code,
message and exit code, plus up to 20 lines of Core's stderr with credentials and
tokens masked. VS Code keeps output-channel logs in its local log folder; the
extension does not send them anywhere.

Optional Static Migration Insights reads bounded project-local SQL through Core
without executing it, starting an engine, or contacting a database. Findings
contain fixed warnings and source positions, filenames, hashes, and safe relative
paths; they contain no SQL bodies, identifiers, or row values. They remain in
memory, outside saved activity and exports. Technical limits are documented in
[architecture](https://github.com/Ddupasquier/rehearsal-vscode/blob/main/docs/architecture.md#optional-static-migration-insights).

An explicit **Open exact migration input** or **Open exact migration at finding**
reads the selected local file (up to 2 MiB) and verifies its identity and bytes.
Changed/dirty files and symlink redirects are refused. SQL appears only in the
native editor, outside the webview, reports, and saved extension state.

**Rehearse This Migration** and the status bar item hash the saved migration file
(up to 4 MiB) to match it to Core's candidate list and last saved result. The hash
and result stay in memory; the file's contents are not stored or shown.

Use **Rehearsal: Reset Saved Editor State** to remove project view preferences and
activity receipts. Update preferences are separate: manage them with
**Rehearsal: Configure Update Checks**. Uninstalling stops future extension work.

## Optional release checks and updates

Passive project inspection makes no network request. An explicit one-time check
or consented release check contacts only `registry.npmjs.org` and `api.github.com`.
Servers see ordinary connection information such as your IP address. Requests send
no project names, paths, files, installed versions, credentials, or database data.
Metadata-only checks run at project opening, at most daily.

Automatic installation has independent extension and CLI opt-ins, both off by
default. They are saved in machine-scoped user settings as
`rehearsal.automaticUpdates.extension` and `.cli`, outside repository configuration
and Settings Sync. Closing or deferring a prompt does not opt in. Turning either
flag off revokes its future work. While either is enabled, checks also run daily
in the open editor window; turning both off stops that timer. No separate daemon
is installed. Metadata-only opening checks retain their separate consent.

Automatic extension updates download the official GitHub release's VSIX and
`SHA256SUMS`, including GitHub's HTTPS redirect to
`release-assets.githubusercontent.com`. Services see the public asset requested
and ordinary connection information. Rehearsal verifies checksum, package identity,
and compatibility before handing the local file to VS Code. No reload is forced.

Automatic CLI updates authorize the project's npm registry/package-manager traffic
for compatible exact versions, with installation scripts disabled. Active work,
dirty dependency files, or unavailable verification defer updates. Neither update
path requests database operations.

## Other connections and sharing

Networking can also happen when you explicitly open a link, approve a package
operation, or run a Rehearsal workflow whose reviewed configuration uses an allowed
service. Those actions follow the browser, registry, provider, and Core policies.
The extension never contacts a hosted database by itself.

Report export writes only to the local destination you choose; nothing is shared
automatically. Review reports before posting them.

## Older preview migration

The current identity, `rehearsal-db.rehearsal-db`, does not import private storage
from legacy `rehearsal-db.rehearsal` previews. View preferences, activity receipts,
and metadata-check consent start separately. Shared user settings, including
previously chosen automatic-update flags, keep their values. Review them during
[migration](https://github.com/Ddupasquier/rehearsal-vscode/blob/main/docs/extension-guide.md#move-from-a-preview-through-0118). Project
configuration, credentials, baselines, and database data are unchanged.

## Questions

See [Support](SUPPORT.md). Report security concerns privately using
[SECURITY.md](SECURITY.md); never put secrets or private data in a public issue.
