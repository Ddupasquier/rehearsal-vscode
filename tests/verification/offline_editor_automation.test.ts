import { describe, expect, it } from "vitest";
import { EventEmitter } from "node:events";
import type { ChildProcess } from "node:child_process";
import {
  offlineVersionFailure,
  assertOfflineEditorAudits,
  signalOfflineGroup,
  probeOfflineGroup,
  offlineSnapshotDiagnostic,
  createOfflineChildOwner,
  runOfflineInspection,
  assertOfflineArchiveBudget,
  literalUnzipMember,
  classifyOfflineEditorCommand,
  parseOfflineEditorHandoff,
  waitForOfflineEditorStart,
} from "../../scripts/verification/verify-offline-editor.js";
import {
  checkCompiledController,
  compiledControllerFailure,
} from "../../scripts/verification/compiled-controller-check.js";
const handoff = () =>
  Object.fromEntries([
    ...[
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
    ].map((key) => [key, `/owned/${key}`]),
    ["schemaVersion", 1],
    ["coreSha256", "a".repeat(64)],
    ["vsixSha256", "b".repeat(64)],
    ["editorVersion", "0.1.28"],
    ["baselineGenerationId", "synthetic"],
    ["candidateSha256", "c".repeat(64)],
  ]);
it("distinguishes actual controller script, VM and state-assertion failure seams without private errors", () => {
  for (const [html, expected] of [
    ["<div>PRIVATE</div>", "controller-script"],
    [
      '<script nonce="compiled-check">throw new ReferenceError("PRIVATE")</script>',
      "controller-vm",
    ],
    [
      '<script nonce="compiled-check">acquireVsCodeApi().setState({view:{reviewIdentity:"PRIVATE",reviewed:[]}})</script>',
      "controller-review-identity",
    ],
    [
      '<script nonce="compiled-check">acquireVsCodeApi().setState({view:{reviewIdentity:"review",reviewed:["PRIVATE"]}})</script>',
      "controller-reviewed-selection",
    ],
  ]) {
    let stage = "unobserved";
    try {
      checkCompiledController(html!, "review", (value) => {
        stage = value;
      });
      throw Error("Expected actual seam failure");
    } catch (error) {
      expect(stage).toBe(expected);
      const result = compiledControllerFailure(error);
      expect(result.name).toBe(
        expected === "controller-vm" ? "ReferenceError" : "AssertionError",
      );
      expect(JSON.stringify(result)).not.toContain("PRIVATE");
    }
  }
  expect(
    compiledControllerFailure({
      name: "PRIVATE",
      code: "PRIVATE",
      stack: "https://PRIVATE:1:2",
    }),
  ).toEqual({ name: null, code: null, location: null });
});
it("provides browser UTF-8 encoding at the draft value byte boundary without Node globals", () => {
  expect(() =>
    checkCompiledController(
      `<script nonce="compiled-check">
      if(typeof process!=="undefined" || typeof require!=="undefined" || typeof Buffer!=="undefined") throw Error("Node leak");
      const encoder=new TextEncoder(), value="é".repeat(32768);
      if(value.length!==32768 || encoder.encode(value).byteLength!==65536 || encoder.encode(value+"é").byteLength!==65538) throw Error("UTF-8 boundary mismatch");
      if(encoder.encode("😀").byteLength!==4) throw Error("Unicode encoding mismatch");
    </script>`,
      "review",
    ),
  ).not.toThrow();
});
describe("optional compiled offline acceptance ownership", () => {
  it("keeps config-dependent database capabilities in the separately denied observation audit", () => {
    expect(
      classifyOfflineEditorCommand(["database", "capabilities", "--json"]),
    ).toBe("observation");
    expect(
      classifyOfflineEditorCommand(["inspect", "capabilities", "--json"]),
    ).toBe("offline");
  });

  it("counts only separately denied observation probes and never exempts offline side effects", () => {
    const observation = [
      "child",
      "network",
      "coordination-idempotent-mkdir",
      "network",
    ]
      .map((kind) => JSON.stringify({ kind }))
      .join("\n");
    expect(assertOfflineEditorAudits("", observation)).toEqual({
      deniedObservationAttempts: 3,
      deniedChildAttempts: 1,
      deniedNetworkAttempts: 2,
      coordinationObservations: 1,
    });
    for (const kind of ["child", "network", "coordination-idempotent-mkdir"])
      expect(() =>
        assertOfflineEditorAudits(JSON.stringify({ kind }), observation),
      ).toThrow();
    for (const text of [
      '{"kind":"write"}',
      '{"kind":"PRIVATE"}',
      '{"kind":"network","path":"PRIVATE"}',
      "null",
      "[]",
      "not json",
      " ".repeat(65537),
      Array(1025).fill('{"kind":"network"}').join("\n"),
    ])
      expect(() => assertOfflineEditorAudits("", text)).toThrow();
  });
  it("selects literal Info-ZIP members instead of wildcard patterns", () => {
    expect(literalUnzipMember("[Content_Types].xml")).toBe(
      "\\[Content_Types\\].xml",
    );
    expect(literalUnzipMember("extension/dist/src/workspace_view.js")).toBe(
      "extension/dist/src/workspace_view.js",
    );
    expect(literalUnzipMember("a?*[]\\b")).toBe("a\\?\\*\\[\\]\\\\b");
    for (const entry of ["", "line\nmember", "nul\u0000member"])
      expect(() => literalUnzipMember(entry)).toThrow();
  });
  it("bounds entry count and aggregate expansion independently of per-member limits", () => {
    expect(() => assertOfflineArchiveBudget(1, 0)).not.toThrow();
    expect(() =>
      assertOfflineArchiveBudget(512, 32 * 1024 * 1024),
    ).not.toThrow();
    for (const [count, bytes] of [
      [0, 0],
      [513, 0],
      [1, 32 * 1024 * 1024 + 1],
      [1, -1],
      [1.5, 0],
      [1, Number.NaN],
    ])
      expect(() => assertOfflineArchiveBudget(count!, bytes!)).toThrow();
  });
  it("separates real readiness observations and refuses unapproved commands", () => {
    expect(classifyOfflineEditorCommand(["--version", "--json"])).toBe(
      "offline",
    );
    for (const command of [["doctor"], ["engine", "status"], ["activity"]])
      expect(classifyOfflineEditorCommand(command)).toBe("observation");
    for (const command of [
      ["configuration"],
      ["explain"],
      ["inspect", "baseline"],
      ["candidates"],
      ["inspect", "plan"],
      ["inspect", "insights"],
    ])
      expect(classifyOfflineEditorCommand([...command, "--json"])).toBe(
        "offline",
      );
    for (const command of [
      ["run"],
      ["migrate"],
      ["resources"],
      ["inspect", "source"],
      ["engine", "stop"],
    ])
      expect(() => classifyOfflineEditorCommand(command)).toThrow();
  });
  it("requires the closed private-handoff shape and exact candidate identity", () => {
    expect(parseOfflineEditorHandoff(handoff()).editorVersion).toBe("0.1.28");
    expect(
      parseOfflineEditorHandoff({ ...handoff(), editorVersion: "1.0.0" })
        .editorVersion,
    ).toBe("1.0.0");
    for (const change of [
      { arbitraryProgram: "/other" },
      { workspace: "relative" },
      { editorVersion: "2.0.0" },
      { editorVersion: "1.0.0-rc.1" },
      { editorVersion: "1.00.0" },
      { candidateSha256: "unknown" },
    ])
      expect(() =>
        parseOfflineEditorHandoff({ ...handoff(), ...change }),
      ).toThrow();
  });
  it("executes the nonce-bound controller without Node globals", () => {
    expect(() =>
      checkCompiledController(
        '<script nonce="compiled-check">if(typeof process!=="undefined" || typeof require!=="undefined") throw Error("Node leak");</script>',
        "review",
      ),
    ).not.toThrow();
    expect(() =>
      checkCompiledController(
        '<script nonce="compiled-check">process.exit()</script>',
        "review",
      ),
    ).toThrow();
    expect(() =>
      checkCompiledController(
        '<script nonce="other">throw Error("wrong script")</script>',
        "review",
      ),
    ).toThrow();
  });
});

