/** Actual installed VSIX/public Core transport; compiled graph rows never become SQL links. */
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { setTimeout: delay } = require("node:timers/promises");
const vscode = require("vscode");
const { readConfiguration } = require("./native-editor-driver.cjs");
const {
  assertNativeEditorPlatform,
  readRegular,
  writeJson,
} = require("./native-editor-reads.cjs");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
async function wait(check) {
  const end = Date.now() + 60000;
  while (Date.now() < end) {
    if (await check()) return;
    await delay(100);
  }
  throw Error("Native Prisma 8 observation incomplete.");
}
exports.run = async () => {
  const config = await readConfiguration(),
    expected = config.prisma8Receipt;
  assert.equal(config.scenario, "prisma8-review");
  assert.equal(config.migrationKind, "prisma8");
  assertNativeEditorPlatform(config.host);
  assert.equal(vscode.workspace.isTrusted, true);
  assert.equal(vscode.workspace.workspaceFolders.length, 1);
  const folder = vscode.workspace.workspaceFolders[0];
  assert.equal(folder.uri.fsPath, config.workspace);
  const extension = vscode.extensions.getExtension("rehearsal-db.rehearsal-db");
  assert.ok(extension);
  assert.equal(extension.packageJSON.version, config.version);
  assert.equal(
    await fs.realpath(extension.extensionPath),
    config.installedExtension,
  );
  assert.equal(expected.coreVersion, config.coreVersion);
  assert.equal(expected.coreArtifactSha256, config.coreArtifactSha256);
  const runtime = (name) =>
    require(path.join(extension.extensionPath, "dist/src", name));
  const snapshotRuntime = runtime("project_snapshot.js"),
    original = snapshotRuntime.inspectProject,
    adapter = runtime("process_adapter.js"),
    publicRead = adapter.runRehearsalJson;
  const sameIdentity = runtime(
    "native_migration_contract.js",
  ).sameNativeIdentity;
  const commands = [],
    allowed = new Set([
      "activity",
      "discover",
      "doctor",
      "database capabilities",
      "status",
      "explain",
      "candidates",
      "inspect baseline",
      "inspect plan",
      "inspect insights",
      "configuration",
      "resources",
      "environments",
      "engine status",
    ]);
  let latest,
    terminalCount = 0,
    sourceDispatches = 0,
    phase = "input-preservation";
  const listener = vscode.window.onDidOpenTerminal(() => terminalCount++);
  const inputs = async () => {
    for (const [name, digest] of Object.entries(expected.authoredInputSha256)) {
      const file = path.join(config.workspace, name),
        relative = path.relative(config.workspace, file);
      assert.ok(
        relative && !relative.startsWith("..") && !path.isAbsolute(relative),
      );
      assert.equal(await fs.realpath(file), file);
      assert.equal(
        sha((await readRegular(file, 8 * 1024 * 1024)).bytes),
        digest,
      );
    }
  };
  adapter.runRehearsalJson = async (...args) => {
    const command = args[0]?.expectedCommand;
    if (command === "inspect source") sourceDispatches++;
    assert.ok(
      allowed.has(command),
      "Native Prisma 8 proof refused a non-read-only command.",
    );
    try {
      const result = await publicRead(...args);
      if (commands.length < 64)
        commands.push({
          command,
          status: result.result.status,
          exitCode: result.exitCode,
        });
      return result;
    } catch (error) {
      if (commands.length < 64) commands.push({ command, status: "threw" });
      throw error;
    }
  };
  snapshotRuntime.inspectProject = async (...args) => {
    const result = await original(...args);
    if (args[0].workspaceRoot === config.workspace) latest = result;
    return result;
  };
  try {
    await inputs();
    phase = "activation";
    await extension.activate();
    await vscode.commands.executeCommand("rehearsal.refresh");
    await wait(() => latest?.availability === "ready");
    assert.equal(latest.version, expected.coreVersion);
    assert.equal(latest.activity.state, "idle");
    assert.equal(latest.baseline.formatVersion, 7);
    assert.ok(
      sameIdentity(latest.baseline.migrationCutoff, expected.baselineCutoff),
    );
    const plan = latest.migrationReview;
    assert.equal(plan.candidateSha256, expected.candidateSha256);
    assert.equal(plan.candidateCount, expected.candidateCount);
    assert.ok(
      plan.targets.length &&
        plan.targets.every(
          (t) =>
            t.provider === "postgresql" && t.migrationTool?.kind === "prisma8",
        ),
    );
    const binding = plan.targets[0].migrationTool;
    assert.equal(binding.storageHash, expected.graphHead);
    assert.equal(binding.profileHash, expected.profileHash);
    assert.equal(binding.toolchainSha256, expected.toolchainSha256);
    assert.equal(latest.migrationInsights.state, "unavailable");
    const rows = plan.targets.flatMap((t) => t.entries);
    assert.ok(rows.length >= 2 && rows.length <= 20);
    for (const row of rows) {
      assert.equal(row.nativeIdentity.kind, "prisma8");
      assert.equal(row.sha256, row.nativeIdentity.migrationHash);
      assert.equal(row.version, undefined);
      assert.equal(row.timestamp, undefined);
    }
    assert.equal(rows.at(-1).nativeIdentity.to, expected.graphHead);
    const source = runtime("migration_source_review.js"),
      candidate = rows.find((r) => r.status === "candidate");
    assert.ok(candidate);
    assert.equal(
      source.findReviewedMigration(
        plan,
        source.migrationSourceReviewId(plan, candidate),
      ),
      null,
    );
    assert.throws(() => source.reviewedMigrationSourceCommand(plan, candidate));
    // The installed old producer parser remains present; old native execution is separately qualified.
    assert.equal(
      runtime("migration_review.js").parsePrismaMigrationToolBinding({
        schemaVersion: 1,
        kind: "prisma",
        version: "7.10.1",
        provider: "postgresql",
        lockSha256: "a".repeat(64),
        toolchainSha256: "b".repeat(64),
      }).version,
      "7.10.1",
    );
    await vscode.commands.executeCommand(
      "rehearsal.openWorkspace",
      folder.uri.toString(),
    );
    phase = "rendered-graph";
    const nativeRows = rows.map((row) => ({
      filename: row.filename,
      hash: row.nativeIdentity.migrationHash,
      to: row.nativeIdentity.to,
      status: row.status,
    }));
    // The Migrations list opens sorted Waiting first: candidates before the rest, each
    // group in migration order. The plan and this test's result keep migration order.
    const displayedRows = [
      ...nativeRows.filter((row) => row.status === "candidate"),
      ...nativeRows.filter((row) => row.status !== "candidate"),
    ];
    await writeJson(config.phasePath, {
      state: "ready",
      migrationKind: "prisma8",
      workspaceName: latest.workspaceName,
      nativeRows: displayedRows,
      searchHash: candidate.nativeIdentity.migrationHash,
    });
    await wait(async () => {
      try {
        return (
          JSON.parse(
            (
              await readRegular(path.join(config.root, "ui-done.json"), 4096)
            ).bytes.toString(),
          ).complete === true
        );
      } catch {
        return false;
      }
    });
    phase = "fresh-core-binding";
    const fresh = await adapter.runRehearsalJson({
      workspaceRoot: config.workspace,
      command: ["inspect", "plan"],
      expectedCommand: "inspect plan",
    });
    assert.equal(fresh.result.status, "success");
    assert.equal(fresh.result.rehearsalVersion, expected.coreVersion);
    const parsed = runtime("migration_review.js").parseMigrationReviewPlan(
      fresh.result.data,
    );
    assert.equal(parsed.candidateSha256, expected.candidateSha256);
    assert.equal(parsed.candidateCount, expected.candidateCount);
    assert.equal(
      parsed.targets[0].migrationTool.toolchainSha256,
      expected.toolchainSha256,
    );
    assert.equal(
      parsed.targets[0].migrationTool.profileHash,
      expected.profileHash,
    );
    assert.deepEqual(
      parsed.targets
        .flatMap((t) => t.entries)
        .map((row) => ({
          filename: row.filename,
          hash: row.nativeIdentity.migrationHash,
          to: row.nativeIdentity.to,
          status: row.status,
        })),
      nativeRows,
    );
    await inputs();
    assert.equal(terminalCount, 0);
    assert.equal(vscode.window.terminals.length, 0);
    assert.equal(sourceDispatches, 0);
    for (const command of [
      "doctor",
      "inspect baseline",
      "candidates",
      "inspect plan",
    ])
      assert.ok(
        commands.some((c) => c.command === command && c.status === "success"),
      );
    await writeJson(config.resultPath, {
      status: "passed",
      scenario: config.scenario,
      candidateSha256: config.candidateSha256,
      coreArtifactSha256: config.coreArtifactSha256,
      coreVersion: latest.version,
      vscodeVersion: vscode.version,
      baselineFormat: 7,
      migrationKind: "prisma8",
      baselineCutoff: latest.baseline.migrationCutoff,
      candidateCount: plan.candidateCount,
      candidateDigest: plan.candidateSha256,
      profileHash: binding.profileHash,
      toolchainSha256: binding.toolchainSha256,
      graphHead: binding.storageHash,
      nativeRows,
      terminalCount,
      sourceDispatches,
      authoredInputsPreserved: true,
      checks: [
        "actual-installed-prisma8-public-core-transport",
        "format7-native-semantic-prefix",
        "real-rendered-hash-graph-and-filter",
        "compiled-sql-source-navigation-disabled",
        "sql-insights-unavailable",
        "retained-prisma7-parser-contract",
        "authored-inputs-and-trusted-sdk-binding-preserved",
      ],
      limitations: [
        "Read-only installed Linux editor proof. Old Prisma 7 execution and Prisma 8 database mutation are separately qualified. Screenshots require visual review; no assistive-technology acceptance inferred.",
      ],
    });
  } catch {
    await writeJson(config.resultPath, {
      status: "failed",
      scenario: config.scenario,
      phase,
      candidateSha256: config.candidateSha256,
      coreArtifactSha256: config.coreArtifactSha256,
      observed: {
        availability: ["ready", "error", "not_ready"].includes(
          latest?.availability,
        )
          ? latest.availability
          : null,
        baselineFormat: latest?.baseline?.formatVersion === 7 ? 7 : null,
        sourceDispatches,
      },
      commands,
    });
  } finally {
    snapshotRuntime.inspectProject = original;
    adapter.runRehearsalJson = publicRead;
    listener.dispose();
  }
};
