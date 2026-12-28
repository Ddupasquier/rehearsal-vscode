import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import {
  lstat,
  mkdir,
  open,
  realpath,
  unlink,
  type FileHandle,
} from "node:fs/promises";
import * as vscode from "vscode";
import {
  assertInspectionPlatform,
  captureEnginePackageBinding,
  runEngineShutdown,
  runRehearsalJson,
} from "../../runtime/transport/process_adapter.js";
import {
  parseEngineShutdownPreview,
  ENGINE_LIFECYCLE_REASON_LABELS,
} from "../../runtime/engines/engine_lifecycle_contract.js";
import {
  engineShutdownAvailable,
  engineLifecyclePresentation,
  ENGINE_SHUTDOWN_UI_LABELS,
  type EngineShutdownUiState,
} from "../../runtime/engines/engine_lifecycle_view.js";
import { parseActivityData, type ActivityData } from "../../contracts.js";
import { EXTENSION_ID } from "../../updates/identity/extension_identity.js";
import { terminalShellFamily } from "../../runtime/transport/platform_runtime.js";
import { isEligibleCoreUpdate } from "../../updates/advisory/update_advisory.js";
import { parseImageCleanupReview } from "../../runtime/resources/resource_contract.js";
import { parseStaleStopReview } from "../../review/contracts/stale_review.js";
import { createOperationCompletionObserver } from "../../runtime/operations/operation_completion.js";
import {
  createActiveOperationMonitor,
  recordedOperationOutcome,
  type ObservedOperation,
} from "../../runtime/operations/active_operation_monitor.js";
import {
  shellCommand,
  WORKSPACE_ACTION_IDS,
  workspaceActionPlan,
  isSqliteProject,
  exactPackageUpdateArguments,
  type WorkspaceActionId,
} from "./action_catalog.js";
import type { RehearsalTreeProvider } from "../tree/tree_provider.js";
import type { RehearsalReviewPanels } from "../../review/panels/review_panel.js";
import type { ProjectSnapshot } from "../inspection/project_snapshot.js";
import {
  activityStorageKey,
  reconcileActivityHistory,
  type WorkspaceActivityRecord,
} from "../state/workspace_activity.js";
import { countLabel } from "../state/count_label.js";
import {
  CLOSABLE_REFUSALS,
  CLOSE_TERMINAL_WARNING,
  DISPATCH_REFUSAL_GUIDANCE,
  SHELL_INTEGRATION_GUIDE_URL,
  shellIntegrationCause,
  shellIntegrationCauseText,
  type DispatchRefusalReason,
  type WorkspaceTerminalNotice,
} from "./terminal_compatibility.js";

const DOCUMENTATION_URL = "https://ddupasquier.github.io/rehearsal-db/";
const CLOSE_AND_RETRY = "Close Terminal and Retry";
/** After five minutes, a command without shell integration is followed more slowly. */
const COMPATIBILITY_FOLLOW_UP = { intervalMs: 15_000, maximumMs: 3_300_000 };

/** An action that a refusal can replay once its blocking terminal is closed. */
interface DispatchRequest {
  readonly action: WorkspaceActionId;
  readonly resourceTarget?: unknown;
}
class EngineShutdownReviewError extends Error {}

const previewCommand = (arguments_: readonly string[]): string => {
  const shell = terminalShellFamily(vscode.env?.shell);
  return shell
    ? shellCommand(arguments_, shell)
    : `Arguments (shell integration required): ${JSON.stringify(arguments_)}`;
};

const ACTION_IDS = new Set<WorkspaceActionId>(WORKSPACE_ACTION_IDS);

const isActionId = (value: unknown): value is WorkspaceActionId =>
  typeof value === "string" && ACTION_IDS.has(value as WorkspaceActionId);

const inside = (root: string, target: string): boolean => {
  const path = relative(root, target);
  return path === "" || (!path.startsWith(`..${sep}`) && path !== "..");
};

interface PackageUpdateLease {
  readonly path: string;
  readonly handle: FileHandle;
}

const ownsPackageUpdateLease = async (
  lease: PackageUpdateLease,
): Promise<boolean> => {
  try {
    const [held, current] = await Promise.all([
      lease.handle.stat(),
      lstat(lease.path),
    ]);
    return (
      held.dev === current.dev && held.ino === current.ino && current.isFile()
    );
  } catch {
    return false;
  }
};

// The file is deliberately not reclaimed by age or PID. An interrupted editor
// cannot prove that the package manager it launched has stopped modifying files.
const releasePackageUpdateLease = async (
  lease: PackageUpdateLease,
): Promise<void> => {
  try {
    const [held, current] = await Promise.all([
      lease.handle.stat(),
      lstat(lease.path),
    ]);
    if (
      held.dev === current.dev &&
      held.ino === current.ino &&
      current.isFile()
    )
      await unlink(lease.path);
  } catch {
    // Missing, replaced or unavailable coordination storage must not be removed.
  } finally {
    await lease.handle.close().catch(() => {});
  }
};

const acquirePackageUpdateLease = async (
  directory: string,
  projectRoot: string,
): Promise<PackageUpdateLease | undefined> => {
  let lease: PackageUpdateLease | undefined;
  try {
    if (!isAbsolute(directory) || resolve(directory) === sep) return;
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const root = await realpath(directory);
    const ownerDirectory = join(root, "package-update-leases");
    await mkdir(ownerDirectory, { mode: 0o700 }).catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code !== "EEXIST") throw error;
      },
    );
    const owner = await lstat(ownerDirectory);
    if (!owner.isDirectory() || owner.isSymbolicLink()) return;
    const project = await realpath(projectRoot);
    const key = createHash("sha256").update(project).digest("hex");
    const path = join(ownerDirectory, `${key}.lock`);
    const handle = await open(path, "wx", 0o600);
    lease = { path, handle };
    await handle.writeFile(JSON.stringify({ version: 1, token: randomUUID() }));
    await handle.sync();
    return lease;
  } catch {
    if (lease) await releasePackageUpdateLease(lease);
    return;
  }
};

export class RehearsalWorkspaceActions implements vscode.Disposable {
  private disposed = false;
  /** One-shot activity reads after a command finished; aborted on dispose. */
  private readonly endedActivityReads = new Set<AbortController>();
  private readonly subscriptions: vscode.Disposable[] = [];
  private readonly terminalWorkspaces = new Map<vscode.Terminal, string>();
  private readonly terminalActivities = new Map<vscode.Terminal, string>();
  private readonly packageUpdateLeases = new Map<
    vscode.Terminal,
    { readonly id: string; readonly lease: PackageUpdateLease }
  >();
  private readonly terminalExecutions = new Map<
    vscode.Terminal,
    vscode.TerminalShellExecution
  >();
  private readonly shellExecutions = new Map<
    vscode.Terminal,
    vscode.TerminalShellExecution
  >();
  private readonly settlingTerminals = new Set<vscode.Terminal>();
  private readonly unverifiedTerminals = new Set<vscode.Terminal>();
  private readonly fallbackTerminals = new Set<vscode.Terminal>();
  /** When each command without shell integration was sent, to attribute Core operations. */
  private readonly fallbackDispatches = new Map<vscode.Terminal, number>();
  /** The Core operation each of those commands started, once activity shows it busy. */
  private readonly fallbackOperations = new Map<
    vscode.Terminal,
    ObservedOperation
  >();
  private readonly terminalNotices = new Map<string, WorkspaceTerminalNotice>();
  /** The terminal each dashboard refusal named, and the action it can replay. */
  private readonly refusals = new Map<
    string,
    {
      readonly label: string;
      readonly terminal?: vscode.Terminal;
      readonly request?: DispatchRequest;
    }
  >();
  private readonly pendingCancellations = new Set<string>();
  private readonly pendingEngineReviews = new Set<string>();
  private readonly engineShutdownStates = new Map<
    string,
    EngineShutdownUiState
  >();
  private engineShutdownController: AbortController | undefined;
  private engineShutdownWorkspace: string | undefined;
  private readonly workspaceTokens = new Map<string, string>();
  private readonly completionObservers = new Map<
    string,
    ReturnType<typeof createOperationCompletionObserver>
  >();
  private readonly activityEmitter = new vscode.EventEmitter<string>();
  private readonly activeMonitors = new Map<
    string,
    {
      terminal: vscode.Terminal;
      id: string;
      observer: ReturnType<typeof createActiveOperationMonitor>;
    }
  >();
  private readonly refreshedActivityIds = new Set<string>();
  readonly onDidRecordActivity = this.activityEmitter.event;

