/** Run the production webview controller in a DOM double; never rendered/native proof. */
import assert from "node:assert/strict";
import { Script } from "node:vm";
import { TextEncoder } from "node:util";
/** Closed failure projection: no messages, arbitrary paths, HTML or assertion values. */
export const compiledControllerFailure = (error: unknown) => {
  const e =
    error && typeof error === "object"
      ? (error as { name?: unknown; code?: unknown; stack?: unknown })
      : {};
  const choice = (value: unknown, allowed: readonly string[]) =>
    typeof value === "string" && allowed.includes(value) ? value : null;
  return {
    name: choice(e.name, [
      "Error",
      "AssertionError",
      "ReferenceError",
      "TypeError",
      "SyntaxError",
      "RangeError",
    ]),
    code: choice(e.code, [
      "ERR_ASSERTION",
      "ERR_SCRIPT_EXECUTION_TIMEOUT",
      "ERR_INVALID_ARG_TYPE",
      "ERR_INVALID_ARG_VALUE",
    ]),
    location:
      typeof e.stack === "string"
        ? (e.stack.match(
            /(?:evalmachine\.<anonymous>|compiled-controller-check\.ts|verify-offline-editor\.ts):\d{1,7}(?::\d{1,5})?/u,
          )?.[0] ?? null)
        : null,
  };
};
export type CompiledControllerStage =
  | "controller-script"
  | "controller-vm"
  | "controller-review-identity"
  | "controller-reviewed-selection";
export const checkCompiledController = (
  html: string,
  expectedIdentity: string,
  observe: (stage: CompiledControllerStage) => void = () => {},
): void => {
  observe("controller-script");
  const script = /<script nonce="compiled-check">([\s\S]*?)<\/script>/u.exec(
    html,
  )?.[1];
  assert.ok(script);
  let state: { view?: { reviewIdentity?: string; reviewed?: unknown[] } } = {
    view: { reviewIdentity: expectedIdentity, reviewed: [] },
  };
  class EmptyElement {}
  observe("controller-vm");
  new Script(script).runInNewContext(
    {
      acquireVsCodeApi: () => ({
        getState: () => state,
        setState: (value: typeof state) => {
          state = value;
        },
        postMessage: () => {},
      }),
      HTMLElement: EmptyElement,
      Element: EmptyElement,
      URL,
      TextEncoder,
      queueMicrotask,
      FormData: class {
        entries() {
          return [][Symbol.iterator]();
        }
      },
      document: {
        activeElement: null,
        querySelector: () => null,
        querySelectorAll: () => [],
        getElementById: () => null,
        addEventListener: () => {},
        scrollingElement: { scrollTop: 0, scrollTo: () => {} },
      },
      window: {
        matchMedia: () => ({ matches: false, addEventListener: () => {} }),
        addEventListener: () => {},
      },
    },
    { timeout: 1000 },
  );
  observe("controller-review-identity");
  assert.equal(state.view?.reviewIdentity, expectedIdentity);
  observe("controller-reviewed-selection");
  assert.equal(state.view?.reviewed?.length, 0);
};
