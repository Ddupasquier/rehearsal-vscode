import { describe, it, expect } from "vitest";
import { knexPlan } from "../migrations/native/knex_fixture.js";
import { typeormPlan } from "../migrations/native/typeorm_fixture.js";
import {
  firstMatchingCandidate,
  parseNativeEditorAcceptanceArguments,
} from "../../scripts/native/verify-native-prisma-editor.js";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
const nativeRequire = createRequire(__filename);
const source = readFileSync(
  resolve(__dirname, "../../scripts/native/native-prisma-review-test.cjs"),
  "utf8",
);
const api: {
  snapshotObservation: (value: unknown) => unknown;
  knexReviewedCandidate: (value: unknown) => Record<string, unknown>;
  typeormReviewedCandidate: (value: unknown) => Record<string, unknown>;
  isolatedReviewedCandidate: (
    value: unknown,
    kind: string,
  ) => Record<string, unknown>;
} = {
  snapshotObservation: () => undefined,
  knexReviewedCandidate: () => ({}),
  typeormReviewedCandidate: () => ({}),
  isolatedReviewedCandidate: () => ({}),
};
runInNewContext(source, {
  exports: api,
  require: (name: string) =>
    name === "vscode" || name.startsWith("./") ? {} : nativeRequire(name),
});
describe("failure-only native Prisma snapshot projection", () => {
  it("retains known actionable states without private payloads", () => {
    const observation = api.snapshotObservation({
      availability: "error",
      version: "2.1.0",
      activity: { state: "idle", operation: { private: "PRIVATE" } },
      readiness: { state: "READY", checks: [{ detail: "PRIVATE" }] },
      error: { code: "invalid_cli_contract", message: "PRIVATE" },
      baseline: { formatVersion: 3, nativeMigrations: { private: "PRIVATE" } },
      migrationInsights: { state: "unavailable" },
      workspaceRoot: "PRIVATE",
    });
    expect(observation).toEqual({
      availability: "error",
      version: "2.1.0",
      activity: "idle",
      readiness: "READY",
      errorCode: "invalid_cli_contract",
      baselineFormat: 3,
      hasNativeBinding: true,
      insightsAvailable: false,
    });
    expect(JSON.stringify(observation)).not.toContain("PRIVATE");
  });
  it("does not emit unknown arbitrary codes/versions/states or unsupported formats", () => {
    const result = api.snapshotObservation({
      availability: "PRIVATE",
      version: "PRIVATE",
      activity: { state: "PRIVATE" },
      readiness: { state: "PRIVATE" },
      error: { code: "PRIVATE" },
      baseline: { formatVersion: 99 },
    });
    expect(JSON.stringify(result)).not.toContain("PRIVATE");
    expect(result).toMatchObject({
      errorCode: "unclassified",
      version: null,
      availability: null,
      baselineFormat: null,
    });
  });
  it("retains the known Drizzle baseline format without claiming native acceptance", () => {
    expect(
      api.snapshotObservation({
        baseline: { formatVersion: 4, nativeMigrations: { kind: "drizzle" } },
      }),
    ).toMatchObject({ baselineFormat: 4, hasNativeBinding: true });
  });
  it("handles unavailable observations with bounded fixed fields", () => {
    expect(api.snapshotObservation(undefined)).toEqual({
      availability: null,
      version: null,
      errorCode: null,
      activity: null,
      readiness: null,
      baselineFormat: null,
      hasNativeBinding: false,
      insightsAvailable: false,
    });
  });
});

it("retains Knex format5 without inventing SQL Insights", () => {
  expect(
    api.snapshotObservation({
      baseline: { formatVersion: 5, nativeMigrations: { kind: "knex" } },
      migrationInsights: { state: "unavailable" },
    }),
  ).toMatchObject({
    baselineFormat: 5,
    hasNativeBinding: true,
    insightsAvailable: false,
  });
});

it("native Knex source selection uses only an actual pending reviewed.cjs identity", () => {
  const plan = knexPlan();
  expect(plan.targets[0]!.entries[1]).not.toHaveProperty(
    "workspaceRelativePath",
  );
  expect(api.knexReviewedCandidate(plan)).toBe(plan.targets[0]!.entries[1]);
  for (const update of [
    { status: "represented_by_baseline" },
    { nativeIdentity: { kind: "drizzle", name: "200_change.cjs" } },
    { nativeIdentity: { kind: "knex", name: "other.cjs" } },
    { filename: "migration.sql" },
  ]) {
    const changed = structuredClone(plan);
    Object.assign(changed.targets[0]!.entries[1]!, update);
    expect(() => api.knexReviewedCandidate(changed)).toThrow();
  }
});

it("retains TypeORM format8 without inventing SQL Insights", () => {
  expect(
    api.snapshotObservation({
      baseline: { formatVersion: 8, nativeMigrations: { kind: "typeorm" } },
      migrationInsights: { state: "unavailable" },
    }),
  ).toMatchObject({
    baselineFormat: 8,
    hasNativeBinding: true,
    insightsAvailable: false,
  });
});

