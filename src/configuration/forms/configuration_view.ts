import type { ProjectSnapshot } from "../../workspace/inspection/project_snapshot.js";
import { knownWorkspaceTargets } from "../../workspace/state/workspace_view_state.js";
import {
  configurationIntegerConstraints,
  configurationIntegerHelp,
} from "../configuration_contract.js";
const escape = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
export const coreConfigurationControls = (
  snapshot: ProjectSnapshot,
): string => {
  const metadata = snapshot.configurationMetadata;
  if (!metadata) return "";
  const fields = metadata.fields.filter((field) => field.kind !== "profiles");
  const idlePolicyVisible = fields.some(
    (field) =>
      field.path === "application.activity.url" ||
      field.path === "lifecycle.openIdleTimeoutSeconds",
  );
  return `<details class="technical-details"><summary>All supported settings</summary><p>${escape(metadata.pathResolution)}</p><form id="core-configuration-controls" class="configuration-controls">${fields
    .map((field) => {
      const id = `core-${field.path.replaceAll(".", "-")}`;
      const activity = field.path === "application.activity.url";
      const idleTimeout = field.path === "lifecycle.openIdleTimeoutSeconds";
      const numeric = configurationIntegerConstraints(field.path);
      const options =
        field.kind === "boolean"
          ? ["true", "false"]
          : field.kind === "run-persistence"
            ? ["keep-until-stop", "stop-after-run"]
            : field.kind === "open-persistence"
              ? ["keep-until-stop", "stop-on-application-exit"]
              : field.kind === "review-schedule"
                ? ["manual", "daily-preview", "weekly-preview"]
                : null;
      const value = field.value === null ? "" : String(field.value);
      const input = options
        ? `<select id="${id}" name="${field.path}">${options.map((option) => `<option${option === value ? " selected" : ""}>${option}</option>`).join("")}</select>`
        : `<input id="${id}" name="${field.path}" aria-describedby="${id}-help" type="${["integer", "nullable-integer"].includes(field.kind) ? "number" : activity ? "url" : "text"}" value="${escape(value)}"${numeric ? ` min="${numeric.minimum}" max="${numeric.maximum}" step="1"` : activity ? ' maxlength="500"' : ' maxlength="1000"'} />`;
      const label = activity
        ? "Application activity endpoint (opt-in)"
        : idleTimeout
          ? "Foreground idle timeout (seconds)"
          : field.path;
      const explanation = activity
        ? "Empty disables this signal. Your application must implement the documented activity response at the same local origin as readiness; Rehearsal does not add instrumentation."
        : idleTimeout
          ? "Empty disables automatic idle stop. 30–86,400 seconds; requires a valid activity signal, readiness URL, and stop-on-application-exit. Core validates these together."
          : `${configurationIntegerHelp(field.path) ?? "Saved or default value"} · checked by Core · reviewed before saving${field.kind === "nullable-integer" ? " · leave empty to turn this optional limit off" : ""}`;
      return `<label><span>${escape(label)}</span>${input}<small id="${id}-help">${escape(explanation)}</small></label>`;
    })
    .join(
      "",
    )}<button type="submit" class="button button--primary">Review changes</button></form>${idlePolicyVisible ? `<p class="control-note">Idle watching is off unless you turn it on, and it runs only while Open sandbox is running. A health response, no activity or an old resource isn't proof nobody is using the app. Nothing is installed to run in the background.</p>` : ""}<p>${escape(metadata.manualFields)}</p></details>`;
};
export const namedProfileControls = (snapshot: ProjectSnapshot): string => {
  const metadata = snapshot.configurationMetadata;
  if (!metadata)
    return '<p class="control-note">Named project profiles require a core release advertising configuration review.</p>';
  const targets = knownWorkspaceTargets(snapshot);
  if (targets.length === 0)
    return '<p class="control-note">Configured target choices are unavailable. Refresh the project or resolve its Doctor checks before reviewing a new profile; no target name is guessed.</p>';
  return `<details class="technical-details"><summary>Save a named project profile</summary><form id="named-profile-controls" class="configuration-controls"><label><span>Profile name</span><input name="name" maxlength="80" required placeholder="Feature branch" /></label><fieldset><legend>Targets to display</legend>${targets.map((target) => `<label><input type="checkbox" name="target" value="${escape(target)}"${target === "primary" ? " checked" : ""} /> ${escape(target)}</label>`).join("")}</fieldset><label><span>Optional local application URL</span><input name="applicationUrl" type="url" maxlength="500" placeholder="http://localhost:5175" /></label><button type="submit" class="button button--primary">Review profile changes</button><p>A profile is saved in this project's settings file. Choosing one never starts, stops, resets or changes data. Saving under a name that exists replaces only that profile, after you review the difference.</p></form></details>`;
};
export const CONFIGURATION_CONTROLS_SCRIPT = `
  document.querySelector('#core-configuration-controls')?.addEventListener('submit', event => { event.preventDefault(); vscode?.postMessage({type:'reviewConfiguration', values:{fields:Object.fromEntries(new FormData(event.currentTarget).entries())}}); });
  document.querySelector('#named-profile-controls')?.addEventListener('submit', event => { event.preventDefault(); const data = new FormData(event.currentTarget); const profile = {name:data.get('name'),targets:data.getAll('target'), ...(data.get('applicationUrl') ? {applicationUrl:data.get('applicationUrl')} : {})}; const profiles = namedProfiles.filter(item => item.name !== profile.name).map(({name,targets,applicationUrl})=>({name,targets,...(applicationUrl ? {applicationUrl} : {})})); profiles.push(profile); vscode?.postMessage({type:'reviewConfiguration',values:{fields:{profiles:JSON.stringify(profiles)}}}); });
`;