describe("supervised offline Editor start", () => {
  const parent = () => {
    const messages: unknown[] = [];
    const events = Object.assign(new EventEmitter(), {
      connected: true,
      send: (message: unknown, callback: (error: Error | null) => void) => {
        messages.push(message);
        callback(null);
      },
    });
    return {
      events,
      messages,
      channel: events as unknown as Parameters<
        typeof waitForOfflineEditorStart
      >[0],
    };
  };
  it("waits for the bound parent's exact start after sending ready", async () => {
    const owner = parent();
    let started = false;
    const pending = waitForOfflineEditorStart(owner.channel).then(() => {
      started = true;
    });
    await Promise.resolve();
    expect(owner.messages).toEqual([{ type: "ready" }]);
    expect(started).toBe(false);
    owner.events.emit("message", { type: "start" });
    await pending;
    expect(started).toBe(true);
    for (const event of ["message", "disconnect", "SIGTERM", "SIGINT"])
      expect(owner.events.listenerCount(event)).toBe(0);
  });
  it.each([null, "start", { type: "shutdown" }, { type: "start", pid: 123 }])(
    "refuses an invalid start message %j",
    async (message) => {
      const owner = parent();
      const rejected = expect(
        waitForOfflineEditorStart(owner.channel),
      ).rejects.toThrow("Supervised offline Editor start was not confirmed.");
      owner.events.emit("message", message);
      await rejected;
      expect(owner.events.listenerCount("message")).toBe(0);
    },
  );
  it.each(["disconnect", "SIGTERM", "SIGINT"])(
    "does not proceed after %s while waiting",
    async (event) => {
      const owner = parent();
      const rejected = expect(
        waitForOfflineEditorStart(owner.channel),
      ).rejects.toThrow("Supervised offline Editor start was not confirmed.");
      owner.events.emit(event);
      await rejected;
      expect(owner.events.listenerCount("message")).toBe(0);
    },
  );
  it("refuses missing ownership, send failure and an expired start deadline", async () => {
    const absent = parent();
    absent.events.connected = false;
    await expect(waitForOfflineEditorStart(absent.channel)).rejects.toThrow();
    expect(absent.messages).toEqual([]);
    const failed = parent();
    failed.events.send = (_message, callback) => callback(new Error("PRIVATE"));
    await expect(waitForOfflineEditorStart(failed.channel)).rejects.toThrow(
      "Supervised offline Editor start was not confirmed.",
    );
    const expired = parent();
    await expect(waitForOfflineEditorStart(expired.channel, 5)).rejects.toThrow(
      "Supervised offline Editor start was not confirmed.",
    );
    expect(expired.events.listenerCount("message")).toBe(0);
  });
});

