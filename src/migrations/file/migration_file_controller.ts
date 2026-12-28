import { createHash } from "node:crypto";
import { basename, relative } from "node:path";
import * as vscode from "vscode";
import type { ProjectSnapshot } from "../../workspace/inspection/project_snapshot.js";
import { runRehearsalJson } from "../../runtime/transport/process_adapter.js";
import { coreVersionAtLeast } from "../../updates/advisory/version_compatibility.js";
import {
  MAXIMUM_MIGRATION_FILE_BYTES,
  SAVED_RESULT_MINIMUM_CORE_VERSION,
  decideRehearseFile,
  isKnownMigrationPath,
  migrationFileState,
  normalizeRelativePath,
  parseSavedRunResult,
  presentMigrationFileState,
  presentProjectResult,
  resultForMigrationFile,
  type SavedRunResult,
  type StatusPresentation,
} from "./migration_file.js";

export const REHEARSE_MIGRATION_FILE_COMMAND =
  "rehearsal.rehearseMigrationFile";
export const ACTIVE_MIGRATION_FILE_CONTEXT = "rehearsal.activeMigrationFile";
const RESULT_PATTERN = "**/.rehearsal/results/latest.json";
const RESULT_LOAD_DELAY_MS = 300;
const RESULT_TIMEOUT_MS = 15_000;

interface MigrationFileProjects {
  snapshotFor(workspaceKey: string): ProjectSnapshot | undefined;
  refreshWorkspace(workspaceKey: string): Promise<ProjectSnapshot | undefined>;
  readonly onDidUpdateSnapshot: vscode.Event<{
    readonly workspaceKey: string;
  }>;
}

interface MigrationFileActions {
  runWorkspace(
    workspaceKey: unknown,
    action: unknown,
    resourceTarget?: unknown,
    options?: { readonly confirmationNote?: string },
  ): Promise<void>;
}

export type SavedResultReader = (options: {
  readonly workspaceRoot: string;
  readonly configPath?: string;
  readonly signal: AbortSignal;
}) => Promise<SavedRunResult | null>;

/** Read the last saved result through Core's public `result --json` contract. */
export const readSavedRunResult: SavedResultReader = async ({
  workspaceRoot,
  configPath,
  signal,
}) =>
  parseSavedRunResult(
    (
      await runRehearsalJson<unknown>({
        workspaceRoot,
        command: ["result"],
        expectedCommand: "result",
        ...(configPath ? { configPath } : {}),
        signal,
        timeoutMs: RESULT_TIMEOUT_MS,
      })
    ).result.data,
  );

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * "Rehearse This Migration" and the last-result status bar item. The command
 * reuses the dashboard's Run Rehearsal action, so the existing confirmation,
 * digest binding, owned terminal and cancellation all apply unchanged.
 */
export class MigrationFileController implements vscode.Disposable {
  private readonly statusItem: vscode.StatusBarItem;
  private readonly results = new Map<string, SavedRunResult | null>();
  /** The latest result that listed migrations, kept past a later reset or verify. */
  private readonly rehearsals = new Map<string, SavedRunResult>();
  private readonly loads = new Map<string, AbortController>();
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly watchers = new Map<string, vscode.Disposable[]>();
  private readonly loggedFailures = new Map<string, string>();
  private readonly subscriptions: vscode.Disposable[];
  private renderGeneration = 0;
  private activeMigrationFile: boolean | undefined;
  private disposed = false;

