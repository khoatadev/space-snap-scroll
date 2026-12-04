import {
  getHttpHostname,
  isDomainDisabled,
  readSettings,
  setDomainDisabled,
  watchSettings,
  writeSettings,
} from "../shared/storage";
import type { ExtensionSettings } from "../shared/types";
import { getWebExt } from "../shared/webext";

function byId<T extends HTMLElement>(doc: Document, id: string): T {
  const element = doc.getElementById(id);
  if (element === null) {
    throw new Error(`Missing popup element #${id}`);
  }
  return element as T;
}

async function getActiveHostname(): Promise<string | null> {
  const api = getWebExt();
  if (api?.tabs === undefined) {
    return null;
  }
  try {
    const [tab] = await api.tabs.query({ active: true, currentWindow: true });
    return getHttpHostname(tab?.url);
  } catch {
    return null;
  }
}

function setRadio(doc: Document, name: string, value: string): void {
  doc
    .querySelectorAll<HTMLInputElement>(`input[name="${name}"]`)
    .forEach((input) => {
      input.checked = input.value === value;
    });
}

/**
 * Renders settings into the popup controls.
 */
export function renderPopup(
  doc: Document,
  settings: ExtensionSettings,
  hostname: string | null,
): void {
  byId<HTMLInputElement>(doc, "enabled").checked = settings.enabled;
  setRadio(doc, "scrollBehavior", settings.scrollBehavior);
  setRadio(doc, "alignMode", settings.alignMode);

  const domainToggle = byId<HTMLInputElement>(doc, "domain-enabled");
  const label = byId<HTMLElement>(doc, "domain-label");
  const note = byId<HTMLElement>(doc, "domain-note");

  if (hostname === null) {
    domainToggle.disabled = true;
    domainToggle.checked = false;
    label.textContent = "Bật cho trang này";
    note.hidden = false;
    note.textContent =
      "Trang hệ thống: tắt theo domain không áp dụng. Cài đặt chung vẫn có hiệu lực.";
    return;
  }

  const disabled = isDomainDisabled(settings, hostname);
  domainToggle.disabled = false;
  domainToggle.checked = !disabled;
  label.textContent = `Bật cho ${hostname}`;
  note.hidden = !disabled;
  note.textContent = disabled ? "Đang tắt cho trang này (mặc định hoặc do bạn tắt)." : "";
}

async function initPopup(doc: Document): Promise<void> {
  const hostname = await getActiveHostname();
  let settings: ExtensionSettings = await readSettings();
  renderPopup(doc, settings, hostname);

  const update = async (next: ExtensionSettings): Promise<void> => {
    settings = next;
    renderPopup(doc, settings, hostname);
    await writeSettings(settings);
  };

  watchSettings((next) => {
    settings = next;
    renderPopup(doc, settings, hostname);
  });

  byId<HTMLInputElement>(doc, "enabled").addEventListener("change", (event) => {
    void update({
      ...settings,
      enabled: (event.target as HTMLInputElement).checked,
    });
  });

  byId<HTMLInputElement>(doc, "domain-enabled").addEventListener(
    "change",
    (event) => {
      if (hostname === null) {
        return;
      }
      const enabled = (event.target as HTMLInputElement).checked;
      void update(setDomainDisabled(settings, hostname, !enabled));
    },
  );

  doc
    .querySelectorAll<HTMLInputElement>('input[name="scrollBehavior"]')
    .forEach((input) => {
      input.addEventListener("change", () => {
        if (input.checked && (input.value === "smooth" || input.value === "instant")) {
          void update({ ...settings, scrollBehavior: input.value });
        }
      });
    });

  doc
    .querySelectorAll<HTMLInputElement>('input[name="alignMode"]')
    .forEach((input) => {
      input.addEventListener("change", () => {
        if (input.checked && (input.value === "center" || input.value === "top")) {
          void update({ ...settings, alignMode: input.value });
        }
      });
    });
}

if (typeof document !== "undefined" && !("__vitest_worker__" in globalThis)) {
  void initPopup(document);
}
