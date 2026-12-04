# Security boundary

This is the extension's security model for contributors and reviewers. The
extension consumes the workspace-installed Rehearsal CLI's public JSON contracts.
Core owns database execution, migration, sanitization, identity, Storage, restore,
and cleanup. User instructions live in the [workbench guide](https://github.com/Ddupasquier/rehearsal-vscode/blob/main/docs/extension-guide.md).

## Trust and execution

- Untrusted workspaces run no process. Package resolution stays within the
  containing repository; global installations and external package links are refused.
- Read-only inspection launches the validated CLI bin through argument arrays
  with `shell: false` and a restricted infrastructure environment. Credentials
  are not passed through that environment.
- Unknown schemas, malformed/oversized output, timeouts, and contradictory state
  become unavailable evidence. Human terminal output is never parsed.
- Logs exclude raw output, credentials, configuration contents, and absolute paths.
  The extension does not read private row data, privacy keys, or source-policy files.
- Cancellation affects only extension-owned processes or terminals. Discovered
  operations never establish process ownership.

User-triggered operations preview a fixed public command before opening a
project-scoped terminal. Core still enforces target isolation, exact digests,
locks, and destructive confirmations. VM shutdown is the narrow JSON-dispatch
exception: exact workload review and final confirmation remain required. Missing
shutdown evidence stays uncertain, not successful.

## Webview, configuration, and source files

The workbench has no network capability. A fresh CSP nonce authorizes its packaged
script. Closed messages carry bounded preferences, opaque action IDs, report
requests, or supported configuration proposals; they cannot supply shell text,
credentials, arbitrary paths, or executable code.

Configuration edits support known literals only. Exact-diff approval, trust,
activity, dirty-document, and file-identity checks precede save. Concurrent changes
require fresh review; arbitrary expressions remain manual-only. Core validates the
complete file before it affects runtime behavior.

Failure diagnoses require the closed Core schema and a matching failed operation.
The editor does not classify SQL/provider output or infer rollback, retry, cleanup,
or a SQL error location. Source opening resolves an opaque operation/review ID
against current evidence. It requires a confined regular UTF-8 file, no symlink
redirect, unchanged identity/hash, and an unchanged clean editor buffer. SQL stays
in the explicitly opened native editor, outside webviews, exports, and saved state.

Optional Static Migration Insights requires advertised capabilities and exact
binding to the independently read complete plan. Unknown or SQL-bearing fields
are refused. Lexical findings are neither syntax nor safety verdicts; unavailable
analysis does not disable ordinary review. Source positions must exist in the
verified document. The explicit BOM/EOL projection and all bounds are owned by
[architecture](https://github.com/Ddupasquier/rehearsal-vscode/blob/main/docs/architecture.md#optional-static-migration-insights); no other
decoding difference is accepted.

## Updates and extension identity

Passive inspection is network-free. Optional advisories require consent and use
fixed public npm/GitHub metadata endpoints with bounded requests and no project
data. Metadata consent never authorizes installation. Automatic extension and CLI
updates require separate machine-scoped user opt-ins, initially off; project
settings cannot grant consent. Revocation cancels queued automatic work.

Automatic CLI updates require verified registry/npm provenance, unchanged exact
manifest/lock metadata, a compatible version series, an idle trusted project,
confirmed terminal completion, and cross-window coordination. Dependency groups
are preserved, versions pinned, and installation scripts disabled. Unknown,
dirty, candidate/local, or breaking cases require manual review.

Automatic extension updates accept only official canonical GitHub VSIX assets.
Bounded archive inspection verifies SHA-256, publisher/name/version, and engine
compatibility. HTTPS redirects are limited to GitHub release assets. A checksum
from the same release proves integrity, not independent publisher authentication.
An exclusive installation lock and fresh consent/activity checks guard dispatch.
Interrupted or uncertain state preserves recovery files; age alone cannot authorize
removal. No migration, database operation, or forced reload occurs.

Canonical identity is `rehearsal-db.rehearsal-db`, with assets named
`rehearsal-db-<version>.vsix`. Legacy identity `rehearsal-db.rehearsal` is refused
for automatic updates and coexistence. Migration is explicit uninstall/reload/install;
private legacy storage is not imported, and shared user settings remain unchanged.
See the [migration guide](https://github.com/Ddupasquier/rehearsal-vscode/blob/main/docs/extension-guide.md#move-from-a-preview-through-0118).

## Reporting a vulnerability

Use the private process in Core's
[security policy](https://github.com/Ddupasquier/rehearsal-db/blob/main/SECURITY.md).
Do not include secrets or private database/source data in public issues.