  constructor(
    private readonly projects: RehearsalTreeProvider,
    private readonly output: vscode.LogOutputChannel,
    private readonly workspaceState: vscode.Memento,
    private readonly reviews?: RehearsalReviewPanels,
    private readonly mayStartWork: () => boolean = () => true,
    private readonly hostPlatform: () => NodeJS.Platform = () =>
      process.platform,
  ) {
    this.subscriptions.push(
      vscode.workspace.onDidChangeWorkspaceFolders(({ removed }) => {
        for (const folder of removed) {
          const key = folder.uri.toString();
          this.reviews?.releaseWorkspace(key);
          this.engineShutdownStates.delete(key);
          if (this.engineShutdownWorkspace === key)
            this.engineShutdownController?.abort();
          this.completionObservers.get(key)?.dispose();
          this.completionObservers.delete(key);
          this.activeMonitors.get(key)?.observer.dispose();
          this.activeMonitors.delete(key);
          this.terminalNotices.delete(key);
          this.refusals.delete(key);
          for (const [terminal, owner] of this.terminalWorkspaces) {
            if (owner !== key) continue;
            this.terminalWorkspaces.delete(terminal);
            this.terminalActivities.delete(terminal);
            this.terminalExecutions.delete(terminal);
            this.shellExecutions.delete(terminal);
            this.unverifiedTerminals.delete(terminal);
            this.fallbackTerminals.delete(terminal);
            this.fallbackDispatches.delete(terminal);
            this.fallbackOperations.delete(terminal);
          }
        }
      }),
      vscode.window.onDidCloseTerminal((terminal) => {
        void this.releaseTerminalPackageLease(terminal);
        const workspaceKey = this.terminalWorkspaces.get(terminal);
        if (!workspaceKey) return;
        this.terminalWorkspaces.delete(terminal);
        this.shellExecutions.delete(terminal);
        this.unverifiedTerminals.delete(terminal);
        this.clearRefusalFor(terminal, workspaceKey);
        void this.finishTerminalAction(terminal, workspaceKey, null);
      }),
      vscode.window.onDidStartTerminalShellExecution((event) => {
        if (this.terminalWorkspaces.has(event.terminal))
          this.shellExecutions.set(event.terminal, event.execution);
      }),
      vscode.window.onDidEndTerminalShellExecution((event) => {
        const trackedShell =
          this.shellExecutions.get(event.terminal) === event.execution;
        const trackedAction =
          this.terminalExecutions.get(event.terminal) === event.execution;
        if (trackedShell) this.shellExecutions.delete(event.terminal);
        if (
          event.exitCode === undefined &&
          (trackedShell || trackedAction) &&
          this.terminalWorkspaces.has(event.terminal)
        )
          this.unverifiedTerminals.add(event.terminal);
        const workspaceKey = this.terminalWorkspaces.get(event.terminal);
        if (
          !workspaceKey ||
          !this.terminalExecutions.has(event.terminal) ||
          this.terminalExecutions.get(event.terminal) !== event.execution
        )
          return;
        this.output.info(
          `Rehearsal terminal action ended${event.exitCode === undefined ? "" : ` with exit ${event.exitCode}`}.`,
        );
        void this.finishTerminalAction(
          event.terminal,
          workspaceKey,
          event.exitCode ?? null,
        );
      }),
    );
  }

  registerWorkspace(workspaceKey: string): string {
    const token = randomUUID();
    this.workspaceTokens.set(token, workspaceKey);
    return token;
  }

  releaseWorkspace(token: string): void {
    this.workspaceTokens.delete(token);
  }

  async runToken(token: unknown, action: unknown): Promise<void> {
    if (typeof token !== "string") return;
    const workspaceKey = this.workspaceTokens.get(token);
    if (!workspaceKey) return;
    await this.runWorkspace(workspaceKey, action);
  }

  async runWorkspace(
    workspaceKey: unknown,
    action: unknown,
    resourceTarget?: unknown,
    options: { readonly confirmationNote?: string } = {},
  ): Promise<void> {
    if (typeof workspaceKey !== "string" || !isActionId(action)) return;
    const folder = (vscode.workspace.workspaceFolders ?? []).find(
      ({ uri }) => uri.toString() === workspaceKey,
    );
    if (!folder) {
      void vscode.window.showInformationMessage(
        "That Rehearsal project is no longer open.",
      );
      return;
    }
    const snapshot = this.projects.snapshotFor(workspaceKey);
    if (!snapshot) {
      await this.refresh(workspaceKey, true);
      return;
    }
    if (resourceTarget !== undefined && isSqliteProject(snapshot)) return;
    if (
      this.engineShutdownController &&
      !["refresh", "showOutput", "documentation"].includes(action)
    ) {
      void vscode.window.showInformationMessage(
        "Wait for the current VM shutdown outcome before starting another Rehearsal action.",
      );
      return;
    }
    const actionSnapshot =
      resourceTarget !== undefined && snapshot.resources
        ? {
            ...snapshot,
            resources: {
              ...snapshot.resources,
              environments: snapshot.resources.environments.filter(
                (entry) => entry.target === resourceTarget,
              ),
            },
          }
        : snapshot;
    let plan = workspaceActionPlan(actionSnapshot, action);
    if (resourceTarget !== undefined) {
      const environment = snapshot.resources?.environments.find(
        (entry) => entry.target === resourceTarget,
      );
      if (
        typeof resourceTarget !== "string" ||
        !environment ||
        !["startRuntime", "stopRuntime", "discardRuntime"].includes(action) ||
        !snapshot.resources?.catalog ||
        !vscode.workspace.isTrusted
      )
        return;
      if (action === "discardRuntime" && environment.protected) {
        void vscode.window.showWarningMessage(
          "Unprotect this environment through its reviewed configuration before discarding its data.",
        );
        return;
      }
      if (plan?.arguments) {
        const volumes = snapshot.resources.catalog.volumes.filter(
          (volume) => volume.target === environment.target,
        );
        plan = {
          ...plan,
          arguments: [...plan.arguments, `--target=${environment.target}`],
          ...(plan.confirmation
            ? {
                confirmation: {
                  ...plan.confirmation,
                  detail: `${plan.confirmation.detail}\n\nSelected environment: ${environment.displayName ?? environment.target}\nImmutable ID: ${environment.projectId}\nContainers: ${environment.containerCount}\nPersistent data volumes: ${volumes.map((v) => v.name).join(", ") || "None observed"}\nShared images: preserved\nCurrent sandbox edits: ${action === "discardRuntime" ? "deleted" : "preserved"}`,
                },
              }
            : {}),
        };
      }
    }
    if (!plan) {
      void vscode.window.showInformationMessage(
        "That action is not available for the project's current state. Refresh Rehearsal and try again.",
      );
      return;
    }

    switch (plan.kind) {
      case "review_engine_shutdown":
        await this.reviewVmShutdown(workspaceKey);
        return;
      case "check_updates":
        await vscode.commands.executeCommand(
          "rehearsal.checkUpdates",
          workspaceKey,
        );
        return;
      case "refresh":
        await this.refresh(workspaceKey, true);
        return;
      case "documentation":
        await vscode.env.openExternal(
          vscode.Uri.parse(
            snapshot.error?.code === "platform_unsupported"
              ? `${DOCUMENTATION_URL}getting-started/#windows-use-a-wsl-2-linux-workspace`
              : DOCUMENTATION_URL,
          ),
        );
        return;
      case "show_output":
        this.output.show(true);
        return;
      case "inspection_settings":
        await vscode.commands.executeCommand(
          "workbench.action.openSettings",
          `@ext:${EXTENSION_ID} Rehearsal inspection timeout`,
        );
        return;
      case "cancel_owned_operation":
        await this.cancelOwnedOperation(workspaceKey);
        return;
      case "close_terminal_retry":
        await this.closeTerminalAndRetry(workspaceKey);
        return;
      case "shell_integration_guide":
        await vscode.env.openExternal(
          vscode.Uri.parse(SHELL_INTEGRATION_GUIDE_URL),
        );
        return;
      case "manage_trust":
        await vscode.commands.executeCommand("workbench.trust.manage");
        return;
      case "open_application":
        if (snapshot.applicationUrl) {
          await vscode.env.openExternal(
            vscode.Uri.parse(snapshot.applicationUrl),
          );
        }
        return;
      case "open_config": {
        if (!snapshot.configPath) return;
        const absolute = resolve(folder.uri.fsPath, snapshot.configPath);
        if (!inside(folder.uri.fsPath, absolute)) {
          void vscode.window.showErrorMessage(
            "Rehearsal refused to open a configuration outside this project.",
          );
          return;
        }
        await vscode.window.showTextDocument(
          await vscode.workspace.openTextDocument(vscode.Uri.file(absolute)),
        );
        return;
      }
      case "terminal":
        if (!this.terminalHostSupported(true) || !this.mayStartWork()) return;
        if (!vscode.workspace.isTrusted) {
          void vscode.window.showWarningMessage(
            "Trust this workspace before running a Rehearsal command.",
          );
          return;
        }
        if (!plan.arguments || plan.arguments.length === 0) return;
        // A blocker known now is reported in place of the confirmation, so a
        // confirmed action is not refused afterwards for a reason already known.
        if (
          await this.refuseBlockedDispatch(folder, workspaceKey, plan.label, {
            action,
            resourceTarget,
          })
        )
          return;
        if (plan.confirmation) {
          const note = options.confirmationNote
            ? `${options.confirmationNote}\n\n`
            : "";
          const selected = await vscode.window.showWarningMessage(
            plan.confirmation.title,
            {
              modal: true,
              detail: `${note}${plan.confirmation.detail}\n\nCommand: ${previewCommand(plan.arguments)}`,
            },
            plan.confirmation.confirmLabel,
          );
          if (selected !== plan.confirmation.confirmLabel) return;
        } else {
          const selected = await vscode.window.showInformationMessage(
            `Run ${plan.label}?`,
            {
              modal: true,
              detail: `${plan.detail}\n\nCommand: ${previewCommand(plan.arguments)}`,
            },
            "Run Command",
          );
          if (selected !== "Run Command") return;
        }
        await this.runInTerminal(
          folder,
          workspaceKey,
          plan.label,
          plan.arguments,
          undefined,
          true,
          false,
          undefined,
          { action, resourceTarget },
        );
    }
  }

  /** Dashboard evidence about the project's terminal; never permission to run. */
  terminalNoticeFor(workspaceKey: string): WorkspaceTerminalNotice | undefined {
    return this.terminalNotices.get(workspaceKey);
  }

