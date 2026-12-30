/**
 * Public TypeORM reviewed-code receipts for compiled JavaScript migrations on
 * PostgreSQL; never execution or historical checksum attestation. Kept in step with
 * Core's TypeORM history and binding contract.
 */
import { createHash } from "node:crypto";
import { ContractError } from "../../contracts.js";
export interface TypeormMigrationIdentity {
  readonly kind: "typeorm";
  /** The compiled file name, `<13-digit timestamp>-<Name>.js`, `.cjs` or `.mjs`. */
  readonly name: string;
}
export interface TypeormCodeFile {
  readonly filename: string;
  readonly fileSha256: string;
  readonly bytes: number;
}
export const TYPEORM_VERSIONS = ["1.1.4", "0.3.31"] as const;
export type TypeormVersion = (typeof TYPEORM_VERSIONS)[number];
export interface TypeormMigrationToolBinding {
  readonly schemaVersion: 1;
  readonly kind: "typeorm";
  readonly version: TypeormVersion;
  readonly driver: "pg";
  readonly driverVersion: "8.23.1";
  readonly provider: "postgresql";
  readonly bundleSha256: string;
  readonly toolchainSha256: string;
  readonly isolationPolicySha256: string;
  readonly historicalFileChecksums: "unavailable";
  readonly codeFiles: readonly TypeormCodeFile[];
  readonly ledger: {
    readonly schema: "public";
    readonly table: "migrations";
  };
}
const invalid = (): never => {
  throw new ContractError(
    "Unsupported or invalid TypeORM reviewed-code contract.",
  );
};
/** A migration module: TypeORM's timestamp, a name, then `.js`, `.cjs` or `.mjs`. */
const migrationFile = /^(\d{13})-[A-Za-z0-9][A-Za-z0-9_-]{0,170}\.(?:c|m)?js$/u;
/** What `tsc` writes beside a compiled migration: source maps and declarations. */
const companionFile =
  /^\d{13}-[A-Za-z0-9][A-Za-z0-9_-]{0,170}\.(?:(?:c|m)?js\.map|d\.(?:c|m)?ts(?:\.map)?)$/u;
export const isSafeTypeormMigrationFilename = (
  value: unknown,
): value is string => typeof value === "string" && migrationFile.test(value);
/**
 * The time in a migration's file name, in milliseconds since 1970, as TypeORM's own
 * `migration:create` writes it. Null when the name has no safe time.
 */
export const typeormMigrationTime = (name: string): number | null => {
  const match = migrationFile.exec(name);
  if (!match) return null;
  const value = Number.parseInt(match[1]!, 10);
  return value > 0 && value <= 8640000000000000 ? value : null;
};
export const parseTypeormMigrationIdentity = (
  value: unknown,
): TypeormMigrationIdentity => {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return invalid();
  const x = value as Record<string, unknown>;
  if (
    Object.keys(x).sort().join(",") !== "kind,name" ||
    x.kind !== "typeorm" ||
    !isSafeTypeormMigrationFilename(x.name)
  )
    return invalid();
  return { kind: "typeorm", name: x.name };
};
export const parseTypeormMigrationToolBinding = (
  value: unknown,
): TypeormMigrationToolBinding => {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return invalid();
  const x = value as Record<string, unknown>,
    ledger = x.ledger as Record<string, unknown> | undefined,
    version = TYPEORM_VERSIONS.find((v) => v === x.version);
  if (
    Object.keys(x).sort().join(",") !==
      "bundleSha256,codeFiles,driver,driverVersion,historicalFileChecksums,isolationPolicySha256,kind,ledger,provider,schemaVersion,toolchainSha256,version" ||
    x.schemaVersion !== 1 ||
    x.kind !== "typeorm" ||
    !version ||
    x.driver !== "pg" ||
    x.driverVersion !== "8.23.1" ||
    x.provider !== "postgresql" ||
    x.historicalFileChecksums !== "unavailable" ||
    ![x.bundleSha256, x.toolchainSha256, x.isolationPolicySha256].every(
      (v) => typeof v === "string" && /^[a-f0-9]{64}$/u.test(v),
    ) ||
    !ledger ||
    typeof ledger !== "object" ||
    Array.isArray(ledger) ||
    Object.keys(ledger).sort().join(",") !== "schema,table" ||
    ledger.schema !== "public" ||
    ledger.table !== "migrations" ||
    !Array.isArray(x.codeFiles) ||
    !x.codeFiles.length ||
    x.codeFiles.length > 16000
  )
    return invalid();
  let previous = "",
    total = 0;
  const codeFiles = Array.from(x.codeFiles, (raw: unknown): TypeormCodeFile => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return invalid();
    const f = raw as Record<string, unknown>;
    if (
      Object.keys(f).sort().join(",") !== "bytes,fileSha256,filename" ||
      typeof f.filename !== "string" ||
      f.filename.length > 3072 ||
      f.filename.split("/").length > 17 ||
      (!f.filename.includes("/") &&
        !migrationFile.test(f.filename) &&
        !companionFile.test(f.filename)) ||
      f.filename <= previous ||
      f.filename
        .split("/")
        .some(
          (p) =>
            !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,190}$/u.test(p) ||
            ["node_modules", "notes", "package.json"].includes(p),
        ) ||
      typeof f.fileSha256 !== "string" ||
      !/^[a-f0-9]{64}$/u.test(f.fileSha256) ||
      typeof f.bytes !== "number" ||
      !Number.isSafeInteger(f.bytes) ||
      f.bytes < 0 ||
      f.bytes > 8 * 1024 ** 2 ||
      (total += f.bytes) > 64 * 1024 ** 2
    )
      return invalid();
    previous = f.filename;
    return { filename: f.filename, fileSha256: f.fileSha256, bytes: f.bytes };
  });
  if (
    createHash("sha256").update(JSON.stringify(codeFiles)).digest("hex") !==
    x.bundleSha256
  )
    return invalid();
  return {
    schemaVersion: 1,
    kind: "typeorm",
    version,
    driver: "pg",
    driverVersion: "8.23.1",
    provider: "postgresql",
    bundleSha256: x.bundleSha256 as string,
    toolchainSha256: x.toolchainSha256 as string,
    isolationPolicySha256: x.isolationPolicySha256 as string,
    historicalFileChecksums: "unavailable",
    codeFiles,
    ledger: { schema: "public", table: "migrations" },
  };
};
/**
 * Baseline code is immutable: the current bundle must keep every baseline file, and
 * the TypeORM version, driver and isolation policy, unchanged. Core's restore makes
 * the same check before it appends.
 */
export const matchingTypeormReviewedPrefix = (
  baseline: TypeormMigrationToolBinding,
  current: TypeormMigrationToolBinding,
): boolean => {
  const files = new Map(current.codeFiles.map((f) => [f.filename, f]));
  return (
    baseline.version === current.version &&
    baseline.driver === current.driver &&
    baseline.driverVersion === current.driverVersion &&
    baseline.provider === current.provider &&
    baseline.isolationPolicySha256 === current.isolationPolicySha256 &&
    baseline.codeFiles.every((f) => {
      const actual = files.get(f.filename);
      return actual?.fileSha256 === f.fileSha256 && actual.bytes === f.bytes;
    })
  );
};