  constructor(
    private readonly projects: MigrationFileProjects,
    private readonly actions: MigrationFileActions,
    private readonly output: vscode.LogOutputChannel,
    private readonly mayStartWork: () => boolean,
    private readonly readResult: SavedResultReader = readSavedRunResult,
  ) {
    this.statusItem = vscode.window.createStatusBarItem(
      "rehearsal.lastResult",
      vscode.StatusBarAlignment.Left,
      50,
    );
    this.statusItem.name = "Rehearsal Result";
    this.subscriptions = [
      vscode.commands.registerCommand(
        REHEARSE_MIGRATION_FILE_COMMAND,
        (resource: unknown) => this.rehearseFile(resource),
      ),
      vscode.window.onDidChangeActiveTextEditor(() => void this.render()),
      vscode.workspace.onDidSaveTextDocument((document) => {
        if (
          document.uri.toString() ===
          vscode.window.activeTextEditor?.document.uri.toString()
        )
          void this.render();
      }),
      projects.onDidUpdateSnapshot(({ workspaceKey }) => {
        this.scheduleResultLoad(workspaceKey);
        void this.render();
      }),
      vscode.workspace.onDidGrantWorkspaceTrust(() => {
        for (const folder of vscode.workspace.workspaceFolders ?? [])
          this.scheduleResultLoad(folder.uri.toString());
      }),
      vscode.workspace.onDidChangeWorkspaceFolders(() => {
        this.syncWatchers();
        void this.render();
      }),
    ];
    this.syncWatchers();
    void this.setActiveMigrationFile(false);
  }

  async rehearseFile(resource?: unknown): Promise<void> {
    const uri =
      resource instanceof vscode.Uri
        ? resource
        : vscode.window.activeTextEditor?.document.uri;
    if (!uri || uri.scheme !== "file") {
      void vscode.window.showInformationMessage(
        "Open a migration file to rehearse it.",
      );
      return;
    }
    if (!this.mayStartWork()) return;
    if (!vscode.workspace.isTrusted) {
      void vscode.window.showWarningMessage(
        "Trust this workspace before running a Rehearsal command.",
      );
      return;
    }
    const folder = vscode.workspace.getWorkspaceFolder(uri);
    if (!folder) {
      void vscode.window.showInformationMessage(
        "Open the project folder that contains this migration to rehearse it.",
      );
      return;
    }
    const name = basename(uri.fsPath);
    const document = vscode.workspace.textDocuments.find(
      (candidate) => candidate.uri.toString() === uri.toString(),
    );
    if (document?.isDirty) {
      void vscode.window.showInformationMessage(
        `Save ${name} first. Rehearsal rehearses the saved file.`,
      );
      return;
    }
    const sha256 = await this.hashFile(uri);
    if (!sha256) {
      void vscode.window.showInformationMessage(
        `Rehearsal could not read ${name} as a migration file.`,
      );
      return;
    }
    const workspaceKey = folder.uri.toString();
    const relativePath = this.relativePath(folder, uri);
    let snapshot =
      this.projects.snapshotFor(workspaceKey) ??
      (await this.projects.refreshWorkspace(workspaceKey));
    if (!snapshot) return;
    let decision = decideRehearseFile({ snapshot, relativePath, sha256 });
    if (decision.kind === "stale") {
      // The file changed after the last inspection; the candidate digest is old.
      snapshot = await this.projects.refreshWorkspace(workspaceKey);
      if (!snapshot) return;
      decision = decideRehearseFile({ snapshot, relativePath, sha256 });
    }
    switch (decision.kind) {
      case "run":
        await this.actions.runWorkspace(
          workspaceKey,
          "runRehearsal",
          undefined,
          {
            confirmationNote:
              decision.count > 1
                ? `${decision.filename} is pending migration ${decision.position} of ${decision.count}. Rehearsal always runs every pending migration, in order, so all ${decision.count} run.`
                : `${decision.filename} is the only pending migration.`,
          },
        );
        return;
      case "applied":
        // The Reset and rehearse confirmation explains the reset and the count.
        await this.actions.runWorkspace(
          workspaceKey,
          "runRehearsal",
          undefined,
          {
            confirmationNote: `${decision.filename} is already applied to the sandbox.`,
          },
        );
        return;
      case "stale":
        void vscode.window.showInformationMessage(
          `${name} changed while Rehearsal was checking it. Save it, then try again.`,
        );
        return;
      case "not_candidate":
        await this.offerDashboard(
          workspaceKey,
          `${name} is not a pending migration in ${folder.name}. It may already be in the verified baseline, or outside the configured migration folder.`,
        );
        return;
      case "not_ready":
        await this.offerDashboard(
          workspaceKey,
          `Rehearsal is not ready to rehearse migrations in ${folder.name}. The dashboard shows the next step.`,
        );
        return;
    }
  }

