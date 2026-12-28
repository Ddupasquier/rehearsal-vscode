import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MigrationFileController,
  REHEARSE_MIGRATION_FILE_COMMAND,
} from "../../../src/migrations/file/migration_file_controller.js";

const vscode = vi.hoisted(() => {
  const disposable = () => ({ dispose: vi.fn() });
  class Uri {
    readonly scheme = "file";
    constructor(readonly fsPath: string) {}
    toString() {
      return `file://${this.fsPath}`;
    }
  }
  const folder = {
    name: "shop",
    index: 0,
    uri: new Uri("/workspace/shop"),
  };
  const state = {
    trusted: true,
    files: new Map<string, Uint8Array>(),
    activeUri: undefined as Uri | undefined,
    dirty: new Set<string>(),
    commands: new Map<string, (...args: unknown[]) => unknown>(),
    contexts: new Map<string, unknown>(),
    watchers: [] as { change?: () => void; create?: () => void }[],
    listeners: {} as {
      active?: () => void;
      snapshot?: (event: { workspaceKey: string }) => void;
    },
    statusItem: {
      text: "",
      tooltip: "",
      accessibilityInformation: undefined as unknown,
      command: undefined as unknown,
      name: "",
      visible: false,
      show: vi.fn(() => {
        state.statusItem.visible = true;
      }),
      hide: vi.fn(() => {
        state.statusItem.visible = false;
      }),
      dispose: vi.fn(),
    },
    informationChoice: undefined as string | undefined,
  };
  const module = {
    Uri,
    RelativePattern: class {
      constructor(
        readonly base: unknown,
        readonly pattern: string,
      ) {}
    },
    StatusBarAlignment: { Left: 1, Right: 2 },
    FileType: { File: 1, Directory: 2 },
    commands: {
      registerCommand: vi.fn(
        (id: string, handler: (...args: unknown[]) => unknown) => {
          state.commands.set(id, handler);
          return disposable();
        },
      ),
      executeCommand: vi.fn(async (id: string, ...args: unknown[]) => {
        if (id === "setContext") state.contexts.set(String(args[0]), args[1]);
        return undefined;
      }),
    },
    window: {
      get activeTextEditor() {
        return state.activeUri
          ? { document: { uri: state.activeUri } }
          : undefined;
      },
      createStatusBarItem: vi.fn(() => state.statusItem),
      onDidChangeActiveTextEditor: vi.fn((listener: () => void) => {
        state.listeners.active = listener;
        return disposable();
      }),
      showInformationMessage: vi.fn(async () => state.informationChoice),
      showWarningMessage: vi.fn(async () => undefined),
    },
    workspace: {
      get isTrusted() {
        return state.trusted;
      },
      get workspaceFolders() {
        return [folder];
      },
      get textDocuments() {
        return [...state.dirty].map((path) => ({
          uri: new Uri(path),
          isDirty: true,
        }));
      },
      getWorkspaceFolder: vi.fn((uri: Uri) =>
        uri.fsPath.startsWith(`${folder.uri.fsPath}/`) ? folder : undefined,
      ),
      getConfiguration: vi.fn(() => ({
        get: (_key: string, fallback: unknown) => fallback,
      })),
      fs: {
        stat: vi.fn(async (uri: Uri) => {
          const bytes = state.files.get(uri.fsPath);
          if (!bytes) throw new Error("missing");
          return { type: 1, size: bytes.byteLength };
        }),
        readFile: vi.fn(async (uri: Uri) => state.files.get(uri.fsPath)!),
      },
      createFileSystemWatcher: vi.fn(() => {
        const watcher: (typeof state.watchers)[number] = {};
        state.watchers.push(watcher);
        return {
          onDidCreate: (listener: () => void) => {
            watcher.create = listener;
            return disposable();
          },
          onDidChange: (listener: () => void) => {
            watcher.change = listener;
            return disposable();
          },
          onDidDelete: () => disposable(),
          dispose: vi.fn(),
        };
      }),
      onDidSaveTextDocument: vi.fn(() => disposable()),
      onDidGrantWorkspaceTrust: vi.fn(() => disposable()),
      onDidChangeWorkspaceFolders: vi.fn(() => disposable()),
    },
  };
  return { module, state, folder, Uri };
});

