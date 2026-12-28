import { describe, expect, it } from "vitest";
import type { ProjectSnapshot } from "../../../src/workspace/inspection/project_snapshot.js";
import {
  parseAuthenticationReview,
  parseBaselineScopeReview,
} from "../../../src/review/contracts/review_contract.js";
import {
  renderAuthenticationReview,
  renderBaselineScopeReview,
} from "../../../src/review/panels/review_view.js";

const snapshot = (): ProjectSnapshot => ({
  workspaceName: "example",
  workspaceRoot: "/private/example",
  availability: "ready",
});
describe("baseline and auth review presentation", () => {
  it("gives usable legacy/empty guidance without guessed facts", () => {
    expect(renderBaselineScopeReview(snapshot())).toContain(
      "No verified baseline yet",
    );
    expect(renderAuthenticationReview(snapshot())).toContain("unavailable");
    expect(renderAuthenticationReview(snapshot())).not.toContain(
      "login passed",
    );
  });
  it("shows privacy policy decisions and exclusion warnings with no row/recipe values", () => {
    const review = parseBaselineScopeReview({
      schemaVersion: 1,
      provider: "supabase",
      policy: { version: 2, sha256: "a".repeat(64), state: "baseline-bound" },
      tables: [
        {
          schema: "app",
          name: "widgets",
          included: true,
          rowCount: 5,
          columnCount: 1,
          relationshipCount: 1,
          identityColumnCount: 0,
          transformations: {
            KEEP: 0,
            PSEUDONYMIZE: 1,
            REPLACE: 0,
            EXCLUDE: 0,
            DERIVE: 0,
          },
        },
      ],
      relationships: {
        declaredCount: 1,
        excludedReferenceCount: 1,
        verification: "declared-not-runtime-verified",
      },
      storage: { assetCount: 0, bytes: 0, buckets: [] },
      decisions: {
        sourcePermission: "configured-not-contacted",
        identityHandling: "no-association-policy",
        replacement: "separate-core-confirmation",
      },
      privacy: {
        rowValuesIncluded: false,
        credentialsIncluded: false,
        sourceContacted: false,
      },
    });
    const html = renderBaselineScopeReview({
      ...snapshot(),
      baseline: {
        generationId: "generation",
        createdAt: null,
        rowCount: 5,
        tableCount: 1,
        migrationCount: 1,
        verification: "checksums_verified",
        review,
      },
    });
    expect(html).toContain("app.widgets");
    expect(html).toContain("1 declared reference points to excluded tables");
    expect(html).toContain("did not contact or authorize a source");
    expect(html).toContain(
      "Replacing the baseline is a separate step that Core asks you to confirm",
    );
    // The privacy rules fingerprint is short on the page, with the whole value behind Copy.
    expect(html).toContain(
      `<code title="${"a".repeat(64)}">${"a".repeat(12)}…</code>`,
    );
    expect(html).toContain(
      'aria-label="Copy the full privacy rules fingerprint"',
    );
    expect(html.replaceAll(/<[^>]*>/gu, "")).not.toContain("a".repeat(64));
    expect(html).toContain("Version 2 · tied to this baseline");
    expect(html).not.toContain("baseline-bound");
    expect(html).not.toContain("SHA-256</dt>");
    expect(html).toMatch(
      /<div class="readiness-summary">\s+<span>1 included table<\/span>\s+<span>0 excluded tables<\/span>\s+<span>1 schema<\/span>\s+<\/div>/u,
    );
    expect(html).not.toContain("/private");
  });
  it.each([
    [
      0,
      "0 declared columns",
      "0 baseline rows",
      "0 files · 0 bytes · 0 buckets",
    ],
    [1, "1 declared column", "1 baseline row", "1 file · 1 byte · 1 bucket"],
    [
      2,
      "2 declared columns",
      "2 baseline rows",
      "2 files · 2 bytes · 2 buckets",
    ],
  ])("counts %i as %s, %s and %s", (count, columns, rows, storage) => {
    const review = parseBaselineScopeReview({
      schemaVersion: 1,
      provider: "supabase",
      policy: { version: 2, sha256: "a".repeat(64), state: "baseline-bound" },
      tables: [
        {
          schema: "app",
          name: "widgets",
          included: true,
          rowCount: count,
          columnCount: count,
          relationshipCount: count,
          identityColumnCount: 0,
          transformations: {
            KEEP: 0,
            PSEUDONYMIZE: count,
            REPLACE: 0,
            EXCLUDE: 0,
            DERIVE: 0,
          },
        },
      ],
      relationships: {
        declaredCount: count,
        excludedReferenceCount: count,
        verification: "declared-not-runtime-verified",
      },
      storage: {
        assetCount: count,
        bytes: count,
        buckets: Array.from({ length: count }, (_, index) => ({
          name: `bucket-${index}`,
          assetCount: 1,
          bytes: 1,
        })),
      },
      decisions: {
        sourcePermission: "configured-not-contacted",
        identityHandling: "no-association-policy",
        replacement: "separate-core-confirmation",
      },
      privacy: {
        rowValuesIncluded: false,
        credentialsIncluded: false,
        sourceContacted: false,
      },
    });
    const html = renderBaselineScopeReview({
      ...snapshot(),
      baseline: {
        generationId: "generation",
        createdAt: null,
        rowCount: count,
        tableCount: 1,
        migrationCount: 1,
        verification: "checksums_verified",
        review,
      },
    });
    expect(html).toContain(`Included · ${columns}</small>`);
    expect(html).toContain(`<b>${rows}</b>`);
    expect(html).toContain(`<dd>${storage}</dd>`);
    expect(html.includes("<span>1 file · 1 byte</span>")).toBe(count > 0);
    expect(html.includes(" to excluded tables. Review the privacy rules")).toBe(
      count > 0,
    );
    if (count > 0)
      expect(html).toContain(
        count === 1
          ? "Review needed: 1 declared reference points to excluded tables."
          : "Review needed: 2 declared references point to excluded tables.",
      );
  });
  it("makes provider, MFA and identity review distinct from login proof", () => {
    const review = parseAuthenticationReview({
      schemaVersion: 1,
      target: "supabase",
      providers: [
        { name: "google", enabled: false, source: "template", supported: true },
      ],
      callback: null,
      identityAssociation: "not-configured",
      mfa: {
        totpEnrollment: true,
        totpVerification: null,
        enforcement: "application-owned-not-verified",
      },
      verification: "configuration-only",
      privacy: {
        credentialsIncluded: false,
        environmentFilesRead: false,
        authenticationAttempted: false,
      },
    });
    const html = renderAuthenticationReview({
      ...snapshot(),
      authenticationReview: review,
    });
    expect(html).toContain("Disabled");
    expect(html).toContain("Not determined");
    expect(html).toContain("account blocking");
    expect(html).toContain("reset");
    expect(html).toContain("does not prove enforcement");
    expect(html).toContain(
      "Core derives this endpoint from the local Auth API",
    );
    expect(html).toContain("Review application return paths separately");
    expect(html).not.toContain("login passed");
  });
  it("does not pretend PostgreSQL provides native Supabase authentication", () => {
    const review = parseAuthenticationReview({
      schemaVersion: 1,
      target: "postgresql",
      providers: [],
      callback: null,
      identityAssociation: "not-configured",
      mfa: {
        totpEnrollment: null,
        totpVerification: null,
        enforcement: "application-owned-not-verified",
      },
      verification: "configuration-only",
      privacy: {
        credentialsIncluded: false,
        environmentFilesRead: false,
        authenticationAttempted: false,
      },
    });
    expect(
      renderAuthenticationReview({
        ...snapshot(),
        authenticationReview: review,
      }),
    ).toContain("no native Supabase Auth service");
  });
});
