import { expect, it } from "vitest";
import { parsePrisma8EditorReceipt } from "../../scripts/native/prisma8-editor-receipt.js";
import { parseNativeEditorAcceptanceArguments } from "../../scripts/native/verify-native-prisma-editor.js";
const h = (c: string) => c.repeat(64);
const receipt = () => ({
  schemaVersion: 1,
  kind: "prisma8-editor-receipt",
  coreArtifactSha256: h("a"),
  coreVersion: "2.4.0",
  baselineCutoff: { kind: "prisma8", migrationHash: h("b"), to: h("c") },
  candidateSha256: h("d"),
  candidateCount: 1,
  graphHead: h("e"),
  profileHash: h("f"),
  toolchainSha256: h("1"),
  authoredInputSha256: {
    "rehearsal.config.mjs": h("2"),
    "migrations/app/baseline/ops.json": h("3"),
    ".rehearsal/generations/20261128T000000Z-aaaaaaaaaaaa/baseline-manifest.json":
      h("4"),
  },
});
const args = () => [
  "--vsix=/approved/editor.vsix",
  "--vsix-sha=" + h("a"),
  "--core-tar=/approved/core.tgz",
  "--core-sha=" + h("b"),
  "--workspace=/approved/consumer",
  "--code=/approved/code/bin/code",
  "--electron=/approved/code/code",
  "--electron-sha=" + h("c"),
  "--code-version=1.143.0",
  "--evidence=/approved/evidence",
];
it("accepts bounded independent graph expectations without SQL or fabricated timestamp versions", () => {
  const parsed = parsePrisma8EditorReceipt(receipt());
  expect(Object.isFrozen(parsed)).toBe(true);
  expect(Object.isFrozen(parsed.authoredInputSha256)).toBe(true);
  expect(parsed.baselineCutoff.kind).toBe("prisma8");
  expect(parsed.authoredInputSha256).not.toHaveProperty("node_modules");
});
it.each([
  "unknown-field",
  "wrong-kind",
  "missing-head",
  "bad-hash",
  "timestamp-cutoff",
  "no-inputs",
  "root-escape",
  "absolute-input",
  "dependency-input",
  "oversized-map",
])(
  "refuses unsupported or unconfined independent expectations: %s",
  (change) => {
    const value: Record<string, unknown> = receipt();
    if (change === "unknown-field") value.extra = "private-canary";
    if (change === "wrong-kind")
      value.kind = "migration-insights-native-fixture";
    if (change === "missing-head") delete value.graphHead;
    if (change === "bad-hash") value.toolchainSha256 = "private-canary";
    if (change === "timestamp-cutoff") value.baselineCutoff = "20260101000000";
    if (change === "no-inputs") value.authoredInputSha256 = {};
    if (change === "root-escape")
      value.authoredInputSha256 = { "../outside": h("a") };
    if (change === "absolute-input")
      value.authoredInputSha256 = { "/outside": h("a") };
    if (change === "dependency-input")
      value.authoredInputSha256 = { "node_modules/sdk/index.js": h("a") };
    if (change === "oversized-map")
      value.authoredInputSha256 = Object.fromEntries(
        Array.from({ length: 1001 }, (_, i) => ["file" + i, h("a")]),
      );
    expect(() => parsePrisma8EditorReceipt(value)).toThrow(
      "Prisma 8 editor receipt is invalid; private input is withheld.",
    );
  },
);
it("requires an explicit separate Prisma 8 mode and receipt while preserving existing Prisma/Drizzle invocation", () => {
  expect(
    parseNativeEditorAcceptanceArguments(args()).has("migration-kind"),
  ).toBe(false);
  expect(
    parseNativeEditorAcceptanceArguments([
      ...args(),
      "--migration-kind=drizzle",
    ]).get("migration-kind"),
  ).toBe("drizzle");
  expect(
    parseNativeEditorAcceptanceArguments([
      ...args(),
      "--migration-kind=prisma8",
      "--prisma8-receipt=/approved/receipt.json",
    ]).get("migration-kind"),
  ).toBe("prisma8");
  for (const values of [
    [...args(), "--migration-kind=prisma8"],
    [...args(), "--prisma8-receipt=/approved/receipt.json"],
    [
      ...args(),
      "--migration-kind=drizzle",
      "--prisma8-receipt=/approved/receipt.json",
    ],
    [...args(), "--migration-kind=prisma8", "--prisma8-receipt=relative.json"],
  ])
    expect(() => parseNativeEditorAcceptanceArguments(values)).toThrow();
  expect(() =>
    parseNativeEditorAcceptanceArguments(
      [
        ...args(),
        "--migration-kind=prisma8",
        "--prisma8-receipt=/approved/receipt.json",
      ],
      "real-consumer",
    ),
  ).toThrow();
});
