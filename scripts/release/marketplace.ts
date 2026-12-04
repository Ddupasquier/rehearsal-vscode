import { deepStrictEqual } from "node:assert";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstat, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { isAbsolute, join, resolve } from "node:path";
import { validateExtensionUpdateArtifact } from "../../src/updates/automatic/extension_update_artifact.js";
import { isPublishedVersion } from "../../src/updates/advisory/update_advisory.js";

export const MARKETPLACE_REPOSITORY = "Ddupasquier/rehearsal-vscode";
const repositoryUrl = `https://github.com/${MARKETPLACE_REPOSITORY}`;
const workflowRef = `${MARKETPLACE_REPOSITORY}/.github/workflows/publish.yml@refs/heads/main`;
const digestPattern = /^[a-f0-9]{64}$/u;
const commitPattern = /^[a-f0-9]{40}$/u;
const archiveLimit = 8 * 1024 * 1024;
const checksumLimit = 8 * 1024;
function fail(message: string): never {
  throw new Error(message);
}
const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : fail("Invalid publication metadata.");

export interface MarketplaceRequest {
  readonly tag: string;
  readonly version: string;
  readonly sha256: string;
  readonly workflowCommit: string;
}

/** Only the protected-main dispatch can reach the configured publisher environment. */
export function marketplaceRequest(
  environment: NodeJS.ProcessEnv,
  event: unknown,
  checkoutCommit: string,
): MarketplaceRequest {
  const payload = record(event),
    repository = record(payload.repository),
    inputs = record(payload.inputs);
  const tag = inputs.release_tag,
    sha256 = inputs.expected_sha256;
  if (
    environment.GITHUB_ACTIONS !== "true" ||
    environment.GITHUB_EVENT_NAME !== "workflow_dispatch" ||
    environment.GITHUB_REPOSITORY !== MARKETPLACE_REPOSITORY ||
    repository.full_name !== MARKETPLACE_REPOSITORY ||
    repository.private !== false ||
    repository.fork !== false ||
    environment.GITHUB_SERVER_URL !== "https://github.com" ||
    environment.GITHUB_API_URL !== "https://api.github.com" ||
    environment.GITHUB_REF !== "refs/heads/main" ||
    environment.GITHUB_REF_PROTECTED !== "true" ||
    environment.GITHUB_WORKFLOW_REF !== workflowRef ||
    !commitPattern.test(checkoutCommit) ||
    checkoutCommit !== environment.GITHUB_SHA ||
    checkoutCommit !== environment.GITHUB_WORKFLOW_SHA ||
    typeof tag !== "string" ||
    !tag.startsWith("v") ||
    !isPublishedVersion(tag.slice(1)) ||
    !/^1\.\d+\.\d+$/u.test(tag.slice(1)) ||
    typeof sha256 !== "string" ||
    !digestPattern.test(sha256)
  )
    return fail(
      "Publication requires the canonical protected-main workflow and a stable release/hash.",
    );
  return { tag, version: tag.slice(1), sha256, workflowCommit: checkoutCommit };
}

export interface MarketplaceRelease {
  readonly releaseId: number;
  readonly archiveId: number;
  readonly archiveSize: number;
  readonly checksumId: number;
  readonly checksumSize: number;
}

