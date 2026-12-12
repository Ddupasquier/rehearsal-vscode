/** Why a project terminal ran without VS Code shell integration, and what the dashboard says. */

export const SHELL_INTEGRATION_GUIDE_URL =
  "https://code.visualstudio.com/docs/terminal/shell-integration#_manual-installation";

export type ShellIntegrationCause =
  | { readonly kind: "disabled" }
  | { readonly kind: "command_profile"; readonly profile: string }
  | { readonly kind: "not_installed" };

/** Reads `terminal.integrated` settings, as `WorkspaceConfiguration.get` does. */
export interface TerminalSettings {
  get(section: string): unknown;
}

const PROFILE_PLATFORMS: Partial<Record<NodeJS.Platform, string>> = {
  darwin: "osx",
  linux: "linux",
  win32: "windows",
};

// `-c`, or a short-option cluster such as `-lc`, runs one command string;
// PowerShell spells it `-Command`. VS Code adds no shell integration to either.
const runsCommandString = (argument: unknown): boolean =>
  typeof argument === "string" &&
  (/^-[a-z]{0,3}c[a-z]{0,3}$/u.test(argument) ||
    /^-(?:command|encodedcommand)$/iu.test(argument));

const profileLabel = (name: string): string => {
  const clean = name.replace(/[\x00-\x1f\x7f]/gu, "").trim();
  return clean.length > 60 ? `${clean.slice(0, 59)}…` : clean;
};

/** The likely cause, from the settings the project's new terminals start with. */
export const shellIntegrationCause = (
  settings: TerminalSettings,
  platform: NodeJS.Platform,
): ShellIntegrationCause => {
  if (settings.get("shellIntegration.enabled") === false)
    return { kind: "disabled" };
  const key = PROFILE_PLATFORMS[platform];
  if (!key) return { kind: "not_installed" };
  const name = settings.get(`defaultProfile.${key}`);
  const profiles = settings.get(`profiles.${key}`);
  if (
    typeof name !== "string" ||
    !profileLabel(name) ||
    !profiles ||
    typeof profiles !== "object" ||
    Array.isArray(profiles)
  )
    return { kind: "not_installed" };
  const profile = Object.hasOwn(profiles, name)
    ? (profiles as Record<string, unknown>)[name]
    : undefined;
  const args =
    profile && typeof profile === "object" && !Array.isArray(profile)
      ? (profile as { readonly args?: unknown }).args
      : undefined;
  const list =
    typeof args === "string" ? [args] : Array.isArray(args) ? args : [];
  return list.some(runsCommandString)
    ? { kind: "command_profile", profile: profileLabel(name) }
    : { kind: "not_installed" };
};

/** One sentence naming the cause, for the dashboard notice. */
export const shellIntegrationCauseText = (
  cause: ShellIntegrationCause,
): string => {
  switch (cause.kind) {
    case "disabled":
      return "The terminal.integrated.shellIntegration.enabled setting turns it off.";
    case "command_profile":
      return `The default terminal profile "${cause.profile}" starts the shell with -c, and VS Code cannot add shell integration to a shell started that way.`;
    case "not_installed":
      return "VS Code could not add it to this shell automatically, so it needs installing in the shell's startup file.";
  }
};

/** Why an editor action was not started in the project's terminal. */
export type DispatchRefusalReason =
  | "compatibility completion unavailable"
  | "compatibility command running"
  | "command completion unverified"
  | "completion refresh pending"
  | "owned command running"
  | "shell command running"
  | "shell quoting unavailable"
  | "terminal changed";

export const DISPATCH_REFUSAL_GUIDANCE: Readonly<
  Record<DispatchRefusalReason, string>
> = {
  "compatibility completion unavailable":
    "VS Code could not track the previous Rehearsal command because shell integration was unavailable, and Core's activity record does not show it. If it is still running, let it finish. Once it has finished, close that terminal and try again.",
  "compatibility command running":
    "Core's activity record shows a Rehearsal command still running in this project. Let it finish, or cancel it from Activity; the next action can start once it ends.",
  "command completion unverified":
    "This project's Rehearsal terminal completion is unverified. Finish the current command, then close that terminal and try again.",
  "completion refresh pending":
    "The previous Rehearsal command has ended. Its project check is still finishing; try again when the check finishes.",
  "owned command running":
    "This project's Rehearsal terminal is still busy. Finish the current command before starting another; Ctrl+C or Ctrl+Z closes a sandbox app.",
  "shell command running":
    "A shell command is still running in this project's Rehearsal terminal. Finish it before starting another Rehearsal action.",
  "shell quoting unavailable":
    "Shell integration is unavailable and this shell cannot be quoted safely, so Rehearsal did not send the command. Use a supported shell with VS Code shell integration. On Windows, open the project with Remote - WSL in a WSL 2 Linux distribution.",
  "terminal changed":
    "The project's Rehearsal terminal closed, changed directory or started another command before Rehearsal sent this one, so nothing was sent. Try again.",
};

/** Closing the blocking terminal is the remedy only when nothing proves it busy. */
export const CLOSABLE_REFUSALS: ReadonlySet<DispatchRefusalReason> = new Set([
  "compatibility completion unavailable",
  "command completion unverified",
]);

export const CLOSE_TERMINAL_WARNING =
  "Close it only after its command has finished: closing a terminal stops anything still running in it.";

/** What the dashboard shows about the project's terminal, in place of passing toasts. */
export interface WorkspaceTerminalNotice {
  /** Present while this project's commands run without shell integration. */
  readonly compatibility?: { readonly cause: string };
  /** The last action refused before it started, until an action starts. */
  readonly refusal?: {
    readonly label: string;
    readonly guidance: string;
    readonly closeAndRetry: boolean;
  };
}
