import {
  REPEAT_THROTTLE_MS,
  createRepeatThrottle,
  shouldInterceptSpace,
} from "./guard";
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
  const scroller = createSpaceScroller({
    win,
    doc,
    hostname: options.hostname,
    alignMode: options.alignMode,
    scrollBehavior: options.scrollBehavior,
    rapidPressWindowMs: options.rapidPressWindowMs,
    now,
  });

  return (event: KeyboardEvent): void => {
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
): () => void {
  const handler = createSpaceKeydownHandler({ win, doc });
  win.addEventListener("keydown", handler, { capture: false });

  return (): void => {
    win.removeEventListener("keydown", handler, { capture: false });
  };
}

function bootstrapContentScript(): void {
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
  attachSpaceScrollListener(window, document);
}

bootstrapContentScript();
