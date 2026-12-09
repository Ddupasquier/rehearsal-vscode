import { describe, expect, it } from "vitest";
import {
  redactDiagnosticText,
  STDERR_TAIL_BYTES,
  StderrTail,
} from "../../../src/runtime/transport/diagnostic_redaction.js";

describe("diagnostic redaction", () => {
  it.each([
    [
      "connect postgres://admin:PRIVATE_PASSWORD@db.internal:5432/app failed",
      "connect postgres://[redacted]@db.internal:5432/app failed",
    ],
    [
      "Authorization: Bearer PRIVATE_BEARER_TOKEN",
      "Authorization: Bearer [redacted]",
    ],
    [
      "jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJwcml2YXRlIn0.PRIVATE_SIGNATURE rejected",
      "jwt [redacted token] rejected",
    ],
    [
      "key sb_secret_PRIVATE_SUPABASE_KEY expired",
      "key [redacted key] expired",
    ],
    [
      "DB_PASSWORD=PRIVATE_ENV_VALUE npm test",
      "DB_PASSWORD=[redacted] npm test",
    ],
    ['api_key: "PRIVATE QUOTED VALUE"', "api_key: [redacted]"],
    ["\u001b[31mred\u001b[0m text\u0007", "red text"],
  ])("masks %j", (input, expected) => {
    expect(redactDiagnosticText(input)).toBe(expected);
  });

  it("keeps ordinary diagnostic text unchanged", () => {
    const text =
      "Error: SQLite baseline is missing.\n    at main (cli.mjs:12:3)\tcode 4";
    expect(redactDiagnosticText(text)).toBe(text);
  });
});

describe("stderr tail", () => {
  it("returns nothing when stderr stayed empty or blank", () => {
    const tail = new StderrTail();
    expect(tail.text()).toBeUndefined();
    tail.push(Buffer.from("\n  \n"));
    expect(tail.text()).toBeUndefined();
  });

  it("keeps only the last bounded bytes and drops the cut first line", () => {
    const tail = new StderrTail();
    tail.push(
      Buffer.from(`EARLY_PRIVATE_CANARY ${"x".repeat(STDERR_TAIL_BYTES)}\n`),
    );
    tail.push(Buffer.from("middle line\nfinal line password=PRIVATE\n"));
    const text = tail.text() ?? "";
    expect(text).not.toContain("EARLY_PRIVATE_CANARY");
    expect(text).not.toContain("xxxx");
    expect(text).toBe("middle line\nfinal line password=[redacted]");
  });

  it("bounds the number and width of retained lines", () => {
    const tail = new StderrTail();
    tail.push(
      Buffer.from(
        `${Array.from({ length: 30 }, (_, index) => `line ${index}`).join("\n")}\n${"y".repeat(400)}\n`,
      ),
    );
    const lines = (tail.text() ?? "").split("\n");
    expect(lines).toHaveLength(20);
    expect(lines[0]).toBe("line 11");
    expect(lines.at(-1)).toBe(`${"y".repeat(300)}…`);
  });
});
