import {
  REPEAT_THROTTLE_MS,
  createRepeatThrottle,
  shouldInterceptSpace,
} from "./guard";

export const HALF_VIEWPORT_RATIO = 0.5;

const LISTENER_ATTACHED_KEY = "__spaceSnapScrollAttached__";

export interface SpaceHandlerOptions {
  win?: Window;
  doc?: Document;
  throttleMs?: number;
  now?: () => number;
}

/**
 * Smoothly scrolls the window by 50% of the viewport height.
 */
export function scrollHalfViewport(
  win: Window,
  direction: 1 | -1,
  behavior: ScrollBehavior = "smooth",
): void {
  const delta = Math.round(win.innerHeight * HALF_VIEWPORT_RATIO) * direction;
  win.scrollBy({
    top: delta,
    left: 0,
    behavior,
  });
}

/**
 * Builds the keydown handler that enforces input-safety guards, prevents default
 * native Space scrolling (even on throttled repeats), and scrolls half a viewport.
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

  return (event: KeyboardEvent): void => {
    if (!shouldInterceptSpace(event, doc)) {
      return;
    }

    // Prevent native PageDown on both active and throttled repeat keydowns.
    event.preventDefault();

    if (throttle.shouldThrottle(event.repeat, now())) {
      return;
    }

    const direction: 1 | -1 = event.shiftKey ? -1 : 1;
    scrollHalfViewport(win, direction, "smooth");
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