describe("captured offline CLI ownership", () => {
  it("distinguishes probe permission uncertainty from an absent or present owned group", () => {
    const present: typeof process.kill = () => true;
    const refused: typeof process.kill = () => {
      throw Object.assign(new Error("PRIVATE"), { code: "EPERM" });
    };
    const absent: typeof process.kill = () => {
      throw Object.assign(new Error("PRIVATE"), { code: "ESRCH" });
    };
    expect(probeOfflineGroup(123, present)).toBe("present");
    expect(probeOfflineGroup(123, refused)).toBe("unknown");
    expect(probeOfflineGroup(123, absent)).toBe("absent");
  });
  it("accepts proven natural closure before the 500ms grace without any signal", async () => {
    let clock = 0,
      closed = false;
    const emitter = new EventEmitter(),
      signals: string[] = [];
    const owner = createOfflineChildOwner({
      now: () => clock,
      pause: async (ms) => {
        clock += ms;
        if (clock >= 200 && !closed) {
          closed = true;
          emitter.emit("exit", 0, null);
          emitter.emit("close", 0, null);
        }
      },
      probeGroup: () => (closed ? "absent" : "present"),
      signalGroup: (_pid, signal) => signals.push(signal),
    });
    owner.track(
      Object.assign(emitter, { pid: 130 }) as unknown as ChildProcess,
    );
    expect(await owner.drain()).toBe(true);
    expect(clock).toBe(200);
    expect(signals).toEqual([]);
  });
  it("keeps absolute deadlines and escalates only positively present live groups", async () => {
    let clock = 0;
    const signals: [number, string][] = [];
    const owner = createOfflineChildOwner({
      waitMs: 10,
      now: () => clock,
      pause: async (ms) => {
        clock += ms;
      },
      probeGroup: () => "present",
      signalGroup: (_pid, signal) => signals.push([clock, signal]),
    });
    owner.track(
      Object.assign(new EventEmitter(), {
        pid: 131,
      }) as unknown as ChildProcess,
    );
    expect(await owner.drain()).toBe(false);
    expect(clock).toBe(20);
    expect(signals).toEqual([
      [2.5, "SIGTERM"],
      [10, "SIGKILL"],
    ]);
  });
  it("projects actual signal refusal codes without private error text and ignores only ESRCH", () => {
    const calls: unknown[] = [];
    const absent: typeof process.kill = (pid, signal) => {
      calls.push([pid, signal]);
      throw Object.assign(new Error("PRIVATE"), { code: "ESRCH" });
    };
    expect(() => signalOfflineGroup(123, "SIGTERM", absent)).not.toThrow();
    expect(calls).toEqual([[-123, "SIGTERM"]]);
    for (const [code, expected] of [
      ["EPERM", "EPERM"],
      ["ERR_ACCESS_DENIED", "ERR_ACCESS_DENIED"],
      ["PRIVATE_CODE", "SIGNAL_REFUSED"],
    ]) {
      const refused: typeof process.kill = () => {
        throw Object.assign(new Error("PRIVATE_PATH"), { code });
      };
      try {
        signalOfflineGroup(123, "SIGTERM", refused);
        throw Error("Expected refusal");
      } catch (error) {
        const projected = offlineVersionFailure(error);
        expect(projected).toEqual({ name: "Error", code: expected });
        expect(JSON.stringify(projected)).not.toContain("PRIVATE");
      }
    }
  });
  it("retains the first operation failure before a drain assertion overrides rejection", async () => {
    const observations: unknown[] = [];
    const first = Object.assign(new Error("PRIVATE_FIRST"), {
      code: "timeout",
    });
    await expect(
      runOfflineInspection(
        new AbortController(),
        async () => {
          throw first;
        },
        async () => false,
        (value) => observations.push(value),
      ),
    ).rejects.toThrow("Owned CLI closure unconfirmed");
    expect(observations).toEqual([
      {
        stage: "operation-rejected",
        failure: { name: "Error", code: "timeout", location: null },
      },
      { stage: "post-drain", cleanupConfirmed: false },
    ]);
    expect(JSON.stringify(observations)).not.toContain("PRIVATE_FIRST");
  });
  it("counts late registered peers and missing PIDs without inventing closure", async () => {
    const first = new EventEmitter(),
      late = new EventEmitter(),
      signals: number[] = [];
    let clock = 0,
      registered = false;
    const owner = createOfflineChildOwner({
      waitMs: 10,
      now: () => clock,
      pause: async (ms) => {
        clock += ms;
        if (!registered) {
          registered = true;
          first.emit("close", 0, null);
          owner.track(
            Object.assign(late, { pid: 129 }) as unknown as ChildProcess,
          );
          late.emit("exit", 0, null);
        }
      },
      probeGroup: (pid) => (pid === 128 ? "absent" : "unknown"),
      signalGroup: (pid) => signals.push(pid),
    });
    owner.track(Object.assign(first, { pid: 128 }) as unknown as ChildProcess);
    expect(await owner.drain()).toBe(false);
    expect(clock).toBe(20);
    expect(owner.observation()).toEqual({
      total: 2,
      exited: 1,
      closed: 1,
      groupAbsent: 1,
      groupUnknown: 1,
      groupPresent: 0,
      missingPid: 0,
      truncated: false,
    });
    expect(signals).not.toContain(129);
    const missing = new EventEmitter();
    const unknown = createOfflineChildOwner({
      waitMs: 1,
      probeGroup: () => "unknown",
      signalGroup: () => {
        throw Error("Must not signal missing PID");
      },
    });
    unknown.track(missing as unknown as ChildProcess);
    expect(await unknown.drain()).toBe(false);
    expect(unknown.observation()).toMatchObject({
      total: 1,
      closed: 0,
      missingPid: 1,
    });
  });
  it("waits read-only for delayed group disappearance after close within one fixed drain budget", async () => {
    const emitter = new EventEmitter(),
      signals: string[] = [];
    let clock = 0;
    const owner = createOfflineChildOwner({
      waitMs: 10,
      now: () => clock,
      pause: async (ms) => {
        clock += ms;
      },
      probeGroup: () => (clock >= 5 ? "absent" : "unknown"),
      signalGroup: (_pid, signal) => {
        signals.push(signal);
      },
    });
    owner.track(
      Object.assign(emitter, { pid: 126 }) as unknown as ChildProcess,
    );
    emitter.emit("exit", 0, null);
    emitter.emit("close", 0, null);
    expect(await owner.drain()).toBe(true);
    expect(clock).toBeGreaterThanOrEqual(5);
    expect(clock).toBeLessThanOrEqual(20);
    expect(signals).toEqual([]);
  });
  it("never renews the budget or signals an exited/reused PID with persistent unknown group ownership", async () => {
    for (const closed of [false, true]) {
      const emitter = new EventEmitter(),
        signals: string[] = [];
      let clock = 0;
      const owner = createOfflineChildOwner({
        waitMs: 10,
        now: () => clock,
        pause: async (ms) => {
          clock += ms;
        },
        probeGroup: () => "unknown",
        signalGroup: (_pid, signal) => {
          signals.push(signal);
        },
      });
      owner.track(
        Object.assign(emitter, { pid: 127 }) as unknown as ChildProcess,
      );
      emitter.emit("exit", 0, null);
      if (closed) emitter.emit("close", 0, null);
      expect(await owner.drain()).toBe(false);
      expect(clock).toBe(20);
      expect(signals).toEqual([]);
    }
  });
  it("aborts on early rejection and waits for the actual peer close before returning", async () => {
    const emitter = new EventEmitter();
    const child = Object.assign(emitter, {
      pid: 123,
    }) as unknown as ChildProcess;
    const order: string[] = [];
    let alive = true;
    const owner = createOfflineChildOwner({
      waitMs: 20,
      probeGroup: () => (alive ? "present" : "absent"),
      signalGroup: (_pid, signal) => {
        order.push(signal);
        queueMicrotask(() => {
          alive = false;
          order.push("close");
          emitter.emit("close", 0, null);
        });
      },
    });
    const controller = new AbortController();
    controller.signal.addEventListener("abort", () => order.push("abort"));
    owner.track(child);
    await expect(
      runOfflineInspection(
        controller,
        async () => {
          throw Error("inspection rejected while peer active");
        },
        () => owner.drain(),
      ),
    ).rejects.toThrow("inspection rejected");
    order.push("returned");
    expect(order).toEqual(["abort", "SIGTERM", "close", "returned"]);
    expect(owner.confirmed()).toBe(true);
  });
  it("refuses restoration when captured close or group exit remains unconfirmed", async () => {
    const emitter = new EventEmitter();
    const child = Object.assign(emitter, {
      pid: 124,
    }) as unknown as ChildProcess;
    const signals: string[] = [];
    const owner = createOfflineChildOwner({
      waitMs: 1,
      probeGroup: () => "unknown",
      signalGroup: (_pid, signal) => {
        signals.push(signal);
      },
    });
    owner.track(child);
    expect(await owner.drain()).toBe(false);
    expect(signals).toEqual([]); // Unknown ownership never permits a signal.
    emitter.emit("close", 0, null);
    signals.length = 0;
    expect(await owner.drain()).toBe(false);
    expect(signals).toEqual([]); // Closed PID with a non-absent group is unknown, never a new kill target.
  });
  it("successful inspection aborts its scope and confirms closure too", async () => {
    const controller = new AbortController();
    let drained = false;
    expect(
      await runOfflineInspection(
        controller,
        async () => 7,
        async () => {
          drained = true;
          return true;
        },
      ),
    ).toBe(7);
    expect(controller.signal.aborted).toBe(true);
    expect(drained).toBe(true);
  });
});

