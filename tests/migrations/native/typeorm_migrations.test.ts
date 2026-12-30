import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, writeFile, truncate, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  parseTypeormMigrationIdentity,
  parseTypeormMigrationToolBinding,
  matchingTypeormReviewedPrefix,
  typeormMigrationTime,
} from "../../../src/migrations/native/typeorm_migration_contract.js";
import {
  describeMigrationCutoff,
  migrationIdentityKey,
  parseNativeMigrationIdentity,
} from "../../../src/migrations/native/native_migration_contract.js";
import {
  parseMigrationReviewPlan,
  assertMatchingMigrationCandidates,
  matchingIsolatedBaselineReview,
  matchingNativeMigrationHistory,
} from "../../../src/migrations/review/migration_review.js";
import { parseBaselineInspectionData } from "../../../src/review/contracts/review_contract.js";
import {
  migrationSourceReviewId,
  findReviewedMigration,
  parseReviewedMigrationSource,
  reviewedMigrationSourceCommand,
} from "../../../src/migrations/source/migration_source_review.js";
import {
  parseMigrationSourceInput,
  readExactMigrationInput,
} from "../../../src/migrations/source/migration_source.js";
import { parseMigrationInsights } from "../../../src/migrations/insights/migration_insights.js";
import { migrationReviewMarkup } from "../../../src/migrations/review/migration_view.js";
import { selectMigrationView } from "../../../src/migrations/review/migration_filter.js";
import { DEFAULT_WORKSPACE_PREFERENCES } from "../../../src/workspace/state/workspace_preferences.js";
import { buildVerificationReport } from "../../../src/runtime/reports/verification_report.js";
import { insightReport } from "../insights/migration_insights_fixture.js";
import { knexBaseline, knexIdentity, knexPlan } from "./knex_fixture.js";
import {
  typeormSha,
  typeormBase,
  typeormChange,
  typeormIdentity,
  typeormFiles,
  typeormBinding,
  typeormBaseline,
  typeormPlan,
} from "./typeorm_fixture.js";

const typeormOptions = { typeormMigrations: true } as const;

