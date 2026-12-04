/** Optional exact-VSIX compiled acceptance. This is not native/rendered Code proof. */
import assert from "node:assert/strict";
import childProcess, { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { constants } from "node:fs";
import {
  lstat,
  open,
  readFile,
  realpath,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { createRequire, syncBuiltinESMExports } from "node:module";
import { dirname, isAbsolute, join } from "node:path";
import { pathToFileURL } from "node:url";
import type { ProjectSnapshot } from "../../src/workspace/inspection/project_snapshot.js";
import { assertArchiveContents } from "./verify-private-vsix.js";
import {
  checkCompiledController,
  compiledControllerFailure,
} from "./compiled-controller-check.js";

const sha = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
/** Info-ZIP treats member arguments as patterns even without a shell. */
export const literalUnzipMember = (entry: string): string => {
  assert.ok(entry.length > 0 && !/[\u0000\r\n]/u.test(entry));
  return entry.replace(/[\\[\]?*]/gu, "\\$&");
};
export const assertOfflineArchiveBudget = (
  entryCount: number,
  expandedBytes: number,
): void => {
  assert.ok(
    Number.isSafeInteger(entryCount) && entryCount > 0 && entryCount <= 512,
  );
  assert.ok(
    Number.isSafeInteger(expandedBytes) &&
      expandedBytes >= 0 &&
      expandedBytes <= 32 * 1024 * 1024,
  );
};
export const offlineEditorCommands = [
  "version",
  "inspect capabilities",
  "database capabilities",
  "engine status",
  "activity",
  "doctor",
  "discover",
  "configuration",
  "explain",
  "inspect baseline",
  "candidates",
  "inspect plan",
  "inspect insights",
] as const;
export const classifyOfflineEditorCommand = (
  args: readonly string[],
): "observation" | "offline" => {
  const command = args.includes("--version")
    ? "version"
    : args.filter((arg) => !arg.startsWith("--")).join(" ");
  assert.ok(
    (offlineEditorCommands as readonly string[]).includes(command),
    "Unexpected public command refused.",
  );
  return command === "doctor" ||
    command === "database capabilities" ||
    command === "engine status" ||
    command === "activity"
    ? "observation"
    : "offline";
};
/** Observation probes are denied/audited separately; offline commands get no exemptions. */
export const assertOfflineEditorAudits = (
  offline: string,
  observation: string,
) => {
  assert.equal(offline, "");
  assert.ok(Buffer.byteLength(observation, "utf8") <= 65536);
  const lines = observation.split("\n").filter(Boolean);
  assert.ok(lines.length <= 1024);
  let deniedChildAttempts = 0,
    deniedNetworkAttempts = 0,
    coordinationObservations = 0;
  for (const line of lines) {
    const row: unknown = JSON.parse(line);
    assert.ok(row && typeof row === "object" && !Array.isArray(row));
    assert.deepEqual(Object.keys(row), ["kind"]);
    const kind = (row as { kind: unknown }).kind;
    if (kind === "child") deniedChildAttempts++;
    else if (kind === "network") deniedNetworkAttempts++;
    else {
      assert.equal(kind, "coordination-idempotent-mkdir");
      coordinationObservations++;
    }
  }
  return {
    deniedObservationAttempts: deniedChildAttempts + deniedNetworkAttempts,
    deniedChildAttempts,
    deniedNetworkAttempts,
    coordinationObservations,
  };
};
export const parseOfflineEditorHandoff = (value: unknown) => {
  assert.ok(value && typeof value === "object" && !Array.isArray(value));
  const data = value as Record<string, unknown>;
  const paths = [
    "workspace",
    "cli",
    "coreRoot",
    "vsixPath",
    "runtimeRoot",
    "offlinePreload",
    "observationPreload",
    "offlineAudit",
    "observationAudit",
    "report",
  ];
  assert.deepEqual(
    Object.keys(data).sort(),
    [
      ...paths,
      "schemaVersion",
      "coreSha256",
      "vsixSha256",
      "editorVersion",
      "baselineGenerationId",
      "candidateSha256",
    ].sort(),
  );
  assert.equal(data.schemaVersion, 1);
  assert.ok(
    typeof data.editorVersion === "string" &&
      /^(?:0\.1\.(?:0|[1-9][0-9]*)|1\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*))$/u.test(
        data.editorVersion,
      ),
  );
  for (const key of paths)
    assert.ok(typeof data[key] === "string" && isAbsolute(data[key] as string));
  for (const key of ["coreSha256", "vsixSha256", "candidateSha256"])
    assert.match(String(data[key]), /^[a-f0-9]{64}$/u);
  assert.ok(
    typeof data.baselineGenerationId === "string" &&
      data.baselineGenerationId.length < 200,
  );
  return data as Record<string, string> & { schemaVersion: number };
};
export const offlineVersionFailure = (error: unknown) => {
  const data =
    error && typeof error === "object"
      ? (error as { name?: unknown; code?: unknown })
      : {};
  const names = [
    "Error",
    "TypeError",
    "ReferenceError",
    "AssertionError",
    "AdapterError",
    "ContractError",
    "RangeError",
    "SyntaxError",
  ];
  const codes = [
    "ERR_ASSERTION",
    "ERR_INVALID_ARG_TYPE",
    "ERR_INVALID_ARG_VALUE",
    "ENOENT",
    "EACCES",
    "EPERM",
    "platform_unsupported",
    "package_missing",
    "package_link_external",
    "package_invalid",
    "config_outside_workspace",
    "process_failed",
    "output_limit",
    "timeout",
    "cancelled",
    "invalid_cli_contract",
    "EINVAL",
    "ERR_UNKNOWN_SIGNAL",
    "ERR_OUT_OF_RANGE",
    "ERR_ACCESS_DENIED",
    "SIGNAL_REFUSED",
  ];
  return {
    name:
      typeof data.name === "string" && names.includes(data.name)
        ? data.name
        : null,
    code:
      typeof data.code === "string" && codes.includes(data.code)
        ? data.code
        : null,
  };
};
export const offlineSnapshotDiagnostic = (value: unknown) => {
  const data: Record<string, unknown> =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};
  const child = (key: string): Record<string, unknown> =>
    data[key] && typeof data[key] === "object"
      ? (data[key] as Record<string, unknown>)
      : {};
  const choice = (value: unknown, values: string[]) =>
    typeof value === "string" && values.includes(value) ? value : null;
  const errorCodes = [
    "platform_unsupported",
    "package_missing",
    "package_link_external",
    "package_invalid",
    "config_outside_workspace",
    "process_failed",
    "output_limit",
    "timeout",
    "cancelled",
    "invalid_cli_contract",
    "package_outdated",
    "package_version_invalid",
    "unexpected_extension_failure",
    "CONFIGURATION_INVALID",
    "UNSAFE_ENVIRONMENT",
    "BASELINE_INVALID",
    "BASELINE_CHECKSUM_MISMATCH",
    "MIGRATION_CANDIDATE_FAILURE",
    "MIGRATION_VERIFICATION_FAILURE",
    "APPLICATION_PROOF_FAILURE",
    "RUNTIME_DEPENDENCY_FAILURE",
    "INTERNAL_FAILURE",
    "OPERATION_CANCELLED",
  ];
  return {
    availability: choice(data.availability, [
      "loading",
      "ready",
      "not_ready",
      "operation_active",
      "operation_attention",
      "untrusted",
      "package_missing",
      "package_outdated",
      "error",
    ]),
    readiness: choice(child("readiness").state, ["READY", "NOT READY"]),
    offlineMarker: child("offlineInspection").state === "available",
    capabilityState: choice(child("commandCapabilities").state, [
      "observed",
      "not-advertised",
      "unsupported",
      "unavailable",
    ]),
    activityState: choice(child("activity").state, [
      "idle",
      "busy",
      "stale",
      "invalid",
    ]),
    errorCode: choice(child("error").code, errorCodes),
    baseline: data.baseline !== undefined,
    candidates: data.candidates !== undefined,
    migrationReview: data.migrationReview !== undefined,
    migrationInsights: data.migrationInsights !== undefined,
    runtime: data.runtime !== undefined,
    resources: data.resources !== undefined,
    applicationUrl: data.applicationUrl !== undefined,
    configurationMetadata: data.configurationMetadata !== undefined,
  };
};
const privateBytes = async (path: string, max = 16384, privateMode = true) => {
  const before = await lstat(path);
  assert.ok(
    before.isFile() &&
      !before.isSymbolicLink() &&
      before.nlink === 1 &&
      (!privateMode || (before.mode & 0o077) === 0) &&
      before.uid === process.getuid?.() &&
      before.size <= max,
  );
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const held = await file.stat();
    assert.equal(held.ino, before.ino);
    assert.equal(held.dev, before.dev);
    const bytes = Buffer.alloc(max + 1);
    const { bytesRead } = await file.read(bytes, 0, bytes.length, 0);
    assert.ok(bytesRead <= max && bytesRead === held.size);
    const after = await file.stat();
    assert.equal(after.size, held.size);
    assert.equal(after.mtimeMs, held.mtimeMs);
    return bytes.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
};
const sendOwnedMessage = (message: Record<string, unknown>) => {
  if (process.connected) process.send?.(message, () => {});
};
type TrackedOfflineChild = Pick<childProcess.ChildProcess, "pid" | "once">;
/** Captured handles only. No discovery or cleanup of unrelated processes. */
export const createOfflineChildOwner = (controls: {
  signalGroup: (pid: number, signal: NodeJS.Signals) => void;
  probeGroup: (pid: number) => "present" | "absent" | "unknown";
  waitMs?: number;
  now?: () => number;
  pause?: (milliseconds: number) => Promise<void>;
  notify?: (message: Record<string, unknown>) => void;
}) => {
  const records: {
    child: TrackedOfflineChild;
    closed: boolean;
    exited: boolean;
  }[] = [];
  const waitMs = controls.waitMs ?? 2000;
  const now = controls.now ?? (() => performance.now());
  const pause =
    controls.pause ??
    ((milliseconds: number) =>
      new Promise<void>((done) => setTimeout(done, milliseconds)));
  const confirmed = () =>
    records.every(
      ({ child, closed }) =>
        closed &&
        (child.pid === undefined ||
          controls.probeGroup(child.pid) === "absent"),
    );
  const observation = () => {
    let exited = 0,
      closed = 0,
      groupAbsent = 0,
      groupUnknown = 0,
      groupPresent = 0,
      missingPid = 0;
    for (const record of records) {
      if (record.exited) exited++;
      if (record.closed) closed++;
      if (record.child.pid === undefined) missingPid++;
      else {
        try {
          const state = controls.probeGroup(record.child.pid);
          if (state === "absent") groupAbsent++;
          else if (state === "present") groupPresent++;
          else groupUnknown++;
        } catch {
          groupUnknown++;
        }
      }
    }
    const bounded = (count: number) => Math.min(10000, count);
    return {
      total: bounded(records.length),
      exited: bounded(exited),
      closed: bounded(closed),
      groupAbsent: bounded(groupAbsent),
      groupUnknown: bounded(groupUnknown),
      groupPresent: bounded(groupPresent),
      missingPid: bounded(missingPid),
      truncated: records.length > 10000,
    };
  };
  return {
    track(child: TrackedOfflineChild) {
      const record = {
        child,
        closed: false,
        exited: false,
      };
      records.push(record);
      if (child.pid !== undefined)
        controls.notify?.({ type: "owned-core", pid: child.pid });
      child.once("exit", () => {
        record.exited = true;
        if (child.pid !== undefined)
          controls.notify?.({ type: "owned-core-exited", pid: child.pid });
      });
      child.once("close", () => {
        record.closed = true;
        if (child.pid !== undefined)
          controls.notify?.({ type: "owned-core-closed", pid: child.pid });
      });
    },
    confirmed,
    observation,
    async drain() {
      // Both stages share the original two-wait budget. A close event does not
      // make a temporarily present/unknown group disappear; converge read-only.
      const started = now(),
        termDeadline = started + waitMs,
        finalDeadline = termDeadline + waitMs;
      const converge = async (deadline: number) => {
        while (!confirmed() && now() < deadline)
          await pause(Math.min(10, deadline - now()));
      };
      // The operation has already returned/rejected and its scope was aborted.
      // Let owned peers close naturally before requesting any extra retirement.
      await converge(
        Math.min(started + Math.min(500, waitMs / 4), termDeadline),
      );
      for (const { child, closed, exited } of records)
        if (
          !closed &&
          !exited &&
          child.pid !== undefined &&
          controls.probeGroup(child.pid) === "present"
        )
          controls.signalGroup(child.pid, "SIGTERM");
      await converge(termDeadline);
      if (!confirmed()) {
        for (const { child, closed, exited } of records)
          if (
            !closed &&
            !exited &&
            child.pid !== undefined &&
            controls.probeGroup(child.pid) === "present"
          )
            controls.signalGroup(child.pid, "SIGKILL");
        await converge(finalDeadline);
      }
      return confirmed();
    },
  };
};
export const runOfflineInspection = async <T>(
  controller: AbortController,
  operation: () => Promise<T>,
  drain: () => Promise<boolean>,
  observe: (value: {
    stage: "operation-returned" | "operation-rejected" | "post-drain";
    failure?: ReturnType<typeof offlineVersionFailure> & {
      location: string | null;
    };
    cleanupConfirmed?: boolean;
  }) => void = () => {},
): Promise<T> => {
  try {
    const result = await operation();
    observe({ stage: "operation-returned" });
    return result;
  } catch (error) {
    observe({
      stage: "operation-rejected",
      failure: {
        ...offlineVersionFailure(error),
        location: compiledControllerFailure(error).location,
      },
    });
    throw error;
  } finally {
    controller.abort();
    let clean = false;
    try {
      clean = await drain();
    } catch (error) {
      observe({
        stage: "post-drain",
        cleanupConfirmed: false,
        failure: {
          ...offlineVersionFailure(error),
          location: compiledControllerFailure(error).location,
        },
      });
      throw error;
    }
    observe({ stage: "post-drain", cleanupConfirmed: clean });
    assert.ok(clean, "Owned CLI closure unconfirmed; preserve fixture.");
  }
};
export const probeOfflineGroup = (
  pid: number,
  kill: typeof process.kill = process.kill,
): "present" | "absent" | "unknown" => {
  try {
    kill(-pid, 0);
    return "present";
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ESRCH"
      ? "absent"
      : "unknown";
  }
};
export const signalOfflineGroup = (
  pid: number,
  signal: NodeJS.Signals,
  kill: typeof process.kill = process.kill,
): void => {
  try {
    kill(-pid, signal);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "ESRCH")
      throw Object.assign(new Error("Owned CLI signal unconfirmed."), {
        code:
          typeof code === "string" &&
          [
            "EPERM",
            "EACCES",
            "EINVAL",
            "ERR_UNKNOWN_SIGNAL",
            "ERR_INVALID_ARG_TYPE",
            "ERR_OUT_OF_RANGE",
            "ERR_ACCESS_DENIED",
          ].includes(code)
            ? code
            : "SIGNAL_REFUSED",
      });
  }
};
const signalGroup = signalOfflineGroup;
/** Parent binds this actual process before permitting any fixture access or CLI work. */
export const waitForOfflineEditorStart = (
  parent: Pick<
    NodeJS.Process,
    "connected" | "send" | "on" | "removeListener"
  > = process,
  timeoutMs = 10_000,
): Promise<void> =>
  new Promise((resolve, reject) => {
    if (!parent.connected || typeof parent.send !== "function") {
      reject(new Error("Supervised offline Editor start was not confirmed."));
      return;
    }
    let settled = false;
    const finish = (failed: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      parent.removeListener("message", message);
      parent.removeListener("disconnect", fail);
      parent.removeListener("SIGTERM", fail);
      parent.removeListener("SIGINT", fail);
      if (failed)
        reject(new Error("Supervised offline Editor start was not confirmed."));
      else resolve();
    };
    const fail = () => finish(true);
    const message = (value: unknown) =>
      finish(
        !parent.connected ||
          !value ||
          typeof value !== "object" ||
          Array.isArray(value) ||
          Object.keys(value).length !== 1 ||
          (value as { type?: unknown }).type !== "start",
      );
    const timer = setTimeout(fail, timeoutMs);
    parent.on("message", message);
    parent.on("disconnect", fail);
    parent.on("SIGTERM", fail);
    parent.on("SIGINT", fail);
    try {
      parent.send({ type: "ready" }, (error) => {
        if (error) fail();
      });
    } catch {
      fail();
    }
  });
