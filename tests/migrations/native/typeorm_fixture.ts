import { createHash } from "node:crypto";
export const typeormSha = "a".repeat(64);
/** 1700000000000 is 2023-11-14 and 1735689600000 is 2025-01-01, both UTC. */
export const typeormBase = "1700000000000-CreateUsers.js";
export const typeormChange = "1735689600000-AddEmail.js";
export const typeormIdentity = (name = typeormBase) => ({
  kind: "typeorm" as const,
  name,
});
/** Compiled migrations, what `tsc` writes beside them, and a shared helper. */
export const typeormFiles = () => [
  {
    filename: "1700000000000-CreateUsers.d.ts",
    fileSha256: "e".repeat(64),
    bytes: 31,
  },
  { filename: typeormBase, fileSha256: "b".repeat(64), bytes: 32 },
  {
    filename: "1700000000000-CreateUsers.js.map",
    fileSha256: "f".repeat(64),
    bytes: 30,
  },
  { filename: typeormChange, fileSha256: "c".repeat(64), bytes: 33 },
  { filename: "helpers/common.js", fileSha256: "d".repeat(64), bytes: 34 },
];
export const typeormBinding = (
  files = typeormFiles(),
  version: "1.1.4" | "0.3.31" = "1.1.4",
) => ({
  schemaVersion: 1 as const,
  kind: "typeorm" as const,
  version,
  driver: "pg" as const,
  driverVersion: "8.23.1" as const,
  provider: "postgresql" as const,
  bundleSha256: createHash("sha256")
    .update(JSON.stringify(files))
    .digest("hex"),
  toolchainSha256: typeormSha,
  isolationPolicySha256: typeormSha,
  historicalFileChecksums: "unavailable" as const,
  codeFiles: files,
  ledger: { schema: "public" as const, table: "migrations" as const },
});
export const typeormBaseline = () => ({
  generationId: "baseline-1",
  createdAt: "2026-12-30T00:00:00Z",
  formatVersion: 8 as const,
  nativeMigrations: typeormBinding(
    typeormFiles().filter((f) => f.filename !== typeormChange),
  ),
  historicalFileChecksums: "unavailable" as const,
  migrationCutoff: typeormIdentity(),
  rowCount: 3,
  tableCount: 1,
  migrationCount: 1,
  verification: "checksums_verified",
  migrationHistorySha256: typeormSha,
});
export const typeormPlan = () => ({
  schemaVersion: 1,
  candidateSha256: typeormSha,
  candidateCount: 1,
  selection: "complete-ordered-suffix",
  safety: {
    executesSql: false,
    startsEngine: false,
    readsSqlBodiesForSafety: false,
  },
  targets: [
    {
      name: "primary",
      provider: "postgresql",
      baselineGenerationId: "baseline-1",
      candidateSha256: typeormSha,
      migrationTool: typeormBinding(),
      baselineHistorySha256: typeormSha,
      baselinePrefixVerification: "exact-reviewed-code-prefix",
      entries: [typeormBase, typeormChange].map((filename, index) => ({
        id: `primary:typeorm:${filename}`,
        target: "primary",
        nativeIdentity: typeormIdentity(filename),
        filename,
        name: filename,
        sha256: typeormFiles().find((f) => f.filename === filename)!.fileSha256,
        order: index,
        status: index ? "candidate" : "represented_by_baseline",
        required: !!index,
        dependsOn: index ? [`primary:typeorm:${typeormBase}`] : [],
        warnings: [
          "historical_file_checksums_unavailable",
          "native_javascript_isolated_execution_required",
        ],
        selectionReason: "Complete ordered suffix.",
      })),
    },
  ],
});
