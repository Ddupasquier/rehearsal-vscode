import {
  parseKnexMigrationIdentity,
  type KnexMigrationIdentity,
} from "./knex_migration_contract.js";
import {
  parseTypeormMigrationIdentity,
  type TypeormMigrationIdentity,
} from "./typeorm_migration_contract.js";
/** Public native identities: journal order is never a timestamp-file version. */
import { ContractError } from "../../contracts.js";
export interface DrizzleMigrationIdentity {
  readonly kind: "drizzle";
  readonly idx: number;
  readonly when: number;
  readonly tag: string;
}
export interface Prisma8MigrationIdentity {
  readonly kind: "prisma8";
  readonly migrationHash: string;
  readonly to: string;
}
export type NativeMigrationIdentity =
  | DrizzleMigrationIdentity
  | Prisma8MigrationIdentity
  | KnexMigrationIdentity
  | TypeormMigrationIdentity;
export type MigrationCutoff = string | NativeMigrationIdentity;
/** Knex and TypeORM migrations: project JavaScript that only Core's isolated worker runs. */
export type IsolatedMigrationIdentity =
  KnexMigrationIdentity | TypeormMigrationIdentity;
export const isIsolatedMigrationIdentity = (
  value: NativeMigrationIdentity | undefined,
): value is IsolatedMigrationIdentity =>
  value?.kind === "knex" || value?.kind === "typeorm";
/** The tool's name as people write it, for notices about JavaScript migrations. */
export const isolatedToolLabel = (kind: "knex" | "typeorm"): string =>
  kind === "typeorm" ? "TypeORM" : "Knex";
export interface Prisma8MigrationToolBinding {
  readonly schemaVersion: 1;
  readonly kind: "prisma8";
  readonly ormVersion: "8.0.0-rc.25";
  readonly provider: "postgresql";
  readonly contractSha256: string;
  readonly storageHash: string;
  readonly profileHash: string;
  readonly historySha256: string;
  readonly toolchainSha256: string;
}
export const parsePrisma8MigrationIdentity = (
  value: unknown,
): Prisma8MigrationIdentity => {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new ContractError("Invalid Prisma 8 graph identity.");
  const x = value as Record<string, unknown>;
  if (
    Object.keys(x).sort().join(",") !== "kind,migrationHash,to" ||
    x.kind !== "prisma8" ||
    typeof x.migrationHash !== "string" ||
    !/^[a-f0-9]{64}$/u.test(x.migrationHash) ||
    typeof x.to !== "string" ||
    !/^[a-f0-9]{64}$/u.test(x.to)
  )
    throw new ContractError("Invalid Prisma 8 graph identity.");
  return { kind: "prisma8", migrationHash: x.migrationHash, to: x.to };
};
export const parseNativeMigrationIdentity = (
  value: unknown,
): NativeMigrationIdentity =>
  value && typeof value === "object" && "kind" in value
    ? value.kind === "prisma8"
      ? parsePrisma8MigrationIdentity(value)
      : value.kind === "knex"
        ? parseKnexMigrationIdentity(value)
        : value.kind === "typeorm"
          ? parseTypeormMigrationIdentity(value)
          : parseDrizzleMigrationIdentity(value)
    : parseDrizzleMigrationIdentity(value);
