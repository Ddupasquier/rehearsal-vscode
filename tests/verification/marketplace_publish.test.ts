import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  MARKETPLACE_REPOSITORY,
  marketplaceRelease,
  marketplaceRequest,
  validateMarketplaceAncestry,
  validateMarketplaceManifest,
  verifyMarketplaceChecksum,
} from "../../scripts/release/marketplace.js";

const commit = "a".repeat(40),
  sha256 = "b".repeat(64);
const environment = {
  GITHUB_ACTIONS: "true",
  GITHUB_EVENT_NAME: "workflow_dispatch",
  GITHUB_REPOSITORY: MARKETPLACE_REPOSITORY,
  GITHUB_SERVER_URL: "https://github.com",
  GITHUB_API_URL: "https://api.github.com",
  GITHUB_REF: "refs/heads/main",
  GITHUB_REF_PROTECTED: "true",
  GITHUB_WORKFLOW_REF: `${MARKETPLACE_REPOSITORY}/.github/workflows/publish.yml@refs/heads/main`,
  GITHUB_SHA: commit,
  GITHUB_WORKFLOW_SHA: commit,
};
const event = () => ({
  repository: {
    full_name: MARKETPLACE_REPOSITORY,
    private: false,
    fork: false,
  },
  inputs: { release_tag: "v1.0.0", expected_sha256: sha256 },
});
const request = () => marketplaceRequest(environment, event(), commit);
const asset = (name: string, id: number, size: number) => ({
  name,
  id,
  size,
  state: "uploaded",
  browser_download_url: `https://github.com/${MARKETPLACE_REPOSITORY}/releases/download/v1.0.0/${name}`,
});
const release = () => ({
  id: 100,
  tag_name: "v1.0.0",
  draft: false,
  prerelease: false,
  html_url: `https://github.com/${MARKETPLACE_REPOSITORY}/releases/tag/v1.0.0`,
  published_at: "2026-12-03T00:00:00Z",
  assets: [
    asset("rehearsal-db-1.0.0.vsix", 1, 308191),
    asset("SHA256SUMS", 2, 90),
  ],
});

const { getOIDCCredential } = createRequire(__filename)(
  "@vscode/vsce/out/oidc",
) as {
  getOIDCCredential(
    publisher: string,
    options: {
      environment: NodeJS.ProcessEnv;
      request(
        url: string,
        options: {
          method: string;
          headers: Record<string, string>;
          body?: string;
        },
      ): Promise<{
        statusCode: number;
        statusMessage: string;
        readBody(): Promise<string>;
      }>;
    },
  ): Promise<string>;
};

describe("Marketplace publication authorization", () => {
  it("accepts a pinned stable release only from the canonical protected-main workflow", () => {
    expect(request()).toEqual({
      tag: "v1.0.0",
      version: "1.0.0",
      sha256,
      workflowCommit: commit,
    });
  });
  it.each([
    { GITHUB_EVENT_NAME: "release" },
    { GITHUB_EVENT_NAME: "pull_request_target" },
    { GITHUB_REPOSITORY: "other/rehearsal-vscode" },
    { GITHUB_REF: "refs/heads/feature" },
    { GITHUB_REF: "refs/tags/v1.0.0" },
    { GITHUB_REF_PROTECTED: "false" },
    {
      GITHUB_WORKFLOW_REF: `${MARKETPLACE_REPOSITORY}/.github/workflows/other.yml@refs/heads/main`,
    },
    { GITHUB_WORKFLOW_SHA: "c".repeat(40) },
    { GITHUB_SHA: "c".repeat(40) },
    { GITHUB_SERVER_URL: "https://example.invalid" },
    { GITHUB_API_URL: "https://example.invalid" },
  ])("rejects untrusted workflow context %j", (change) => {
    expect(() =>
      marketplaceRequest({ ...environment, ...change }, event(), commit),
    ).toThrow();
  });
  it.each(["v0.1.33", "v1.0.0-rc.1", "v01.0.0", "1.0.0", "v1.0.0/../../other"])(
    "rejects an unsupported release selector %s",
    (release_tag) => {
      const payload = event();
      payload.inputs.release_tag = release_tag;
      expect(() => marketplaceRequest(environment, payload, commit)).toThrow();
    },
  );
  it.each(["", "b".repeat(63), "B".repeat(64), `${sha256}\n`])(
    "requires an exact qualified digest %j",
    (expected_sha256) => {
      const payload = event();
      payload.inputs.expected_sha256 = expected_sha256;
      expect(() => marketplaceRequest(environment, payload, commit)).toThrow();
    },
  );
  it("rejects a fork or mismatched event repository independently from environment variables", () => {
    for (const repository of [
      { full_name: "other/repository", private: false, fork: false },
      { full_name: MARKETPLACE_REPOSITORY, private: false, fork: true },
    ])
      expect(() =>
        marketplaceRequest(environment, { ...event(), repository }, commit),
      ).toThrow();
  });
});

