/** Bytes of Core stderr kept for the local diagnostic log; earlier output is dropped. */
export const STDERR_TAIL_BYTES = 4096;
const STDERR_TAIL_LINES = 20;
const STDERR_LINE_CHARACTERS = 300;

const SECRET_PATTERNS: readonly (readonly [RegExp, string])[] = [
  // Credentials embedded in any URL, such as postgres://user:password@host.
  [/\b([a-z][a-z0-9+.-]{1,30}:\/\/)[^\s/@]+@/giu, "$1[redacted]@"],
  [/\b(bearer|basic)\s+[a-z0-9._~+/=-]{8,}/giu, "$1 [redacted]"],
  [
    /\beyJ[a-z0-9_-]{4,}\.[a-z0-9_-]{4,}\.[a-z0-9_-]{4,}/giu,
    "[redacted token]",
  ],
  [/\bsb_(?:secret|publishable)_[a-z0-9_-]+/giu, "[redacted key]"],
  [
    /\b([a-z0-9_]*(?:password|passwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key)[a-z0-9_]*)(\s*[=:]\s*)("[^"]*"|'[^']*'|\S+)/giu,
    "$1$2[redacted]",
  ],
];

/** Masks credentials and terminal control sequences in local diagnostic text. */
export const redactDiagnosticText = (text: string): string =>
  SECRET_PATTERNS.reduce(
    (current, [pattern, replacement]) => current.replace(pattern, replacement),
    text
      .replace(/\u001b\[[0-?]*[ -/]*[@-~]/gu, "")
      .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/gu, ""),
  );

/** Keeps the last bounded stderr bytes as a chunk list without retaining earlier output. */
export class StderrTail {
  private chunks: Buffer[] = [];
  private bytes = 0;
  private truncated = false;

  push(chunk: Buffer): void {
    this.chunks.push(chunk);
    this.bytes += chunk.length;
    while (this.bytes > STDERR_TAIL_BYTES && this.chunks.length > 0) {
      const first = this.chunks[0] as Buffer;
      const excess = this.bytes - STDERR_TAIL_BYTES;
      this.truncated = true;
      if (first.length <= excess) {
        this.chunks.shift();
        this.bytes -= first.length;
      } else {
        this.chunks[0] = first.subarray(excess);
        this.bytes -= excess;
      }
    }
  }

  /** Returns masked, line-bounded text, or undefined when stderr was empty. */
  text(): string | undefined {
    let lines = Buffer.concat(this.chunks).toString("utf8").split(/\r?\n/u);
    // A cut tail may start mid-line or mid-character; drop that fragment.
    if (this.truncated && lines.length > 1) lines = lines.slice(1);
    const kept = lines
      .map((line) => redactDiagnosticText(line).trimEnd())
      .filter((line) => line.length > 0)
      .slice(-STDERR_TAIL_LINES)
      .map((line) =>
        line.length > STDERR_LINE_CHARACTERS
          ? `${line.slice(0, STDERR_LINE_CHARACTERS)}…`
          : line,
      );
    return kept.length ? kept.join("\n") : undefined;
  }
}
