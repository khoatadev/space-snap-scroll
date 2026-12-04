import {
  REPEAT_THROTTLE_MS,
  createRepeatThrottle,
  shouldInterceptSpace,
} from "./guard";
import { createDefaultSettings } from "../shared/defaults";
import {
  isScrollingActive,
  readSettings,
  watchSettings,
} from "../shared/storage";
import type { ExtensionSettings } from "../shared/types";
import {
  type AlignMode,
  type ScrollBehaviorMode,
  type ScrollDirection,
  createSpaceScroller,
} from "./scroller";

const LISTENER_ATTACHED_KEY = "__spaceSnapScrollAttached__";

export interface SpaceHandlerOptions {
  win?: Window;
  doc?: Document;
  hostname?: string;
  throttleMs?: number;
  now?: () => number;
  alignMode?: AlignMode;
  scrollBehavior?: ScrollBehaviorMode;
  rapidPressWindowMs?: number;
  /** Live settings source; when omitted the handler is always active with the given options. */
  getSettings?: () => ExtensionSettings;
}

/**
 * Builds the keydown handler that enforces input-safety guards, prevents default
 * native Space scrolling (even on throttled repeats), and performs smart post snapping.
 */
export function createSpaceKeydownHandler(
  options: SpaceHandlerOptions = {},
): (event: KeyboardEvent) => void {
  const win = options.win ?? window;
  const doc = options.doc ?? document;
  const throttle = createRepeatThrottle(
    options.throttleMs ?? REPEAT_THROTTLE_MS,
  );
  const now = options.now ?? ((): number => Date.now());
  const hostname = options.hostname ?? win.location.hostname;
  let scroller = createSpaceScroller({
    win,
    doc,
    hostname: options.hostname,
    alignMode: options.alignMode,
    scrollBehavior: options.scrollBehavior,
    rapidPressWindowMs: options.rapidPressWindowMs,
    now,
  });
  let appliedAlign: AlignMode | undefined = options.alignMode;
  let appliedBehavior: ScrollBehaviorMode | undefined = options.scrollBehavior;

  const syncScroller = (settings: ExtensionSettings): void => {
    if (
      settings.alignMode === appliedAlign &&
      settings.scrollBehavior === appliedBehavior
    ) {
      return;
    }
    appliedAlign = settings.alignMode;
    appliedBehavior = settings.scrollBehavior;
    scroller = createSpaceScroller({
      win,
      doc,
      hostname: options.hostname,
      alignMode: settings.alignMode,
      scrollBehavior: settings.scrollBehavior,
      rapidPressWindowMs: options.rapidPressWindowMs,
      now,
    });
  };

  return (event: KeyboardEvent): void => {
    const settings = options.getSettings?.();
    if (settings !== undefined) {
      if (!isScrollingActive(settings, hostname)) {
        return;
      }
      syncScroller(settings);
    }

    if (!shouldInterceptSpace(event, doc)) {
      return;
    }

    // Prevent native PageDown on both active and throttled repeat keydowns.
    event.preventDefault();

    if (throttle.shouldThrottle(event.repeat, now())) {
      return;
    }

    const direction: ScrollDirection = event.shiftKey ? -1 : 1;
    scroller.scroll(direction);
  };
}

/**
 * Attaches the Space scroll listener to a window and returns a detach callback.
 */
export function attachSpaceScrollListener(
  win: Window = window,
  doc: Document = document,
  getSettings?: () => ExtensionSettings,
): () => void {
  const handler = createSpaceKeydownHandler({ win, doc, getSettings });
  win.addEventListener("keydown", handler, { capture: false });

  return (): void => {
    win.removeEventListener("keydown", handler, { capture: false });
  };
}

async function bootstrapContentScript(): Promise<void> {
  if ("__vitest_worker__" in globalThis) {
    return;
  }

  if (typeof window === "undefined" || typeof document === "undefined") {
    return;
  }

  const flaggedWindow = window as unknown as Record<string, unknown>;
  if (flaggedWindow[LISTENER_ATTACHED_KEY] === true) {
    return;
  }

  flaggedWindow[LISTENER_ATTACHED_KEY] = true;
  // Load stored settings before attaching so disabled domains never get hijacked;
  // later changes sync live without reload.
  let current: ExtensionSettings = createDefaultSettings();
  watchSettings((next) => {
    current = next;
  });
  current = await readSettings();
  attachSpaceScrollListener(window, document, () => current);
}

void bootstrapContentScript();