describe("Exact public release boundary", () => {
  it.each(["ahead", "identical"])(
    "accepts only confirmed protected-main ancestry (%s)",
    (status) => {
      expect(() =>
        validateMarketplaceAncestry({ protected: true }, commit, {
          status,
          base_commit: { sha: commit },
          merge_base_commit: { sha: commit },
        }),
      ).not.toThrow();
    },
  );
  it("rejects unprotected, diverged or mismatched source ancestry", () => {
    const comparison = {
      status: "ahead",
      base_commit: { sha: commit },
      merge_base_commit: { sha: commit },
    };
    expect(() =>
      validateMarketplaceAncestry({ protected: false }, commit, comparison),
    ).toThrow();
    for (const change of [
      { status: "behind" },
      { status: "diverged" },
      { base_commit: { sha: "c".repeat(40) } },
      { merge_base_commit: { sha: "c".repeat(40) } },
    ])
      expect(() =>
        validateMarketplaceAncestry({ protected: true }, commit, {
          ...comparison,
          ...change,
        }),
      ).toThrow();
  });
  it("retains exact release and asset identities and sizes", () => {
    expect(marketplaceRelease(release(), request())).toEqual({
      releaseId: 100,
      archiveId: 1,
      archiveSize: 308191,
      checksumId: 2,
      checksumSize: 90,
    });
  });
  it.each([
    { draft: true },
    { prerelease: true },
    { tag_name: "v1.0.1" },
    { html_url: "https://example.invalid" },
    { published_at: null },
    { id: 0 },
  ])("rejects unpublished or mismatched release metadata %j", (change) => {
    expect(() =>
      marketplaceRelease({ ...release(), ...change }, request()),
    ).toThrow();
  });
  it.each([
    { name: "other-1.0.0.vsix" },
    { state: "new" },
    { size: 0 },
    { size: 9 * 1024 * 1024 },
    { browser_download_url: "https://example.invalid/rehearsal-db-1.0.0.vsix" },
    { digest: `sha256:${"c".repeat(64)}` },
  ])("rejects an unsafe archive asset %j", (change) => {
    const metadata = release();
    metadata.assets[0] = { ...metadata.assets[0]!, ...change };
    expect(() => marketplaceRelease(metadata, request())).toThrow();
  });
  it("rejects missing, duplicate and unexpected assets", () => {
    const metadata = release();
    for (const assets of [
      [metadata.assets[0]],
      [metadata.assets[0], metadata.assets[0]],
      [...metadata.assets, asset("unreviewed.vsix", 3, 20)],
    ])
      expect(() =>
        marketplaceRelease({ ...metadata, assets }, request()),
      ).toThrow();
  });
  it("binds the checksum to one exact filename without command or path interpretation", () => {
    expect(() =>
      verifyMarketplaceChecksum(
        `${sha256}  rehearsal-db-1.0.0.vsix\n`,
        "rehearsal-db-1.0.0.vsix",
        sha256,
      ),
    ).not.toThrow();
    for (const checksum of [
      `${sha256}  other.vsix\n`,
      `${"c".repeat(64)}  rehearsal-db-1.0.0.vsix\n`,
      `${sha256}  rehearsal-db-1.0.0.vsix\nextra\n`,
    ])
      expect(() =>
        verifyMarketplaceChecksum(checksum, "rehearsal-db-1.0.0.vsix", sha256),
      ).toThrow();
  });
  it("requires stable free canonical metadata without changing its license or identity", () => {
    const manifest = {
      publisher: "rehearsal-db",
      name: "rehearsal-db",
      version: "1.0.0",
      preview: false,
      private: true,
      pricing: "Free",
      license: "SEE LICENSE IN LICENSE",
    };
    expect(() => validateMarketplaceManifest(manifest, "1.0.0")).not.toThrow();
    for (const change of [
      { publisher: "other" },
      { name: "rehearsal" },
      { version: "1.0.1" },
      { preview: true },
      { private: false },
      { pricing: "Trial" },
      { license: "other" },
    ])
      expect(() =>
        validateMarketplaceManifest({ ...manifest, ...change }, "1.0.0"),
      ).toThrow();
  });
});

