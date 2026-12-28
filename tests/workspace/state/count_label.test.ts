import { describe, expect, it } from "vitest";
import {
  countLabel,
  countUnit,
} from "../../../src/workspace/state/count_label.js";

describe("count labels", () => {
  it.each([
    [0, "0 tables"],
    [1, "1 table"],
    [2, "2 tables"],
    [1204, "1,204 tables"],
  ])("writes %i with the unit in the right number", (count, expected) => {
    expect(countLabel(count, "table")).toBe(expected);
  });

  it.each([
    [0, "0 entries"],
    [1, "1 entry"],
    [2, "2 entries"],
  ])("takes an irregular plural for %i", (count, expected) => {
    expect(countLabel(count, "entry", "entries")).toBe(expected);
  });

  it("keeps the plural when the count is unknown", () => {
    expect(countLabel(undefined, "row")).toBe("— rows");
    expect(countLabel(null, "row")).toBe("— rows");
  });

  it("gives the unit alone for a count that is written separately", () => {
    expect([0, 1, 2].map((count) => countUnit(count, "container"))).toEqual([
      "containers",
      "container",
      "containers",
    ]);
    expect(countUnit(1, "analysis", "analyses")).toBe("analysis");
    expect(countUnit(3, "analysis", "analyses")).toBe("analyses");
  });
});
