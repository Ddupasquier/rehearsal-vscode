import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  assertArchiveContents,
  assertReadmeLinksPinned,
  resolveVerificationVsCodeCli,
  verifyInstalledIdentity,
} from "../../scripts/verification/verify-private-vsix.js";

const publicArchive = [
  "[Content_Types].xml",
  "extension.vsixmanifest",
  "extension/package.json",
  "extension/dist/src/extension.js",
  "extension/dist/src/workspace_view.js",
  "extension/dist/src/workspace_guidance.js",
  "extension/dist/src/workspace_controller.js",
  "extension/readme.md",
  "extension/LICENSE.txt",
  "extension/PRIVACY.md",
  "extension/SECURITY.md",
  "extension/SUPPORT.md",
  "extension/changelog.md",
  "extension/media/rehearsal.svg",
  "extension/media/rehearsal-readme.png",
  "extension/media/workspace.css",
];

describe("public VSIX archive boundary", () => {
  it("accepts approved public documents, assets and direct compiled runtime modules", () => {
    expect(() => assertArchiveContents(publicArchive)).not.toThrow();
  });

  it.each([
    "extension/test-results/PRIVATE_CANARY/result.json",
    "extension/coverage/index.html",
    "extension/.env",
    "extension/docs/internal.md",
    "extension/src/extension.ts",
    "extension/tests/example.test.ts",
    "extension/scripts/private.js",
    "extension/dist/src/extension.js.map",
    "extension/dist/src/extension.d.ts",
    "extension/dist/src/nested/extra.js",
    "extension/dist/src/../private.js",
    "extension/media/unreviewed.png",
    "extension/unknown.txt",
    "unknown.txt",
    " extension/package.json",
    "extension/package.json ",
  ])(
    "rejects unexpected archive entry %s without echoing its path",
    (entry) => {
      const check = () => assertArchiveContents([...publicArchive, entry]);
      expect(check).toThrow("outside the public runtime allowlist");
      try {
        check();
      } catch (error) {
        expect(String(error)).not.toContain(entry);
        expect(String(error)).not.toContain("PRIVATE_CANARY");
      }
    },
  );

  it("refuses duplicate entries even when the path is public", () => {
    expect(() =>
      assertArchiveContents([...publicArchive, "extension/package.json"]),
    ).toThrow("duplicate");
  });

  it.each([
    "[Content_Types].xml",
    "extension/SECURITY.md",
    "extension/LICENSE.txt",
    "extension/dist/src/extension.js",
  ])("requires reviewed delivery file %s", (entry) => {
    expect(() =>
      assertArchiveContents(publicArchive.filter((path) => path !== entry)),
    ).toThrow("Packaged extension is missing");
  });
});

describe("packaged README links", () => {
  const image = (reference: string): string =>
    `![Rehearsal](https://github.com/Ddupasquier/rehearsal-vscode/raw/${reference}/media/rehearsal-readme.png)`;

  it("accepts images at this version's tag beside links written in full", () => {
    const readme = [
      image("v1.4.6"),
      "[guide](https://github.com/Ddupasquier/rehearsal-vscode/blob/main/docs/extension-guide.md)",
      "![Marketplace](https://img.shields.io/visual-studio-marketplace/v/rehearsal-db.rehearsal-db)",
    ].join("\n");
    expect(() => assertReadmeLinksPinned(readme, "1.4.6")).not.toThrow();
    expect(() => assertReadmeLinksPinned("No images.", "1.4.6")).not.toThrow();
  });

  it.each([
    ["an image", image("HEAD")],
    [
      "a link",
      "[guide](https://github.com/Ddupasquier/rehearsal-vscode/blob/HEAD/docs/extension-guide.md)",
    ],
  ])("refuses %s that follows HEAD", (_, line) => {
    expect(() => assertReadmeLinksPinned(line, "1.4.6")).toThrow(
      "links through HEAD instead of the v1.4.6 tag",
    );
  });

  it.each([
    ["another release's tag", image("v1.4.5")],
    ["a branch", image("main")],
    ["a version the shell did not fill in", image("v$npm_package_version")],
  ])("refuses an image at %s", (_, line) => {
    expect(() => assertReadmeLinksPinned(line, "1.4.6")).toThrow(
      "do not load from the v1.4.6 tag",
    );
  });

  it("packages with the README pointed at the version's tag", () => {
    const manifest = JSON.parse(
      readFileSync(resolve(__dirname, "../../package.json"), "utf8"),
    ) as { scripts: Record<string, string> };
    expect(manifest.scripts["package:vsix"]).toContain(
      "vsce package --githubBranch v$npm_package_version",
    );
  });
});

describe("private VSIX verifier CLI selection", () => {
  it("requires the exact installed version after an upgrade or rollback", () => {
    expect(() =>
      verifyInstalledIdentity(
        "rehearsal-db.rehearsal-db@0.1.30\n",
        "rehearsal-db.rehearsal-db@0.1.30",
      ),
    ).not.toThrow();
    expect(() =>
      verifyInstalledIdentity(
        "rehearsal-db.rehearsal-db@0.1.30\n",
        "rehearsal-db.rehearsal-db@0.1.29",
      ),
    ).toThrow("unexpected identity/version");
    expect(() =>
      verifyInstalledIdentity(
        "other.rehearsal-db@0.1.29\n",
        "rehearsal-db.rehearsal-db@0.1.29",
      ),
    ).toThrow("unexpected identity/version");
  });
  it.each([undefined, "", "1"])(
    "ignores inherited marker/default %s",
    (value) => {
      expect(resolveVerificationVsCodeCli(value)).toBe("code");
    },
  );
  it.each([
    "/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code",
    "/owned/code-wrapper",
    "code-insiders",
  ])("preserves explicit executable override %s", (value) => {
    expect(resolveVerificationVsCodeCli(value)).toBe(value);
  });
});