export function marketplaceRelease(
  value: unknown,
  request: MarketplaceRequest,
): MarketplaceRelease {
  const release = record(value);
  if (
    !Number.isSafeInteger(release.id) ||
    Number(release.id) <= 0 ||
    release.tag_name !== request.tag ||
    release.html_url !== `${repositoryUrl}/releases/tag/${request.tag}` ||
    release.draft !== false ||
    release.prerelease !== false ||
    typeof release.published_at !== "string" ||
    !Number.isFinite(Date.parse(release.published_at)) ||
    !Array.isArray(release.assets) ||
    release.assets.length !== 2
  )
    return fail(
      "A public stable release with exactly the reviewed VSIX and checksums is required.",
    );
  const asset = (name: string, limit: number) => {
    const matches = (release.assets as unknown[])
      .map(record)
      .filter((item) => item.name === name);
    if (matches.length !== 1) return fail("Unexpected release assets.");
    const item = matches[0]!;
    if (
      !Number.isSafeInteger(item.id) ||
      Number(item.id) <= 0 ||
      !Number.isSafeInteger(item.size) ||
      Number(item.size) <= 0 ||
      Number(item.size) > limit ||
      item.state !== "uploaded" ||
      item.browser_download_url !==
        `${repositoryUrl}/releases/download/${request.tag}/${name}` ||
      (item.digest !== null &&
        item.digest !== undefined &&
        (typeof item.digest !== "string" ||
          !/^sha256:[a-f0-9]{64}$/u.test(item.digest)))
    )
      return fail("Release asset identity or size is invalid.");
    if (
      name.endsWith(".vsix") &&
      item.digest &&
      item.digest !== `sha256:${request.sha256}`
    )
      return fail(
        "The release asset digest differs from the qualified checksum.",
      );
    return { id: Number(item.id), size: Number(item.size) };
  };
  const archive = asset(`rehearsal-db-${request.version}.vsix`, archiveLimit),
    checksum = asset("SHA256SUMS", checksumLimit);
  return {
    releaseId: Number(release.id),
    archiveId: archive.id,
    archiveSize: archive.size,
    checksumId: checksum.id,
    checksumSize: checksum.size,
  };
}

export function validateMarketplaceManifest(
  value: unknown,
  version: string,
): void {
  const manifest = record(value);
  if (
    manifest.publisher !== "rehearsal-db" ||
    manifest.name !== "rehearsal-db" ||
    manifest.version !== version ||
    manifest.preview !== false ||
    manifest.private !== true ||
    manifest.pricing !== "Free" ||
    manifest.license !== "SEE LICENSE IN LICENSE"
  )
    fail("The archive must retain the canonical free stable Starter identity.");
}

export function validateMarketplaceAncestry(
  branch: unknown,
  source: string,
  comparison: unknown,
): void {
  const protectedBranch = record(branch),
    result = record(comparison);
  if (
    protectedBranch.protected !== true ||
    !commitPattern.test(source) ||
    !["ahead", "identical"].includes(String(result.status)) ||
    record(result.base_commit).sha !== source ||
    record(result.merge_base_commit).sha !== source
  )
    fail("The release tag must be an ancestor of protected main.");
}

export function verifyMarketplaceChecksum(
  checksums: string,
  filename: string,
  expected: string,
): void {
  if (
    !digestPattern.test(expected) ||
    checksums !== `${expected}  ${filename}\n`
  )
    fail("SHA256SUMS does not match the exact qualified VSIX.");
}

