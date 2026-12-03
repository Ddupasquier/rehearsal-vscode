/** Closed independent Lab expectations for the opt-in installed Prisma 8 editor proof. */
import {
  parsePrisma8MigrationIdentity,
  type Prisma8MigrationIdentity,
} from "../../src/migrations/native/native_migration_contract.js";
export interface Prisma8EditorReceipt {
  readonly schemaVersion: 1;
  readonly kind: "prisma8-editor-receipt";
  readonly coreArtifactSha256: string;
  readonly coreVersion: string;
  readonly baselineCutoff: Prisma8MigrationIdentity;
  readonly candidateSha256: string;
  readonly candidateCount: number;
  readonly graphHead: string;
  readonly profileHash: string;
  readonly toolchainSha256: string;
  readonly authoredInputSha256: Readonly<Record<string, string>>;
}
const invalid = () =>
  new Error("Prisma 8 editor receipt is invalid; private input is withheld.");
export const parsePrisma8EditorReceipt = (
  value: unknown,
): Prisma8EditorReceipt => {
  try {
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value) ||
      Buffer.byteLength(JSON.stringify(value)) > 128 * 1024
    )
      throw invalid();
    const x = value as Record<string, unknown>;
    const keys = [
      "schemaVersion",
      "kind",
      "coreArtifactSha256",
      "coreVersion",
      "baselineCutoff",
      "candidateSha256",
      "candidateCount",
      "graphHead",
      "profileHash",
      "toolchainSha256",
      "authoredInputSha256",
    ];
    const hash = (v: unknown): v is string =>
      typeof v === "string" && /^[a-f0-9]{64}$/u.test(v);
    if (
      Object.keys(x).length !== keys.length ||
      Object.keys(x).some((k) => !keys.includes(k)) ||
      x.schemaVersion !== 1 ||
      x.kind !== "prisma8-editor-receipt" ||
      typeof x.coreVersion !== "string" ||
      !/^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/u.test(x.coreVersion) ||
      ![
        "coreArtifactSha256",
        "candidateSha256",
        "graphHead",
        "profileHash",
        "toolchainSha256",
      ].every((k) => hash(x[k])) ||
      typeof x.candidateCount !== "number" ||
      !Number.isSafeInteger(x.candidateCount) ||
      x.candidateCount < 1 ||
      x.candidateCount > 20 ||
      !x.authoredInputSha256 ||
      typeof x.authoredInputSha256 !== "object" ||
      Array.isArray(x.authoredInputSha256)
    )
      throw invalid();
    const files = Object.entries(x.authoredInputSha256);
    if (
      !files.length ||
      files.length > 1000 ||
      files.some(
        ([path, sha]) =>
          path.length > 512 ||
          !hash(sha) ||
          !/^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/u.test(path) ||
          path
            .split("/")
            .some((part) => [".", "..", "node_modules"].includes(part)),
      )
    )
      throw invalid();
    return Object.freeze({
      schemaVersion: 1,
      kind: "prisma8-editor-receipt",
      coreArtifactSha256: x.coreArtifactSha256 as string,
      coreVersion: x.coreVersion,
      baselineCutoff: parsePrisma8MigrationIdentity(x.baselineCutoff),
      candidateSha256: x.candidateSha256 as string,
      candidateCount: x.candidateCount,
      graphHead: x.graphHead as string,
      profileHash: x.profileHash as string,
      toolchainSha256: x.toolchainSha256 as string,
      authoredInputSha256: Object.freeze(
        Object.fromEntries(files) as Record<string, string>,
      ),
    });
  } catch {
    throw invalid();
  }
};