vi.mock("vscode", () => vscode.module);

const migrationPath =
  "/workspace/shop/supabase/migrations/20261202000000_add_index.sql";
const migrationBytes = new TextEncoder().encode(
  "create index orders_created_at on orders (created_at);\n",
);
const digest = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");
const workspaceKey = vscode.folder.uri.toString();

const snapshotWith = (sha256: string, version = "2.7.0") => ({
  workspaceName: "shop",
  workspaceRoot: "/workspace/shop",
  availability: "ready" as const,
  version,
  configPath: "rehearsal.config.mjs",
  candidates: {
    count: 2,
    digest: "d".repeat(64),
    files: [
      {
        version: "20261201000000",
        name: "add_orders",
        filename: "20261201000000_add_orders.sql",
        sha256: "a".repeat(64),
        target: "primary",
      },
      {
        version: "20261202000000",
        name: "add_index",
        filename: "20261202000000_add_index.sql",
        sha256,
        target: "primary",
      },
    ],
    targets: [
      { name: "primary", configPath: "rehearsal.config.mjs", count: 2 },
    ],
  },
});

const setup = ({
  snapshot = snapshotWith(digest(migrationBytes)),
  refreshed = snapshot,
  result = null as unknown,
}: {
  snapshot?: ReturnType<typeof snapshotWith> | undefined;
  refreshed?: ReturnType<typeof snapshotWith> | undefined;
  result?: unknown;
} = {}) => {
  let current = snapshot;
  const projects = {
    snapshotFor: vi.fn(() => current),
    refreshWorkspace: vi.fn(async () => {
      current = refreshed;
      return refreshed;
    }),
    onDidUpdateSnapshot: vi.fn(
      (listener: (event: { workspaceKey: string }) => void) => {
        vscode.state.listeners.snapshot = listener;
        return { dispose: vi.fn() };
      },
    ),
  };
  const actions = { runWorkspace: vi.fn(async () => undefined) };
  const output = { warn: vi.fn() };
  const readResult = vi.fn(async () => result);
  const controller = new MigrationFileController(
    projects as never,
    actions,
    output as never,
    () => true,
    readResult as never,
  );
  const command = vscode.state.commands.get(REHEARSE_MIGRATION_FILE_COMMAND)!;
  return { controller, projects, actions, output, readResult, command };
};

const passedResult = (sha256: string) => ({
  command: "run" as const,
  outcome: "passed" as const,
  line: "✓ Rehearsed 2 migrations · proof passed (npm test) · 41s",
  finishedAt: "2026-12-08T12:00:00.000Z",
  operationId: null,
  migrations: [
    {
      target: "primary",
      filename: "20261202000000_add_index.sql",
      sha256,
    },
  ],
  failedMigration: null,
});