it("native TypeORM source selection uses only an actual pending timestamped file identity", () => {
  const plan = typeormPlan();
  const pending = plan.targets[0]!.entries[1]!;
  expect(api.typeormReviewedCandidate(plan)).toBe(pending);
  expect(api.isolatedReviewedCandidate(plan, "typeorm")).toBe(pending);
  // Compiled CommonJS and ES module outputs keep the same identity rule.
  for (const filename of [
    "1735689600000-AddEmail.cjs",
    "1735689600000-AddEmail.mjs",
  ]) {
    const changed = structuredClone(plan);
    Object.assign(changed.targets[0]!.entries[1]!, {
      filename,
      nativeIdentity: { kind: "typeorm", name: filename },
    });
    expect(api.typeormReviewedCandidate(changed)).toBe(
      changed.targets[0]!.entries[1],
    );
  }
  for (const update of [
    { status: "represented_by_baseline" },
    { nativeIdentity: { kind: "knex", name: "1735689600000-AddEmail.js" } },
    { nativeIdentity: { kind: "typeorm", name: "1735689600000-Other.js" } },
    {
      filename: "AddEmail.js",
      nativeIdentity: { kind: "typeorm", name: "AddEmail.js" },
    },
    {
      filename: "1735689600000-AddEmail.js.map",
      nativeIdentity: {
        kind: "typeorm",
        name: "1735689600000-AddEmail.js.map",
      },
    },
    {
      filename: "1735689600000-AddEmail.ts",
      nativeIdentity: { kind: "typeorm", name: "1735689600000-AddEmail.ts" },
    },
  ]) {
    const changed = structuredClone(plan);
    Object.assign(changed.targets[0]!.entries[1]!, update);
    expect(() => api.typeormReviewedCandidate(changed)).toThrow();
  }
  // A Knex plan has no TypeORM candidate, and the reverse holds.
  expect(() => api.typeormReviewedCandidate(knexPlan())).toThrow();
  expect(() => api.knexReviewedCandidate(plan)).toThrow();
  expect(() => api.isolatedReviewedCandidate(plan, "drizzle")).toThrow();
  expect(() => api.isolatedReviewedCandidate(plan, "constructor")).toThrow();
});

it("native launcher admits only explicit Knex review mode and preserves real-consumer argument isolation", () => {
  const values = [
    "vsix",
    "core-tar",
    "workspace",
    "code",
    "electron",
    "evidence",
  ]
    .map((key) => "--" + key + "=/Volumes/owned/" + key)
    .concat(
      ["vsix-sha", "core-sha", "electron-sha"].map(
        (key) => "--" + key + "=" + "a".repeat(64),
      ),
      ["--code-version=1.143.0"],
    );
  for (const kind of ["knex", "typeorm"]) {
    expect(
      parseNativeEditorAcceptanceArguments([
        ...values,
        `--migration-kind=${kind}`,
      ]).get("migration-kind"),
    ).toBe(kind);
    expect(() =>
      parseNativeEditorAcceptanceArguments(
        [...values, `--migration-kind=${kind}`],
        "real-consumer",
      ),
    ).toThrow();
  }
  expect(() =>
    parseNativeEditorAcceptanceArguments([
      ...values,
      "--migration-kind=unknown",
    ]),
  ).toThrow();
});

describe("review source opening is timed from the UI driver's handshake", () => {
  const fixture = () => {
    let clock = 0;
    const api: {
      observeReviewSource?: (
        ready: () => Promise<boolean>,
        dispatched: () => Promise<boolean>,
        document: () => boolean,
        phase: (value: string) => void,
      ) => Promise<void>;
    } = {};
    runInNewContext(source, {
      exports: api,
      Date: { now: () => clock },
      require: (name: string) =>
        name === "node:timers/promises"
          ? {
              setTimeout: async (ms: number) => {
                clock += ms;
              },
            }
          : name === "vscode" || name.startsWith("./")
            ? {}
            : nativeRequire(name),
    });
    return { observe: api.observeReviewSource!, now: () => clock };
  };
  it("accepts an opening after slow UI driving, which the fixed window refused", async () => {
    const f = fixture(),
      phases: string[] = [];
    await expect(
      f.observe(
        async () => f.now() >= 45000,
        async () => f.now() >= 46000,
        () => f.now() >= 70000,
        (value) => phases.push(value),
      ),
    ).resolves.toBeUndefined();
    expect(phases).toEqual([
      "source-control-ready",
      "source-activation-dispatch",
      "source-document-observation",
    ]);
    expect(f.now()).toBe(70000);
  });
  it("fails in the phase that stalled, within its bounded budget", async () => {
    const missing = fixture(),
      missingPhases: string[] = [];
    await expect(
      missing.observe(
        async () => false,
        async () => true,
        () => true,
        (value) => missingPhases.push(value),
      ),
    ).rejects.toThrow("Native migration observation incomplete.");
    expect(missingPhases).toEqual(["source-control-ready"]);
    expect(missing.now()).toBe(90000);
    const late = fixture(),
      latePhases: string[] = [];
    await expect(
      late.observe(
        async () => late.now() >= 10000,
        async () => late.now() >= 30000,
        () => late.now() >= 75000,
        (value) => latePhases.push(value),
      ),
    ).rejects.toThrow("Native migration observation incomplete.");
    // Activation and the opened document share sixty seconds from the handshake.
    expect(latePhases).toEqual([
      "source-control-ready",
      "source-activation-dispatch",
      "source-document-observation",
    ]);
    expect(late.now()).toBe(70000);
  });
});

describe("bounded frame probes", () => {
  it("returns the first match in discovery order and treats refusals as no match", async () => {
    const order: string[] = [];
    const settle = (name: string, value: unknown, ms: number) =>
      new Promise((resolve) =>
        setTimeout(() => {
          order.push(name);
          resolve(value);
        }, ms),
      );
    expect(
      await firstMatchingCandidate(["a", "b", "c", "d"], (name) =>
        name === "a"
          ? Promise.reject(Error("timed out"))
          : name === "b"
            ? settle("b", true, 20)
            : name === "c"
              ? settle("c", true, 1)
              : settle("d", "true", 1),
      ),
    ).toBe("b");
    expect(order).toEqual(["c", "d", "b"]);
    expect(
      await firstMatchingCandidate(["x"], () => Promise.resolve(false)),
    ).toBeUndefined();
    expect(await firstMatchingCandidate([], () => Promise.resolve(true))).toBe(
      undefined,
    );
  });
});
