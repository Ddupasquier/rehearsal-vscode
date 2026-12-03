# Support

Rehearsal for VS Code Starter is free preview software for local development.
Support is best effort through the issue tracker. No purchase or account is
required. Rehearsal is not a backup system or production emergency service.

## Get help

1. Run **Rehearsal: Refresh Project Overview**.
2. Export a report from **Activity & reports**, and use **Support report** when
   available. Review both before sharing.
3. Open an issue at <https://github.com/Ddupasquier/rehearsal-db/issues> with the
   extension, Core, VS Code, Node, and OS versions, the failing step, and the
   redacted report. Mention whether it repeats in the
   [disposable tutorial](https://ddupasquier.github.io/rehearsal-db/tutorial/).

Never attach credentials, environment files, private SQL, raw rows, or provider
output. Security reports use the private route in [SECURITY.md](SECURITY.md).

## Common recovery

**Migration failure:** refresh for Core's recorded explanation. Unknown evidence
remains unknown; do not assume rollback or retry automatically. If exact-source
opening refuses a changed/dirty file, review your correction and obtain a fresh
plan. Follow the [failure-and-fix tutorial](https://ddupasquier.github.io/rehearsal-db/tutorial/).

**Project package link needs repair:** install a project-local copy using npm
`--install-links`, a reviewed tarball, or the published package, then refresh.
Keep your baseline and data; this repair needs no database reset.

**Blocked update:** finish the owning operation, save dependency files, and use
**Rehearsal: Check for Updates**. Confirm terminal exit and the refreshed installed
version. Extension and CLI automatic-update preferences are independent and off
by default; manage or revoke them through **Rehearsal: Configure Update Checks**.

**Interrupted package update:** an editor crash can leave a coordination lock with
unknown child-command completion. Keep automatic CLI updates off and report it.
Do not delete lock metadata while a package manager may still be running. Offline
services, editor policies, and unsupported combinations may require manual recovery.

See the [workbench guide](https://github.com/Ddupasquier/rehearsal-vscode/blob/main/docs/extension-guide.md) for detailed workflows.

## Support terms

Starter has no response deadline or service-level agreement. Existing accepted
commercial-preview orders retain their best-effort priority handling and initial
response target of three business days. Additional purchase, refund, support, or
private-contact terms remain governed by the accepted order.
