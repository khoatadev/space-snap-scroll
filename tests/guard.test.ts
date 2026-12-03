import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  REPEAT_THROTTLE_MS,
  createRepeatThrottle,
  getDeepActiveElement,
  shouldInterceptSpace,
} from "../src/content/guard";
import {
  attachSpaceScrollListener,
  createSpaceKeydownHandler,
} from "../src/content/index";

function createSpaceEvent(
  init: Partial<KeyboardEventInit> & { keyCode?: number } = {},
): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key: " ",
    code: "Space",
    bubbles: true,
    cancelable: true,
    composed: true,
    ...init,
  });

  if (init.keyCode !== undefined) {
    Object.defineProperty(event, "keyCode", {
      value: init.keyCode,
      configurable: true,
    });
  }

  return event;
}

describe("guard: key, modifier, IME, fullscreen, and interactive element filtering", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    document.designMode = "off";
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.designMode = "off";
    Object.defineProperty(document, "fullscreenElement", {
      value: null,
      configurable: true,
    });
  });

  it("allows bare Space and Shift+Space on non-interactive elements", () => {
    const article = document.createElement("article");
    article.tabIndex = 0;
    document.body.appendChild(article);
    article.focus();

    const spaceEvent = createSpaceEvent();
    const shiftSpaceEvent = createSpaceEvent({ shiftKey: true });

    expect(shouldInterceptSpace(spaceEvent, document)).toBe(true);
    expect(shouldInterceptSpace(shiftSpaceEvent, document)).toBe(true);
  });

  it("rejects Space with Ctrl, Alt, or Meta modifiers and non-Space keys", () => {
    expect(
      shouldInterceptSpace(createSpaceEvent({ ctrlKey: true }), document),
    ).toBe(false);
    expect(
      shouldInterceptSpace(createSpaceEvent({ altKey: true }), document),
    ).toBe(false);
    expect(
      shouldInterceptSpace(createSpaceEvent({ metaKey: true }), document),
    ).toBe(false);

    const enterEvent = new KeyboardEvent("keydown", {
      key: "Enter",
      code: "Enter",
      bubbles: true,
      cancelable: true,
    });
    expect(shouldInterceptSpace(enterEvent, document)).toBe(false);
  });

  it("rejects defaultPrevented, IME composing, keyCode 229, and fullscreen mode", () => {
    const prevented = createSpaceEvent();
    prevented.preventDefault();
    expect(shouldInterceptSpace(prevented, document)).toBe(false);

    expect(
      shouldInterceptSpace(createSpaceEvent({ isComposing: true }), document),
    ).toBe(false);

    expect(
      shouldInterceptSpace(createSpaceEvent({ keyCode: 229 }), document),
    ).toBe(false);

    const video = document.createElement("div");
    Object.defineProperty(document, "fullscreenElement", {
      value: video,
      configurable: true,
    });
    expect(shouldInterceptSpace(createSpaceEvent(), document)).toBe(false);
  });

  it("rejects native interactive HTML elements and links with href, while allowing anchor without href", () => {
    const interactiveTags = [
      "input",
      "textarea",
      "select",
      "button",
      "summary",
      "video",
      "audio",
    ] as const;

    for (const tag of interactiveTags) {
      const el = document.createElement(tag);
      el.tabIndex = 0;
      document.body.appendChild(el);
      el.focus();

      expect(shouldInterceptSpace(createSpaceEvent(), document)).toBe(false);
    }

    const linkWithHref = document.createElement("a");
    linkWithHref.setAttribute("href", "https://example.com");
    document.body.appendChild(linkWithHref);
    linkWithHref.focus();
    expect(shouldInterceptSpace(createSpaceEvent(), document)).toBe(false);

    const anchorWithoutHref = document.createElement("a");
    anchorWithoutHref.tabIndex = 0;
    document.body.appendChild(anchorWithoutHref);
    anchorWithoutHref.focus();
    expect(shouldInterceptSpace(createSpaceEvent(), document)).toBe(true);
  });

  it("rejects contenteditable elements, descendants, and designMode, while respecting contenteditable='false'", () => {
    for (const attrValue of ["", "true", "plaintext-only"]) {
      const editor = document.createElement("div");
      editor.setAttribute("contenteditable", attrValue);
      const child = document.createElement("span");
      child.tabIndex = 0;
      editor.appendChild(child);
      document.body.appendChild(editor);

      child.focus();
      expect(shouldInterceptSpace(createSpaceEvent(), document)).toBe(false);
    }

    const editor = document.createElement("div");
    editor.setAttribute("contenteditable", "true");
    const nonEditableIsland = document.createElement("div");
    nonEditableIsland.setAttribute("contenteditable", "false");
    nonEditableIsland.tabIndex = 0;
    editor.appendChild(nonEditableIsland);
    document.body.appendChild(editor);

    nonEditableIsland.focus();
    expect(shouldInterceptSpace(createSpaceEvent(), document)).toBe(true);

    const plain = document.createElement("div");
    plain.tabIndex = 0;
    document.body.appendChild(plain);
    plain.focus();
    document.designMode = "on";
    expect(shouldInterceptSpace(createSpaceEvent(), document)).toBe(false);
  });

  it("rejects interactive controls inside single and nested Shadow DOM trees", () => {
    const host = document.createElement("div");
    const shadow = host.attachShadow({ mode: "open" });
    const innerHost = document.createElement("div");
    const nestedShadow = innerHost.attachShadow({ mode: "open" });
    const input = document.createElement("input");
    nestedShadow.appendChild(input);
    shadow.appendChild(innerHost);
    document.body.appendChild(host);

    input.focus();
    expect(getDeepActiveElement(document)).toBe(input);

    const event = createSpaceEvent();
    host.dispatchEvent(event);
    expect(shouldInterceptSpace(event, document)).toBe(false);

    const editableHost = document.createElement("div");
    const editableShadow = editableHost.attachShadow({ mode: "open" });
    const editableDiv = document.createElement("div");
    editableDiv.setAttribute("contenteditable", "true");
    editableDiv.tabIndex = 0;
    editableShadow.appendChild(editableDiv);
    document.body.appendChild(editableHost);

    editableDiv.focus();
    expect(getDeepActiveElement(document)).toBe(editableDiv);
    expect(shouldInterceptSpace(createSpaceEvent(), document)).toBe(false);

    const buttonHost = document.createElement("div");
    buttonHost.setAttribute("role", "button");
    const buttonShadow = buttonHost.attachShadow({ mode: "open" });
    const span = document.createElement("span");
    span.tabIndex = 0;
    buttonShadow.appendChild(span);
    document.body.appendChild(buttonHost);

    span.focus();
    expect(shouldInterceptSpace(createSpaceEvent(), document)).toBe(false);

    const plainHost = document.createElement("div");
    const plainShadow = plainHost.attachShadow({ mode: "open" });
    const plainContent = document.createElement("div");
    plainContent.tabIndex = 0;
    plainShadow.appendChild(plainContent);
    document.body.appendChild(plainHost);

    plainContent.focus();
    expect(getDeepActiveElement(document)).toBe(plainContent);
    expect(shouldInterceptSpace(createSpaceEvent(), document)).toBe(true);
  });

  it("rejects all interactive ARIA roles and their descendants while allowing non-interactive roles", () => {
    const interactiveRoles = [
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
    ];

    for (const role of interactiveRoles) {
      const container = document.createElement("div");
      container.setAttribute("role", role);
      const child = document.createElement("span");
      child.tabIndex = 0;
      container.appendChild(child);
      document.body.appendChild(container);

      child.focus();
      expect(shouldInterceptSpace(createSpaceEvent(), document)).toBe(false);
    }

    for (const role of ["article", "main"]) {
      const region = document.createElement("div");
      region.setAttribute("role", role);
      region.tabIndex = 0;
      document.body.appendChild(region);

      region.focus();
      expect(shouldInterceptSpace(createSpaceEvent(), document)).toBe(true);
    }
  });
});