describe("TypeORM reviewed compiled-code contracts", () => {
  it("keeps TypeORM's file names, order and notice, without a made-up version or past checksums", () => {
    const plan = parseMigrationReviewPlan(typeormPlan()),
      baseline = parseBaselineInspectionData(
        typeormBaseline(),
        "postgresql",
        typeormOptions,
      );
    expect(plan.targets[0]!.entries[1]).toMatchObject({
      id: `primary:typeorm:${typeormChange}`,
      nativeIdentity: typeormIdentity(typeormChange),
      name: typeormChange,
      filename: typeormChange,
      order: 1,
    });
    expect(plan.targets[0]!.entries[1]).not.toHaveProperty("version");
    expect(plan.targets[0]!.entries[1]).not.toHaveProperty("timestamp");
    expect(plan.targets[0]!.baselinePrefixVerification).toBe(
      "exact-reviewed-code-prefix",
    );
    expect(baseline.formatVersion).toBe(8);
    expect(baseline.historicalFileChecksums).toBe("unavailable");
    expect(matchingIsolatedBaselineReview(baseline, plan.targets[0]!)).toBe(
      true,
    );
  });
  it("names a migration by Core's identity and reads its time from the file name", () => {
    expect(parseNativeMigrationIdentity(typeormIdentity())).toEqual(
      typeormIdentity(),
    );
    expect(describeMigrationCutoff(typeormIdentity())).toBe(
      `TypeORM ${typeormBase}`,
    );
    expect(
      migrationIdentityKey({ nativeIdentity: typeormIdentity(typeormChange) }),
    ).toBe(`typeorm:${typeormChange}`);
    expect(typeormMigrationTime(typeormBase)).toBe(1700000000000);
    expect(new Date(typeormMigrationTime(typeormChange)!).toISOString()).toBe(
      "2025-01-01T00:00:00.000Z",
    );
    expect(typeormMigrationTime("0000000000000-Zero.js")).toBeNull();
    expect(typeormMigrationTime("CreateUsers.js")).toBeNull();
  });
  it.each(["1.1.4", "0.3.31"] as const)(
    "accepts the supported TypeORM %s binding",
    (version) =>
      expect(
        parseTypeormMigrationToolBinding(
          typeormBinding(typeormFiles(), version),
        ).version,
      ).toBe(version),
  );
  it.each([
    "version",
    "driver",
    "driverVersion",
    "provider",
    "bundleSha256",
    "toolchainSha256",
    "isolationPolicySha256",
    "historicalFileChecksums",
  ])("refuses an unsupported or bad %s", (key) =>
    expect(() =>
      parseTypeormMigrationToolBinding({
        ...typeormBinding(),
        [key]: "unknown",
      }),
    ).toThrow(),
  );
  it("refuses MySQL-family bindings and other TypeORM ledgers", () => {
    for (const binding of [
      {
        ...typeormBinding(),
        driver: "mysql2",
        driverVersion: "3.25.0",
        provider: "mysql",
        ledger: { table: "migrations" },
      },
      { ...typeormBinding(), ledger: { table: "migrations" } },
      {
        ...typeormBinding(),
        ledger: { schema: "public", table: "typeorm_migrations" },
      },
      { ...typeormBinding(), ledger: { schema: "app", table: "migrations" } },
      { ...typeormBinding(), extra: true },
    ])
      expect(() => parseTypeormMigrationToolBinding(binding)).toThrow();
  });
  it.each([
    { kind: "other", name: typeormBase },
    { kind: "knex", name: typeormBase },
    { ...typeormIdentity(), extra: true },
    { kind: "typeorm", name: "../1700000000000-Escape.js" },
    { kind: "typeorm", name: `nested/${typeormBase}` },
    { kind: "typeorm", name: "1700000000000-CreateUsers.ts" },
    { kind: "typeorm", name: "1700000000000-CreateUsers.d.ts" },
    { kind: "typeorm", name: "1700000000000-CreateUsers.js.map" },
    { kind: "typeorm", name: "170000000000-CreateUsers.js" },
    { kind: "typeorm", name: "CreateUsers1700000000000.js" },
    { kind: "typeorm", name: "1700000000000-Create%2fUsers.js" },
  ])("refuses a widened, traversing or source identity %#", (identity) =>
    expect(() => parseTypeormMigrationIdentity(identity)).toThrow(),
  );
  it("accepts .cjs and .mjs migration modules", () => {
    for (const name of [
      "1700000000000-CreateUsers.cjs",
      "1700000000000-CreateUsers.mjs",
    ])
      expect(parseTypeormMigrationIdentity({ kind: "typeorm", name })).toEqual({
        kind: "typeorm",
        name,
      });
  });
  it("checks the whole compiled bundle, companions and helpers included", () => {
    expect(() =>
      parseTypeormMigrationToolBinding(typeormBinding()),
    ).not.toThrow();
    const first = typeormFiles()[1]!;
    for (const files of [
      [...typeormFiles()].reverse(),
      [first, first],
      [{ ...first, filename: "index.js" }],
      [{ ...first, filename: "1700000000000-CreateUsers.ts" }],
      [{ ...first, filename: "helpers/../escape.js" }],
      [{ ...first, filename: "helpers/notes/a.js" }],
      [{ ...first, filename: "node_modules/a.js" }],
      [{ ...first, bytes: 8 * 1024 ** 2 + 1 }],
      [{ ...first, fileSha256: "A".repeat(64) }],
      Array(1),
      [],
    ])
      expect(() =>
        parseTypeormMigrationToolBinding(typeormBinding(files)),
      ).toThrow();
    expect(() =>
      parseTypeormMigrationToolBinding({
        ...typeormBinding(),
        bundleSha256: "b".repeat(64),
      }),
    ).toThrow();
  });
  it("allows an exact append with a changed toolchain, and refuses helper, policy or version drift", () => {
    const baseline = parseTypeormMigrationToolBinding(
        typeormBaseline().nativeMigrations,
      ),
      current = parseTypeormMigrationToolBinding({
        ...typeormBinding(),
        toolchainSha256: "e".repeat(64),
      });
    expect(matchingTypeormReviewedPrefix(baseline, current)).toBe(true);
    expect(matchingNativeMigrationHistory(baseline, current)).toBe(true);
    const changed = typeormFiles().map((f) =>
      f.filename.startsWith("helpers/")
        ? { ...f, fileSha256: "e".repeat(64) }
        : f,
    );
    for (const binding of [
      typeormBinding(changed),
      typeormBinding(
        typeormFiles().filter((f) => !f.filename.startsWith("helpers/")),
      ),
      typeormBinding(
        typeormFiles().filter((f) => !f.filename.endsWith(".js.map")),
      ),
      { ...typeormBinding(), isolationPolicySha256: "e".repeat(64) },
      typeormBinding(typeormFiles(), "0.3.31"),
    ])
      expect(
        matchingTypeormReviewedPrefix(
          baseline,
          parseTypeormMigrationToolBinding(binding),
        ),
      ).toBe(false);
  });
  it("refuses a Knex baseline for a TypeORM plan, and the reverse", () => {
    const typeorm = parseMigrationReviewPlan(typeormPlan()),
      knex = parseMigrationReviewPlan(knexPlan()),
      knexReceipt = parseBaselineInspectionData(knexBaseline(), "postgresql", {
        knexMigrations: true,
      }),
      typeormReceipt = parseBaselineInspectionData(
        typeormBaseline(),
        "postgresql",
        typeormOptions,
      );
    expect(matchingIsolatedBaselineReview(knexReceipt, knex.targets[0]!)).toBe(
      true,
    );
    expect(
      matchingIsolatedBaselineReview(knexReceipt, typeorm.targets[0]!),
    ).toBe(false);
    expect(
      matchingIsolatedBaselineReview(typeormReceipt, knex.targets[0]!),
    ).toBe(false);
    expect(matchingIsolatedBaselineReview(null, typeorm.targets[0]!)).toBe(
      false,
    );
  });
  it("refuses a malformed binding, provider, row order, warnings or file association", () => {
    for (const change of [
      (p: any) => delete p.targets[0].migrationTool,
      (p: any) => (p.targets[0].provider = "supabase"),
      (p: any) => p.targets[0].entries.reverse(),
      (p: any) => (p.targets[0].entries[1].version = "20260101000000"),
      (p: any) => (p.targets[0].entries[1].timestamp = "1735689600000"),
      (p: any) => (p.targets[0].entries[0].warnings = []),
      (p: any) =>
        p.targets[0].entries[1].warnings.push("sql_safety_not_inferred"),
      (p: any) => (p.targets[0].entries[1].sha256 = "e".repeat(64)),
      (p: any) => (p.targets[0].entries[1].name = "AddEmail1735689600000"),
      (p: any) =>
        (p.targets[0].entries[1].nativeIdentity =
          knexIdentity("200_change.cjs")),
      (p: any) =>
        (p.targets[0].baselinePrefixVerification =
          "exact-native-semantic-prefix"),
      (p: any) => delete p.targets[0].baselineHistorySha256,
    ]) {
      const raw = typeormPlan();
      change(raw);
      expect(() => parseMigrationReviewPlan(raw)).toThrow();
    }
  });
  it("binds independently read candidates to exact TypeORM identities, never a file name alone", () => {
    const plan = parseMigrationReviewPlan(typeormPlan()),
      entry = plan.targets[0]!.entries[1]!,
      candidate = {
        nativeIdentity: entry.nativeIdentity,
        name: entry.name,
        filename: entry.filename,
        sha256: entry.sha256,
        status: "candidate",
      },
      evidence = {
        baselineGenerationId: "baseline-1",
        candidateSha256: typeormSha,
        candidateCount: 1,
        candidates: [candidate],
        targets: [
          {
            name: "primary",
            candidateSha256: typeormSha,
            candidateCount: 1,
            candidates: [candidate],
          },
        ],
      };
    expect(() =>
      assertMatchingMigrationCandidates(plan, evidence),
    ).not.toThrow();
    for (const changed of [
      { ...evidence, candidates: [entry.filename] },
      {
        ...evidence,
        candidates: [{ ...candidate, nativeIdentity: typeormIdentity() }],
      },
      {
        ...evidence,
        candidates: [
          { ...candidate, nativeIdentity: knexIdentity(entry.filename) },
        ],
      },
    ])
      expect(() => assertMatchingMigrationCandidates(plan, changed)).toThrow();
  });
  it("requires format 8's notice, tool and cutoff, and Core's TypeORM contract", () => {
    for (const input of [
      { ...typeormBaseline(), historicalFileChecksums: undefined },
      { ...typeormBaseline(), historicalFileChecksums: "verified" },
      { ...typeormBaseline(), formatVersion: 5 },
      { ...typeormBaseline(), formatVersion: 11 },
      { ...typeormBaseline(), migrationCutoff: "20260101000000" },
      { ...typeormBaseline(), migrationCutoff: knexIdentity() },
      { ...typeormBaseline(), nativeMigrations: undefined },
      { ...typeormBaseline(), formatVersion: 4 },
    ])
      expect(() =>
        parseBaselineInspectionData(input, "postgresql", typeormOptions),
      ).toThrow();
    // Format 8 needs Core's advertised TypeORM contract and a PostgreSQL target.
    expect(() => parseBaselineInspectionData(typeormBaseline())).toThrow();
    expect(() =>
      parseBaselineInspectionData(typeormBaseline(), "postgresql", {
        knexMigrations: true,
      }),
    ).toThrow();
    expect(() =>
      parseBaselineInspectionData(
        typeormBaseline(),
        "supabase",
        typeormOptions,
      ),
    ).toThrow();
    const generation = {
      ...typeormBaseline(),
      active: true,
      storageAssetCount: 0,
    };
    delete (generation as { historicalFileChecksums?: unknown })
      .historicalFileChecksums;
    const result = parseBaselineInspectionData(
      { ...typeormBaseline(), generations: [generation] },
      "postgresql",
      typeormOptions,
    );
    expect(result.generations![0]).toMatchObject({ formatVersion: 8 });
    expect(result.generations![0]).not.toHaveProperty(
      "historicalFileChecksums",
    );
  });
  it("shows the checksum and isolation limits, migration times and no SQL Insights claim", () => {
    const plan = parseMigrationReviewPlan(typeormPlan()),
      {
        review: _r,
        shape: _s,
        generations: _g,
        ...baseline
      } = parseBaselineInspectionData(
        typeormBaseline(),
        "postgresql",
        typeormOptions,
      ),
      snapshot = {
        workspaceName: "fixture",
        workspaceRoot: "/workspace",
        availability: "ready" as const,
        version: "2.21.0",
        migrationReview: plan,
        baseline,
      };
    const html = migrationReviewMarkup(
      snapshot,
      DEFAULT_WORKSPACE_PREFERENCES,
    )!;
    expect(html).toContain(
      "TypeORM doesn’t record checksums of the files it applied",
    );
    expect(html).toContain("the editor never runs it");
    expect(html).toContain(
      "Static SQL Insights does not analyze TypeORM's compiled JavaScript",
    );
    expect(html).not.toContain("Knex");
    expect(html).toContain('data-native-kind="typeorm"');
    expect(html).toContain(`data-native-name="${typeormChange}"`);
    expect(html).toContain(">Migration time<");
    expect(html).not.toContain("Time unavailable");
    expect(html).toContain(">Needs review<");
    expect(html).toContain(`TypeORM ${typeormChange}`);
    expect(html).toContain("Open exact migration input");
    expect(html).not.toContain("undefined");
    expect(html).not.toContain("[object Object]");
    expect(buildVerificationReport(snapshot).baseline?.migrationCutoff).toBe(
      `TypeORM ${typeormBase}`,
    );
    expect(
      buildVerificationReport(snapshot).baseline?.historicalFileChecksums,
    ).toBe("unavailable");
    expect(() =>
      parseMigrationInsights(insightReport(), plan, "2.21.0"),
    ).toThrow();
  });
  it("hides source navigation when the project isn't fully ready", () => {
    const plan = parseMigrationReviewPlan(typeormPlan());
    const html = migrationReviewMarkup(
      {
        workspaceName: "fixture",
        workspaceRoot: "/workspace",
        availability: "not_ready" as const,
        version: "2.21.0",
        migrationReview: plan,
      },
      DEFAULT_WORKSPACE_PREFERENCES,
    )!;
    expect(html).not.toContain("Open exact migration input");
  });
  it("filters and sorts by the time in each file name", () => {
    const entry = (name: string, order: number) => ({
      name,
      target: "primary",
      status: order ? "candidate" : "represented_by_baseline",
      order,
      hasWarning: true,
      nativeIdentity: typeormIdentity(name),
    });
    const filters = {
      query: "",
      targets: ["primary"],
      status: "all" as const,
      sort: "order" as const,
      from: "",
      to: "",
      warning: "all" as const,
    };
    const entries = [entry(typeormBase, 0), entry(typeormChange, 1)];
    expect(
      selectMigrationView(entries, { ...filters, from: "2024-01-01" }).visible,
    ).toEqual([entries[1]]);
    expect(
      selectMigrationView(entries, { ...filters, to: "2023-11-14" }).visible,
    ).toEqual([entries[0]]);
    expect(
      selectMigrationView([...entries].reverse(), { ...filters, sort: "date" })
        .ordered,
    ).toEqual(entries);
    expect(
      selectMigrationView(entries, { ...filters, query: "addemail" }).visible,
    ).toEqual([entries[1]]);
  });
});

