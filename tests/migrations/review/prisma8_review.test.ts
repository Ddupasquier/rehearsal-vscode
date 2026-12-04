import { expect, it } from "vitest";
import {
  parseMigrationReviewPlan,
  matchingNativeMigrationHistory,
  matchingDrizzleBaselineReview,
  assertMatchingMigrationCandidates,
} from "../../../src/migrations/review/migration_review.js";
import {
  parsePrisma8MigrationIdentity,
  parsePrisma8MigrationToolBinding,
} from "../../../src/migrations/native/native_migration_contract.js";
import { parseBaselineInspectionData } from "../../../src/review/contracts/review_contract.js";
import { selectMigrationView } from "../../../src/migrations/review/migration_filter.js";
import { migrationReviewMarkup } from "../../../src/migrations/review/migration_view.js";
import { normalizeWorkspacePreferences } from "../../../src/workspace/state/workspace_preferences.js";
import {
  reviewedMigrationSourceCommand,
  findReviewedMigration,
  migrationSourceReviewId,
} from "../../../src/migrations/source/migration_source_review.js";
import { parseMigrationInsights } from "../../../src/migrations/insights/migration_insights.js";
import type { ProjectSnapshot } from "../../../src/workspace/inspection/project_snapshot.js";
import { h, binding, identity, raw } from "../native/prisma8_fixture.js";
it("preserves exact compiled graph identities and requires current prefix evidence", () => {
  const plan = parseMigrationReviewPlan(raw());
  expect(plan.targets[0]!.entries.map((e) => e.filename)).toEqual([
    "app/z_first",
    "app/a_second",
  ]);
  expect(plan.targets[0]!.entries[1]).not.toHaveProperty("timestamp");
  expect(
    matchingNativeMigrationHistory(
      parsePrisma8MigrationToolBinding(binding),
      parsePrisma8MigrationToolBinding({
        ...binding,
        contractSha256: h("f"),
        storageHash: h("f"),
        historySha256: h("f"),
        toolchainSha256: h("f"),
      }),
    ),
  ).toBe(true);
  const baseline = {
    nativeMigrations: parsePrisma8MigrationToolBinding(binding),
    migrationHistorySha256: h("d"),
    migrationCutoff: identity("a"),
    migrationCount: 1,
  };
  expect(matchingDrizzleBaselineReview(baseline, plan.targets[0]!)).toBe(true);
  expect(
    matchingDrizzleBaselineReview(
      { ...baseline, migrationCutoff: identity("b") },
      plan.targets[0]!,
    ),
  ).toBe(false);
  expect(
    matchingDrizzleBaselineReview(
      {
        ...baseline,
        nativeMigrations: parsePrisma8MigrationToolBinding({
          ...binding,
          profileHash: h("f"),
        }),
      },
      plan.targets[0]!,
    ),
  ).toBe(false);
  const candidate = plan.targets[0]!.entries[1]!;
  const evidence = {
    baselineGenerationId: "generation-8",
    candidateSha256: h("a"),
    candidateCount: 1,
    candidates: [candidate],
    targets: [
      {
        name: "primary",
        candidateSha256: h("b"),
        candidateCount: 1,
        candidates: [candidate],
      },
    ],
  };
  expect(() => assertMatchingMigrationCandidates(plan, evidence)).not.toThrow();
  expect(() =>
    assertMatchingMigrationCandidates(plan, {
      ...evidence,
      candidates: [{ ...candidate, nativeIdentity: identity("f") }],
    }),
  ).toThrow();
});
it.each([
  "timestamp",
  "version",
  "bad-file",
  "bad-hash",
  "missing-prefix",
  "duplicate-edge",
])("refuses contradictory compiled evidence: %s", (change) => {
  const p = raw();
  if (change === "timestamp")
    Object.assign(p.targets[0]!.entries[1]!, { timestamp: "20260101000000" });
  if (change === "version")
    Object.assign(p.targets[0]!.entries[1]!, { version: "20260101000000" });
  if (change === "bad-file")
    p.targets[0]!.entries[1]!.filename = "app/../escape";
  if (change === "bad-hash") p.targets[0]!.entries[1]!.sha256 = h("f");
  if (change === "missing-prefix")
    p.targets[0]!.baselinePrefixVerification = "unverified";
  if (change === "duplicate-edge")
    p.targets[0]!.entries[1]!.nativeIdentity = identity("a");
  expect(() => parseMigrationReviewPlan(p)).toThrow();
});
it("negotiates format 7 separately and keeps Prisma 7 and Drizzle formats distinct", () => {
  const b = {
    formatVersion: 7,
    generationId: "generation-8",
    createdAt: null,
    migrationCutoff: identity("a"),
    nativeMigrations: binding,
    rowCount: 0,
    tableCount: 1,
    migrationCount: 1,
    verification: "checksums_verified",
  };
  expect(() => parseBaselineInspectionData(b, "postgresql")).toThrow();
  expect(
    parseBaselineInspectionData(b, "postgresql", { prisma8Migrations: true })
      .nativeMigrations,
  ).toEqual(binding);
  expect(() =>
    parseBaselineInspectionData(b, "supabase", { prisma8Migrations: true }),
  ).toThrow();
  expect(() =>
    parseBaselineInspectionData({ ...b, formatVersion: 3 }, "postgresql", {
      prisma8Migrations: true,
    }),
  ).toThrow();
  expect(() =>
    parseBaselineInspectionData(
      { ...b, migrationCutoff: "20260101000000" },
      "postgresql",
      { prisma8Migrations: true },
    ),
  ).toThrow();
  expect(() =>
    parsePrisma8MigrationIdentity({ ...identity("a"), extra: true }),
  ).toThrow();
  expect(() =>
    parsePrisma8MigrationToolBinding({ ...binding, ormVersion: "8.0.0" }),
  ).toThrow();
});
it("keeps graph rows undated, searchable by hashes, and out of SQL source or lexical verdicts", () => {
  const plan = parseMigrationReviewPlan(raw()),
    entries = plan.targets[0]!.entries;
  const filters = {
    query: "",
    targets: ["primary"],
    status: "all" as const,
    sort: "date" as const,
    from: "",
    to: "",
    warning: "all" as const,
  };
  const rows = entries.map((e) => ({ ...e, hasWarning: !!e.warnings.length }));
  expect(
    selectMigrationView(rows, filters).visible.map((e) => e.filename),
  ).toEqual(["app/z_first", "app/a_second"]);
  expect(
    selectMigrationView(rows, { ...filters, query: h("b") }).visible,
  ).toHaveLength(1);
  expect(
    selectMigrationView(rows, { ...filters, from: "2026-01-01" }).visible,
  ).toEqual([]);
  expect(
    selectMigrationView(rows, { ...filters, to: "2026-12-31" }).visible,
  ).toEqual([]);
  expect(() => reviewedMigrationSourceCommand(plan, entries[1]!)).toThrow();
  expect(
    findReviewedMigration(plan, migrationSourceReviewId(plan, entries[1]!)),
  ).toBeNull();
  expect(() => parseMigrationInsights({}, plan, "2.4.0")).toThrow(
    "unavailable",
  );
  const markup = migrationReviewMarkup(
    { migrationReview: plan } as ProjectSnapshot,
    normalizeWorkspacePreferences({}),
  );
  expect(markup).toContain("data-native-hash=");
  expect(markup).toContain("verified graph hashes");
  expect(markup).not.toContain("data-native-when=");
  expect(markup).not.toContain("data-open-reviewed-migration=");
});