  dispose(): void {
    this.disposed = true;
    for (const controller of this.loads.values()) controller.abort();
    this.loads.clear();
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
    for (const key of [...this.watchers.keys()]) this.removeWatchers(key);
    for (const subscription of this.subscriptions) subscription.dispose();
    this.statusItem.dispose();
  }

  private async offerDashboard(
    workspaceKey: string,
    message: string,
  ): Promise<void> {
    const choice = await vscode.window.showInformationMessage(
      message,
      "Open Dashboard",
    );
    if (choice === "Open Dashboard")
      await vscode.commands.executeCommand(
        "rehearsal.openWorkspace",
        workspaceKey,
      );
  }

  private relativePath(folder: vscode.WorkspaceFolder, uri: vscode.Uri) {
    return normalizeRelativePath(relative(folder.uri.fsPath, uri.fsPath));
  }

  /** SHA-256 of the saved bytes, or `null` for a missing, special or oversized file. */
  private async hashFile(uri: vscode.Uri): Promise<string | null> {
    try {
      const details = await vscode.workspace.fs.stat(uri);
      if (
        details.type !== vscode.FileType.File ||
        details.size > MAXIMUM_MIGRATION_FILE_BYTES
      )
        return null;
      const bytes = await vscode.workspace.fs.readFile(uri);
      if (bytes.byteLength > MAXIMUM_MIGRATION_FILE_BYTES) return null;
      return createHash("sha256").update(bytes).digest("hex");
    } catch {
      return null;
    }
  }

  private syncWatchers(): void {
    const folders = vscode.workspace.workspaceFolders ?? [];
    const keys = new Set(folders.map(({ uri }) => uri.toString()));
    for (const key of [...this.watchers.keys()]) {
      if (keys.has(key)) continue;
      this.removeWatchers(key);
      this.forgetResults(key);
      this.loggedFailures.delete(key);
    }
    for (const folder of folders) {
      const key = folder.uri.toString();
      if (this.watchers.has(key)) continue;
      const watcher = vscode.workspace.createFileSystemWatcher(
        new vscode.RelativePattern(folder, RESULT_PATTERN),
      );
      const reload = () => this.scheduleResultLoad(key);
      this.watchers.set(key, [
        watcher,
        watcher.onDidCreate(reload),
        watcher.onDidChange(reload),
        watcher.onDidDelete(reload),
      ]);
    }
  }

  private removeWatchers(key: string): void {
    for (const disposable of this.watchers.get(key) ?? []) disposable.dispose();
    this.watchers.delete(key);
    this.loads.get(key)?.abort();
    this.loads.delete(key);
    const timer = this.timers.get(key);
    if (timer) clearTimeout(timer);
    this.timers.delete(key);
  }

  private scheduleResultLoad(workspaceKey: string): void {
    if (this.disposed) return;
    const pending = this.timers.get(workspaceKey);
    if (pending) clearTimeout(pending);
    this.timers.set(
      workspaceKey,
      setTimeout(() => {
        this.timers.delete(workspaceKey);
        void this.loadResult(workspaceKey);
      }, RESULT_LOAD_DELAY_MS),
    );
  }

