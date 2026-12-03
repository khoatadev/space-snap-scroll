import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MAX_SNAP_GAP_RATIO,
  type PostMetrics,
  type ViewportMetrics,
  computeNextScrollTarget,
  createSpaceScroller,
} from "../src/content/scroller";

function mockRect(
  el: Element,
  rect: { left?: number; top: number; width: number; height: number },
): void {
  const left = rect.left ?? 0;
  const right = left + rect.width;
  const bottom = rect.top + rect.height;
  vi.spyOn(el, "getBoundingClientRect").mockReturnValue({
    x: left,
    y: rect.top,
    left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    right,
    bottom,
    toJSON: (): Record<string, number> => ({
      x: left,
      y: rect.top,
      left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      right,
      bottom,
    }),
  } as DOMRect);
}

describe("scroller: computeNextScrollTarget", () => {
  it("aligns fitting posts cleanly in center and top modes with and without sticky header", () => {
    const posts: PostMetrics[] = [
      { top: 500, bottom: 800, height: 300 },
      { top: 900, bottom: 1200, height: 300 },
    ];

    const noHeaderViewport: ViewportMetrics = {
      scrollY: 0,
      viewportHeight: 800,
      maxScrollY: 2000,
      stickyHeaderHeight: 0,
    };

    // center without header: 500 - 0 - (800 - 300) / 2 = 250
    expect(computeNextScrollTarget(posts, noHeaderViewport, 1, "center")).toEqual({
      targetY: 250,
      mode: "snap",
      postIndex: 0,
    });

    // top without header: 500 - 0 - 16 = 484
    expect(computeNextScrollTarget(posts, noHeaderViewport, 1, "top")).toEqual({
      targetY: 484,
      mode: "snap",
      postIndex: 0,
    });

    const headerViewport: ViewportMetrics = {
      scrollY: 0,
      viewportHeight: 800,
      maxScrollY: 2000,
      stickyHeaderHeight: 60,
    };

    // center with 60px header: usableHeight = 740, 500 - 60 - (740 - 300) / 2 = 220
    expect(computeNextScrollTarget(posts, headerViewport, 1, "center")).toEqual({
      targetY: 220,
      mode: "snap",
      postIndex: 0,
    });

    // top with 60px header: 500 - 60 - 16 = 424
    expect(computeNextScrollTarget(posts, headerViewport, 1, "top")).toEqual({
      targetY: 424,
      mode: "snap",
      postIndex: 0,
    });
  });

  it("steps through tall posts in ~75% increments down and up before moving to adjacent posts", () => {
    // usableTop = 60, usableHeight = 740, fitThreshold = 708, tallStep = round(740 * 0.75) = 555
    const posts: PostMetrics[] = [
      { top: 100, bottom: 300, height: 200 },
      { top: 1000, bottom: 3000, height: 2000 },
      { top: 3200, bottom: 3500, height: 300 },
    ];
    const baseViewport: Omit<ViewportMetrics, "scrollY"> = {
      viewportHeight: 800,
      maxScrollY: 4000,
      stickyHeaderHeight: 60,
    };

    // Enter tall post from above -> topTarget = 1000 - 60 - 16 = 924
    const enterDown = computeNextScrollTarget(
      posts,
      { ...baseViewport, scrollY: 500 },
      1,
      "center",
    );
    expect(enterDown).toEqual({ targetY: 924, mode: "snap", postIndex: 1 });

    // Step 1 inside tall post: 924 + 555 = 1479
    const step1 = computeNextScrollTarget(
      posts,
      { ...baseViewport, scrollY: 924 },
      1,
      "center",
    );
    expect(step1).toEqual({ targetY: 1479, mode: "tall-step", postIndex: 1 });

    // Step 2: 1479 + 555 = 2034
    const step2 = computeNextScrollTarget(
      posts,
      { ...baseViewport, scrollY: 1479 },
      1,
      "center",
    );
    expect(step2).toEqual({ targetY: 2034, mode: "tall-step", postIndex: 1 });

    // Step 3 clamps to bottomTarget = 3000 - 800 + 16 = 2216
    const step3 = computeNextScrollTarget(
      posts,
      { ...baseViewport, scrollY: 2034 },
      1,
      "center",
    );
    expect(step3).toEqual({ targetY: 2216, mode: "tall-step", postIndex: 1 });

    // Once bottom is visible (within 24px), next Space snaps to post 2: 3200 - 60 - (740-300)/2 = 2920
    const nextPost = computeNextScrollTarget(
      posts,
      { ...baseViewport, scrollY: 2216 },
      1,
      "center",
    );
    expect(nextPost).toEqual({ targetY: 2920, mode: "snap", postIndex: 2 });

    // Shift+Space from post 2 snaps to bottom of tall post (2216)
    const enterUp = computeNextScrollTarget(
      posts,
      { ...baseViewport, scrollY: 2920 },
      -1,
      "center",
    );
    expect(enterUp).toEqual({ targetY: 2216, mode: "snap", postIndex: 1 });

    // Step up inside tall post: 2216 - 555 = 1661 -> 1106 -> clamped at topTarget 924
    expect(
      computeNextScrollTarget(
        posts,
        { ...baseViewport, scrollY: 2216 },
        -1,
        "center",
      ),
    ).toEqual({ targetY: 1661, mode: "tall-step", postIndex: 1 });
    expect(
      computeNextScrollTarget(
        posts,
        { ...baseViewport, scrollY: 1661 },
        -1,
        "center",
      ),
    ).toEqual({ targetY: 1106, mode: "tall-step", postIndex: 1 });
    expect(
      computeNextScrollTarget(
        posts,
        { ...baseViewport, scrollY: 1106 },
        -1,
        "center",
      ),
    ).toEqual({ targetY: 924, mode: "tall-step", postIndex: 1 });

    // At top of tall post, Shift+Space snaps back to post 0
    // post 0 centered target = 100 - 60 - (740 - 200)/2 = -230 -> clamped 0
    expect(
      computeNextScrollTarget(
        posts,
        { ...baseViewport, scrollY: 924 },
        -1,
        "center",
      ),
    ).toEqual({ targetY: 0, mode: "snap", postIndex: 0 });
  });

  it("handles mixed short and tall posts in sequence forward and backward", () => {
    const posts: PostMetrics[] = [
      { top: 100, bottom: 300, height: 200 },
      { top: 400, bottom: 1600, height: 1200 },
      { top: 1700, bottom: 1950, height: 250 },
    ];
    const base: Omit<ViewportMetrics, "scrollY"> = {
      viewportHeight: 800,
      maxScrollY: 2000,
      stickyHeaderHeight: 0,
    };

    let y = 0;
    const forwardModes: Array<[number, string, number | null]> = [];
    for (let i = 0; i < 6; i += 1) {
      const plan = computeNextScrollTarget(posts, { ...base, scrollY: y }, 1, "center");
      forwardModes.push([plan.targetY, plan.mode, plan.postIndex]);
      y = plan.targetY;
    }

    // Post 0 fits (center=0, so skipped at y=0) -> snaps post 1 top (384) -> tall-step bottom (816) -> snaps post 2 (1425) -> fallback (1825) -> fallback/boundary (2000)
    expect(forwardModes).toEqual([
      [384, "snap", 1],
      [816, "tall-step", 1],
      [1425, "snap", 2],
      [1825, "fallback", null],
      [2000, "fallback", null],
      [2000, "boundary", null],
    ]);

    const backwardModes: Array<[number, string, number | null]> = [];
    for (let i = 0; i < 4; i += 1) {
      const plan = computeNextScrollTarget(posts, { ...base, scrollY: y }, -1, "center");
      backwardModes.push([plan.targetY, plan.mode, plan.postIndex]);
      y = plan.targetY;
    }

    expect(backwardModes).toEqual([
      [1425, "snap", 2],
      [816, "snap", 1],
      [384, "tall-step", 1],
      [0, "snap", 0],
    ]);
  });

  it("falls back to 50% usableHeight without posts and respects top/bottom boundaries", () => {
    const viewport: ViewportMetrics = {
      scrollY: 0,
      viewportHeight: 800,
      maxScrollY: 1200,
      stickyHeaderHeight: 60,
    };
    // usableHeight = 740 -> fallbackStep = 370
    expect(computeNextScrollTarget([], viewport, 1, "center")).toEqual({
      targetY: 370,
      mode: "fallback",
      postIndex: null,
    });
    expect(computeNextScrollTarget([], viewport, -1, "center")).toEqual({
      targetY: 0,
      mode: "boundary",
      postIndex: null,
    });
    expect(
      computeNextScrollTarget([], { ...viewport, scrollY: 1200 }, 1, "center"),
    ).toEqual({
      targetY: 1200,
      mode: "boundary",
      postIndex: null,
    });
    expect(
      computeNextScrollTarget([], { ...viewport, scrollY: 1000 }, 1, "center"),
    ).toEqual({
      targetY: 1200,
      mode: "fallback",
      postIndex: null,
    });
  });

  it("guards against jumping over more than 1 usableHeight of unseen content forward and backward", () => {
    expect(MAX_SNAP_GAP_RATIO).toBe(1);

    const farBottomPost: PostMetrics[] = [
      { top: 4000, bottom: 4300, height: 300 },
    ];
    const viewportNoHeader: Omit<ViewportMetrics, "scrollY"> = {
      viewportHeight: 800,
      maxScrollY: 4500,
      stickyHeaderHeight: 0,
    };

    // Forward from scrollY=0: viewportBottom=800, maxUnseenGap=800 -> post.top (4000) > 1600 -> fallback steps of 400
    let y = 0;
    const steps: Array<[number, string, number | null]> = [];
    for (let i = 0; i < 7; i += 1) {
      const plan = computeNextScrollTarget(
        farBottomPost,
        { ...viewportNoHeader, scrollY: y },
        1,
        "center",
      );
      steps.push([plan.targetY, plan.mode, plan.postIndex]);
      y = plan.targetY;
    }

    // At scrollY=2400, viewportBottom=3200, 3200 + 800 = 4000 >= post.top -> snaps to 4000 - 250 = 3750
    expect(steps).toEqual([
      [400, "fallback", null],
      [800, "fallback", null],
      [1200, "fallback", null],
      [1600, "fallback", null],
      [2000, "fallback", null],
      [2400, "fallback", null],
      [3750, "snap", 0],
    ]);

    // With sticky header (60px): usableHeight=740, fallbackStep=370
    expect(
      computeNextScrollTarget(
        farBottomPost,
        {
          scrollY: 0,
          viewportHeight: 800,
          maxScrollY: 4500,
          stickyHeaderHeight: 60,
        },
        1,
        "center",
      ),
    ).toEqual({
      targetY: 370,
      mode: "fallback",
      postIndex: null,
    });

    // Normal gap below Composer + Stories (top=1200 <= 800 + 800) still snaps directly
    expect(
      computeNextScrollTarget(
        [{ top: 1200, bottom: 1500, height: 300 }],
        { ...viewportNoHeader, scrollY: 0 },
        1,
        "center",
      ),
    ).toEqual({
      targetY: 950,
      mode: "snap",
      postIndex: 0,
    });

    // Backward from scrollY=3000 with stray post at top (bottom=400)
    const farTopPost: PostMetrics[] = [{ top: 100, bottom: 400, height: 300 }];
    let backY = 3000;
    const backSteps: Array<[number, string, number | null]> = [];
    for (let i = 0; i < 6; i += 1) {
      const plan = computeNextScrollTarget(
        farTopPost,
        { ...viewportNoHeader, scrollY: backY },
        -1,
        "center",
      );
      backSteps.push([plan.targetY, plan.mode, plan.postIndex]);
      backY = plan.targetY;
    }

    // At scrollY=1200, viewportTop=1200, 1200 - 800 = 400 <= post.bottom -> snaps to 0
    expect(backSteps).toEqual([
      [2600, "fallback", null],
      [2200, "fallback", null],
      [1800, "fallback", null],
      [1400, "fallback", null],
      [1000, "fallback", null],
      [0, "snap", 0],
    ]);

    // Exact forward boundary: viewportBottom (800) + usableHeight (800) = 1600
    expect(
      computeNextScrollTarget(
        [{ top: 1600, bottom: 1900, height: 300 }],
        { ...viewportNoHeader, scrollY: 0 },
        1,
        "center",
      ),
    ).toEqual({ targetY: 1350, mode: "snap", postIndex: 0 });
    expect(
      computeNextScrollTarget(
        [{ top: 1601, bottom: 1901, height: 300 }],
        { ...viewportNoHeader, scrollY: 0 },
        1,
        "center",
      ),
    ).toEqual({ targetY: 400, mode: "fallback", postIndex: null });

    // Exact backward boundary with 60px header: viewportTop (2060) - usableHeight (740) = 1320
    const stickyViewport: ViewportMetrics = {
      scrollY: 2000,
      viewportHeight: 800,
      maxScrollY: 4000,
      stickyHeaderHeight: 60,
    };
    expect(
      computeNextScrollTarget(
        [{ top: 1020, bottom: 1320, height: 300 }],
        stickyViewport,
        -1,
        "center",
      ),
    ).toEqual({ targetY: 740, mode: "snap", postIndex: 0 });
    expect(
      computeNextScrollTarget(
        [{ top: 1019, bottom: 1319, height: 300 }],
        stickyViewport,
        -1,
        "center",
      ),
    ).toEqual({ targetY: 1630, mode: "fallback", postIndex: null });
  });
});

