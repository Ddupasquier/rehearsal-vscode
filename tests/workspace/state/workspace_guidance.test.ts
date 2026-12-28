import { describe, expect, it } from "vitest";
import type { ProjectSnapshot } from "../../../src/workspace/inspection/project_snapshot.js";
import type { RecentOperationProgress } from "../../../src/runtime/operations/operation_progress.js";
import { sqliteCapabilities } from "../../runtime/reports/database_capabilities_fixture.js";
import {
  configurationMissing,
  journeyFor,
  sandboxSessionPresentation,
  statusFor,
  verifiedRuntimeState,
  type StatusTone,
} from "../../../src/workspace/state/workspace_guidance.js";
import {
  configurationNotFoundSnapshot,
  invalidConfigurationSnapshot,
  unconfiguredSnapshot,
  unresolvedConfigurationPathSnapshot,
} from "./missing_configuration_fixture.js";

const snapshot = (
  overrides: Partial<ProjectSnapshot> = {},
): ProjectSnapshot => ({
  workspaceName: "Guidance fixture",
  workspaceRoot: "/guidance-fixture",
  availability: "ready",
  version: "2.2.0",
  configPath: "rehearsal.config.mjs",
  readiness: { state: "READY", passed: 1, failed: 0, checks: [] },
  activity: { schemaVersion: 1, state: "idle", operation: null },
  ...overrides,
});

const runtime = (
  available: boolean | null,
  running = false,
): NonNullable<ProjectSnapshot["runtime"]> => ({
  state: running ? "running" : "stopped",
  targets: [
    {
      name: "primary",
      state: running ? "running" : "stopped",
      reason: running ? null : "runtime_not_running",
      runtimeTarget: "postgresql",
      verifiedRuntimeAvailable: available,
      endpoint: running
        ? {
            kind: "postgresql",
            host: "127.0.0.1",
            port: 58322,
            database: "postgres",
          }
        : null,
    },
  ],
});

const completedRun = (proof: boolean): RecentOperationProgress => ({
  kind: "run",
  rehearsalVersion: "2.2.0",
  progress: {
    schemaVersion: 1,
    operationId: "a".repeat(32),
    state: "completed",
    startedAt: "2026-11-02T00:00:00.000Z",
    updatedAt: "2026-11-02T00:00:01.000Z",
    elapsedMilliseconds: 1000,
    currentStage: null,
    completedStages: proof
      ? [
          {
            id: 1,
            phase: "application-proof",
            target: "primary",
            state: "completed",
            startedAt: "2026-11-02T00:00:00.000Z",
            endedAt: "2026-11-02T00:00:01.000Z",
            durationMilliseconds: 1000,
          },
        ]
      : [],
    events: [],
    truncated: { stages: false, events: false },
  },
});