  private async loadResult(workspaceKey: string): Promise<void> {
    const folder = (vscode.workspace.workspaceFolders ?? []).find(
      ({ uri }) => uri.toString() === workspaceKey,
    );
    const snapshot = this.projects.snapshotFor(workspaceKey);
    this.loads.get(workspaceKey)?.abort();
    this.loads.delete(workspaceKey);
    if (
      this.disposed ||
      !folder ||
      !vscode.workspace.isTrusted ||
      !this.mayStartWork() ||
      !snapshot?.configPath ||
      !coreVersionAtLeast(snapshot.version, SAVED_RESULT_MINIMUM_CORE_VERSION)
    ) {
      if (this.forgetResults(workspaceKey)) void this.render();
      return;
    }
    const controller = new AbortController();
    this.loads.set(workspaceKey, controller);
    const configPath = vscode.workspace
      .getConfiguration("rehearsal", folder.uri)
      .get<string>("configPath", "")
      .trim();
    try {
      const result = await this.readResult({
        workspaceRoot: folder.uri.fsPath,
        ...(configPath ? { configPath } : {}),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      this.results.set(workspaceKey, result);
      if (result?.migrations.length) this.rehearsals.set(workspaceKey, result);
      this.loggedFailures.delete(workspaceKey);
    } catch (error) {
      if (controller.signal.aborted) return;
      this.forgetResults(workspaceKey);
      const message = errorMessage(error);
      if (this.loggedFailures.get(workspaceKey) !== message) {
        this.loggedFailures.set(workspaceKey, message);
        this.output.warn(
          `Could not read the last saved Rehearsal result for ${folder.name}: ${message}`,
        );
      }
    } finally {
      if (this.loads.get(workspaceKey) === controller)
        this.loads.delete(workspaceKey);
    }
    void this.render();
  }

  /** Drop a project's saved results; true when one was shown. */
  private forgetResults(workspaceKey: string): boolean {
    this.rehearsals.delete(workspaceKey);
    return this.results.delete(workspaceKey);
  }

  private async setActiveMigrationFile(value: boolean): Promise<void> {
    if (this.activeMigrationFile === value) return;
    this.activeMigrationFile = value;
    await vscode.commands.executeCommand(
      "setContext",
      ACTIVE_MIGRATION_FILE_CONTEXT,
      value,
    );
  }

  private show(workspaceKey: string, presentation: StatusPresentation): void {
    this.statusItem.text = presentation.text;
    this.statusItem.tooltip = presentation.tooltip;
    this.statusItem.accessibilityInformation = {
      label: presentation.accessibilityLabel,
      role: "button",
    };
    this.statusItem.command = {
      title: "Open Rehearsal Dashboard",
      command: "rehearsal.openWorkspace",
      arguments: [workspaceKey],
    };
    this.statusItem.show();
  }

  private hide(): void {
    this.statusItem.hide();
  }

  /** Show the active migration's last result, else the project's last command. */
  private async render(): Promise<void> {
    if (this.disposed) return;
    const generation = ++this.renderGeneration;
    if (!vscode.workspace.isTrusted) {
      await this.setActiveMigrationFile(false);
      this.hide();
      return;
    }
    const uri = vscode.window.activeTextEditor?.document.uri;
    const folders = vscode.workspace.workspaceFolders ?? [];
    const folder =
      uri?.scheme === "file"
        ? vscode.workspace.getWorkspaceFolder(uri)
        : folders.length === 1
          ? folders[0]
          : undefined;
    if (!folder) {
      await this.setActiveMigrationFile(false);
      this.hide();
      return;
    }
    const workspaceKey = folder.uri.toString();
    const snapshot = this.projects.snapshotFor(workspaceKey);
    const result = this.results.get(workspaceKey) ?? null;
    const fileResult = resultForMigrationFile(
      result,
      this.rehearsals.get(workspaceKey) ?? null,
    );
    if (uri?.scheme === "file") {
      const relativePath = this.relativePath(folder, uri);
      if (
        isKnownMigrationPath(relativePath, snapshot?.candidates, fileResult)
      ) {
        await this.setActiveMigrationFile(true);
        const sha256 = await this.hashFile(uri);
        if (generation !== this.renderGeneration) return;
        const state = sha256
          ? migrationFileState({
              relativePath,
              sha256,
              candidates: snapshot?.candidates,
              result: fileResult,
            })
          : null;
        if (state) {
          this.show(workspaceKey, presentMigrationFileState(state));
          return;
        }
      } else {
        await this.setActiveMigrationFile(false);
      }
    } else {
      await this.setActiveMigrationFile(false);
    }
    if (generation !== this.renderGeneration) return;
    if (result) this.show(workspaceKey, presentProjectResult(result));
    else this.hide();
  }
}