beforeEach(() => {
  vi.useFakeTimers();
  vscode.state.trusted = true;
  vscode.state.files = new Map([[migrationPath, migrationBytes]]);
  vscode.state.activeUri = undefined;
  vscode.state.dirty.clear();
  vscode.state.commands.clear();
  vscode.state.contexts.clear();
  vscode.state.watchers = [];
  vscode.state.statusItem.visible = false;
  vscode.state.informationChoice = undefined;
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Rehearse This Migration", () => {
  it("runs the project's Run Rehearsal action with a note naming the file", async () => {
    const { command, actions, controller } = setup();
    await command(new vscode.Uri(migrationPath));
    expect(actions.runWorkspace).toHaveBeenCalledWith(
      workspaceKey,
      "runRehearsal",
      undefined,
      {
        confirmationNote:
          "20261202000000_add_index.sql is pending migration 2 of 2. Rehearsal always runs every pending migration, in order, so all 2 run.",
      },
    );
    controller.dispose();
  });

  it("uses the active editor when no file is passed", async () => {
    const { command, actions, controller } = setup();
    vscode.state.activeUri = new vscode.Uri(migrationPath);
    await command(undefined);
    expect(actions.runWorkspace).toHaveBeenCalledOnce();
    controller.dispose();
  });

  it("asks to save an edited migration instead of running stale bytes", async () => {
    const { command, actions, controller } = setup();
    vscode.state.dirty.add(migrationPath);
    await command(new vscode.Uri(migrationPath));
    expect(actions.runWorkspace).not.toHaveBeenCalled();
    expect(vscode.module.window.showInformationMessage).toHaveBeenCalledWith(
      "Save 20261202000000_add_index.sql first. Rehearsal rehearses the saved file.",
    );
    controller.dispose();
  });

  it("refuses in Restricted Mode", async () => {
    const { command, actions, controller } = setup();
    vscode.state.trusted = false;
    await command(new vscode.Uri(migrationPath));
    expect(actions.runWorkspace).not.toHaveBeenCalled();
    expect(vscode.module.window.showWarningMessage).toHaveBeenCalledWith(
      "Trust this workspace before running a Rehearsal command.",
    );
    controller.dispose();
  });

  it("refreshes once when the file changed after the last inspection", async () => {
    const { command, actions, projects, controller } = setup({
      snapshot: snapshotWith("f".repeat(64)),
      refreshed: snapshotWith(digest(migrationBytes)),
    });
    await command(new vscode.Uri(migrationPath));
    expect(projects.refreshWorkspace).toHaveBeenCalledOnce();
    expect(actions.runWorkspace).toHaveBeenCalledOnce();
    controller.dispose();
  });

  it("offers to reset and rehearse all again after the file passed in the sandbox", async () => {
    const sha256 = digest(migrationBytes);
    const appliedEntry = (filename: string, fileSha256: string) => ({
      id: filename,
      target: "primary",
      name: filename,
      filename,
      sha256: fileSha256,
      order: 1,
      status: "applied_to_current_runtime",
      required: false,
      dependsOn: [],
      warnings: [],
      selectionReason: "",
    });
    const passed = {
      ...snapshotWith(sha256),
      candidates: {
        count: 0,
        digest: "d".repeat(64),
        files: [],
        targets: [
          { name: "primary", configPath: "rehearsal.config.mjs", count: 0 },
        ],
      },
      migrationReview: {
        schemaVersion: 1,
        candidateSha256: "d".repeat(64),
        candidateCount: 0,
        selection: "complete-ordered-suffix",
        targets: [
          {
            name: "primary",
            provider: "postgresql",
            baselineGenerationId: "g",
            candidateSha256: "d".repeat(64),
            entries: [
              appliedEntry("20261201000000_add_orders.sql", "a".repeat(64)),
              appliedEntry("20261202000000_add_index.sql", sha256),
            ],
          },
        ],
      },
    };
    const { command, actions, controller } = setup({
      snapshot: passed as never,
    });
    await command(new vscode.Uri(migrationPath));
    expect(vscode.module.window.showInformationMessage).not.toHaveBeenCalled();
    expect(actions.runWorkspace).toHaveBeenCalledWith(
      workspaceKey,
      "runRehearsal",
      undefined,
      {
        confirmationNote:
          "20261202000000_add_index.sql is already applied to the sandbox.",
      },
    );
    controller.dispose();
  });

  it("explains a file that is not a pending candidate and offers the dashboard", async () => {
    const { command, actions, controller } = setup();
    const other = "/workspace/shop/supabase/migrations/20261101000000_old.sql";
    vscode.state.files.set(other, new TextEncoder().encode("select 1;\n"));
    vscode.state.informationChoice = "Open Dashboard";
    await command(new vscode.Uri(other));
    expect(actions.runWorkspace).not.toHaveBeenCalled();
    expect(vscode.module.window.showInformationMessage).toHaveBeenCalledWith(
      "20261101000000_old.sql is not a pending migration in shop. It may already be in the verified baseline, or outside the configured migration folder.",
      "Open Dashboard",
    );
    expect(vscode.module.commands.executeCommand).toHaveBeenCalledWith(
      "rehearsal.openWorkspace",
      workspaceKey,
    );
    controller.dispose();
  });
});

