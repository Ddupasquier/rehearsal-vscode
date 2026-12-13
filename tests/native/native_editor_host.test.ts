import { createRequire } from "node:module";
import { describe, it, expect } from "vitest";
import {
  nativeEditorBundle,
  nativeEditorHost,
} from "../../scripts/native/verify-native-prisma-editor.js";

const reads = createRequire(__filename)(
  "../../scripts/native/native-editor-reads.cjs",
) as {
  assertNativeEditorPlatform(
    host: unknown,
    observed?: { platform: string; arch: string },
  ): void;
};

const ubuntu = 'ID=ubuntu\nVERSION_ID="24.04"\n';
const runner = {
  platform: "linux",
  arch: "x64",
  environment: { GITHUB_ACTIONS: "true", RUNNER_OS: "Linux", DISPLAY: ":99" },
  osRelease: ubuntu,
  freeBytes: 4 * 1024 ** 3,
  macosPressure: null,
};
const mac = {
  platform: "darwin",
  arch: "arm64",
  environment: {},
  osRelease: null,
  freeBytes: 0,
  macosPressure: 1,
};

describe("native editor host admission", () => {
  it("keeps the pinned Ubuntu runner unchanged", () => {
    expect(nativeEditorHost(runner)).toBe("github-ubuntu");
  });
  it.each([
    ["another Linux architecture", { arch: "arm64" }],
    [
      "a Linux machine outside GitHub",
      { environment: { ...runner.environment, GITHUB_ACTIONS: undefined } },
    ],
    [
      "a runner without a display",
      { environment: { ...runner.environment, DISPLAY: undefined } },
    ],
    [
      "another Ubuntu release",
      { osRelease: 'ID=ubuntu\nVERSION_ID="22.04"\n' },
    ],
    ["another distribution", { osRelease: 'ID=debian\nVERSION_ID="24.04"\n' }],
    ["low available memory", { freeBytes: 3 * 1024 ** 3 - 1 }],
    ["Windows", { platform: "win32" }],
  ])("refuses %s", (_name, change) => {
    expect(() => nativeEditorHost({ ...runner, ...change })).toThrow();
  });
  it("admits a local Apple silicon Mac under normal memory pressure", () => {
    expect(nativeEditorHost(mac)).toBe("local-macos");
  });
  it("judges a Mac by memory pressure, not free memory", () => {
    expect(nativeEditorHost({ ...mac, freeBytes: 0 })).toBe("local-macos");
  });
  it.each([
    ["an Intel Mac", { arch: "x64" }],
    ["a GitHub macOS job", { environment: { GITHUB_ACTIONS: "true" } }],
    ["warning memory pressure", { macosPressure: 2 }],
    ["critical memory pressure", { macosPressure: 4 }],
    ["an unreadable pressure level", { macosPressure: Number.NaN }],
    ["a missing pressure level", { macosPressure: null }],
  ])("refuses %s", (_name, change) => {
    expect(() => nativeEditorHost({ ...mac, ...change })).toThrow();
  });
});

describe("native editor bundle layout", () => {
  it("pairs the Linux archive's CLI and manifest with its Electron", () => {
    expect(nativeEditorBundle("github-ubuntu", "/owned/code/code")).toEqual({
      code: "/owned/code/bin/code",
      packageManifest: "/owned/code/resources/app/package.json",
    });
  });
  it("pairs the macOS app's CLI and manifest with its Electron", () => {
    expect(
      nativeEditorBundle(
        "local-macos",
        "/owned/Visual Studio Code.app/Contents/MacOS/Code",
      ),
    ).toEqual({
      code: "/owned/Visual Studio Code.app/Contents/Resources/app/bin/code",
      packageManifest:
        "/owned/Visual Studio Code.app/Contents/Resources/app/package.json",
    });
  });
});

describe("native editor review platform", () => {
  it.each([
    ["the Ubuntu runner", "github-ubuntu", { platform: "linux", arch: "x64" }],
    [
      "an Apple silicon Mac",
      "local-macos",
      { platform: "darwin", arch: "arm64" },
    ],
  ])("runs the review scenario on %s", (_name, host, observed) => {
    expect(() =>
      reads.assertNativeEditorPlatform(host, observed),
    ).not.toThrow();
  });
  it.each([
    [
      "a Mac under the Ubuntu host",
      "github-ubuntu",
      { platform: "darwin", arch: "arm64" },
    ],
    [
      "Linux under the Mac host",
      "local-macos",
      { platform: "linux", arch: "x64" },
    ],
    ["an Intel Mac", "local-macos", { platform: "darwin", arch: "x64" }],
    [
      "a configuration without a host",
      undefined,
      { platform: "linux", arch: "x64" },
    ],
    [
      "an inherited key as the host",
      "constructor",
      { platform: "linux", arch: "x64" },
    ],
  ])("refuses %s", (_name, host, observed) => {
    expect(() => reads.assertNativeEditorPlatform(host, observed)).toThrow();
  });
});
