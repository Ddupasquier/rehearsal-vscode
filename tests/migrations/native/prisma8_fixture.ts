export const h = (c: string) => c.repeat(64);
export const binding = {
  schemaVersion: 1,
  kind: "prisma8",
  ormVersion: "8.0.0-rc.25",
  provider: "postgresql",
  contractSha256: h("a"),
  storageHash: h("b"),
  profileHash: h("c"),
  historySha256: h("d"),
  toolchainSha256: h("e"),
};
export const identity = (c: string) => ({
  kind: "prisma8",
  migrationHash: h(c),
  to: h(c),
});
const row = (c: string, index: number) => ({
  nativeIdentity: identity(c),
  name: index ? "a_second" : "z_first",
  filename: index ? "app/a_second" : "app/z_first",
  sha256: h(c),
  order: index,
  id: `primary:prisma8:${h(c)}:${h(c)}`,
  target: "primary",
  status: index ? "candidate" : "represented_by_baseline",
  required: !!index,
  dependsOn: index ? [`primary:prisma8:${h("a")}:${h("a")}`] : [],
  warnings: index ? ["sql_safety_not_inferred"] : [],
  selectionReason: "Complete ordered graph suffix.",
});
export const raw = () => ({
  schemaVersion: 1,
  candidateSha256: h("a"),
  candidateCount: 1,
  selection: "complete-ordered-suffix",
  safety: {
    readsSqlBodiesForSafety: false,
    executesSql: false,
    startsEngine: false,
  },
  targets: [
    {
      name: "primary",
      provider: "postgresql",
      baselineGenerationId: "generation-8",
      candidateSha256: h("b"),
      migrationTool: binding,
      baselineHistorySha256: h("d"),
      baselinePrefixVerification: "exact-native-semantic-prefix",
      entries: [row("a", 0), row("b", 1)],
    },
  ],
});

export const baseline = () => ({
  formatVersion: 7,
  nativeMigrations: binding,
  generationId: "generation-8",
  createdAt: "2026-10-01T00:00:00Z",
  migrationCutoff: identity("a"),
  migrationCount: 1,
  rowCount: 3,
  tableCount: 1,
  verification: "checksums_verified",
  migrationHistorySha256: h("d"),
});