it("known Core exit forbids later group signals while close and absence remain required", async () => {
  const emitter = new EventEmitter();
  const child = Object.assign(emitter, { pid: 125 }) as unknown as ChildProcess;
  const signals: string[] = [],
    messages: unknown[] = [];
  let absent = false;
  const owner = createOfflineChildOwner({
    waitMs: 1,
    probeGroup: () => (absent ? "absent" : "unknown"),
    signalGroup: (_pid, signal) => {
      signals.push(signal);
    },
    notify: (message) => {
      messages.push(message);
    },
  });
  owner.track(child);
  emitter.emit("exit", 0, null);
  expect(await owner.drain()).toBe(false);
  expect(signals).toEqual([]);
  expect(messages).toContainEqual({ type: "owned-core-exited", pid: 125 });
  emitter.emit("close", 0, null);
  expect(await owner.drain()).toBe(false);
  expect(signals).toEqual([]);
  absent = true;
  expect(await owner.drain()).toBe(true);
});

it("snapshot diagnostics never retain unknown states, errors, paths or raw evidence", () => {
  const result = offlineSnapshotDiagnostic({
    availability: "error",
    readiness: { state: "NOT READY" },
    commandCapabilities: { state: "observed" },
    activity: { state: "idle" },
    baseline: { generationId: "PRIVATE_GENERATION" },
    error: { code: "invalid_cli_contract", message: "PRIVATE_MESSAGE" },
  });
  expect(result.availability).toBe("error");
  expect(result.errorCode).toBe("invalid_cli_contract");
  expect(result.baseline).toBe(true);
  expect(JSON.stringify(result)).not.toContain("PRIVATE");
  const hostile = offlineSnapshotDiagnostic({
    availability: "PRIVATE_STATE",
    error: { code: "PRIVATE_CODE" },
    workspaceRoot: "PRIVATE_PATH",
    readiness: { state: "PRIVATE_READY" },
  });
  expect(hostile.availability).toBeNull();
  expect(hostile.errorCode).toBeNull();
  expect(JSON.stringify(hostile)).not.toContain("PRIVATE");
});

it("version observer projection excludes raw errors and unknown names/codes", () => {
  expect(
    offlineVersionFailure({
      name: "AssertionError",
      code: "ERR_ASSERTION",
      message: "PRIVATE_MESSAGE",
      stack: "PRIVATE_PATH",
    }),
  ).toEqual({ name: "AssertionError", code: "ERR_ASSERTION" });
  expect(
    offlineVersionFailure({ name: "PRIVATE_NAME", code: "PRIVATE_CODE" }),
  ).toEqual({ name: null, code: null });
  expect(offlineVersionFailure(null)).toEqual({ name: null, code: null });
});