describe("last result status bar item", () => {
  it("reads the saved result after inspection and shows the active migration's state", async () => {
    const { readResult, controller } = setup({
      result: passedResult(digest(migrationBytes)),
    });
    vscode.state.activeUri = new vscode.Uri(migrationPath);
    vscode.state.listeners.snapshot?.({ workspaceKey });
    await vi.advanceTimersByTimeAsync(400);
    expect(readResult).toHaveBeenCalledWith(
      expect.objectContaining({ workspaceRoot: "/workspace/shop" }),
    );
    expect(vscode.state.contexts.get("rehearsal.activeMigrationFile")).toBe(
      true,
    );
    expect(vscode.state.statusItem.visible).toBe(true);
    expect(vscode.state.statusItem.text).toBe("$(pass) Rehearsal: passed");
    expect(vscode.state.statusItem.accessibilityInformation).toMatchObject({
      role: "button",
    });
    expect(vscode.state.statusItem.command).toMatchObject({
      command: "rehearsal.openWorkspace",
      arguments: [workspaceKey],
    });
    controller.dispose();
  });

  it("re-reads the saved result when a terminal run replaces it", async () => {
    const { readResult, controller } = setup({
      result: passedResult(digest(migrationBytes)),
    });
    vscode.state.activeUri = new vscode.Uri(migrationPath);
    vscode.state.watchers[0]?.change?.();
    await vi.advanceTimersByTimeAsync(400);
    expect(readResult).toHaveBeenCalledOnce();
    vscode.state.files.set(
      migrationPath,
      new TextEncoder().encode("create index changed on orders (id);\n"),
    );
    vscode.state.listeners.active?.();
    await vi.advanceTimersByTimeAsync(0);
    expect(vscode.state.statusItem.text).toBe(
      "$(circle-outline) Rehearsal: changed since last run",
    );
    controller.dispose();
  });

  it("keeps the open migration's last rehearsal after a reset replaces the saved result", async () => {
    const snapshot = snapshotWith(digest(migrationBytes));
    // Right after the reset, the snapshot has not yet listed the file as waiting.
    const { readResult, controller } = setup({
      snapshot: {
        ...snapshot,
        candidates: { ...snapshot.candidates, count: 0, files: [] },
      },
    });
    readResult
      .mockResolvedValueOnce(passedResult(digest(migrationBytes)))
      .mockResolvedValueOnce({
        command: "reset",
        outcome: "passed",
        line: "✓ Reset the sandbox to its verified baseline · 9s",
        finishedAt: "2026-12-08T12:05:00.000Z",
        operationId: null,
        migrations: [],
        failedMigration: null,
      });
    vscode.state.activeUri = new vscode.Uri(migrationPath);
    vscode.state.listeners.snapshot?.({ workspaceKey });
    await vi.advanceTimersByTimeAsync(400);
    expect(vscode.state.statusItem.text).toBe("$(pass) Rehearsal: passed");
    vscode.state.listeners.snapshot?.({ workspaceKey });
    await vi.advanceTimersByTimeAsync(400);
    expect(readResult).toHaveBeenCalledTimes(2);
    expect(vscode.state.statusItem.text).toBe("$(pass) Rehearsal: passed");
    // Without a migration open, the bar names the project's last command.
    vscode.state.activeUri = undefined;
    vscode.state.listeners.active?.();
    await vi.advanceTimersByTimeAsync(0);
    expect(vscode.state.statusItem.text).toBe(
      "$(pass) Rehearsal: last reset passed",
    );
    controller.dispose();
  });

  it("does not ask Core releases before 2.7.0 for a saved result", async () => {
    const { readResult, controller } = setup({
      snapshot: snapshotWith(digest(migrationBytes), "2.6.0"),
    });
    vscode.state.activeUri = new vscode.Uri(migrationPath);
    vscode.state.listeners.snapshot?.({ workspaceKey });
    await vi.advanceTimersByTimeAsync(400);
    expect(readResult).not.toHaveBeenCalled();
    expect(vscode.state.statusItem.text).toBe(
      "$(circle-outline) Rehearsal: not rehearsed",
    );
    controller.dispose();
  });

  it("stays hidden in Restricted Mode", async () => {
    const { readResult, controller } = setup({
      result: passedResult(digest(migrationBytes)),
    });
    vscode.state.trusted = false;
    vscode.state.activeUri = new vscode.Uri(migrationPath);
    vscode.state.listeners.snapshot?.({ workspaceKey });
    await vi.advanceTimersByTimeAsync(400);
    expect(readResult).not.toHaveBeenCalled();
    expect(vscode.state.statusItem.visible).toBe(false);
    expect(vscode.state.contexts.get("rehearsal.activeMigrationFile")).toBe(
      false,
    );
    controller.dispose();
  });
});