export const verifyOfflineEditor = async (handoffPath: string) => {
  assert.notEqual(
    process.platform,
    "win32",
    "POSIX transport qualification only.",
  );
  const h = parseOfflineEditorHandoff(
    JSON.parse((await privateBytes(handoffPath)).toString("utf8")),
  );
  const ownerRoot = await realpath(dirname(handoffPath));
  const fixedPaths = {
    workspace: "project",
    runtimeRoot: "vsix-runtime",
    vsixPath: "candidate.vsix",
    offlinePreload: "offline.mjs",
    observationPreload: "observations.mjs",
    offlineAudit: "offline.jsonl",
    observationAudit: "observations.jsonl",
    report: "editor-report.json",
  };
  for (const [key, suffix] of Object.entries(fixedPaths))
    assert.equal(h[key], join(ownerRoot, suffix));
  const ownerDetails = await lstat(ownerRoot);
  assert.ok(
    ownerDetails.isDirectory() &&
      (ownerDetails.mode & 0o077) === 0 &&
      ownerDetails.uid === process.getuid?.(),
  );
  assert.equal(
    await realpath(h.coreRoot!),
    join(await realpath(h.workspace!), "node_modules/@rehearsal-db/core"),
  );
  assert.ok((await realpath(h.cli!)).startsWith(h.coreRoot! + "/"));
  const candidate = await privateBytes(h.vsixPath!, 16 * 1024 * 1024, false);
  assert.ok(candidate.length <= 16 * 1024 * 1024);
  assert.equal(sha(candidate), h.vsixSha256);
  const entries = execFileSync("/usr/bin/unzip", ["-Z1", h.vsixPath!], {
    encoding: "utf8",
    maxBuffer: 1024 * 1024,
    timeout: 10000,
  })
    .trim()
    .split("\n");
  assertOfflineArchiveBudget(entries.length, 0);
  assertArchiveContents(entries);
  // Materialize only allowlisted regular public bytes; never use archive filesystem modes/links.
  const { mkdir } = await import("node:fs/promises");
  await mkdir(h.runtimeRoot!, { mode: 0o700 });
  let expandedBytes = 0;
  for (const entry of entries) {
    const bytes = execFileSync(
      "/usr/bin/unzip",
      ["-p", h.vsixPath!, literalUnzipMember(entry)],
      {
        maxBuffer: 4 * 1024 * 1024,
        timeout: 10000,
      },
    );
    expandedBytes += bytes.length;
    assertOfflineArchiveBudget(entries.length, expandedBytes);
    const destination = join(h.runtimeRoot!, entry);
    await mkdir(dirname(destination), { recursive: true, mode: 0o700 });
    await writeFile(destination, bytes, { mode: 0o600, flag: "wx" });
  }
  const root = join(h.runtimeRoot!, "extension");
  const manifest = JSON.parse(
    await readFile(join(root, "package.json"), "utf8"),
  );
  assert.equal(manifest.publisher, "rehearsal-db");
  assert.equal(manifest.name, "rehearsal-db");
  assert.equal(manifest.version, h.editorVersion);
  const load = createRequire(join(root, "package.json"));
  const original = childProcess.spawn;
  const observed: string[] = [];
  let spawnRefusal: "active" | "executable" | "cli" | "command" | null = null;
  let versionFailure: ReturnType<typeof offlineVersionFailure> | null = null;
  let restoreVersion: (() => void) | undefined;
  const children = createOfflineChildOwner({
    signalGroup,
    probeGroup: probeOfflineGroup,
    notify: sendOwnedMessage,
  });
  let activeController: AbortController | undefined;
  let stopping = false;
  const shutdown = () => {
    stopping = true;
    activeController?.abort();
  };
  const message = (value: unknown) => {
    if (
      value &&
      typeof value === "object" &&
      (value as { type?: unknown }).type === "shutdown"
    )
      shutdown();
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
  process.on("message", message);
  // Cooperative forwarding only: actual compiled adapter and public CLI return their untouched results.
  const forwardingSpawn = ((
    command: string,
    args: readonly string[],
    options: childProcess.SpawnOptions,
  ) => {
    const refuse = (
      kind: "active" | "executable" | "cli" | "command",
    ): never => {
      spawnRefusal = kind;
      throw new Error("Owned spawn boundary refused.");
    };
    if (!activeController || activeController.signal.aborted || stopping)
      refuse("active");
    if (command !== process.execPath) refuse("executable");
    if (args[0] !== h.cli) refuse("cli");
    let mode: "observation" | "offline";
    try {
      mode = classifyOfflineEditorCommand(args.slice(1));
    } catch {
      return refuse("command");
    }
    observed.push(
      args.includes("--version")
        ? "version"
        : args
            .slice(1)
            .filter((arg) => !arg.startsWith("--"))
            .join(" "),
    );
    const child = original(
      command,
      [
        "--import",
        pathToFileURL(
          mode === "observation" ? h.observationPreload! : h.offlinePreload!,
        ).href,
        ...args,
      ],
      options,
    );
    children.track(child);
    return child;
  }) as typeof childProcess.spawn;
  let missingRestored = true;
  let phase = "load-runtime";
  let assertionStep: string | null = null;
  let snapshotDiagnostic: ReturnType<typeof offlineSnapshotDiagnostic> | null =
    null;
  const inspectionObservations: Record<string, unknown>[] = [];
  const observeInspection = (value: Record<string, unknown>) => {
    assert.ok(inspectionObservations.length < 32);
    inspectionObservations.push({
      phase,
      ...value,
      children: children.observation(),
    });
  };
  try {
    const { inspectProject, processSnapshotClient } = load(
      join(root, "dist/src/project_snapshot.js"),
    ) as typeof import("../../src/workspace/inspection/project_snapshot.js");
    const view = load(
      join(root, "dist/src/workspace_view.js"),
    ) as typeof import("../../src/workspace/dashboard/workspace_view.js");
    const state = load(
      join(root, "dist/src/workspace_view_state.js"),
    ) as typeof import("../../src/workspace/state/workspace_view_state.js");
    const actions = load(
      join(root, "dist/src/action_catalog.js"),
    ) as typeof import("../../src/workspace/actions/action_catalog.js");
    // Load the exact compiled modules before interception: tsx/esbuild tooling is not Core dispatch.
    // Compiled adapter uses the live node:child_process.spawn property, so actual CLI calls remain intercepted.
    const originalVersion = processSnapshotClient.version;
    processSnapshotClient.version = async (
      ...args: Parameters<typeof originalVersion>
    ) => {
      try {
        return await originalVersion.apply(processSnapshotClient, args);
      } catch (error) {
        versionFailure = offlineVersionFailure(error);
        throw error;
      }
    };
    restoreVersion = () => {
      processSnapshotClient.version = originalVersion;
    };
    childProcess.spawn = forwardingSpawn;
    syncBuiltinESMExports();
    const inspect = async () => {
      assert.ok(!stopping);
      const controller = new AbortController();
      activeController = controller;
      let operationSnapshot: ReturnType<
        typeof offlineSnapshotDiagnostic
      > | null = null;
      try {
        return await runOfflineInspection(
          controller,
          async () => {
            const result = await inspectProject({
              workspaceName: "Owned offline SQL acceptance",
              workspaceRoot: h.workspace!,
              trusted: true,
              timeoutMs: 15000,
              signal: controller.signal,
            });
            operationSnapshot = offlineSnapshotDiagnostic(result);
            return result;
          },
          () => children.drain(),
          (value) =>
            observeInspection({
              ...value,
              ...(operationSnapshot ? { snapshot: operationSnapshot } : {}),
            }),
        );
      } finally {
        activeController = undefined;
      }
    };
    const assertOffline = (snapshot: ProjectSnapshot) => {
      snapshotDiagnostic = offlineSnapshotDiagnostic(snapshot);
      assertionStep = "availability";
      assert.equal(snapshot.availability, "not_ready");
      assertionStep = "readiness";
      assert.equal(snapshot.readiness?.state, "NOT READY");
      assertionStep = "offline-marker";
      assert.equal(snapshot.offlineInspection?.state, "available");
      assertionStep = "baseline-binding";
      assert.equal(snapshot.baseline?.generationId, h.baselineGenerationId);
      assertionStep = "counts";
      assert.equal(snapshot.baseline?.rowCount, 100);
      assertionStep = "candidate-binding";
      assert.equal(snapshot.candidates?.digest, h.candidateSha256);
      assertionStep = "plan-binding";
      assert.equal(
        snapshot.migrationReview?.candidateSha256,
        h.candidateSha256,
      );
      assertionStep = "insights";
      assert.ok(snapshot.migrationInsights);
      assertionStep = "runtime-absent";
      for (const key of ["runtime", "resources", "applicationUrl"])
        assert.equal(snapshot[key as keyof ProjectSnapshot], undefined);
      assertionStep = "actions";
      for (const id of [
        "runRehearsal",
        "migrate",
        "startRuntime",
        "reset",
        "stopRuntime",
        "discardRuntime",
        "openApplication",
        "shutdownVm",
      ] as const)
        assert.equal(actions.workspaceActionPlan(snapshot, id), null);
      assert.ok(actions.workspaceActionPlan(snapshot, "reviewPlan"));
      assertionStep = "controller-render";
      const html = view.renderWorkspaceDocument(snapshot, {
        resourceSource: "fixture:",
        stylesheetUri: "fixture:style",
        logoUri: "fixture:logo",
        scriptNonce: "compiled-check",
        actionUris: Object.fromEntries(
          actions.WORKSPACE_ACTION_IDS.map((id) => [
            id,
            `fixture:action/${id}`,
          ]),
        ) as Record<(typeof actions.WORKSPACE_ACTION_IDS)[number], string>,
      });
      assertionStep = "source-controls";
      assert.ok(
        !/data-open-migration-source=|data-open-reviewed-migration=/u.test(
          html,
        ),
      );
      assertionStep = "controller";
      checkCompiledController(
        html,
        state.migrationReviewIdentity(snapshot),
        (step) => {
          assertionStep = step;
        },
      );
    };
    phase = "positive-snapshot";
    assertOffline(await inspect());
    // Remove only this fixture's active pointer, then restore exactly; never mutate its immutable generation.
    const active = join(h.workspace!, ".rehearsal/current"),
      held = active + ".acceptance-held";
    phase = "missing-baseline";
    await rename(active, held);
    missingRestored = false;
    try {
      const missing = await inspect();
      snapshotDiagnostic = offlineSnapshotDiagnostic(missing);
      assertionStep = "offline-marker";
      assert.notEqual(missing.offlineInspection?.state, "available");
      assertionStep = "baseline-binding";
      assert.equal(missing.baseline, undefined);
      assertionStep = "actions";
      assert.equal(actions.workspaceActionPlan(missing, "reviewPlan"), null);
    } finally {
      observeInspection({ stage: "restoration-guard" });
      assert.ok(
        children.confirmed(),
        "Retain held baseline until all CLI peers close.",
      );
      await rename(held, active);
      missingRestored = true;
    }
    phase = "restored-snapshot";
    assertOffline(await inspect());
    phase = "audit-and-preservation";
    for (const command of [
      "configuration",
      "explain",
      "inspect baseline",
      "candidates",
      "inspect plan",
      "inspect insights",
    ])
      assert.ok(observed.includes(command));
    const auditText = async (path: string) => {
      try {
        return (await privateBytes(path, 65536)).toString("utf8");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return "";
        throw error;
      }
    };
    const auditCounts = assertOfflineEditorAudits(
      await auditText(h.offlineAudit!),
      await auditText(h.observationAudit!),
    );
    await writeFile(
      h.report!,
      JSON.stringify({
        schemaVersion: 1,
        status: "passed",
        qualification: "exact-vsix-compiled-controller-not-native",
        editorVersion: h.editorVersion,
        vsixSha256: h.vsixSha256,
        coreSha256: h.coreSha256,
        commands: [...new Set(observed)],
        ...auditCounts,
        offlineSideEffects: 0,
        missingBaselineRestored: missingRestored,
        inspectionObservations,
      }) + "\n",
      { mode: 0o600, flag: "wx" },
    );
  } catch (error) {
    await writeFile(
      h.report!,
      JSON.stringify({
        schemaVersion: 1,
        status: "failed",
        phase,
        assertionStep,
        failureDiagnostic: compiledControllerFailure(error),
        spawnRefusal,
        versionFailure,
        snapshot: snapshotDiagnostic,
        commands: [...new Set(observed)],
        missingBaselineRestored: missingRestored,
        inspectionObservations,
      }) + "\n",
      { mode: 0o600, flag: "wx" },
    ).catch(() => {});
    throw new Error(
      "Compiled offline assertion failed; sanitized phase recorded.",
    );
  } finally {
    stopping = true;
    activeController?.abort();
    const cleanupConfirmed = await children.drain().catch(() => false);
    observeInspection({ stage: "final-cleanup", cleanupConfirmed });
    restoreVersion?.();
    childProcess.spawn = original;
    syncBuiltinESMExports();
    process.removeListener("SIGTERM", shutdown);
    process.removeListener("SIGINT", shutdown);
    process.removeListener("message", message);
    await writeFile(
      join(ownerRoot, "editor-cleanup.json"),
      JSON.stringify({
        schemaVersion: 1,
        coreChildrenClosed: cleanupConfirmed,
        missingBaselineRestored: missingRestored,
        inspectionObservations,
      }) + "\n",
      { mode: 0o600, flag: "wx" },
    );
    if (cleanupConfirmed && missingRestored)
      await rm(h.runtimeRoot!, { recursive: true, force: true });
    sendOwnedMessage({
      type: "cleanup",
      confirmed: cleanupConfirmed && missingRestored,
    });
    if (process.connected) process.disconnect();
    assert.ok(
      cleanupConfirmed && missingRestored,
      "Owned cleanup unconfirmed; retain recovery.",
    );
  }
};
if (require.main === module) {
  assert.equal(process.argv.length, 3);
  assert.ok(process.argv[2]?.startsWith("--handoff="));
  const handoffPath = process.argv[2]!.slice("--handoff=".length);
  assert.ok(isAbsolute(handoffPath));
  void waitForOfflineEditorStart()
    .then(() => verifyOfflineEditor(handoffPath))
    .catch(() => {
      console.error(
        "Offline compiled Editor assertion failed; private details withheld.",
      );
      process.exitCode = 1;
      if (process.connected) process.disconnect();
    });
}
