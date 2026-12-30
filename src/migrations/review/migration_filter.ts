/** Display only: filtering never changes a migration plan or approval digest. */
import type { WorkspacePreferences } from "../../workspace/state/workspace_preferences.js";

export interface MigrationFilterEntry {
  readonly name: string;
  readonly sortName?: string;
  readonly target: string;
  readonly status: string;
  readonly version?: string;
  readonly nativeIdentity?:
    | {
        readonly kind: "prisma8";
        readonly migrationHash: string;
        readonly to: string;
      }
    | {
        readonly kind?: "drizzle";
        readonly idx: number;
        readonly when: number;
        readonly tag: string;
      }
    | { readonly kind: "knex"; readonly name: string }
    | { readonly kind: "typeorm"; readonly name: string };
  readonly order: number;
  readonly hasWarning: boolean;
}

export interface MigrationFilters {
  readonly query: string;
  readonly targets: readonly string[];
  readonly status: WorkspacePreferences["migrationStatus"];
  readonly sort: WorkspacePreferences["migrationSort"];
  readonly from: string;
  readonly to: string;
  readonly warning: WorkspacePreferences["migrationWarning"];
}

/** Self-contained for the packaged webview and installed-contract acceptance. */
export function selectMigrationView<T extends MigrationFilterEntry>(
  entries: readonly T[],
  filters: MigrationFilters,
): { ordered: T[]; visible: T[] } {
  const query = filters.query.trim().toLowerCase();
  const from = filters.from.replaceAll("-", "");
  const to = filters.to.replaceAll("-", "");
  // A TypeORM file name starts with its 13-digit timestamp, in milliseconds.
  const typeormTime = (name: string): number => {
    const stamp = /^(\d{13})-/u.exec(name)?.[1];
    return stamp ? Number(stamp) : Number.NaN;
  };
  const migrationTime = (entry: MigrationFilterEntry): number => {
    if (entry.nativeIdentity?.kind === "knex") return 0;
    if (entry.nativeIdentity?.kind === "typeorm")
      return typeormTime(entry.nativeIdentity.name);
    if (entry.nativeIdentity && "when" in entry.nativeIdentity)
      return entry.nativeIdentity.when;
    if (entry.nativeIdentity?.kind === "prisma8") return Number.NaN;
    const v = entry.version ?? "";
    return /^\d{14}$/u.test(v)
      ? Date.UTC(
          Number(v.slice(0, 4)),
          Number(v.slice(4, 6)) - 1,
          Number(v.slice(6, 8)),
          Number(v.slice(8, 10)),
          Number(v.slice(10, 12)),
          Number(v.slice(12, 14)),
        )
      : 0;
  };
  const compareTime = (
    left: MigrationFilterEntry,
    right: MigrationFilterEntry,
  ) => {
    const a = migrationTime(left),
      b = migrationTime(right);
    if (Number.isNaN(a) && Number.isNaN(b)) return left.order - right.order;
    if (Number.isNaN(a)) return 1;
    if (Number.isNaN(b)) return -1;
    return a - b || left.order - right.order;
  };
  const ordered = [...entries].sort((left, right) => {
    if (filters.sort === "waiting")
      return (
        Number(right.status === "candidate") -
          Number(left.status === "candidate") || left.order - right.order
      );
    if (filters.sort === "name")
      return (left.sortName ?? left.name)
        .toLowerCase()
        .localeCompare((right.sortName ?? right.name).toLowerCase());
    if (filters.sort === "date") return compareTime(left, right);
    if (filters.sort === "target")
      return (
        left.target.localeCompare(right.target) || compareTime(left, right)
      );
    return left.order - right.order;
  });
  const day = (time: number): string =>
    Number.isNaN(time)
      ? ""
      : new Date(time).toISOString().slice(0, 10).replaceAll("-", "");
  const visible = ordered.filter((entry) => {
    const date =
      entry.nativeIdentity?.kind === "knex"
        ? ""
        : entry.nativeIdentity?.kind === "typeorm"
          ? day(typeormTime(entry.nativeIdentity.name))
          : entry.nativeIdentity && "when" in entry.nativeIdentity
            ? entry.nativeIdentity.when <= 8640000000000000
              ? new Date(entry.nativeIdentity.when)
                  .toISOString()
                  .slice(0, 10)
                  .replaceAll("-", "")
              : ""
            : (entry.version ?? "").slice(0, 8);
    return (
      filters.targets.includes(entry.target) &&
      (filters.status === "all" || filters.status === entry.status) &&
      (!query ||
        `${entry.name} ${entry.target} ${entry.nativeIdentity ? (entry.nativeIdentity.kind === "prisma8" ? `${entry.nativeIdentity.migrationHash} ${entry.nativeIdentity.to}` : entry.nativeIdentity.kind === "knex" || entry.nativeIdentity.kind === "typeorm" ? entry.nativeIdentity.name : `${entry.nativeIdentity.idx} ${entry.nativeIdentity.when} ${entry.nativeIdentity.tag}`) : (entry.version ?? "")}`
          .toLowerCase()
          .includes(query)) &&
      (!from || (date !== "" && date >= from)) &&
      (!to || (date !== "" && date <= to)) &&
      (filters.warning !== "warnings" || entry.hasWarning)
    );
  });
  return { ordered, visible };
}