describe("Trusted Publishing workflow contract", () => {
  it("uses the actual locked client's current federated exchange without a saved token", async () => {
    const request = vi.fn(
      async (_url: string, options: { method: string }) => ({
        statusCode: 200,
        statusMessage: "OK",
        readBody: async () =>
          JSON.stringify(
            options.method === "GET"
              ? { value: "synthetic-oidc-jwt" }
              : { credential: "synthetic-marketplace-credential" },
          ),
      }),
    );
    await expect(
      getOIDCCredential("rehearsal-db", {
        environment: {
          GITHUB_ACTIONS: "true",
          ACTIONS_ID_TOKEN_REQUEST_URL:
            "https://example.invalid/oidc?request=fixture",
          ACTIONS_ID_TOKEN_REQUEST_TOKEN: "synthetic-github-credential",
        },
        request,
      }),
    ).resolves.toBe("synthetic-marketplace-credential");
    expect(request).toHaveBeenCalledTimes(2);
    expect(
      new URL(request.mock.calls[0]![0]).searchParams.get("audience"),
    ).toBe("marketplace.visualstudio.com");
    expect(request).toHaveBeenLastCalledWith(
      "https://marketplace.visualstudio.com/_apis/gallery/token?api-version=7.2-preview.1",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "FederatedToken synthetic-oidc-jwt",
        }),
        body: JSON.stringify({ publisherName: "rehearsal-db" }),
      }),
    );
  });
  it("does not fall back to a saved token when the OIDC provider fails", async () => {
    const request = vi.fn(async () => ({
      statusCode: 500,
      statusMessage: "Unavailable",
      readBody: async () => "",
    }));
    await expect(
      getOIDCCredential("rehearsal-db", {
        environment: {
          GITHUB_ACTIONS: "true",
          ACTIONS_ID_TOKEN_REQUEST_URL: "https://example.invalid/oidc",
          ACTIONS_ID_TOKEN_REQUEST_TOKEN: "synthetic-github-credential",
          VSCE_PAT: "synthetic-unused-token",
        },
        request,
      }),
    ).rejects.toThrow("GitHub Actions OIDC token request failed");
    expect(request).toHaveBeenCalledOnce();
  });
  it("publishes only an existing verified archive through a restricted environment and OIDC", () => {
    const workflow = readFileSync(
      resolve(__dirname, "../../.github/workflows/publish.yml"),
      "utf8",
    );
    const prepare = workflow.slice(
        workflow.indexOf("\n  prepare:"),
        workflow.indexOf("\n  publish:"),
      ),
      publish = workflow.slice(workflow.indexOf("\n  publish:"));
    expect(workflow).toContain("workflow_dispatch:");
    expect(workflow).not.toMatch(
      /\n  (?:release|pull_request|pull_request_target|push):/u,
    );
    expect(prepare).not.toContain("id-token:");
    expect(publish).toContain("environment: marketplace");
    expect(publish).toContain("id-token: write");
    expect(publish).toContain("contents: read");
    expect(workflow).toContain("cancel-in-progress: false");
    expect(workflow).toContain("github.ref_protected");
    expect(
      workflow.match(/ref: \$\{\{ github.workflow_sha \}\}/gu),
    ).toHaveLength(2);
    expect(workflow).toContain("marketplace.ts prepare");
    expect(workflow).toContain("marketplace.ts verify");
    expect(workflow).toContain(
      "npx --no-install vsce publish --oidc --packagePath",
    );
    expect(workflow).not.toContain("secrets.");
    expect(workflow).not.toContain("actions: write");
    expect(workflow).not.toMatch(
      /npm run (?:build|package:vsix)|vsce package|--pat\b/u,
    );
    const manifest = JSON.parse(
        readFileSync(resolve(__dirname, "../../package.json"), "utf8"),
      ),
      lock = JSON.parse(
        readFileSync(resolve(__dirname, "../../package-lock.json"), "utf8"),
      );
    expect(manifest.devDependencies["@vscode/vsce"]).toBe("4.1.1");
    expect(lock.packages["node_modules/@vscode/vsce"].version).toBe("4.1.1");
  });
});