const command = (executable: string, args: readonly string[]) =>
  execFileSync(executable, [...args], {
    encoding: "utf8",
    timeout: 120_000,
    maxBuffer: 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
const api = (path: string): unknown =>
  JSON.parse(command("gh", ["api", `repos/${MARKETPLACE_REPOSITORY}/${path}`]));
const boundedFile = async (path: string, limit: number) => {
  const stat = await lstat(path);
  if (
    !stat.isFile() ||
    stat.isSymbolicLink() ||
    stat.size <= 0 ||
    stat.size > limit
  )
    return fail("A bounded regular publication file is required.");
  const bytes = await readFile(path);
  if (bytes.length !== stat.size)
    return fail("Publication file changed while reading.");
  return bytes;
};

async function main(): Promise<void> {
  const phase = process.argv[2];
  if (!["prepare", "verify"].includes(phase ?? "") || process.argv.length !== 3)
    fail("Use prepare or verify for the exact release archive.");
  const request = marketplaceRequest(
    process.env,
    JSON.parse(
      (
        await boundedFile(process.env.GITHUB_EVENT_PATH ?? "", 1024 * 1024)
      ).toString("utf8"),
    ),
    command("git", ["rev-parse", "HEAD"]),
  );
  const branch = record(api("branches/main"));
  if (branch.protected !== true)
    fail("The publication branch must remain protected.");
  const source = record(api(`commits/${request.tag}`)).sha;
  if (typeof source !== "string" || !commitPattern.test(source))
    fail("Invalid release tag commit.");
  const mainCommit = record(branch.commit).sha;
  if (typeof mainCommit !== "string" || !commitPattern.test(mainCommit))
    fail("Invalid protected-main commit.");
  const comparison = record(api(`compare/${source}...${mainCommit}`));
  validateMarketplaceAncestry(branch, source, comparison);
  const release = marketplaceRelease(
    api(`releases/tags/${request.tag}`),
    request,
  );
  const expectedManifest = JSON.parse(
    command("git", ["show", `${source}:package.json`]),
  );
  validateMarketplaceManifest(expectedManifest, request.version);
  const temporary = process.env.RUNNER_TEMP;
  if (
    !temporary ||
    !isAbsolute(temporary) ||
    (await realpath(temporary)) !== resolve(temporary)
  )
    fail("An owned runner temporary directory is required.");
  const directory = join(temporary, "marketplace-vsix");
  if (phase === "prepare") {
    await mkdir(directory);
    command("gh", [
      "release",
      "download",
      request.tag,
      "--repo",
      MARKETPLACE_REPOSITORY,
      "--pattern",
      `rehearsal-db-${request.version}.vsix`,
      "--pattern",
      "SHA256SUMS",
      "--dir",
      directory,
    ]);
  }
  if ((await realpath(directory)) !== directory)
    fail("Publication directory must not be redirected.");
  const filename = `rehearsal-db-${request.version}.vsix`,
    path = join(directory, filename);
  const archive = await boundedFile(path, archiveLimit),
    checksums = await boundedFile(join(directory, "SHA256SUMS"), checksumLimit);
  if (
    archive.length !== release.archiveSize ||
    checksums.length !== release.checksumSize
  )
    fail("Downloaded asset sizes differ from the public release.");
  verifyMarketplaceChecksum(
    checksums.toString("utf8"),
    filename,
    request.sha256,
  );
  const engines = record(record(expectedManifest).engines);
  const minimumCode =
    typeof engines.vscode === "string"
      ? /^\^(1\.\d+\.\d+)$/u.exec(engines.vscode)?.[1]
      : undefined;
  if (!minimumCode) fail("Unknown editor compatibility metadata.");
  validateExtensionUpdateArtifact(archive, request.version, request.sha256, {
    nodeVersion: process.versions.node,
    vscodeVersion: minimumCode,
  });
  const packagedManifest = JSON.parse(
    command("unzip", ["-p", path, "extension/package.json"]),
  );
  validateMarketplaceManifest(packagedManifest, request.version);
  try {
    deepStrictEqual(packagedManifest, expectedManifest);
  } catch {
    fail("Packaged metadata differs from the reviewed release source.");
  }
  const xml = command("unzip", ["-p", path, "extension.vsixmanifest"]);
  const galleryFlags = [
    ...xml.matchAll(/<GalleryFlags>([^<>]*)<\/GalleryFlags>/gu),
  ];
  if (galleryFlags.length !== 1 || galleryFlags[0]![1] !== "Public")
    fail("The published archive must be public and non-preview.");
  const proof = { ...request, ...release, source };
  const proofPath = join(directory, "publication.json");
  if (phase === "prepare")
    await writeFile(proofPath, JSON.stringify(proof), { flag: "wx" });
  else {
    try {
      deepStrictEqual(
        JSON.parse((await boundedFile(proofPath, 8192)).toString("utf8")),
        proof,
      );
    } catch {
      fail("The release/tag/asset identity changed after preparation.");
    }
  }
  console.log(
    JSON.stringify({
      status: "verified",
      tag: request.tag,
      source,
      sha256: createHash("sha256").update(archive).digest("hex"),
      bytes: archive.length,
      scope: "Existing qualified archive only; no build or installation",
    }),
  );
}

if (require.main === module)
  void main().catch(() => {
    console.error(
      "Marketplace publication verification failed; no publish was attempted.",
    );
    process.exitCode = 1;
  });