  dispose(): void {
    this.disposed = true;
    this.engineShutdownController?.abort();
    for (const read of this.endedActivityReads) read.abort();
    this.endedActivityReads.clear();
    this.engineShutdownStates.clear();
    for (const subscription of this.subscriptions) subscription.dispose();
    this.terminalWorkspaces.clear();
    this.workspaceTokens.clear();
    this.terminalActivities.clear();
    // Closing the editor is not proof that its npm child has exited. Keep the
    // exclusive file, but do not retain descriptors after disposal.
    for (const { lease } of this.packageUpdateLeases.values())
      void lease.handle.close().catch(() => {});
    this.packageUpdateLeases.clear();
    this.terminalExecutions.clear();
    this.shellExecutions.clear();
    this.settlingTerminals.clear();
    this.unverifiedTerminals.clear();
    this.fallbackTerminals.clear();
    this.fallbackDispatches.clear();
    this.fallbackOperations.clear();
    this.terminalNotices.clear();
    this.refusals.clear();
    this.pendingCancellations.clear();
    for (const observer of this.completionObservers.values())
      observer.dispose();
    this.completionObservers.clear();
    for (const record of this.activeMonitors.values())
      record.observer.dispose();
    this.activeMonitors.clear();
    this.refreshedActivityIds.clear();
    this.activityEmitter.dispose();
  }

  /** A freshness advisory supplies a checked exact version, never a moving tag. */
  async updatePackageVersion(
    workspaceKey: string,
    installedVersion: string,
    version: string,
    verifyIdentity: () => Promise<boolean>,
    group: import("../../updates/advisory/update_advisory.js").DependencyGroup,
    options?: {
      readonly automatic?: boolean;
      readonly coordinationDirectory?: string;
    },
  ): Promise<boolean> {
    if (
      !this.terminalHostSupported(options?.automatic !== true) ||
      !this.mayStartWork()
    )
      return false;
    const automatic = options?.automatic === true;
    if (automatic && !options?.coordinationDirectory) return false;
    if (
      !isEligibleCoreUpdate(installedVersion, version) ||
      !["dependencies", "devDependencies", "optionalDependencies"].includes(
        group,
      )
    )
      return false;
    const folder = vscode.workspace.workspaceFolders?.find(
      ({ uri }) => uri.toString() === workspaceKey,
    );
    const snapshot = this.projects.snapshotFor(workspaceKey);
    if (!folder || !snapshot || snapshot.version !== installedVersion)
      return false;
    const manager = snapshot.discovery?.profile.detected.find(
      (item) => item.id === "package.manager",
    )?.value;
    if (
      automatic &&
      (folder.uri.scheme !== "file" ||
        (manager !== undefined && manager !== "npm"))
    )
      return false;
    if (
      automatic &&
      [...this.terminalWorkspaces.entries()].some(
        ([terminal, owner]) =>
          owner === workspaceKey &&
          terminal.exitStatus === undefined &&
          (this.terminalActivities.has(terminal) ||
            this.shellExecutions.has(terminal) ||
            this.unverifiedTerminals.has(terminal) ||
            this.settlingTerminals.has(terminal)),
      )
    ) {
      this.output.info(
        "Automatic Rehearsal package update deferred: the project's terminal is not idle and verified.",
      );
      return false;
    }
    const dependencyFiles = new Set(
      [
        "package.json",
        "package-lock.json",
        "npm-shrinkwrap.json",
        "node_modules/.package-lock.json",
        "node_modules/@rehearsal-db/core/package.json",
      ].map((path) => resolve(folder.uri.fsPath, path)),
    );
    const contextCurrent = () =>
      !this.disposed &&
      this.terminalHostSupported(false) &&
      this.mayStartWork() &&
      vscode.workspace.isTrusted &&
      this.projects.snapshotFor(workspaceKey) === snapshot &&
      Boolean(
        vscode.workspace.workspaceFolders?.some(
          ({ uri }) =>
            uri.toString() === workspaceKey && uri.fsPath === folder.uri.fsPath,
        ),
      ) &&
      (!automatic ||
        !(vscode.workspace.textDocuments ?? []).some(
          (document) =>
            document.isDirty &&
            document.uri.scheme === "file" &&
            dependencyFiles.has(resolve(document.uri.fsPath)),
        ));
    // For automatic calls this callback proves the separate, currently persisted
    // package-update opt-in as well as registry provenance and exact installation.
    const allowed = async () => {
      try {
        if (!contextCurrent() || !(await verifyIdentity()) || !contextCurrent())
          return false;
        const activity = await runRehearsalJson<unknown>({
          workspaceRoot: folder.uri.fsPath,
          command: ["activity"],
          expectedCommand: "activity",
        });
        if (
          !contextCurrent() ||
          parseActivityData(activity.result.data).state !== "idle"
        )
          return false;
        return (await verifyIdentity()) && contextCurrent();
      } catch {
        return false;
      }
    };
    if (!(await allowed())) {
      if (automatic)
        this.output.info(
          "Automatic Rehearsal package update deferred: permission, package identity, idle activity or saved dependency files could not be confirmed.",
        );
      else
        void vscode.window.showInformationMessage(
          "A safe, idle, unchanged package installation could not be confirmed. No update was run; review the current project before retrying.",
        );
      return false;
    }
    const args = [
      ...exactPackageUpdateArguments(version, group),
      ...(automatic
        ? [
            "--ignore-scripts",
            "--no-audit",
            "--no-fund",
            "--registry=https://registry.npmjs.org",
            "--@rehearsal-db:registry=https://registry.npmjs.org",
          ]
        : []),
    ];
    if (!automatic) {
      const choice = await vscode.window.showWarningMessage(
        `Update Rehearsal in ${folder.name} from ${installedVersion} to ${version}?`,
        {
          modal: true,
          detail: `This updates this project's manifest, lockfile and dependencies through its configured package manager/registry. Review the dependency diff afterward. No runtime or data cleanup is requested.\n\nCommand: ${previewCommand(args)}`,
        },
        "Update Exact Version",
      );
      if (choice !== "Update Exact Version") return false;
    }
    if (!(await allowed())) {
      if (automatic)
        this.output.info(
          "Automatic Rehearsal package update deferred: its permission or project state changed before installation.",
        );
      else
        void vscode.window.showInformationMessage(
          "The project, trust or operation changed during review. No update was run; check again before installing.",
        );
      return false;
    }
    const coordinated =
      automatic || options?.coordinationDirectory !== undefined;
    const lease = coordinated
      ? await acquirePackageUpdateLease(
          options!.coordinationDirectory!,
          folder.uri.fsPath,
        )
      : undefined;
    if (coordinated && !lease) {
      this.output.info(
        "Rehearsal package update deferred: exclusive project coordination is unavailable or another update owns it.",
      );
      return false;
    }
    let dispatched = false;
    const authorizeDispatch = async () => {
      if (!(await allowed())) return false;
      if (lease && !(await ownsPackageUpdateLease(lease))) return false;
      return (!lease || (await verifyIdentity())) && contextCurrent();
    };
    try {
      return await this.runInTerminal(
        folder,
        workspaceKey,
        "Update Rehearsal",
        args,
        authorizeDispatch,
        !automatic,
        automatic,
        lease
          ? (terminal, id) => {
              this.packageUpdateLeases.set(terminal, { id, lease });
              dispatched = true;
            }
          : undefined,
      );
    } finally {
      if (lease && !dispatched) await releasePackageUpdateLease(lease);
    }
  }

  activityFor(workspaceKey: string): readonly WorkspaceActivityRecord[] {
    return reconcileActivityHistory(
      this.workspaceState.get(activityStorageKey(workspaceKey)),
      new Set(
        [...this.terminalWorkspaces.entries()]
          .filter(([, key]) => key === workspaceKey)
          .flatMap(([terminal]) => {
            const id = this.terminalActivities.get(terminal);
            return id ? [id] : [];
          }),
      ),
    );
  }

  /** Retained display evidence is not permission after its workspace or source changes. */
  private resourceReviewGuard(
    workspaceKey: string,
    folder: vscode.WorkspaceFolder,
    snapshot: ProjectSnapshot,
    eligible: (current: ProjectSnapshot) => boolean,
  ): () => void {
    const configPath = snapshot.configPath;
    const sourceSha256 = snapshot.configurationMetadata?.sourceSha256;
    const version = snapshot.version;
    const resources = snapshot.resources;
    return () => {
      const current = this.projects.snapshotFor(workspaceKey);
      if (
        this.disposed ||
        !this.mayStartWork() ||
        !vscode.workspace.isTrusted ||
        !current ||
        current !== snapshot ||
        current.configPath !== configPath ||
        current.configurationMetadata?.sourceSha256 !== sourceSha256 ||
        current.version !== version ||
        current.resources !== resources ||
        (current.activity !== undefined && current.activity.state !== "idle") ||
        !vscode.workspace.workspaceFolders?.some(
          (entry) =>
            entry.uri.toString() === workspaceKey &&
            entry.uri.scheme === folder.uri.scheme &&
            entry.uri.fsPath === folder.uri.fsPath,
        ) ||
        !eligible(current)
      )
        throw new Error(
          "The reviewed resource context changed. Refresh and start a new review.",
        );
    };
  }

