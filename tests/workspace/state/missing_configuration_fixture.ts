import type { ProjectDiscoveryData } from "../../../src/contracts.js";
import type { ProjectSnapshot } from "../../../src/workspace/inspection/project_snapshot.js";

/**
 * What Core 2.20.0 reports for a project that has the package installed and no
 * configuration file. The wording was read from the real CLI, not invented.
 */
const CHECKED =
  "No Rehearsal configuration was found. Checked: rehearsal.config.mjs, rehearsal.config.js, rehearsal.config.ts, infrastructure/rehearsal/rehearsal.config.mjs, infrastructure/rehearsal/rehearsal.config.ts.";

export const SETUP_COMMAND_REMEDIATION =
  "Run rehearsal setup to preview first-run files for this project, then rehearsal setup --write to create them.";

const discovery = (
  state: ProjectDiscoveryData["configuration"]["state"],
): NonNullable<ProjectSnapshot["discovery"]> => ({
  source: "core",
  profile: {
    schemaVersion: 1,
    project: { name: "unconfigured-app", packageManifest: "present" },
    detected: [],
    suggested: [],
    decisions: [],
    configuration: {
      state,
      activePath: state === "missing" ? null : "rehearsal.config.mjs",
      discoveredPaths: state === "missing" ? [] : ["rehearsal.config.mjs"],
      fields:
        state === "missing"
          ? [
              {
                path: "configuration.path",
                status: "not_detected",
                sourceItemIds: [],
              },
            ]
          : [],
    },
    safety: {
      projectCodeExecuted: false,
      environmentFilesRead: false,
      databaseContacted: false,
      containerEngineStarted: false,
    },
  },
});

/** `doctor` on the unconfigured project: NOT READY, one failed check, no error. */
export const unconfiguredSnapshot = (): ProjectSnapshot => ({
  workspaceName: "unconfigured-app",
  workspaceRoot: "/workspace/unconfigured-app",
  availability: "not_ready",
  version: "2.20.0",
  packageLocation: "node_modules/@rehearsal-db/core",
  activity: { schemaVersion: 1, state: "idle", operation: null },
  readiness: {
    state: "NOT READY",
    passed: 0,
    failed: 1,
    checks: [
      {
        id: "configuration",
        label: "Versioned configuration",
        status: "fail",
        detail: CHECKED,
        remediation: SETUP_COMMAND_REMEDIATION,
      },
    ],
  },
  discovery: discovery("missing"),
});

/** Any other command on that project: a refusal with Core's own code. */
export const configurationNotFoundSnapshot = (): ProjectSnapshot => ({
  workspaceName: "unconfigured-app",
  workspaceRoot: "/workspace/unconfigured-app",
  availability: "error",
  version: "2.20.0",
  packageLocation: "node_modules/@rehearsal-db/core",
  activity: { schemaVersion: 1, state: "idle", operation: null },
  discovery: discovery("missing"),
  error: {
    code: "CONFIGURATION_NOT_FOUND",
    message: CHECKED,
    suggestions: [
      "Run rehearsal setup to preview first-run files for this project, or pass --config=<path> if the configuration is elsewhere.",
    ],
    exitCode: 2,
  },
});

/** A configuration file that exists and does not validate: set up, but wrong. */
export const invalidConfigurationSnapshot = (): ProjectSnapshot => ({
  ...unconfiguredSnapshot(),
  readiness: {
    state: "NOT READY",
    passed: 0,
    failed: 1,
    checks: [
      {
        id: "configuration",
        label: "Versioned configuration",
        status: "fail",
        detail: "runtime.target must be a supported database target.",
        remediation: "Correct rehearsal.config.mjs, then run doctor again.",
      },
    ],
  },
  discovery: discovery("present_unvalidated"),
});

/** A configured path that does not resolve: Doctor names topology, not setup. */
export const unresolvedConfigurationPathSnapshot = (): ProjectSnapshot => ({
  ...unconfiguredSnapshot(),
  readiness: {
    state: "NOT READY",
    passed: 0,
    failed: 1,
    checks: [
      {
        id: "runtime-topology",
        label: "Dependent runtime isolation",
        status: "fail",
        detail: "ENOENT: no such file or directory",
        remediation:
          "Give every target a readable config with unique ports, project ID, environment file, and .rehearsal artifact directory.",
      },
    ],
  },
});
