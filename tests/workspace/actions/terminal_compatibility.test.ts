import { describe, expect, it } from "vitest";
import {
  shellIntegrationCause,
  shellIntegrationCauseText,
} from "../../../src/workspace/actions/terminal_compatibility.js";

const settings = (values: Record<string, unknown>) => ({
  get: (key: string) => values[key],
});

describe("shell integration cause", () => {
  it("names a default profile that runs the shell with -c", () => {
    for (const args of [
      ["-l", "-c", "source nvm.sh && exec /bin/zsh -l"],
      ["-lc", "exec zsh"],
      "-c",
      ["-NoLogo", "-Command", "pwsh"],
    ])
      expect(
        shellIntegrationCause(
          settings({
            "defaultProfile.osx": "zsh (nvm)",
            "profiles.osx": { "zsh (nvm)": { path: "/bin/zsh", args } },
          }),
          "darwin",
        ),
      ).toEqual({ kind: "command_profile", profile: "zsh (nvm)" });
    expect(
      shellIntegrationCause(
        settings({
          "defaultProfile.linux": "bash",
          "profiles.linux": { bash: { path: "bash", args: ["-c", "bash"] } },
        }),
        "linux",
      ),
    ).toEqual({ kind: "command_profile", profile: "bash" });
  });

  it("names the disabled setting before any profile", () => {
    expect(
      shellIntegrationCause(
        settings({
          "shellIntegration.enabled": false,
          "defaultProfile.osx": "zsh",
          "profiles.osx": { zsh: { path: "/bin/zsh", args: ["-c", "zsh"] } },
        }),
        "darwin",
      ),
    ).toEqual({ kind: "disabled" });
  });

  it("does not blame a profile without -c or one it cannot read", () => {
    for (const values of [
      {},
      { "defaultProfile.osx": "zsh" },
      { "defaultProfile.osx": "zsh", "profiles.osx": [] },
      {
        "defaultProfile.osx": "zsh",
        "profiles.osx": { zsh: { path: "/bin/zsh", args: ["-l", "-i"] } },
      },
      {
        "defaultProfile.osx": "pwsh",
        "profiles.osx": {
          pwsh: { path: "pwsh", args: ["-ExecutionPolicy", "Bypass"] },
        },
      },
      {
        "defaultProfile.osx": "toString",
        "profiles.osx": {},
      },
      { "defaultProfile.osx": "zsh", "profiles.osx": { zsh: null } },
    ])
      expect(shellIntegrationCause(settings(values), "darwin")).toEqual({
        kind: "not_installed",
      });
    expect(shellIntegrationCause(settings({}), "aix")).toEqual({
      kind: "not_installed",
    });
  });

  it("keeps a profile name readable and free of control characters", () => {
    const name = `zsh\u001b[31m${"x".repeat(80)}`;
    const cause = shellIntegrationCause(
      settings({
        "defaultProfile.osx": name,
        "profiles.osx": { [name]: { args: ["-c", "zsh"] } },
      }),
      "darwin",
    );
    expect(cause.kind).toBe("command_profile");
    const profile = cause.kind === "command_profile" ? cause.profile : "";
    expect(profile).not.toMatch(/[\x00-\x1f\x7f]/u);
    expect(profile).toHaveLength(60);
    expect(profile.endsWith("…")).toBe(true);
  });

  it("explains each cause in one sentence", () => {
    expect(shellIntegrationCauseText({ kind: "disabled" })).toBe(
      "The terminal.integrated.shellIntegration.enabled setting turns it off.",
    );
    expect(
      shellIntegrationCauseText({ kind: "command_profile", profile: "zsh" }),
    ).toBe(
      'The default terminal profile "zsh" starts the shell with -c, and VS Code cannot add shell integration to a shell started that way.',
    );
    expect(shellIntegrationCauseText({ kind: "not_installed" })).toContain(
      "startup file",
    );
  });
});
