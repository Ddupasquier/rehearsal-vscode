# Contributing to Rehearsal for VS Code

For help using the extension, see the [dashboard guide](docs/extension-guide.md).
For changes to the extension, see the [architecture](docs/architecture.md) and
[Core integration reference](docs/cli-contract-report.md).

## Preview the dashboard

Run `npm run preview` to view examples with synthetic data at
`http://127.0.0.1:4178`. The preview runs no Rehearsal commands and leaves your
project untouched. Try `?theme=light`, `?theme=dark-modern`, `?theme=contrast`
or `?theme=contrast-light` to review different themes.

## Check your work

Run `npm run docs:check` for Markdown-only changes and `npm run check` for code,
configuration, tooling or dependency changes. Use an isolated fixture for native
testing. Check keyboard navigation and assistive technology in VS Code itself.
