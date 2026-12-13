import { isAbsolute, relative, sep } from "node:path";

export const PROJECT_REFRESH_PATHS = [
  "package.json",
  "package-lock.json",
  "npm-shrinkwrap.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "bun.lock",
  "bun.lockb",
  "node_modules/@rehearsal-db/core/package.json",
  "rehearsal.config.mjs",
  "infrastructure/rehearsal/rehearsal.config.mjs",
] as const;

// VS Code escapes glob metacharacters with single-character ranges, not backslashes.
// https://code.visualstudio.com/docs/editor/glob-patterns#_why-does-my-glob-pattern-not-work
const exactGlob = (path: string): string =>
  path.replace(/[\[\]{}*?]/gu, (character) => `[${character}]`);

/** Exact, workspace-relative files only; never interpret a configured filename as a glob. */
export const projectRefreshPatterns = (
  configuredPath: unknown,
): readonly string[] => {
  const paths = new Set<string>(PROJECT_REFRESH_PATHS);
  if (
    typeof configuredPath === "string" &&
    configuredPath.length <= 500 &&
    !/[\u0000-\u001f\u007f\\]/u.test(configuredPath)
  ) {
    const candidate = configuredPath.trim();
    if (
      candidate &&
      !candidate.startsWith("/") &&
      !candidate.endsWith("/") &&
      !/^[a-z][a-z\d+.-]*:/iu.test(candidate)
    ) {
      const segments: string[] = [];
      let insideWorkspace = true;
      for (const segment of candidate.split("/")) {
        if (segment === "" || segment === ".") continue;
        if (segment === "..") {
          if (segments.length === 0) {
            insideWorkspace = false;
            break;
          }
          segments.pop();
        } else segments.push(segment);
      }
      if (insideWorkspace && segments.length > 0) {
        paths.add(segments.join("/"));
      }
    }
  }
  return [...paths].map(exactGlob);
};

const MAXIMUM_MIGRATION_DIRECTORIES = 16;

const migrationDirectoryOf = (plan: unknown): unknown =>
  plan && typeof plan === "object" && "paths" in plan
    ? (plan.paths as { migrationDirectory?: unknown } | null)
        ?.migrationDirectory
    : undefined;

/**
 * The migration folders Core's plan names, relative to the workspace. A folder
 * outside the workspace or the workspace root itself is left out: watching the
 * root would re-inspect the project on every saved file.
 */
export const migrationDirectoriesFrom = (
  workspaceRoot: string,
  plan: unknown,
): readonly string[] => {
  const targets =
    plan && typeof plan === "object" && "targets" in plan
      ? plan.targets
      : undefined;
  const absolute = [
    migrationDirectoryOf(plan),
    ...(Array.isArray(targets)
      ? targets.map((target: unknown) =>
          migrationDirectoryOf(
            target && typeof target === "object" && "plan" in target
              ? target.plan
              : undefined,
          ),
        )
      : []),
  ];
  const directories = new Set<string>();
  for (const value of absolute) {
    if (
      typeof value !== "string" ||
      value.length > 4096 ||
      !isAbsolute(value) ||
      /[\u0000-\u001f\u007f]/u.test(value)
    )
      continue;
    const path = relative(workspaceRoot, value);
    if (
      !path ||
      path === ".." ||
      path.startsWith(`..${sep}`) ||
      isAbsolute(path)
    )
      continue;
    directories.add(path.split(sep).join("/"));
    if (directories.size === MAXIMUM_MIGRATION_DIRECTORIES) break;
  }
  return [...directories];
};

/** Saves while a migration is being written restart the inspection; wait for a pause. */
export const MIGRATION_REFRESH_DELAY_MS = 3000;

/** Everything under each migration folder, so added, edited and removed files refresh counts. */
export const migrationRefreshPatterns = (
  directories: readonly string[] | undefined,
): readonly string[] =>
  (directories ?? []).map((directory) => `${exactGlob(directory)}/**`);

export class WorkspaceRefreshScheduler {
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(
    private readonly refresh: (workspaceKey: string) => void | Promise<void>,
    private readonly delayMs = 900,
  ) {}

  schedule(workspaceKey: string, delayMs = this.delayMs): void {
    const existing = this.timers.get(workspaceKey);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      this.timers.delete(workspaceKey);
      void this.refresh(workspaceKey);
    }, delayMs);
    timer.unref?.();
    this.timers.set(workspaceKey, timer);
  }

  cancel(workspaceKey: string): void {
    const timer = this.timers.get(workspaceKey);
    if (timer) clearTimeout(timer);
    this.timers.delete(workspaceKey);
  }

  dispose(): void {
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }
}
