import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const manifest = JSON.parse(
  readFileSync(resolve(__dirname, "../../package.json"), "utf8"),
) as {
  contributes: {
    viewsWelcome: { view: string; contents: string; when?: string }[];
  };
};

describe("Projects view welcome content", () => {
  it("offers Open Folder when no folder is open", () => {
    const welcome = manifest.contributes.viewsWelcome.filter(
      (entry) => entry.view === "rehearsal.projects",
    );
    expect(welcome).toHaveLength(1);
    expect(welcome[0]?.when).toBe("workspaceFolderCount == 0");
    expect(welcome[0]?.contents).toContain(
      "[Open Folder](command:vscode.openFolder)",
    );
    expect(welcome[0]?.contents).toContain(
      "command:rehearsal.openDocumentation",
    );
  });
});
