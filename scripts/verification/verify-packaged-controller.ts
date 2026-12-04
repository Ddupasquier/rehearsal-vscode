/** Execute the compiled controller in an isolated DOM double, not a browser. */
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { checkCompiledController } from "./compiled-controller-check.js";
import type { ProjectSnapshot } from "../../src/workspace/inspection/project_snapshot.js";

// Fixed build outputs only. Never resolve code from a consumer workspace.
const { renderWorkspaceDocument } = require(
  resolve(__dirname, "../../dist/src/workspace_view.js"),
) as typeof import("../../src/workspace/dashboard/workspace_view.js");
const { migrationReviewIdentity } = require(
  resolve(__dirname, "../../dist/src/workspace_view_state.js"),
) as typeof import("../../src/workspace/state/workspace_view_state.js");
const { WORKSPACE_ACTION_IDS } = require(
  resolve(__dirname, "../../dist/src/action_catalog.js"),
) as typeof import("../../src/workspace/actions/action_catalog.js");
const snapshot: ProjectSnapshot = {
  workspaceName: "Packaged controller check",
  workspaceRoot: "/never-displayed",
  availability: "ready",
};
const html = renderWorkspaceDocument(snapshot, {
  resourceSource: "fixture:",
  stylesheetUri: "fixture:style",
  logoUri: "fixture:logo",
  scriptNonce: "compiled-check",
  actionUris: Object.fromEntries(
    WORKSPACE_ACTION_IDS.map((id) => [id, `fixture:action/${id}`]),
  ) as Record<(typeof WORKSPACE_ACTION_IDS)[number], string>,
});
checkCompiledController(html, migrationReviewIdentity(snapshot));
console.log(
  "Compiled webview controller initialized without Node globals. This is not rendered or assistive-technology acceptance.",
);
