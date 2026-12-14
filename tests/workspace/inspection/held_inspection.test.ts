import { describe, expect, it } from "vitest";
import {
  heldCheckedLabel,
  heldDuringOperation,
  heldInspectionFrom,
  operationHoldSentence,
} from "../../../src/workspace/inspection/held_inspection.js";
import type { ProjectSnapshot } from "../../../src/workspace/inspection/project_snapshot.js";
import {
  engineSnapshot,
  lifecycleStatus,
} from "../../runtime/engines/engine_lifecycle_fixture.js";

const runtime: NonNullable<ProjectSnapshot["runtime"]> = {
  state: "running",
  targets: [
    {
      name: "primary",
      state: "running",
      reason: null,
      runtimeTarget: "postgresql",
      verifiedRuntimeAvailable: true,
      endpoint: null,
    },
  ],
};
const inspected: ProjectSnapshot = {
  ...engineSnapshot(),
  availability: "ready",
  inspectedAt: "2026-12-12T10:04:05.000Z",
  runtime,
};
const busy = (kind?: string): ProjectSnapshot => ({
  workspaceName: "fixture",
  workspaceRoot: "/workspace",
  availability: "operation_active",
  activity: {
    schemaVersion: 1,
    state: "busy",
    operation: kind
      ? { kind, startedAt: "2026-12-12T10:05:00Z", rehearsalVersion: "2.10.0" }
      : null,
  },
});

describe("held inspection evidence", () => {
  it("keeps the last engine and environment values with their time", () => {
    expect(heldInspectionFrom(inspected)).toEqual({
      inspectedAt: "2026-12-12T10:04:05.000Z",
      engineLifecycle: { state: "available", report: lifecycleStatus() },
      runtime,
    });
  });

  it("carries held values forward and prefers newer evidence", () => {
    const held = heldInspectionFrom(inspected)!;
    const fresher = {
      state: "unavailable" as const,
    };
    expect(
      heldInspectionFrom({
        ...busy("run"),
        heldInspection: held,
        engineLifecycle: fresher,
      }),
    ).toEqual({ ...held, engineLifecycle: fresher });
    expect(
      heldInspectionFrom({ ...busy("run"), heldInspection: held }),
    ).toEqual(held);
  });

  it("keeps the last application address", () => {
    const held = heldInspectionFrom({
      ...inspected,
      applicationUrl: "http://localhost:5175",
    })!;
    expect(held.applicationUrl).toBe("http://localhost:5175");
    expect(
      heldInspectionFrom({ ...busy("run"), heldInspection: held })
        ?.applicationUrl,
    ).toBe("http://localhost:5175");
    expect(
      heldInspectionFrom({
        workspaceName: "fixture",
        workspaceRoot: "/workspace",
        availability: "ready",
        applicationUrl: "http://localhost:3000",
      }),
    ).toEqual({ applicationUrl: "http://localhost:3000" });
  });

  it("holds nothing without engine or environment evidence", () => {
    expect(heldInspectionFrom(undefined)).toBeUndefined();
    expect(heldInspectionFrom(busy("run"))).toBeUndefined();
    expect(
      heldInspectionFrom({
        workspaceName: "fixture",
        workspaceRoot: "/workspace",
        availability: "ready",
        inspectedAt: "2026-12-12T10:04:05.000Z",
      }),
    ).toBeUndefined();
  });

  // Loading covers the re-check right after Core reports the operation ended.
  it.each([
    ["operation_active", true],
    ["operation_attention", true],
    ["loading", true],
    ["ready", false],
    ["error", false],
  ] as const)("applies held values while %s: %s", (availability, applies) => {
    const held = heldInspectionFrom(inspected)!;
    expect(
      heldDuringOperation({ ...inspected, availability, heldInspection: held }),
    ).toBe(applies ? held : undefined);
  });

  it("names the operation that holds the lock", () => {
    expect(operationHoldSentence(busy("reset"))).toBe(
      "The rehearsal reset command is running.",
    );
    expect(operationHoldSentence(busy())).toBe(
      "A Rehearsal operation is running.",
    );
    const stale = busy("run");
    expect(
      operationHoldSentence({
        ...stale,
        availability: "operation_attention",
        activity: { ...stale.activity!, state: "stale" },
      }),
    ).toBe(
      "An interrupted rehearsal run command still holds the project lock.",
    );
  });

  it("says when held values were read", () => {
    expect(
      heldCheckedLabel({ inspectedAt: "2026-12-12T10:04:05.000Z" }),
    ).toMatch(/^last checked \S/u);
    expect(heldCheckedLabel({ inspectedAt: "not a time" })).toBe(
      "last checked before it started",
    );
    expect(heldCheckedLabel({})).toBe("last checked before it started");
  });
});