describe("guard: repeat throttle", () => {
  it("throttles held-key repeats within interval and resets on fresh press", () => {
    const throttle = createRepeatThrottle(REPEAT_THROTTLE_MS);

    expect(throttle.shouldThrottle(false, 1000)).toBe(false);
    expect(throttle.shouldThrottle(true, 1100)).toBe(true);
    expect(throttle.shouldThrottle(true, 1219)).toBe(true);
    expect(throttle.shouldThrottle(true, 1220)).toBe(false);
    expect(throttle.shouldThrottle(true, 1300)).toBe(true);
    expect(throttle.shouldThrottle(false, 1310)).toBe(false);
  });
});

describe("content index: Space and Shift+Space half-viewport fallback scroll smoke tests", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    Object.defineProperty(window, "innerWidth", {
      value: 1280,
      configurable: true,
    });
    Object.defineProperty(window, "innerHeight", {
      value: 800,
      configurable: true,
    });
    Object.defineProperty(window, "scrollY", {
      value: 0,
      configurable: true,
    });
    Object.defineProperty(window, "scrollX", {
      value: 0,
      configurable: true,
    });
    Object.defineProperty(document.documentElement, "scrollHeight", {
      value: 2000,
      configurable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("scrolls down and up 50% viewport smoothly, prevents default on throttled repeats, and ignores focused inputs", () => {
    const scrollToSpy = vi
      .spyOn(window, "scrollTo")
      .mockImplementation(() => {});

    let currentTime = 1000;
    const handler = createSpaceKeydownHandler({
      win: window,
      doc: document,
      now: (): number => currentTime,
    });

    const downEvent = createSpaceEvent();
    handler(downEvent);
    expect(downEvent.defaultPrevented).toBe(true);
    expect(scrollToSpy).toHaveBeenNthCalledWith(1, {
      top: 400,
      left: 0,
      behavior: "smooth",
    });

    currentTime = 1100;
    const throttledRepeat = createSpaceEvent({ repeat: true });
    handler(throttledRepeat);
    expect(throttledRepeat.defaultPrevented).toBe(true);
    expect(scrollToSpy).toHaveBeenCalledTimes(1);

    currentTime = 1250;
    const allowedRepeat = createSpaceEvent({ repeat: true, shiftKey: true });
    handler(allowedRepeat);
    expect(allowedRepeat.defaultPrevented).toBe(true);
    expect(scrollToSpy).toHaveBeenNthCalledWith(2, {
      top: 0,
      left: 0,
      behavior: "smooth",
    });

    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();

    const inputSpaceEvent = createSpaceEvent();
    input.dispatchEvent(inputSpaceEvent);
    handler(inputSpaceEvent);
    expect(inputSpaceEvent.defaultPrevented).toBe(false);
    expect(scrollToSpy).toHaveBeenCalledTimes(2);
  });

  it("attaches and detaches window keydown listener cleanly", () => {
    const scrollToSpy = vi
      .spyOn(window, "scrollTo")
      .mockImplementation(() => {});
    const detach = attachSpaceScrollListener(window, document);

    const firstEvent = createSpaceEvent();
    window.dispatchEvent(firstEvent);
    expect(firstEvent.defaultPrevented).toBe(true);
    expect(scrollToSpy).toHaveBeenCalledTimes(1);

    detach();

    const afterDetachEvent = createSpaceEvent();
    window.dispatchEvent(afterDetachEvent);
    expect(afterDetachEvent.defaultPrevented).toBe(false);
    expect(scrollToSpy).toHaveBeenCalledTimes(1);
  });
});