export const parsePrisma8MigrationToolBinding = (
  value: unknown,
): Prisma8MigrationToolBinding => {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new ContractError("Invalid Prisma 8 tool binding.");
  const x = value as Record<string, unknown>;
  const hashes = [
    "contractSha256",
    "storageHash",
    "profileHash",
    "historySha256",
    "toolchainSha256",
  ] as const;
  const keys = ["schemaVersion", "kind", "ormVersion", "provider", ...hashes];
  if (
    Object.keys(x).length !== keys.length ||
    Object.keys(x).some((k) => !keys.includes(k)) ||
    x.schemaVersion !== 1 ||
    x.kind !== "prisma8" ||
    x.ormVersion !== "8.0.0-rc.25" ||
    x.provider !== "postgresql" ||
    hashes.some(
      (k) =>
        typeof x[k] !== "string" || !/^[a-f0-9]{64}$/u.test(x[k] as string),
    )
  )
    throw new ContractError("Unsupported or invalid Prisma 8 tool binding.");
  return {
    schemaVersion: 1,
    kind: "prisma8",
    ormVersion: "8.0.0-rc.25",
    provider: "postgresql",
    contractSha256: x.contractSha256 as string,
    storageHash: x.storageHash as string,
    profileHash: x.profileHash as string,
    historySha256: x.historySha256 as string,
    toolchainSha256: x.toolchainSha256 as string,
  };
};
export interface DrizzleMigrationToolBinding {
  readonly schemaVersion: 1;
  readonly kind: "drizzle";
  readonly kitVersion: "0.31.11";
  readonly ormVersion: "0.45.4";
  readonly driver: "pg";
  readonly driverVersion: "8.23.1";
  readonly journalVersion: "7";
  readonly dialect: "postgresql";
  readonly journalSha256: string;
  readonly toolchainSha256: string;
  readonly ledger: {
    readonly schema: "drizzle";
    readonly table: "__drizzle_migrations";
  };
}
export const parseDrizzleMigrationIdentity = (
  value: unknown,
): DrizzleMigrationIdentity => {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new ContractError("Invalid Drizzle journal identity.");
  const x = value as Record<string, unknown>;
  if (
    Object.keys(x).sort().join(",") !== "idx,kind,tag,when" ||
    x.kind !== "drizzle" ||
    typeof x.idx !== "number" ||
    !Number.isSafeInteger(x.idx) ||
    x.idx < 0 ||
    x.idx >= 10000 ||
    typeof x.when !== "number" ||
    !Number.isSafeInteger(x.when) ||
    x.when <= 0 ||
    typeof x.tag !== "string" ||
    !/^[A-Za-z0-9][A-Za-z0-9_-]{0,190}$/u.test(x.tag)
  )
    throw new ContractError("Invalid Drizzle journal identity.");
  return { kind: "drizzle", idx: x.idx, when: x.when, tag: x.tag };
};
export const parseDrizzleMigrationToolBinding = (
  value: unknown,
): DrizzleMigrationToolBinding => {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new ContractError("Invalid Drizzle tool binding.");
  const x = value as Record<string, unknown>,
    l = x.ledger as Record<string, unknown> | undefined;
  if (
    Object.keys(x).sort().join(",") !==
      "dialect,driver,driverVersion,journalSha256,journalVersion,kind,kitVersion,ledger,ormVersion,schemaVersion,toolchainSha256" ||
    x.schemaVersion !== 1 ||
    x.kind !== "drizzle" ||
    x.kitVersion !== "0.31.11" ||
    x.ormVersion !== "0.45.4" ||
    x.driver !== "pg" ||
    x.driverVersion !== "8.23.1" ||
    x.journalVersion !== "7" ||
    x.dialect !== "postgresql" ||
    typeof x.journalSha256 !== "string" ||
    !/^[a-f0-9]{64}$/u.test(x.journalSha256) ||
    typeof x.toolchainSha256 !== "string" ||
    !/^[a-f0-9]{64}$/u.test(x.toolchainSha256) ||
    !l ||
    typeof l !== "object" ||
    Array.isArray(l) ||
    Object.keys(l).sort().join(",") !== "schema,table" ||
    l.schema !== "drizzle" ||
    l.table !== "__drizzle_migrations"
  )
    throw new ContractError("Unsupported or invalid Drizzle tool binding.");
  return {
    schemaVersion: 1,
    kind: "drizzle",
    kitVersion: "0.31.11",
    ormVersion: "0.45.4",
    driver: "pg",
    driverVersion: "8.23.1",
    journalVersion: "7",
    dialect: "postgresql",
    journalSha256: x.journalSha256,
    toolchainSha256: x.toolchainSha256,
    ledger: { schema: "drizzle", table: "__drizzle_migrations" },
  };
};
export const migrationIdentityKey = (entry: {
  readonly version?: string | undefined;
  readonly nativeIdentity?: NativeMigrationIdentity | undefined;
}): string =>
  entry.nativeIdentity
    ? entry.nativeIdentity.kind === "prisma8"
      ? `prisma8:${entry.nativeIdentity.migrationHash}:${entry.nativeIdentity.to}`
      : entry.nativeIdentity.kind === "knex" ||
          entry.nativeIdentity.kind === "typeorm"
        ? `${entry.nativeIdentity.kind}:${entry.nativeIdentity.name}`
        : `drizzle:${entry.nativeIdentity.idx}:${entry.nativeIdentity.when}:${entry.nativeIdentity.tag}`
    : (entry.version ?? "");
export const describeMigrationCutoff = (
  value: MigrationCutoff | string | undefined | null,
): string =>
  typeof value === "string"
    ? value
    : value
      ? value.kind === "prisma8"
        ? `Prisma 8 ${value.migrationHash.slice(0, 12)} → ${value.to.slice(0, 12)}`
        : value.kind === "knex"
          ? `Knex ${value.name}`
          : value.kind === "typeorm"
            ? `TypeORM ${value.name}`
            : `Drizzle #${value.idx} (${value.when}, ${value.tag})`
      : "Unavailable";
export const sameDrizzleIdentity = (a: unknown, b: unknown): boolean => {
  try {
    return (
      JSON.stringify(parseDrizzleMigrationIdentity(a)) ===
      JSON.stringify(parseDrizzleMigrationIdentity(b))
    );
  } catch {
    return false;
  }
};

export const sameNativeIdentity = (a: unknown, b: unknown): boolean => {
  try {
    return (
      JSON.stringify(parseNativeMigrationIdentity(a)) ===
      JSON.stringify(parseNativeMigrationIdentity(b))
    );
  } catch {
    return false;
  }
};