describe("read-only exact TypeORM source navigation", () => {
  const plan = () => parseMigrationReviewPlan(typeormPlan()),
    reference = () => ({
      schemaVersion: 2,
      evidence: "reviewed_source_input",
      target: "primary",
      candidateSha256: typeormSha,
      nativeIdentity: typeormIdentity(typeormChange),
      filename: typeormChange,
      sha256: "c".repeat(64),
      workspaceRelativePath: `dist/migrations/${typeormChange}`,
      line: null,
      column: null,
    });
  it("uses only the current row ID and the public target, identity and fingerprint", () => {
    const p = plan(),
      entry = p.targets[0]!.entries[1]!,
      id = migrationSourceReviewId(p, entry);
    expect(findReviewedMigration(p, id)).toBe(entry);
    expect(
      findReviewedMigration({ ...p, candidateSha256: "e".repeat(64) }, id),
    ).toBeNull();
    expect(reviewedMigrationSourceCommand(p, entry)).toEqual([
      "inspect",
      "source",
      "--target=primary",
      `--native-identity=${JSON.stringify(typeormIdentity(typeormChange))}`,
      `--source-sha256=${"c".repeat(64)}`,
      `--candidate-sha256=${typeormSha}`,
    ]);
    expect(parseReviewedMigrationSource(reference(), p, entry)).toMatchObject({
      nativeIdentity: typeormIdentity(typeormChange),
      workspaceRelativePath: `dist/migrations/${typeormChange}`,
      line: null,
      column: null,
    });
    // Neither the Drizzle nor the Knex rules accept a TypeORM file name.
    for (const mode of [true, "knex"] as const)
      expect(() =>
        parseMigrationSourceInput(
          {
            filename: entry.filename,
            sha256: entry.sha256,
            workspaceRelativePath: reference().workspaceRelativePath,
          },
          mode,
        ),
      ).toThrow();
  });
  it.each([
    { schemaVersion: 3 },
    { evidence: "attempted_input" },
    { target: "other" },
    { candidateSha256: "e".repeat(64) },
    { nativeIdentity: typeormIdentity() },
    { nativeIdentity: knexIdentity(typeormChange) },
    { filename: `nested/${typeormChange}` },
    { filename: "1735689600000-AddEmail.ts" },
    { workspaceRelativePath: `file:///tmp/${typeormChange}` },
    { workspaceRelativePath: `../${typeormChange}` },
    { workspaceRelativePath: `dist/%2e%2e/${typeormChange}` },
    { workspaceRelativePath: "src/migrations/1735689600000-AddEmail.ts" },
    { line: 1 },
    { column: 1 },
    { extra: true },
  ])("refuses a stale, unsafe or made-up source %#", (patch) => {
    const p = plan();
    expect(() =>
      parseReviewedMigrationSource(
        { ...reference(), ...patch },
        p,
        p.targets[0]!.entries[1]!,
      ),
    ).toThrow();
  });
  it("reads compiled .js bytes without running them, and refuses drift", async () => {
    const root = await mkdtemp(join(tmpdir(), "typeorm-editor-source-"));
    try {
      await mkdir(join(root, "dist", "migrations"), { recursive: true });
      const text = 'throw new Error("MUST_NOT_EXECUTE");\n',
        source = {
          filename: typeormChange,
          sha256: createHash("sha256").update(text).digest("hex"),
          workspaceRelativePath: `dist/migrations/${typeormChange}`,
        };
      await writeFile(join(root, source.workspaceRelativePath), text);
      expect(
        (await readExactMigrationInput(root, source, "typeorm")).text,
      ).toBe(text);
      await expect(
        readExactMigrationInput(root, source, "knex"),
      ).rejects.toThrow();
      await writeFile(
        join(root, source.workspaceRelativePath),
        text + "// drift",
      );
      await expect(
        readExactMigrationInput(root, source, "typeorm"),
      ).rejects.toThrow();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
  it("permits a compiled file above 2 MiB only on the TypeORM path, up to 8 MiB", async () => {
    const root = await mkdtemp(join(tmpdir(), "typeorm-editor-bound-"));
    try {
      const text = "//" + "x".repeat(3 * 1024 ** 2),
        source = {
          filename: typeormChange,
          sha256: createHash("sha256").update(text).digest("hex"),
          workspaceRelativePath: typeormChange,
        };
      await writeFile(join(root, source.filename), text);
      expect(
        (await readExactMigrationInput(root, source, "typeorm")).text,
      ).toBe(text);
      await truncate(join(root, source.filename), 8 * 1024 ** 2 + 1);
      await expect(
        readExactMigrationInput(root, source, "typeorm"),
      ).rejects.toThrow();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
  it("allows TypeORM source paths up to Core's 3072-byte limit", () => {
    const sized = (size: number) =>
      "a/".repeat(Math.floor((size - typeormChange.length - 2) / 2)) +
      "x".repeat((size - typeormChange.length - 2) % 2) +
      "a/" +
      typeormChange;
    for (const size of [1024, 1025, 3072]) {
      const value = {
        filename: typeormChange,
        sha256: typeormSha,
        workspaceRelativePath: sized(size),
      };
      expect(Buffer.byteLength(value.workspaceRelativePath)).toBe(size);
      expect(
        parseMigrationSourceInput(value, "typeorm").workspaceRelativePath,
      ).toBe(value.workspaceRelativePath);
    }
    expect(() =>
      parseMigrationSourceInput(
        {
          filename: typeormChange,
          sha256: typeormSha,
          workspaceRelativePath: sized(3073),
        },
        "typeorm",
      ),
    ).toThrow();
  });
});
