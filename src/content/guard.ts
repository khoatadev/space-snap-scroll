export const REPEAT_THROTTLE_MS = 220;

const MAX_SHADOW_DEPTH = 32;

const INTERACTIVE_TAGS = new Set([
  "input",
  "textarea",
  "select",
  "button",
  "summary",
  "video",
  "audio",
]);

const INTERACTIVE_ARIA_ROLES = new Set([
  "textbox",
  "searchbox",
  "combobox",
  "listbox",
  "button",
  "checkbox",
  "radio",
  "switch",
  "slider",
  "menuitem",
  "tab",
  "option",
  "spinbutton",
]);

export interface RepeatThrottle {
  shouldThrottle(isRepeat: boolean, now?: number): boolean;
  reset(): void;
}

/**
 * Checks whether a KeyboardEvent represents Space or Shift+Space without
 * Ctrl, Alt, or Meta modifiers.
 */
export function isSpaceKeyEvent(event: KeyboardEvent): boolean {
  if (event.code !== "Space" && event.key !== " ") {
    return false;
  }

  return !event.ctrlKey && !event.altKey && !event.metaKey;
}

/**
 * Resolves the deepest active element, descending across open Shadow DOM trees.
 */
export function getDeepActiveElement(doc: Document): Element | null {
  let active: Element | null = doc.activeElement;
  let depth = 0;

  while (active !== null && depth < MAX_SHADOW_DEPTH) {
    const shadowActive = active.shadowRoot?.activeElement ?? null;
    if (shadowActive === null || shadowActive === active) {
      break;
    }
    active = shadowActive;
    depth += 1;
  }

  return active;
}

/**
 * Determines whether an element is editable via designMode, isContentEditable,
 * or an inherited contenteditable attribute (fallback for DOM environments such as jsdom).
 */
export function isContentEditableElement(element: Element): boolean {
  if (element.ownerDocument?.designMode === "on") {
    return true;
  }

  let current: Element | null = element;
  let depth = 0;

  while (current !== null && depth < MAX_SHADOW_DEPTH) {
    const attr = current.getAttribute("contenteditable");
    if (attr !== null) {
      const normalized = attr.trim().toLowerCase();
      if (normalized === "false") {
        return false;
      }
      if (
        normalized === "" ||
        normalized === "true" ||
        normalized === "plaintext-only"
      ) {
        return true;
      }
    }

    if (
      "isContentEditable" in current &&
      (current as HTMLElement).isContentEditable === true
    ) {
      return true;
    }

    current = current.parentElement;
    depth += 1;
  }

  return false;
}

/**
 * Checks whether a single element is inherently an interactive control (tag or ARIA role).
 */
function isInherentlyInteractiveElement(element: Element): boolean {
  const tag = element.tagName.toLowerCase();
  if (INTERACTIVE_TAGS.has(tag)) {
    return true;
  }

  if (tag === "a" && element.hasAttribute("href")) {
    return true;
  }

  const roleAttr = element.getAttribute("role");
  if (roleAttr !== null) {
    const roles = roleAttr.trim().toLowerCase().split(/\s+/);
    for (const role of roles) {
      if (INTERACTIVE_ARIA_ROLES.has(role)) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Checks whether a single element is inherently interactive or editable.
 */
export function isDirectlyInteractiveElement(element: Element): boolean {
  return (
    isInherentlyInteractiveElement(element) || isContentEditableElement(element)
  );
}

function toElement(target: EventTarget | null): Element | null {
  if (target === null || typeof target !== "object") {
    return null;
  }

  if (!("nodeType" in target)) {
    return null;
  }

  const node = target as Node;
  if (node.nodeType === 1) {
    return node as Element;
  }

  return node.parentElement;
}

function getParentAcrossShadow(element: Element): Element | null {
  if (element.parentElement !== null) {
    return element.parentElement;
  }

  const root = element.getRootNode();
  if (typeof ShadowRoot !== "undefined" && root instanceof ShadowRoot) {
    return root.host;
  }

  return null;
}

/**
 * Walks up the DOM and open ShadowRoot host chain to detect any interactive ancestor
 * or editable state on the target element.
 */
export function hasInteractiveAncestorOrSelf(target: EventTarget | null): boolean {
  let current = toElement(target);
  if (current !== null && isContentEditableElement(current)) {
    return true;
  }

  let depth = 0;

  while (current !== null && depth < MAX_SHADOW_DEPTH * 4) {
    if (isInherentlyInteractiveElement(current)) {
      return true;
    }
    current = getParentAcrossShadow(current);
    depth += 1;
  }

  return false;
}

function isElementLike(value: unknown): value is Element {
  return (
    value !== null &&
    typeof value === "object" &&
    "nodeType" in value &&
    (value as Node).nodeType === 1 &&
    "tagName" in value &&
    typeof (value as Element).tagName === "string"
  );
}

/**
 * Returns true only when it is safe to intercept Space/Shift+Space for scrolling.
 */
export function shouldInterceptSpace(
  event: KeyboardEvent,
  doc: Document = document,
): boolean {
  if (!isSpaceKeyEvent(event)) {
    return false;
  }

  if (event.defaultPrevented) {
    return false;
  }

  if (event.isComposing || event.keyCode === 229) {
    return false;
  }

  if (doc.fullscreenElement != null) {
    return false;
  }

  if (hasInteractiveAncestorOrSelf(getDeepActiveElement(doc))) {
    return false;
  }

  if (hasInteractiveAncestorOrSelf(event.target)) {
    return false;
  }

  if (typeof event.composedPath === "function") {
    let checkedFirstElement = false;
    for (const entry of event.composedPath()) {
      if (!isElementLike(entry)) {
        continue;
      }
      if (!checkedFirstElement) {
        checkedFirstElement = true;
        if (isContentEditableElement(entry)) {
          return false;
        }
      }
      if (isInherentlyInteractiveElement(entry)) {
        return false;
      }
    }
  }

  return true;
}

/**
 * Throttles held-key repeat events so holding Space does not queue excessive scroll jumps.
 */
export function createRepeatThrottle(
  intervalMs: number = REPEAT_THROTTLE_MS,
): RepeatThrottle {
  let lastAllowedAt: number | null = null;

  return {
    shouldThrottle(isRepeat: boolean, now: number = Date.now()): boolean {
      if (!isRepeat) {
        lastAllowedAt = now;
        return false;
      }

      if (lastAllowedAt !== null && now - lastAllowedAt < intervalMs) {
        return true;
      }

      lastAllowedAt = now;
      return false;
    },
    reset(): void {
      lastAllowedAt = null;
    },
  };
}