describe("dashboard guidance", () => {
  it("labels offline metadata review without granting runtime readiness or completed proof", () => {
    const offline = snapshot({
      availability: "not_ready",
      offlineInspection: { state: "available" },
      readiness: { state: "NOT READY", passed: 1, failed: 1, checks: [] },
    });
    expect(statusFor(offline)).toMatchObject({
      label: "Offline review available",
      tone: "warning",
    });
    expect(statusFor(offline).detail).toContain("still not proven");
    expect(verifiedRuntimeState(offline)).toBe("unknown");
    expect(
      journeyFor(offline).find((step) => step.label === "Run")?.state,
    ).toBe("waiting");
    expect(
      journeyFor(offline).find((step) => step.label === "Verify")?.state,
    ).toBe("waiting");
  });

  const unavailable: readonly [
    ProjectSnapshot["availability"],
    string,
    StatusTone,
  ][] = [
    ["loading", "Checking your project", "active"],
    ["not_ready", "Setup needs attention", "warning"],
    ["operation_attention", "Operation needs review", "warning"],
    ["untrusted", "Workspace Trust required", "warning"],
    ["package_missing", "Rehearsal is not installed", "muted"],
    ["package_outdated", "Rehearsal update required", "warning"],
    ["error", "Project check unavailable", "warning"],
  ];
  it.each(unavailable)(
    "keeps %s distinct from readiness or successful proof",
    (availability, label, tone) => {
      expect(statusFor(snapshot({ availability }))).toMatchObject({
        label,
        tone,
      });
    },
  );

  it("distinguishes absent runtime evidence, explicit missing runtimes and verified availability", () => {
    expect(verifiedRuntimeState(snapshot())).toBe("unknown");
    expect(verifiedRuntimeState(snapshot({ runtime: runtime(null) }))).toBe(
      "unknown",
    );
    expect(verifiedRuntimeState(snapshot({ runtime: runtime(false) }))).toBe(
      "missing",
    );
    expect(verifiedRuntimeState(snapshot({ runtime: runtime(true) }))).toBe(
      "available",
    );
    expect(
      verifiedRuntimeState(
        snapshot({
          runtime: {
            state: "mixed",
            targets: [
              ...runtime(null).targets,
              { ...runtime(false).targets[0]!, name: "publication" },
            ],
          },
        }),
      ),
    ).toBe("missing");
    expect(statusFor(snapshot({ runtime: runtime(null) })).label).toBe(
      "Sandbox state needs review",
    );
    expect(statusFor(snapshot({ runtime: runtime(false) })).label).toBe(
      "Ready to create a sandbox",
    );
  });

  it("requires readiness before reporting a create-sandbox next step", () => {
    expect(
      statusFor(
        snapshot({
          runtime: runtime(false),
          readiness: { state: "NOT READY", passed: 0, failed: 1, checks: [] },
        }),
      ),
    ).toMatchObject({
      label: "Project readiness needs review",
      tone: "warning",
    });
  });

  it("does not turn a running database or a completed run into recorded CLI proof", () => {
    const running = snapshot({ runtime: runtime(true, true) });
    expect(statusFor(running)).toMatchObject({
      label: "Database sandbox running",
      tone: "muted",
    });
    expect(
      journeyFor(running).find((step) => step.label === "Run")?.state,
    ).toBe("waiting");
    const withoutProof = snapshot({
      runtime: runtime(true, true),
      activity: {
        schemaVersion: 1,
        state: "idle",
        operation: null,
        recent: [completedRun(false)],
      },
    });
    expect(
      journeyFor(withoutProof).find((step) => step.label === "Run")?.state,
    ).toBe("done");
    expect(
      journeyFor(withoutProof).find((step) => step.label === "Verify")?.state,
    ).toBe("waiting");
    const withProof = snapshot({
      ...withoutProof,
      activity: {
        schemaVersion: 1,
        state: "idle",
        operation: null,
        recent: [completedRun(true)],
      },
    });
    expect(
      journeyFor(withProof).find((step) => step.label === "Verify"),
    ).toMatchObject({ value: "CLI proof passed (recorded)", state: "done" });
  });

  it("does not borrow old success while an open session lacks readiness evidence", () => {
    const active = snapshot({
      availability: "operation_active",
      activity: {
        schemaVersion: 1,
        state: "busy",
        operation: {
          kind: "open",
          startedAt: "2026-11-02T00:01:00.000Z",
          rehearsalVersion: "2.2.0",
        },
        recent: [completedRun(true)],
      },
    });
    expect(statusFor(active)).toMatchObject({
      label: "Sandbox session open",
      tone: "active",
    });
    expect(
      journeyFor(active).find((step) => step.label === "Verify"),
    ).toMatchObject({ value: "Inspection on hold", state: "waiting" });
    expect(sandboxSessionPresentation("unknown")?.detail).toContain(
      "not confirmed",
    );
    expect(sandboxSessionPresentation("interactive")?.label).toBe(
      "Sandbox running",
    );
    expect(sandboxSessionPresentation(null)).toBeNull();
  });
});

describe("a project with no configuration", () => {
  it("is a first-run state whether Doctor reported it or another command refused", () => {
    for (const missing of [
      unconfiguredSnapshot(),
      configurationNotFoundSnapshot(),
    ]) {
      expect(configurationMissing(missing)).toBe(true);
      expect(statusFor(missing)).toEqual({
        label: "This project is not set up yet",
        detail:
          "Rehearsal has no configuration here. Guided setup creates one with your approval.",
        tone: "muted",
      });
      expect(
        journeyFor(missing).find((step) => step.label === "Set up"),
      ).toEqual({ label: "Set up", value: "Not started", state: "current" });
    }
  });

  it("stays distinct from a configuration that exists and is wrong", () => {
    for (const present of [
      invalidConfigurationSnapshot(),
      unresolvedConfigurationPathSnapshot(),
    ]) {
      expect(configurationMissing(present)).toBe(false);
      expect(statusFor(present).label).toBe("Setup needs attention");
      expect(
        journeyFor(present).find((step) => step.label === "Set up")?.value,
      ).toBe("Needs review");
    }
  });

  it("needs both of Core's signals, or Core's own refusal code", () => {
    const { discovery: _discovery, ...undiscovered } = unconfiguredSnapshot();
    expect(configurationMissing(undiscovered)).toBe(false);
    expect(
      configurationMissing({
        ...unconfiguredSnapshot(),
        readiness: { state: "NOT READY", passed: 0, failed: 0, checks: [] },
      }),
    ).toBe(false);
    expect(
      configurationMissing({
        ...unconfiguredSnapshot(),
        availability: "ready",
      }),
    ).toBe(false);
    const refused = configurationNotFoundSnapshot();
    expect(
      configurationMissing({
        ...refused,
        error: { ...refused.error!, code: "CONFIGURATION_INVALID" },
      }),
    ).toBe(false);
    // An error is never read as first run on the strength of older evidence.
    expect(
      configurationMissing({
        ...unconfiguredSnapshot(),
        availability: "error",
        error: { code: "timeout", message: "Timed out.", suggestions: [] },
      }),
    ).toBe(false);
  });
});

it("describes SQLite file readiness independently from application connections", () => {
  const current = snapshot({
    runtime: runtime(true, true),
    databaseCapabilities: sqliteCapabilities(),
  });
  expect(statusFor(current)).toMatchObject({
    label: "SQLite sandbox file enabled",
    detail: expect.stringContaining("does not prove an application connection"),
  });
  expect(statusFor({ ...current, runtime: runtime(true, false) }).label).toBe(
    "SQLite sandbox file paused",
  );
});