  async cleanupImages(workspaceKey: string, rawIds: unknown): Promise<void> {
    if (
      !this.mayStartWork() ||
      !vscode.workspace.isTrusted ||
      !Array.isArray(rawIds) ||
      !rawIds.length ||
      rawIds.length > 100 ||
      new Set(rawIds).size !== rawIds.length ||
      rawIds.some(
        (id) => typeof id !== "string" || !/^sha256:[a-f0-9]{64}$/u.test(id),
      )
    )
      return;
    const snapshot = this.projects.snapshotFor(workspaceKey);
    const folder = (vscode.workspace.workspaceFolders ?? []).find(
      (folder) => folder.uri.toString() === workspaceKey,
    );
    if (
      !snapshot ||
      !folder ||
      isSqliteProject(snapshot) ||
      !snapshot.resources?.catalog ||
      rawIds.some(
        (id) =>
          !snapshot.resources!.catalog!.images.some(
            (image) => image.id === id && image.state === "candidate",
          ),
      )
    )
      return;
    if (!this.reviews) {
      void vscode.window.showInformationMessage(
        "The Rehearsal resource review is unavailable. Reopen the project dashboard and start a fresh review; no removal was requested.",
      );
      return;
    }
    const ids = [...rawIds] as string[];
    const configPath = snapshot.configPath;
    const command = [
      "cleanup",
      "--images-only",
      ...ids.map((id) => `--image-id=${id}`),
    ];
    const canApply = this.resourceReviewGuard(
      workspaceKey,
      folder,
      snapshot,
      (current) =>
        ids.every(
          (id) =>
            current.resources?.catalog?.images.some(
              (image) => image.id === id && image.state === "candidate",
            ) === true,
        ),
    );
    try {
      canApply();
      const result = await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: "Revalidating selected images",
          cancellable: true,
        },
        async (_progress, token) => {
          const abort = new AbortController();
          const subscription = token.onCancellationRequested(() =>
            abort.abort(),
          );
          try {
            return await runRehearsalJson<unknown>({
              workspaceRoot: folder.uri.fsPath,
              command,
              expectedCommand: "cleanup",
              ...(snapshot.configPath
                ? { configPath: snapshot.configPath }
                : {}),
              signal: abort.signal,
              timeoutMs: 90_000,
            });
          } finally {
            subscription.dispose();
          }
        },
      );
      canApply();
      const review = parseImageCleanupReview(result.result.data, ids);
      await this.reviews.review({
        workspaceKey,
        workspaceName: snapshot.workspaceName,
        title: "Review selected image cleanup",
        description:
          "Read the exact image identities, references and estimated recovery before continuing to the final removal confirmation. This review changes no resources.",
        detail: `Core rechecked the exact images below against every running and stopped container.\n\n${review.images.map((image) => `${image.tags.join(", ")}\n${image.id}\n${image.bytes.toLocaleString()} bytes`).join("\n\n")}\n\nEstimated upper bound: ${(review.bytes / 1024 ** 3).toFixed(2)} GiB. Shared layers may reduce recovery.\nContainers: 0\nData volumes: 0\nBaselines: 0\n\nRehearsal revalidates again immediately before removal. No force removal or global pruning is used.`,
        format: "text",
        applyLabel: "Continue to removal confirmation",
        successMessage:
          "Review complete. Check the Rehearsal terminal and refreshed resource evidence for command status. This review alone does not prove the command started or any image was removed.",
        canApply,
        onApply: async () => {
          canApply();
          const selected = await vscode.window.showWarningMessage(
            `Remove ${countLabel(review.images.length, "selected unused image")}?`,
            {
              modal: true,
              detail: `Remove only the ${countLabel(review.images.length, "exact image")} listed in the Rehearsal review.\nEstimated upper bound: ${(review.bytes / 1024 ** 3).toFixed(2)} GiB; shared layers may reduce recovery.\nContainers: 0 · Data volumes: 0 · Baselines: 0\nCore revalidates before removal. No force removal or global pruning.`,
            },
            "Remove Selected Images",
          );
          canApply();
          if (selected !== "Remove Selected Images") return false;
          await this.runInTerminal(
            folder,
            workspaceKey,
            "Remove selected unused images",
            [
              "npx",
              "--no-install",
              "rehearsal",
              ...command,
              "--write",
              `--confirm-cleanup=${review.digest}`,
              ...(configPath ? [`--config=${configPath}`] : []),
            ],
            async () => {
              try {
                canApply();
                return true;
              } catch {
                return false;
              }
            },
          );
        },
      });
    } catch {
      void vscode.window.showErrorMessage(
        "Selected image cleanup could not be completed. Check the project terminal and Activity for any command result before refreshing Local Resources and reviewing again.",
      );
    }
  }

  async clearActivity(workspaceKey: string): Promise<void> {
    await this.workspaceState.update(
      activityStorageKey(workspaceKey),
      undefined,
    );
    this.activityEmitter.fire(workspaceKey);
  }

  engineShutdownStateFor(
    workspaceKey: string,
  ): EngineShutdownUiState | undefined {
    return this.engineShutdownController
      ? "running"
      : this.engineShutdownStates.get(workspaceKey);
  }
  private publishEngineShutdownState(): void {
    for (const folder of vscode.workspace.workspaceFolders ?? [])
      this.activityEmitter.fire(folder.uri.toString());
  }

  /** Whole-VM review is independent of project configuration and uses only public CLI. */
  async reviewVmShutdown(workspaceKey: string): Promise<void> {
    if (
      !this.mayStartWork() ||
      this.disposed ||
      this.pendingEngineReviews.has(workspaceKey)
    )
      return;
    if (this.engineShutdownController) {
      void vscode.window.showInformationMessage(
        "Wait for the current VM shutdown outcome before starting another Rehearsal action.",
      );
      return;
    }
    const folder = vscode.workspace.workspaceFolders?.find(
      (entry) => entry.uri.toString() === workspaceKey,
    );
    const snapshot = this.projects.snapshotFor(workspaceKey);
    if (!folder || !snapshot) return;
    if (!vscode.workspace.isTrusted || !engineShutdownAvailable(snapshot)) {
      void vscode.window.showInformationMessage(
        engineLifecyclePresentation(snapshot).detail,
      );
      return;
    }
    if (!this.reviews) {
      void vscode.window.showInformationMessage(
        "Open the Rehearsal dashboard to review VM shutdown. No shutdown was requested.",
      );
      return;
    }
    const blockedWork = () =>
      [...this.terminalWorkspaces.keys()].some(
        (terminal) =>
          terminal.exitStatus === undefined &&
          (this.terminalActivities.has(terminal) ||
            this.shellExecutions.has(terminal) ||
            this.unverifiedTerminals.has(terminal) ||
            this.settlingTerminals.has(terminal)),
      ) ||
      vscode.workspace.workspaceFolders?.some((entry) => {
        const activity = this.projects.snapshotFor(
          entry.uri.toString(),
        )?.activity;
        return activity !== undefined && activity.state !== "idle";
      }) === true;
    const guard = this.resourceReviewGuard(
      workspaceKey,
      folder,
      snapshot,
      (current) => engineShutdownAvailable(current) && !blockedWork(),
    );
    this.pendingEngineReviews.add(workspaceKey);
    try {
      guard();
      const packageBinding = await captureEnginePackageBinding(
        folder.uri.fsPath,
      );
      guard();
      const execution = await runRehearsalJson<unknown>({
        workspaceRoot: folder.uri.fsPath,
        command: ["engine", "stop"],
        expectedCommand: "engine stop",
      });
      guard();
      if (execution.result.rehearsalVersion !== snapshot.version)
        throw new EngineShutdownReviewError(
          "The Rehearsal package changed. Refresh and review VM shutdown again.",
        );
      const preview = parseEngineShutdownPreview(execution.result.data);
      if (
        preview.state !== "review-required" ||
        !preview.engine ||
        !preview.impact ||
        !preview.consentDigest
      ) {
        void vscode.window.showInformationMessage(
          ENGINE_LIFECYCLE_REASON_LABELS[preview.reason],
        );
        await this.refresh(workspaceKey, false);
        return;
      }
      const impact = preview.impact,
        engine = preview.engine,
        digest = preview.consentDigest;
      await this.reviews.review({
        workspaceKey,
        workspaceName: snapshot.workspaceName,
        title: "Review VM shutdown",
        viewColumn: vscode.ViewColumn.Beside,
        description:
          "Shut down the shared Colima VM. Every workload listed below is affected, including other projects.",
        detail: `VM: Colima default\nReviewed engine context: ${engine.context}\nRunning containers: ${impact.runningCount}\n\n${impact.containers.map((container) => `${container.name} · ${container.state}\n${container.id}`).join("\n\n") || "No containers observed."}\n\nThis gracefully shuts down the whole VM. Other projects may lose their running services. Database volumes, images, baselines and recovery files are not selected for deletion. Rehearsal revalidates the exact engine, VM and workload snapshot before dispatch.`,
        format: "text",
        applyLabel: "Continue to VM shutdown confirmation",
        successMessage:
          "VM shutdown confirmed: the Colima profile stopped and the exact VM process exited.",
        canApply: guard,
        failureMessage: (error) =>
          error instanceof EngineShutdownReviewError
            ? error.message
            : undefined,
        onApply: async () => {
          guard();
          const approved = await vscode.window.showWarningMessage(
            "Shut down this shared VM?",
            {
              modal: true,
              detail: `Stop the Colima default VM and interrupt its ${impact.runningCount} running container${impact.runningCount === 1 ? "" : "s"}, including other projects. Persistent database volumes, baselines and recovery files are not selected for deletion.`,
            },
            "Shut Down VM",
          );
          guard();
          if (approved !== "Shut Down VM") return false;
          if (
            (await captureEnginePackageBinding(folder.uri.fsPath)) !==
            packageBinding
          )
            throw new EngineShutdownReviewError(
              "The reviewed Rehearsal package changed. Refresh and review again.",
            );
          guard();
          const activity = await runRehearsalJson<unknown>({
            workspaceRoot: folder.uri.fsPath,
            command: ["activity"],
            expectedCommand: "activity",
          });
          guard();
          if (
            activity.result.rehearsalVersion !== snapshot.version ||
            parseActivityData(activity.result.data).state !== "idle"
          )
            throw new EngineShutdownReviewError(
              "A Rehearsal operation changed during review. Finish it and review VM shutdown again.",
            );
          const controller = new AbortController();
          this.engineShutdownController = controller;
          this.engineShutdownWorkspace = workspaceKey;
          this.engineShutdownStates.set(workspaceKey, "running");
          this.publishEngineShutdownState();
          let dispatched = false;
          try {
            const result = await vscode.window.withProgress(
              {
                location: vscode.ProgressLocation.Notification,
                title: "Shutting down the shared VM",
                cancellable: true,
              },
              async (_progress, token) => {
                const subscription = token.onCancellationRequested(() =>
                  controller.abort(),
                );
                if (token.isCancellationRequested) controller.abort();
                try {
                  return await runEngineShutdown({
                    workspaceRoot: folder.uri.fsPath,
                    confirmationDigest: digest,
                    packageBinding,
                    signal: controller.signal,
                    onDispatched: () => {
                      guard();
                      dispatched = true;
                    },
                  });
                } finally {
                  subscription.dispose();
                }
              },
            );
            const confirmed =
              (result.status === "stopped" ||
                result.status === "already-stopped") &&
              result.confirmed.profileStopped &&
              result.confirmed.vmProcessAbsent;
            if (
              confirmed &&
              JSON.stringify(result.engine) !== JSON.stringify(engine)
            ) {
              this.engineShutdownStates.set(workspaceKey, "uncertain");
              throw new EngineShutdownReviewError(
                "The shutdown result did not match the reviewed VM. Refresh and inspect the engine state; shutdown is not confirmed.",
              );
            }
            if (confirmed) {
              this.engineShutdownStates.set(workspaceKey, "confirmed");
              void vscode.window.showInformationMessage(
                ENGINE_SHUTDOWN_UI_LABELS.confirmed,
              );
              return;
            }
            const state =
              result.status === "already-stopped"
                ? "already-stopped"
                : result.status === "unknown" ||
                    result.reason === "cancelled-after-dispatch"
                  ? "uncertain"
                  : "refused";
            this.engineShutdownStates.set(workspaceKey, state);
            throw new EngineShutdownReviewError(
              state === "already-stopped"
                ? ENGINE_SHUTDOWN_UI_LABELS[state]
                : ENGINE_LIFECYCLE_REASON_LABELS[result.reason],
            );
          } catch (error) {
            if (!(error instanceof EngineShutdownReviewError)) {
              this.engineShutdownStates.set(
                workspaceKey,
                dispatched ? "uncertain" : "refused",
              );
              throw new EngineShutdownReviewError(
                dispatched
                  ? ENGINE_SHUTDOWN_UI_LABELS.uncertain
                  : "VM shutdown was not verified or dispatched. Refresh and review again.",
              );
            }
            throw error;
          } finally {
            try {
              if (!this.disposed) await this.refresh(workspaceKey, false);
            } finally {
              this.engineShutdownController = undefined;
              this.engineShutdownWorkspace = undefined;
              if (this.disposed) this.engineShutdownStates.delete(workspaceKey);
              else this.publishEngineShutdownState();
            }
          }
        },
      });
    } catch (error) {
      void vscode.window.showWarningMessage(
        error instanceof EngineShutdownReviewError
          ? error.message
          : "VM shutdown could not be reviewed safely. Refresh and review the current engine; no successful shutdown is inferred.",
      );
    } finally {
      this.pendingEngineReviews.delete(workspaceKey);
    }
  }

  async reviewStaleStop(workspaceKey: string): Promise<void> {
    if (!this.mayStartWork() || !vscode.workspace.isTrusted) return;
    const snapshot = this.projects.snapshotFor(workspaceKey);
    const folder = vscode.workspace.workspaceFolders?.find(
      (folder) => folder.uri.toString() === workspaceKey,
    );
    if (
      !snapshot?.configurationMetadata ||
      isSqliteProject(snapshot) ||
      !snapshot.resources ||
      !folder
    )
      return;
    if (!this.reviews) {
      void vscode.window.showInformationMessage(
        "The Rehearsal resource review is unavailable. Reopen the project dashboard and start a fresh review; no stopping was requested.",
      );
      return;
    }
    const configPath = snapshot.configPath;
    const knownTargets = snapshot.resources.environments.map(
      ({ target, projectId }) => ({ target, projectId }),
    );
    const canApply = this.resourceReviewGuard(
      workspaceKey,
      folder,
      snapshot,
      (current) =>
        knownTargets.every(
          (target) =>
            current.resources?.environments.some(
              (entry) =>
                entry.target === target.target &&
                entry.projectId === target.projectId,
            ) === true,
        ),
    );
    try {
      canApply();
      const preview = await runRehearsalJson<unknown>({
        workspaceRoot: folder.uri.fsPath,
        command: ["stop-stale"],
        expectedCommand: "stop-stale",
        ...(snapshot.configPath ? { configPath: snapshot.configPath } : {}),
      });
      canApply();
      const review = parseStaleStopReview(
        preview.result.data,
        snapshot.resources.environments,
      );
      if (!review.targets.length) {
        void vscode.window.showInformationMessage(
          "No configured environment matches the long-running review cutoff. Configure resources.staleAfterSeconds or keep your active sessions running.",
        );
        return;
      }
      await this.reviews.review({
        workspaceKey,
        workspaceName: snapshot.workspaceName,
        title: "Review long-running environments",
        description:
          "Inspect the exact project-owned targets before continuing to the final stop confirmation. This review changes no runtime or data.",
        detail: `${review.targets.map((target) => `${target.displayName} (${target.target})\n${target.projectId}\n${countLabel(target.containerCount, "owned container")} · last start/stop ${target.lastActivityAt}`).join("\n\n")}\n\nContainer age does not prove inactivity. Check your active application sessions. Database and Storage contents, all volumes, images, immutable baselines, other projects, and the shared engine remain intact.\n\nCore revalidates the exact context, configuration, container identities and timestamps immediately before each stop.`,
        format: "text",
        applyLabel: "Continue to stop confirmation",
        successMessage:
          "Review complete. Check the Rehearsal terminal and refreshed environment evidence for command status. This review alone does not prove the command started or any environment stopped.",
        canApply,
        onApply: async () => {
          canApply();
          const approved = await vscode.window.showWarningMessage(
            "Stop these exact long-running Rehearsal environments?",
            {
              modal: true,
              detail: `Stop only the ${countLabel(review.targets.length, "exact environment")} listed in the Rehearsal review. Container age does not prove inactivity. Database and Storage contents, volumes, images and baselines remain intact. Other projects and the shared engine are not stopped. Core revalidates before each stop.`,
            },
            "Stop Reviewed Environments",
          );
          canApply();
          if (approved !== "Stop Reviewed Environments") return false;
          await this.runInTerminal(
            folder,
            workspaceKey,
            "Stop reviewed long-running environments",
            [
              "npx",
              "--no-install",
              "rehearsal",
              "stop-stale",
              `--confirm-stop=${review.digest}`,
              ...(configPath ? [`--config=${configPath}`] : []),
            ],
            async () => {
              try {
                canApply();
                return true;
              } catch {
                return false;
              }
            },
          );
        },
      });
    } catch {
      void vscode.window.showErrorMessage(
        "Long-running environment review could not be completed. Check the project terminal and Activity for any command result before refreshing and reviewing the resource policy or diagnostics.",
      );
    }
  }

  private async refresh(
    workspaceKey: string,
    showProgress: boolean,
  ): Promise<void> {
    const refresh = async (token?: vscode.CancellationToken) => {
      await this.projects.refreshWorkspace(workspaceKey, token);
    };
    if (!showProgress) {
      await refresh();
      return;
    }
    await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: "Refreshing Rehearsal project",
        cancellable: true,
      },
      async (_progress, token) => refresh(token),
    );
  }

  private async runInTerminal(
    folder: vscode.WorkspaceFolder,
    workspaceKey: string,
    label: string,
    arguments_: readonly string[],
    authorize?: () => Promise<boolean>,
    revealTerminal = true,
    requireShellIntegration = false,
    onDispatched?: (terminal: vscode.Terminal, id: string) => void,
    request?: DispatchRequest,
  ): Promise<boolean> {
    if (!this.terminalHostSupported(revealTerminal)) return false;
    const canLaunch = () =>
      !this.disposed &&
      !this.engineShutdownController &&
      this.terminalHostSupported(false) &&
      this.mayStartWork() &&
      vscode.workspace.isTrusted &&
      Boolean(
        vscode.workspace.workspaceFolders?.some(
          ({ uri }) => uri.toString() === workspaceKey,
        ),
      );
    if (!canLaunch() || (authorize && !(await authorize())) || !canLaunch())
      return false;
    const blocker = await this.dispatchBlocker(folder, workspaceKey);
    if (!canLaunch()) return false;
    if (blocker) {
      await this.reportNotStarted(
        workspaceKey,
        label,
        blocker.reason,
        blocker.terminal,
        revealTerminal,
        request,
      );
      return false;
    }
    const correctDirectory = (terminal: vscode.Terminal) =>
      terminal.shellIntegration?.cwd?.scheme === "file" &&
      terminal.shellIntegration.cwd.toString() === folder.uri.toString();
    const reusable = this.ownedTerminals(workspaceKey).find(correctDirectory);
    const terminal =
      reusable ??
      vscode.window.createTerminal({
        name: `Rehearsal · ${folder.name}`,
        cwd: folder.uri,
        iconPath: new vscode.ThemeIcon("database"),
        isTransient: true,
      });
    this.terminalWorkspaces.set(terminal, workspaceKey);
    const activity: WorkspaceActivityRecord = {
      id: randomUUID(),
      label,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      outcome: "running",
      exitCode: null,
    };
    this.terminalActivities.set(terminal, activity.id);
    await this.writeActivity(workspaceKey, activity);
    const canDispatch = () =>
      canLaunch() &&
      terminal.exitStatus === undefined &&
      this.terminalWorkspaces.get(terminal) === workspaceKey &&
      this.terminalActivities.get(terminal) === activity.id &&
      !this.shellExecutions.has(terminal) &&
      ((!terminal.shellIntegration?.cwd && !reusable) ||
        correctDirectory(terminal));
    if (!canDispatch()) {
      await this.abandonDispatch(terminal, workspaceKey, activity.id, false);
      if (canLaunch())
        await this.reportNotStarted(
          workspaceKey,
          label,
          "terminal changed",
          undefined,
          revealTerminal,
        );
      return false;
    }
    if (revealTerminal) terminal.show(false);
    this.output.info(`Started ${label} for ${folder.name}.`);

    const integration =
      terminal.shellIntegration ??
      (await new Promise<vscode.TerminalShellIntegration | null>(
        (resolvePromise) => {
          let settled = false;
          const subscription =
            vscode.window.onDidChangeTerminalShellIntegration(
              ({ terminal: changedTerminal, shellIntegration }) => {
                if (changedTerminal !== terminal || settled) return;
                settled = true;
                subscription.dispose();
                clearTimeout(timeout);
                resolvePromise(shellIntegration);
              },
            );
          const timeout = setTimeout(() => {
            if (settled) return;
            settled = true;
            subscription.dispose();
            resolvePromise(null);
          }, 5_000);
        },
      ));
    if ((authorize && !(await authorize())) || !canDispatch()) {
      // A terminal this call opened that received no command is closed, unless
      // its context changed underneath it (closed, untrusted, in use, removed).
      const intact = canDispatch();
      await this.abandonDispatch(
        terminal,
        workspaceKey,
        activity.id,
        !reusable && intact,
      );
      if (!intact && canLaunch())
        await this.reportNotStarted(
          workspaceKey,
          label,
          "terminal changed",
          undefined,
          revealTerminal,
        );
      return false;
    }
    // Integration can arrive after the deadline while final authorization awaits.
    // Prefer its current API rather than needlessly entering untracked fallback.
    const currentIntegration = terminal.shellIntegration ?? integration;
    if (requireShellIntegration && !currentIntegration) {
      this.output.info(
        "Automatic Rehearsal package update deferred: verified shell integration is unavailable. No package command was sent.",
      );
      await this.abandonDispatch(
        terminal,
        workspaceKey,
        activity.id,
        !reusable,
      );
      return false;
    }
    if (currentIntegration) {
      this.output.info(`Dispatching ${label} with verified shell integration.`);
      this.updateTerminalNotice(workspaceKey, { compatibility: undefined });
      this.terminalExecutions.set(
        terminal,
        currentIntegration.executeCommand(arguments_[0]!, [
          ...arguments_.slice(1),
        ]),
      );
    } else {
      const creation = terminal.creationOptions;
      const shell = terminalShellFamily(
        (creation && "shellPath" in creation
          ? creation.shellPath
          : undefined) ?? vscode.env?.shell,
      );
      if (!shell) {
        this.output.warn(
          "Rehearsal command was not sent: this terminal shell has no verified compatibility quoting.",
        );
        await this.abandonDispatch(
          terminal,
          workspaceKey,
          activity.id,
          !reusable,
        );
        await this.reportNotStarted(
          workspaceKey,
          label,
          "shell quoting unavailable",
          undefined,
          revealTerminal,
        );
        return false;
      }
      this.output.warn(
        `Shell integration was unavailable after five seconds; ${label} is using compatibility mode. Rehearsal watches Core's activity record to see when it finishes.`,
      );
      this.fallbackTerminals.add(terminal);
      this.fallbackDispatches.set(terminal, Date.parse(activity.startedAt));
      this.updateTerminalNotice(workspaceKey, {
        compatibility: { cause: this.shellIntegrationCause(folder) },
      });
      terminal.sendText(shellCommand(arguments_, shell), true);
    }
    this.clearRefusal(workspaceKey);
    onDispatched?.(terminal, activity.id);
    this.monitorTerminalActivity(folder, workspaceKey, terminal, activity.id);
    return true;
  }

  private ownedTerminals(workspaceKey: string): vscode.Terminal[] {
    return [...this.terminalWorkspaces.entries()]
      .filter(
        ([terminal, owner]) =>
          owner === workspaceKey && terminal.exitStatus === undefined,
      )
      .map(([terminal]) => terminal);
  }

  /** The owned terminal that keeps another action from starting, and why. */
  private async dispatchBlocker(
    folder: vscode.WorkspaceFolder,
    workspaceKey: string,
    visible = false,
  ): Promise<
    | {
        readonly terminal: vscode.Terminal;
        readonly reason: DispatchRefusalReason;
      }
    | undefined
  > {
    const activity = await this.reconcileFallbackTerminals(
      folder,
      workspaceKey,
      visible,
    );
    const terminal = this.ownedTerminals(workspaceKey).find(
      (owned) =>
        this.terminalActivities.has(owned) ||
        this.shellExecutions.has(owned) ||
        this.unverifiedTerminals.has(owned) ||
        this.settlingTerminals.has(owned),
    );
    if (!terminal) return undefined;
    const reason: DispatchRefusalReason = this.fallbackTerminals.has(terminal)
      ? this.fallbackOperations.has(terminal) && activity?.state === "busy"
        ? "compatibility command running"
        : this.activeMonitors.get(workspaceKey)?.terminal === terminal
          ? "owned command running"
          : "compatibility completion unavailable"
      : this.unverifiedTerminals.has(terminal)
        ? "command completion unverified"
        : this.settlingTerminals.has(terminal)
          ? "completion refresh pending"
          : this.terminalActivities.has(terminal)
            ? "owned command running"
            : "shell command running";
    return { terminal, reason };
  }

  /** Reports a known blocker in place of a confirmation; true when it refused. */
  private async refuseBlockedDispatch(
    folder: vscode.WorkspaceFolder,
    workspaceKey: string,
    label: string,
    request: DispatchRequest,
  ): Promise<boolean> {
    // A click answers at once, even when Core must first say whether the last
    // command finished.
    const blocker = await this.dispatchBlocker(folder, workspaceKey, true);
    if (!blocker) return false;
    await this.reportNotStarted(
      workspaceKey,
      label,
      blocker.reason,
      blocker.terminal,
      true,
      request,
    );
    return true;
  }

  /**
   * A refused action says it was not started, and why, in a dialog and on the
   * dashboard until another action starts. Automatic work only logs.
   */
  private async reportNotStarted(
    workspaceKey: string,
    label: string,
    reason: DispatchRefusalReason,
    terminal: vscode.Terminal | undefined,
    revealTerminal: boolean,
    request?: DispatchRequest,
  ): Promise<void> {
    if (reason !== "shell quoting unavailable")
      this.output.warn(`Rehearsal terminal dispatch blocked: ${reason}.`);
    if (!revealTerminal) return;
    terminal?.show(false);
    const closeAndRetry = Boolean(
      request && terminal && CLOSABLE_REFUSALS.has(reason),
    );
    const guidance = DISPATCH_REFUSAL_GUIDANCE[reason];
    this.refusals.set(workspaceKey, {
      label,
      ...(terminal ? { terminal } : {}),
      ...(closeAndRetry && request ? { request } : {}),
    });
    this.updateTerminalNotice(workspaceKey, {
      refusal: { label, guidance, closeAndRetry },
    });
    const selected = await vscode.window.showWarningMessage(
      `${label} was not started.`,
      {
        modal: true,
        detail: closeAndRetry
          ? `${guidance}\n\n${CLOSE_TERMINAL_WARNING}`
          : guidance,
      },
      ...(closeAndRetry ? [CLOSE_AND_RETRY] : []),
    );
    if (selected === CLOSE_AND_RETRY)
      await this.closeTerminalAndRetry(workspaceKey, true);
  }

  /**
   * Closes the owned terminal a refusal named, only while it still blocks for a
   * reason closing resolves, then offers the refused action again.
   */
  private async closeTerminalAndRetry(
    workspaceKey: string,
    confirmed = false,
  ): Promise<void> {
    const refusal = this.refusals.get(workspaceKey);
    const request = refusal?.request;
    const terminal = refusal?.terminal;
    const folder = vscode.workspace.workspaceFolders?.find(
      ({ uri }) => uri.toString() === workspaceKey,
    );
    if (
      !refusal ||
      !request ||
      !terminal ||
      !folder ||
      this.disposed ||
      !vscode.workspace.isTrusted ||
      !this.mayStartWork()
    )
      return;
    let blocker = await this.dispatchBlocker(folder, workspaceKey);
    if (blocker?.terminal === terminal && !confirmed) {
      const selected = await vscode.window.showWarningMessage(
        `Close the Rehearsal terminal and retry ${refusal.label}?`,
        { modal: true, detail: CLOSE_TERMINAL_WARNING },
        CLOSE_AND_RETRY,
      );
      if (
        selected !== CLOSE_AND_RETRY ||
        this.refusals.get(workspaceKey) !== refusal
      )
        return;
      blocker = await this.dispatchBlocker(folder, workspaceKey);
    }
    if (
      blocker?.terminal === terminal &&
      CLOSABLE_REFUSALS.has(blocker.reason)
    ) {
      await this.closeOwnedTerminal(terminal, workspaceKey);
      blocker = await this.dispatchBlocker(folder, workspaceKey);
    }
    if (blocker) {
      await this.reportNotStarted(
        workspaceKey,
        refusal.label,
        blocker.reason,
        blocker.terminal,
        true,
        request,
      );
      return;
    }
    this.clearRefusal(workspaceKey);
    await this.runWorkspace(
      workspaceKey,
      request.action,
      request.resourceTarget,
    );
  }

  /** Closes an owned terminal at the user's request; its exit stays unverified. */
  private async closeOwnedTerminal(
    terminal: vscode.Terminal,
    workspaceKey: string,
  ): Promise<void> {
    if (this.terminalWorkspaces.get(terminal) !== workspaceKey) return;
    this.terminalWorkspaces.delete(terminal);
    this.shellExecutions.delete(terminal);
    this.unverifiedTerminals.delete(terminal);
    this.fallbackDispatches.delete(terminal);
    this.fallbackOperations.delete(terminal);
    terminal.dispose();
    await this.finishTerminalAction(terminal, workspaceKey, null);
  }

  /** Nothing was sent: the started record is withdrawn rather than left unverified. */
  private async abandonDispatch(
    terminal: vscode.Terminal,
    workspaceKey: string,
    id: string,
    dispose: boolean,
  ): Promise<void> {
    await this.writeActivityHistory(
      workspaceKey,
      this.activityFor(workspaceKey).filter((entry) => entry.id !== id),
    );
    if (this.terminalActivities.get(terminal) !== id) return;
    this.stopTerminalMonitor(terminal, workspaceKey);
    this.terminalActivities.delete(terminal);
    this.terminalExecutions.delete(terminal);
    this.fallbackTerminals.delete(terminal);
    this.fallbackDispatches.delete(terminal);
    this.fallbackOperations.delete(terminal);
    if (!dispose || this.terminalWorkspaces.get(terminal) !== workspaceKey)
      return;
    this.terminalWorkspaces.delete(terminal);
    this.shellExecutions.delete(terminal);
    this.unverifiedTerminals.delete(terminal);
    terminal.dispose();
  }

  /** One public activity read settles commands sent without shell integration. */
  private async reconcileFallbackTerminals(
    folder: vscode.WorkspaceFolder,
    workspaceKey: string,
    visible = false,
  ): Promise<ActivityData | null> {
    const pending = this.ownedTerminals(workspaceKey).filter(
      (terminal) =>
        this.fallbackOperations.has(terminal) &&
        this.terminalActivities.has(terminal) &&
        !this.settlingTerminals.has(terminal),
    );
    if (!pending.length || this.disposed || !vscode.workspace.isTrusted)
      return null;
    let activity: ActivityData;
    const read = async () =>
      parseActivityData(
        (
          await runRehearsalJson<unknown>({
            workspaceRoot: folder.uri.fsPath,
            command: ["activity"],
            expectedCommand: "activity",
            timeoutMs: 10_000,
          })
        ).result.data,
      );
    try {
      activity = visible
        ? await vscode.window.withProgress(
            {
              location: vscode.ProgressLocation.Notification,
              title: "Checking whether the last Rehearsal command finished…",
            },
            read,
          )
        : await read();
    } catch {
      return null;
    }
    if (activity.state !== "idle" || this.disposed) return activity;
    for (const terminal of pending)
      await this.completeFallbackAction(terminal, workspaceKey, activity);
    void this.refresh(workspaceKey, false).catch(() => undefined);
    return activity;
  }

  /**
   * Core's activity shows that the command a terminal without shell integration
   * ran has ended. The terminal keeps its output but stops being an action
   * terminal: its directory cannot be verified, so the next action opens another.
   */
  private async completeFallbackAction(
    terminal: vscode.Terminal,
    workspaceKey: string,
    activity: ActivityData | null,
  ): Promise<void> {
    const id = this.terminalActivities.get(terminal);
    const operation = this.fallbackOperations.get(terminal);
    if (
      !id ||
      !operation ||
      this.terminalWorkspaces.get(terminal) !== workspaceKey ||
      this.packageUpdateLeases.has(terminal)
    )
      return;
    this.stopTerminalMonitor(terminal, workspaceKey);
    this.terminalWorkspaces.delete(terminal);
    this.terminalActivities.delete(terminal);
    this.terminalExecutions.delete(terminal);
    this.fallbackTerminals.delete(terminal);
    this.fallbackDispatches.delete(terminal);
    this.fallbackOperations.delete(terminal);
    const outcome = recordedOperationOutcome(activity, operation);
    const record = this.activityFor(workspaceKey).find(
      (entry) => entry.id === id,
    );
    if (record)
      await this.writeActivity(workspaceKey, {
        ...record,
        finishedAt: outcome ? new Date().toISOString() : null,
        outcome: outcome ?? "unverified",
        exitCode: null,
      });
    this.output.info(
      `${record?.label ?? "The Rehearsal command"} ended without shell integration; Core's activity record ${outcome ? `reports it ${outcome}` : "names no outcome for it"}.`,
    );
    this.clearRefusalFor(terminal, workspaceKey);
  }

  private shellIntegrationCause(folder: vscode.WorkspaceFolder): string {
    try {
      return shellIntegrationCauseText(
        shellIntegrationCause(
          vscode.workspace.getConfiguration("terminal.integrated", folder.uri),
          this.hostPlatform(),
        ),
      );
    } catch {
      return shellIntegrationCauseText({ kind: "not_installed" });
    }
  }

  private updateTerminalNotice(
    workspaceKey: string,
    change: {
      readonly [Key in keyof WorkspaceTerminalNotice]?:
        WorkspaceTerminalNotice[Key] | undefined;
    },
  ): void {
    const current = this.terminalNotices.get(workspaceKey) ?? {};
    const compatibility =
      "compatibility" in change ? change.compatibility : current.compatibility;
    const refusal = "refusal" in change ? change.refusal : current.refusal;
    const notice: WorkspaceTerminalNotice = {
      ...(compatibility ? { compatibility } : {}),
      ...(refusal ? { refusal } : {}),
    };
    if (JSON.stringify(notice) === JSON.stringify(current)) return;
    if (compatibility || refusal)
      this.terminalNotices.set(workspaceKey, notice);
    else this.terminalNotices.delete(workspaceKey);
    if (!this.disposed) this.activityEmitter.fire(workspaceKey);
  }

  private clearRefusal(workspaceKey: string): void {
    this.refusals.delete(workspaceKey);
    this.updateTerminalNotice(workspaceKey, { refusal: undefined });
  }

  /** A refusal that named a terminal ends with that terminal's command. */
  private clearRefusalFor(
    terminal: vscode.Terminal,
    workspaceKey: string,
  ): void {
    if (this.refusals.get(workspaceKey)?.terminal === terminal)
      this.clearRefusal(workspaceKey);
  }

  private terminalHostSupported(showGuidance: boolean): boolean {
    try {
      assertInspectionPlatform(this.hostPlatform());
      return true;
    } catch {
      if (showGuidance)
        void vscode.window.showWarningMessage(
          "Rehearsal did not start a command on native Windows. Open this project in VS Code Remote - WSL using WSL 2 and its Linux home filesystem, then retry there. No terminal, package update or database operation was started.",
        );
      return false;
    }
  }

  private monitorTerminalActivity(
    folder: vscode.WorkspaceFolder,
    workspaceKey: string,
    terminal: vscode.Terminal,
    id: string,
    resume?: ObservedOperation,
  ): void {
    if (this.disposed) return;
    this.activeMonitors.get(workspaceKey)?.observer.dispose();
    const record = {
      terminal,
      id,
      observer: createActiveOperationMonitor(
        resume ? COMPATIBILITY_FOLLOW_UP : undefined,
      ),
    };
    this.activeMonitors.set(workspaceKey, record);
    const allowed = () =>
      !this.disposed &&
      vscode.workspace.isTrusted &&
      this.activeMonitors.get(workspaceKey) === record &&
      this.terminalActivities.get(terminal) === id &&
      Boolean(
        vscode.workspace.workspaceFolders?.some(
          ({ uri }) => uri.toString() === workspaceKey,
        ),
      );
    void record.observer
      .observe({
        allowed,
        readActivity: async (signal) =>
          (
            await runRehearsalJson<unknown>({
              workspaceRoot: folder.uri.fsPath,
              command: ["activity"],
              expectedCommand: "activity",
              signal,
              timeoutMs: 10_000,
            })
          ).result.data,
        publish: (activity) => {
          if (!allowed()) return;
          this.observeFallbackOperation(terminal, activity);
          this.projects.publishOperationActivity(workspaceKey, activity);
        },
        ...(resume ? { resume } : {}),
      })
      .then(async (result) => {
        if (!allowed()) return;
        const fallback =
          this.fallbackTerminals.has(terminal) &&
          this.fallbackOperations.has(terminal);
        if (result.state === "idle") {
          // Core reports the operation ended: Activity shows that at once,
          // not the last busy record, while the re-check below runs.
          if (result.activity)
            this.projects.publishOperationActivity(
              workspaceKey,
              result.activity,
            );
          if (fallback) {
            // Without shell integration, Core's activity is the completion signal.
            await this.completeFallbackAction(
              terminal,
              workspaceKey,
              result.activity,
            );
            await this.refresh(workspaceKey, false);
            return;
          }
          this.refreshedActivityIds.add(id);
          await this.refresh(workspaceKey, false);
        } else if (result.state === "timeout" && result.observedBusy) {
          // A long-lived `open` session is expected to outlive bounded monitoring.
          // Reconcile once through public inspection, without replaying old
          // project facts or interpreting the deadline as failure.
          await this.refresh(workspaceKey, false);
          if (!allowed()) return;
          const operation = this.fallbackOperations.get(terminal);
          if (fallback && operation && !resume) {
            // No terminal exit will report this command's end, so keep reading
            // Activity, more slowly, until Core shows it ended.
            this.output.info(
              "Live progress monitoring reached its five-minute limit. The command runs without shell integration, so Rehearsal keeps checking its activity every 15 seconds, for up to an hour, to see when it finishes.",
            );
            this.monitorTerminalActivity(
              folder,
              workspaceKey,
              terminal,
              id,
              operation,
            );
            return;
          }
          this.output.info(
            resume
              ? "Rehearsal stopped checking the command's activity after an hour. It checks again before the next action; an open sandbox is not a failed operation."
              : "Live progress monitoring reached its five-minute limit. Rehearsal checked the project again; an open sandbox is not a failed operation.",
          );
        } else if (
          result.state !== "aborted" &&
          !(
            ["stale", "invalid"].includes(result.state) &&
            this.projects.snapshotFor(workspaceKey)?.activity?.state ===
              result.state
          )
        ) {
          this.projects.publishOperationActivity(
            workspaceKey,
            undefined,
            result.state,
          );
          this.output.warn(
            "Live Rehearsal activity observation ended without a verified completion. Use Refresh Project Overview or check the owned terminal.",
          );
        }
      })
      .catch(() => {
        if (allowed())
          this.projects.publishOperationActivity(
            workspaceKey,
            undefined,
            "unavailable",
          );
      })
      .finally(() => {
        record.observer.dispose();
        if (this.activeMonitors.get(workspaceKey) === record)
          this.activeMonitors.delete(workspaceKey);
      });
  }

  /** Attributes a busy Core operation to a command sent without shell integration. */
  private observeFallbackOperation(
    terminal: vscode.Terminal,
    activity: ActivityData,
  ): void {
    const dispatchedAt = this.fallbackDispatches.get(terminal);
    const operation = activity.state === "busy" ? activity.operation : null;
    // An operation that started before the command was sent belongs to someone else.
    if (
      dispatchedAt === undefined ||
      !operation ||
      Date.parse(operation.startedAt) < dispatchedAt
    )
      return;
    const identity = `${operation.kind}\0${operation.startedAt}`;
    const current = this.fallbackOperations.get(terminal);
    if (current && current.identity !== identity) return;
    this.fallbackOperations.set(terminal, {
      identity,
      progressId:
        current?.progressId ?? operation.progress?.operationId ?? null,
    });
  }

  private stopTerminalMonitor(
    terminal: vscode.Terminal,
    workspaceKey: string,
  ): void {
    const record = this.activeMonitors.get(workspaceKey);
    if (record?.terminal !== terminal) return;
    record.observer.dispose();
    this.activeMonitors.delete(workspaceKey);
  }

  private async finishTerminalAction(
    terminal: vscode.Terminal,
    workspaceKey: string,
    exitCode: number | null,
  ): Promise<void> {
    if (this.settlingTerminals.has(terminal)) return;
    this.settlingTerminals.add(terminal);
    try {
      this.stopTerminalMonitor(terminal, workspaceKey);
      const id = this.terminalActivities.get(terminal);
      if (!id) return;
      const alreadyRefreshed = this.refreshedActivityIds.delete(id);
      await this.finishActivity(terminal, workspaceKey, exitCode);
      this.clearRefusalFor(terminal, workspaceKey);
      if (!alreadyRefreshed) {
        // Only a command that reported its exit finished; a closed terminal
        // leaves the outcome to the re-check.
        if (exitCode !== null) void this.publishEndedActivity(workspaceKey);
        await this.refresh(workspaceKey, false);
      }
    } finally {
      this.settlingTerminals.delete(terminal);
    }
  }

  /**
   * After a command's terminal reports it finished, reads Core's activity once
   * so Activity stops showing the operation as running while the re-check
   * runs. Only an idle record is published; anything else waits for the check.
   */
  private async publishEndedActivity(workspaceKey: string): Promise<void> {
    const folder = vscode.workspace.workspaceFolders?.find(
      ({ uri }) => uri.toString() === workspaceKey,
    );
    if (!folder || this.disposed || !vscode.workspace.isTrusted) return;
    const read = new AbortController();
    this.endedActivityReads.add(read);
    try {
      const raw = (
        await runRehearsalJson<unknown>({
          workspaceRoot: folder.uri.fsPath,
          command: ["activity"],
          expectedCommand: "activity",
          signal: read.signal,
          timeoutMs: 10_000,
        })
      ).result.data;
      if (
        this.disposed ||
        !vscode.workspace.isTrusted ||
        parseActivityData(raw).state !== "idle"
      )
        return;
      this.projects.publishOperationActivity(workspaceKey, raw);
    } catch {
      // The re-check reports the project's state either way.
    } finally {
      this.endedActivityReads.delete(read);
    }
  }

  private async writeActivityHistory(
    workspaceKey: string,
    history: readonly WorkspaceActivityRecord[],
  ): Promise<void> {
    await this.workspaceState.update(
      activityStorageKey(workspaceKey),
      history.slice(0, 20),
    );
    this.activityEmitter.fire(workspaceKey);
  }

  private async writeActivity(
    workspaceKey: string,
    record: WorkspaceActivityRecord,
  ): Promise<void> {
    const history = [
      record,
      ...this.activityFor(workspaceKey).filter(({ id }) => id !== record.id),
    ].slice(0, 20);
    await this.workspaceState.update(activityStorageKey(workspaceKey), history);
    this.activityEmitter.fire(workspaceKey);
  }

  private async finishActivity(
    terminal: vscode.Terminal,
    workspaceKey: string,
    exitCode: number | null,
  ): Promise<void> {
    const id = this.terminalActivities.get(terminal);
    if (!id) return;
    if (exitCode !== null) await this.releaseTerminalPackageLease(terminal, id);
    this.terminalActivities.delete(terminal);
    this.terminalExecutions.delete(terminal);
    this.fallbackTerminals.delete(terminal);
    this.fallbackDispatches.delete(terminal);
    this.fallbackOperations.delete(terminal);
    const record = this.activityFor(workspaceKey).find(
      (entry) => entry.id === id,
    );
    if (!record) return;
    await this.writeActivity(workspaceKey, {
      ...record,
      finishedAt: exitCode === null ? null : new Date().toISOString(),
      outcome:
        exitCode === null
          ? "unverified"
          : exitCode === 0
            ? "completed"
            : exitCode === 130
              ? "cancelled"
              : "failed",
      exitCode,
    });
  }

  private async releaseTerminalPackageLease(
    terminal: vscode.Terminal,
    id?: string,
  ): Promise<void> {
    const record = this.packageUpdateLeases.get(terminal);
    if (!record || (id !== undefined && record.id !== id)) return;
    this.packageUpdateLeases.delete(terminal);
    await releasePackageUpdateLease(record.lease);
  }

  private async cancelOwnedOperation(workspaceKey: string): Promise<void> {
    if (this.pendingCancellations.has(workspaceKey) || this.disposed) return;
    this.pendingCancellations.add(workspaceKey);
    try {
      await this.cancelWorkspaceTerminals(workspaceKey);
    } finally {
      this.pendingCancellations.delete(workspaceKey);
    }
  }

  private async cancelWorkspaceTerminals(workspaceKey: string): Promise<void> {
    const terminals = [...this.terminalWorkspaces.entries()]
      .filter(
        ([terminal, key]) =>
          key === workspaceKey &&
          this.terminalActivities.has(terminal) &&
          (this.terminalExecutions.has(terminal) ||
            this.fallbackTerminals.has(terminal)),
      )
      .map(([terminal]) => ({
        terminal,
        activityId: this.terminalActivities.get(terminal),
        execution: this.terminalExecutions.get(terminal),
      }));
    if (terminals.length === 0) {
      void vscode.window.showInformationMessage(
        "No editor-started Rehearsal operation is running for this project.",
      );
      return;
    }
    const selected = await vscode.window.showWarningMessage(
      "Cancel the Rehearsal operation started by this extension?",
      {
        modal: true,
        detail:
          "Only the owned VS Code terminal is closed. Rehearsal handles interruption cleanup and preserves unrelated runtimes.",
      },
      "Cancel Operation",
    );
    if (selected !== "Cancel Operation") return;
    const folder = vscode.workspace.workspaceFolders?.find(
      (folder) => folder.uri.toString() === workspaceKey,
    );
    if (this.disposed || !vscode.workspace.isTrusted || !folder) return;
    const stillOwned = terminals.filter(
      ({ terminal, activityId, execution }) =>
        this.terminalWorkspaces.get(terminal) === workspaceKey &&
        this.terminalActivities.get(terminal) === activityId &&
        this.terminalExecutions.get(terminal) === execution &&
        (execution !== undefined || this.fallbackTerminals.has(terminal)) &&
        (!this.shellExecutions.has(terminal) ||
          this.shellExecutions.get(terminal) === execution),
    );
    if (!stillOwned.length) return;
    for (const { terminal } of stillOwned) {
      this.stopTerminalMonitor(terminal, workspaceKey);
      terminal.dispose();
    }
    if (this.completionObservers.has(workspaceKey)) return;
    const observer = createOperationCompletionObserver({
      allowed: () =>
        !this.disposed &&
        vscode.workspace.isTrusted &&
        Boolean(
          vscode.workspace.workspaceFolders?.some(
            ({ uri }) => uri.toString() === workspaceKey,
          ),
        ),
    });
    this.completionObservers.set(workspaceKey, observer);
    try {
      const completion = await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: "Waiting for Rehearsal's owned cleanup",
          cancellable: true,
        },
        async (_progress, token) => {
          const abort = new AbortController();
          const listener = token.onCancellationRequested(() => abort.abort());
          try {
            return await observer.observe(
              async (signal) =>
                (
                  await runRehearsalJson<unknown>({
                    workspaceRoot: folder.uri.fsPath,
                    command: ["activity"],
                    expectedCommand: "activity",
                    signal,
                    timeoutMs: 30000,
                  })
                ).result.data,
              abort.signal,
            );
          } finally {
            listener.dispose();
          }
        },
      );
      await this.refresh(workspaceKey, false);
      if (completion.state !== "idle")
        void vscode.window.showWarningMessage(
          "Cleanup outcome is not yet verified. Rehearsal has refreshed its actual activity; review the owning terminal or diagnostics before another change. No unrelated process was stopped.",
        );
    } finally {
      observer.dispose();
      this.completionObservers.delete(workspaceKey);
    }
  }
}
