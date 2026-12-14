/**
 * Engine, environment and application-address evidence from the last full
 * inspection, kept while an operation holds the project lock.
 *
 * Inspection pauses during an operation, so an activity snapshot carries no
 * project details of its own. Instead of blank or "unknown" panels, the dashboard
 * shows these last values labeled as held, with the time they were read. They are
 * display only: actions keep reading the live snapshot, which an operation
 * disables, and the next inspection replaces them.
 */
import type { ProjectSnapshot } from "./project_snapshot.js";

export interface HeldInspection {
  readonly inspectedAt?: string;
  readonly engineLifecycle?: ProjectSnapshot["engineLifecycle"];
  readonly runtime?: ProjectSnapshot["runtime"];
  readonly resources?: ProjectSnapshot["resources"];
  readonly baseline?: ProjectSnapshot["baseline"];
  readonly applicationUrl?: ProjectSnapshot["applicationUrl"];
}

/** The latest evidence from `previous`, or what it already held. */
export const heldInspectionFrom = (
  previous: ProjectSnapshot | undefined,
): HeldInspection | undefined => {
  if (!previous) return undefined;
  const earlier = previous.heldInspection;
  const inspectedAt = previous.inspectedAt ?? earlier?.inspectedAt;
  const engineLifecycle = previous.engineLifecycle ?? earlier?.engineLifecycle;
  const runtime = previous.runtime ?? earlier?.runtime;
  const resources = previous.resources ?? earlier?.resources;
  const baseline = previous.baseline ?? earlier?.baseline;
  const applicationUrl = previous.applicationUrl ?? earlier?.applicationUrl;
  if (
    !engineLifecycle &&
    !runtime &&
    !resources &&
    !baseline &&
    !applicationUrl
  )
    return undefined;
  return {
    ...(inspectedAt ? { inspectedAt } : {}),
    ...(engineLifecycle ? { engineLifecycle } : {}),
    ...(runtime ? { runtime } : {}),
    ...(resources ? { resources } : {}),
    ...(baseline ? { baseline } : {}),
    ...(applicationUrl ? { applicationUrl } : {}),
  };
};

/**
 * Held values apply while Core reports an operation holding the lock, and
 * through the re-check right after it ends until fresh values replace them.
 * Only activity snapshots carry them, so other inspections never show them.
 */
export const heldDuringOperation = (
  snapshot: ProjectSnapshot,
): HeldInspection | undefined =>
  snapshot.availability === "operation_active" ||
  snapshot.availability === "operation_attention" ||
  snapshot.availability === "loading"
    ? snapshot.heldInspection
    : undefined;

/** Names the operation holding the project lock, as a sentence. */
export const operationHoldSentence = (snapshot: ProjectSnapshot): string => {
  const kind = snapshot.activity?.operation?.kind;
  const command = kind ? `rehearsal ${kind} command` : undefined;
  return snapshot.activity?.state === "busy"
    ? command
      ? `The ${command} is running.`
      : "A Rehearsal operation is running."
    : command
      ? `An interrupted ${command} still holds the project lock.`
      : "An interrupted Rehearsal operation still holds the project lock.";
};

/** "Last checked 14:03", from the held inspection time when one is known. */
export const heldCheckedLabel = (held: HeldInspection): string => {
  const at = held.inspectedAt ? new Date(held.inspectedAt) : null;
  return at && !Number.isNaN(at.getTime())
    ? `last checked ${at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
    : "last checked before it started";
};
