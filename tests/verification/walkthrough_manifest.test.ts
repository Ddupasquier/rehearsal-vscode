import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../..");
const manifest = JSON.parse(
  readFileSync(resolve(root, "package.json"), "utf8"),
) as {
  contributes: {
    commands: { command: string }[];
    walkthroughs: {
      id: string;
      steps: {
        id: string;
        description: string;
        media?: Record<string, unknown>;
        completionEvents?: string[];
      }[];
    }[];
  };
};
// Files the VSIX may contain. Installed versions' automatic updater rejects an
// archive with any other file, so walkthrough media must reuse these.
const packaged = readFileSync(resolve(root, ".vscodeignore"), "utf8")
  .split(/\r?\n/u)
  .filter((line) => line.startsWith("!media/"))
  .map((line) => line.slice(1));
const contributed = new Set(
  manifest.contributes.commands.map(({ command }) => command),
);
// Built-in commands a step may link to.
const builtIn = new Set(["vscode.openFolder"]);

describe("Get started walkthrough", () => {
  const [walkthrough] = manifest.contributes.walkthroughs;
  const steps = walkthrough!.steps;

  it("gives every step media that VS Code accepts and the package ships", () => {
    expect(packaged).toEqual([
      "media/rehearsal.svg",
      "media/rehearsal-readme.png",
      "media/workspace.css",
    ]);
    for (const step of steps) {
      const media = step.media ?? {};
      const kinds = ["image", "svg", "markdown"].filter(
        (kind) => kind in media,
      );
      expect(kinds, step.id).toHaveLength(1);
      const path = media[kinds[0]!];
      expect(typeof path === "string" && packaged.includes(path), step.id).toBe(
        true,
      );
      if (kinds[0] !== "markdown")
        expect(
          typeof media.altText === "string" && media.altText.length > 0,
          step.id,
        ).toBe(true);
    }
  });

  it("links only to commands that exist", () => {
    for (const step of steps)
      for (const [, command] of step.description.matchAll(
        /\]\(command:([A-Za-z0-9_.]+)\)/gu,
      ))
        expect(
          contributed.has(command!) || builtIn.has(command!),
          `${step.id}: ${command}`,
        ).toBe(true);
  });

  it("checks off the folder and workspace steps when they actually happen", () => {
    const events = Object.fromEntries(
      steps.map(({ id, completionEvents }) => [id, completionEvents]),
    );
    expect(events["open-project"]).toEqual([
      "onContext:workspaceFolderCount != 0",
    ]);
    expect(events["open-workspace"]).toEqual([
      "onCommand:rehearsal.openWorkspace",
    ]);
    expect(steps[0]!.description).toContain(
      "[Open Folder](command:vscode.openFolder)",
    );
  });

  it("uses the dashboard's one name in the workspace step", () => {
    const step = steps.find(({ id }) => id === "open-workspace") as
      { title?: string; description: string } | undefined;
    expect(step?.title).toBe("Open the Rehearsal Dashboard");
    expect(step?.description).toContain(
      "[Open Rehearsal Dashboard](command:rehearsal.openWorkspace)",
    );
  });
});