describe("scroller: createSpaceScroller rapid-press & dynamic DOM", () => {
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
      value: 42,
      configurable: true,
    });
    Object.defineProperty(document.documentElement, "scrollHeight", {
      value: 4000,
      configurable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("uses pendingTargetY for rapid consecutive presses even when window.scrollY is stale, preserves scrollX, and expires after window", () => {
    const scrollToSpy = vi
      .spyOn(window, "scrollTo")
      .mockImplementation(() => {});

    const a1 = document.createElement("article");
    const a2 = document.createElement("article");
    const a3 = document.createElement("article");
    document.body.append(a1, a2, a3);

    mockRect(a1, { top: 600, width: 700, height: 300 });
    mockRect(a2, { top: 1200, width: 700, height: 300 });
    mockRect(a3, { top: 1800, width: 700, height: 300 });

    let nowMs = 1000;
    const scroller = createSpaceScroller({
      win: window,
      doc: document,
      now: (): number => nowMs,
      rapidPressWindowMs: 450,
    });

    // Press 1 at t=1000: snaps to a1 (600 - (800 - 300)/2 = 350)
    const p1 = scroller.scroll(1);
    expect(p1).toEqual({ targetY: 350, mode: "snap", postIndex: 0 });
    expect(scrollToSpy).toHaveBeenNthCalledWith(1, {
      top: 350,
      left: 42,
      behavior: "smooth",
    });

    // window.scrollY stays stale at 100 mid-animation; rapid press at t=1200 advances to a2 (950)
    Object.defineProperty(window, "scrollY", { value: 100, configurable: true });
    mockRect(a1, { top: 500, width: 700, height: 300 });
    mockRect(a2, { top: 1100, width: 700, height: 300 });
    mockRect(a3, { top: 1700, width: 700, height: 300 });
    nowMs = 1200;

    const p2 = scroller.scroll(1);
    expect(p2).toEqual({ targetY: 950, mode: "snap", postIndex: 1 });
    expect(scrollToSpy).toHaveBeenNthCalledWith(2, {
      top: 950,
      left: 42,
      behavior: "smooth",
    });

    // Rapid press at t=1400 advances to a3 (1550)
    nowMs = 1400;
    const p3 = scroller.scroll(1);
    expect(p3).toEqual({ targetY: 1550, mode: "snap", postIndex: 2 });

    // After rapidPressWindowMs expires (t=1900 > 1400 + 450), falls back to current window.scrollY (100)
    nowMs = 1900;
    const p4 = scroller.scroll(1);
    expect(p4).toEqual({ targetY: 350, mode: "snap", postIndex: 0 });
  });

  it("queries newly appended DOM posts dynamically between presses without caching", () => {
    const scrollToSpy = vi
      .spyOn(window, "scrollTo")
      .mockImplementation(() => {});

    const a1 = document.createElement("article");
    const a2 = document.createElement("article");
    document.body.append(a1, a2);
    mockRect(a1, { top: 500, width: 700, height: 300 });
    mockRect(a2, { top: 1100, width: 700, height: 300 });

    let nowMs = 1000;
    const scroller = createSpaceScroller({
      win: window,
      doc: document,
      now: (): number => nowMs,
      scrollBehavior: "instant",
    });

    const first = scroller.scroll(1);
    expect(first).toEqual({ targetY: 250, mode: "snap", postIndex: 0 });

    // Simulate page actually scrolled to 850 (at a2) and a3 appended dynamically
    Object.defineProperty(window, "scrollY", { value: 850, configurable: true });
    mockRect(a1, { top: -350, width: 700, height: 300 });
    mockRect(a2, { top: 250, width: 700, height: 300 });

    const a3 = document.createElement("article");
    document.body.append(a3);
    mockRect(a3, { top: 950, width: 700, height: 300 }); // doc top = 1800 -> center = 1550
    nowMs = 2000;

    const next = scroller.scroll(1);
    expect(next).toEqual({ targetY: 1550, mode: "snap", postIndex: 2 });
    expect(scrollToSpy).toHaveBeenLastCalledWith({
      top: 1550,
      left: 42,
      behavior: "instant",
    });
  });

  it("accounts for detected sticky header height when computing targetY through scroll()", () => {
    const scrollToSpy = vi
      .spyOn(window, "scrollTo")
      .mockImplementation(() => {});

    const header = document.createElement("header");
    header.style.position = "fixed";
    const article = document.createElement("article");
    document.body.append(header, article);

    mockRect(header, { top: 0, width: 1280, height: 60 });
    mockRect(article, { top: 600, width: 700, height: 300 });

    const scroller = createSpaceScroller({
      win: window,
      doc: document,
    });

    const plan = scroller.scroll(1);
    expect(plan).toEqual({ targetY: 320, mode: "snap", postIndex: 0 });
    expect(scrollToSpy).toHaveBeenCalledWith({
      top: 320,
      left: 42,
      behavior: "smooth",
    });
  });
});
