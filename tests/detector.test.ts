import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MAX_CONTAINER_CHECKS,
  detectPosts,
  detectStickyHeaderHeight,
  removeNestedElements,
} from "../src/content/detector";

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

function setViewport(
  width: number,
  height: number,
  scrollY = 0,
): void {
  Object.defineProperty(window, "innerWidth", {
    value: width,
    configurable: true,
  });
  Object.defineProperty(window, "innerHeight", {
    value: height,
    configurable: true,
  });
  Object.defineProperty(window, "scrollY", {
    value: scrollY,
    configurable: true,
  });
}

describe("detector: removeNestedElements", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("removes descendants of already-included elements and deduplicates preserving order", () => {
    const outer1 = document.createElement("article");
    const inner1 = document.createElement("div");
    inner1.setAttribute("role", "article");
    const deepInner = document.createElement("article");
    inner1.appendChild(deepInner);
    outer1.appendChild(inner1);

    const outer2 = document.createElement("article");
    document.body.append(outer1, outer2);

    const result = removeNestedElements([
      inner1,
      outer1,
      deepInner,
      outer2,
      outer1,
    ]);
    expect(result).toEqual([outer1, outer2]);
  });
});

describe("detector: detectPosts", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    setViewport(1280, 800, 0);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("detects semantic <article> and [role='article'] sorted top-to-bottom with non-zero scrollY", () => {
    setViewport(1280, 800, 300);

    const second = document.createElement("div");
    second.setAttribute("role", "article");
    const first = document.createElement("article");

    document.body.append(second, first);
    mockRect(second, { top: 450, width: 600, height: 220 });
    mockRect(first, { top: -100, width: 600, height: 180 });

    const posts = detectPosts(document, window);
    expect(posts).toHaveLength(2);
    expect(posts[0]?.element).toBe(first);
    expect(posts[0]).toMatchObject({
      top: 200,
      bottom: 380,
      height: 180,
      width: 600,
    });
    expect(posts[1]?.element).toBe(second);
    expect(posts[1]).toMatchObject({
      top: 750,
      bottom: 970,
      height: 220,
      width: 600,
    });
  });

  it("filters hidden, aria-hidden, fixed, and undersized candidates", () => {
    const valid1 = document.createElement("article");
    const valid2 = document.createElement("article");
    const displayNone = document.createElement("article");
    displayNone.style.display = "none";
    const visHidden = document.createElement("article");
    visHidden.style.visibility = "hidden";
    const hiddenAttr = document.createElement("article");
    hiddenAttr.setAttribute("hidden", "");
    const ariaHidden = document.createElement("article");
    ariaHidden.setAttribute("aria-hidden", "true");
    const fixedEl = document.createElement("article");
    fixedEl.style.position = "fixed";
    const tooShort = document.createElement("article");
    const tooNarrow = document.createElement("article");

    document.body.append(
      valid1,
      valid2,
      displayNone,
      visHidden,
      hiddenAttr,
      ariaHidden,
      fixedEl,
      tooShort,
      tooNarrow,
    );

    mockRect(valid1, { top: 100, width: 600, height: 200 });
    mockRect(valid2, { top: 340, width: 600, height: 200 });
    mockRect(displayNone, { top: 600, width: 600, height: 200 });
    mockRect(visHidden, { top: 820, width: 600, height: 200 });
    mockRect(hiddenAttr, { top: 1040, width: 600, height: 200 });
    mockRect(ariaHidden, { top: 1260, width: 600, height: 200 });
    mockRect(fixedEl, { top: 20, width: 600, height: 120 });
    mockRect(tooShort, { top: 1500, width: 600, height: 59 });
    mockRect(tooNarrow, { top: 1600, width: 179, height: 200 });

    const posts = detectPosts(document, window);
    expect(posts.map((p) => p.element)).toEqual([valid1, valid2]);
  });

  it("deduplicates nested [role='article'] comments inside a parent <article>", () => {
    const parent1 = document.createElement("article");
    const comment1 = document.createElement("div");
    comment1.setAttribute("role", "article");
    const comment2 = document.createElement("article");
    parent1.append(comment1, comment2);

    const parent2 = document.createElement("article");
    document.body.append(parent1, parent2);

    mockRect(parent1, { top: 50, width: 650, height: 400 });
    mockRect(comment1, { top: 180, width: 600, height: 100 });
    mockRect(comment2, { top: 300, width: 600, height: 100 });
    mockRect(parent2, { top: 500, width: 650, height: 350 });

    const posts = detectPosts(document, window);
    expect(posts.map((p) => p.element)).toEqual([parent1, parent2]);
  });

  it("detects repeating card lists (div.post-card and ul > li) while ignoring chrome, plain text, and horizontal rows", () => {
    const header = document.createElement("header");
    const navList = document.createElement("ul");
    for (let i = 0; i < 3; i += 1) {
      const li = document.createElement("li");
      li.textContent = `Nav ${i}`;
      navList.appendChild(li);
      mockRect(li, { top: 10 + i * 90, width: 300, height: 85 });
    }
    header.appendChild(navList);

    const main = document.createElement("main");
    mockRect(main, { top: 80, width: 700, height: 1400 });

    const horizontalRow = document.createElement("div");
    mockRect(horizontalRow, { top: 90, width: 700, height: 150 });
    for (let i = 0; i < 3; i += 1) {
      const tile = document.createElement("div");
      tile.className = "promo-tile";
      tile.textContent = `Promo ${i}`;
      horizontalRow.appendChild(tile);
      mockRect(tile, { left: i * 240, top: 90, width: 250, height: 120 });
    }

    const feed = document.createElement("div");
    mockRect(feed, { top: 260, width: 700, height: 1000 });
    const cards: Element[] = [];
    for (let i = 0; i < 3; i += 1) {
      const card = document.createElement("div");
      card.className = "post-card";
      card.textContent = `Post content ${i}`;
      feed.appendChild(card);
      mockRect(card, { top: 260 + i * 240, width: 680, height: 220 });
      cards.push(card);
    }

    const aside = document.createElement("aside");
    const asideList = document.createElement("ul");
    for (let i = 0; i < 2; i += 1) {
      const item = document.createElement("li");
      item.textContent = `Widget ${i}`;
      asideList.appendChild(item);
      mockRect(item, { top: 100 + i * 100, width: 260, height: 90 });
    }
    aside.appendChild(asideList);

    main.append(horizontalRow, feed);
    document.body.append(header, main, aside);

    const posts = detectPosts(document, window);
    expect(posts.map((p) => p.element)).toEqual(cards);

    // Also test ul > li vertical feed when no div.post-card feed exists
    document.body.innerHTML = "";
    const listMain = document.createElement("main");
    mockRect(listMain, { top: 50, width: 700, height: 900 });
    const ul = document.createElement("ul");
    mockRect(ul, { top: 50, width: 700, height: 900 });
    const listItems: Element[] = [];
    for (let i = 0; i < 3; i += 1) {
      const li = document.createElement("li");
      li.textContent = `List post ${i}`;
      ul.appendChild(li);
      mockRect(li, { top: 60 + i * 200, width: 680, height: 180 });
      listItems.push(li);
    }
    listMain.appendChild(ul);
    document.body.appendChild(listMain);

    expect(detectPosts(document, window).map((p) => p.element)).toEqual(
      listItems,
    );
  });

  it("prefers repeating cards inside a single wrapper <article>, keeps standalone single <article>, and returns [] for plain essay", () => {
    const wrapperArticle = document.createElement("article");
    const listContainer = document.createElement("div");
    mockRect(wrapperArticle, { top: 40, width: 700, height: 900 });
    mockRect(listContainer, { top: 40, width: 700, height: 900 });

    const cards: Element[] = [];
    for (let i = 0; i < 3; i += 1) {
      const card = document.createElement("div");
      card.className = "feed-item";
      card.textContent = `Item ${i}`;
      listContainer.appendChild(card);
      mockRect(card, { top: 60 + i * 240, width: 680, height: 210 });
      cards.push(card);
    }
    wrapperArticle.appendChild(listContainer);
    document.body.appendChild(wrapperArticle);

    expect(detectPosts(document, window).map((p) => p.element)).toEqual(cards);

    // Standalone single <article> with no repeating card group
    document.body.innerHTML = "";
    const singleArticle = document.createElement("article");
    const p1 = document.createElement("p");
    p1.textContent = "Paragraph one";
    const p2 = document.createElement("p");
    p2.textContent = "Paragraph two";
    singleArticle.append(p1, p2);
    document.body.appendChild(singleArticle);
    mockRect(singleArticle, { top: 100, width: 700, height: 1200 });
    mockRect(p1, { top: 120, width: 680, height: 200 });
    mockRect(p2, { top: 340, width: 680, height: 200 });

    expect(detectPosts(document, window).map((p) => p.element)).toEqual([
      singleArticle,
    ]);

    // Plain essay with <p> elements only -> []
    document.body.innerHTML = "";
    const essay = document.createElement("div");
    mockRect(essay, { top: 20, width: 700, height: 900 });
    for (let i = 0; i < 4; i += 1) {
      const p = document.createElement("p");
      p.textContent = `Essay paragraph ${i}`;
      essay.appendChild(p);
      mockRect(p, { top: 40 + i * 160, width: 680, height: 140 });
    }
    document.body.appendChild(essay);

    expect(detectPosts(document, window)).toEqual([]);
  });

  it("prioritizes [role='feed'] before [role='main'] and ignores feeds inside complementary or dialog", () => {
    const complementary = document.createElement("aside");
    complementary.setAttribute("role", "complementary");
    const sidebarFeed = document.createElement("div");
    sidebarFeed.setAttribute("role", "feed");
    mockRect(sidebarFeed, { top: 60, width: 320, height: 800 });
    for (let i = 0; i < 2; i += 1) {
      const card = document.createElement("div");
      card.className = "sidebar-card";
      card.textContent = `Sidebar ${i}`;
      sidebarFeed.appendChild(card);
      mockRect(card, { top: 80 + i * 200, width: 300, height: 180 });
    }
    complementary.appendChild(sidebarFeed);

    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    const dialogFeed = document.createElement("div");
    dialogFeed.setAttribute("role", "feed");
    mockRect(dialogFeed, { top: 100, width: 500, height: 600 });
    for (let i = 0; i < 2; i += 1) {
      const card = document.createElement("div");
      card.className = "dialog-card";
      card.textContent = `Dialog ${i}`;
      dialogFeed.appendChild(card);
      mockRect(card, { top: 120 + i * 200, width: 480, height: 180 });
    }
    dialog.appendChild(dialogFeed);

    const main = document.createElement("div");
    main.setAttribute("role", "main");
    mockRect(main, { top: 60, width: 700, height: 2400 });

    // Create > MAX_CONTAINER_CHECKS decoy nodes before the real [role="feed"]
    const decoyWrapper = document.createElement("div");
    for (let i = 0; i < MAX_CONTAINER_CHECKS + 20; i += 1) {
      const decoy = document.createElement("div");
      decoyWrapper.appendChild(decoy);
    }

    const realFeed = document.createElement("div");
    realFeed.setAttribute("role", "feed");
    mockRect(realFeed, { top: 300, width: 680, height: 1200 });
    const feedPosts: Element[] = [];
    for (let i = 0; i < 3; i += 1) {
      const card = document.createElement("div");
      card.className = "feed-item";
      card.textContent = `Feed item ${i}`;
      realFeed.appendChild(card);
      mockRect(card, { top: 320 + i * 260, width: 640, height: 220 });
      feedPosts.push(card);
    }

    main.append(decoyWrapper, realFeed);
    document.body.append(complementary, dialog, main);

    expect(detectPosts(document, window).map((p) => p.element)).toEqual(
      feedPosts,
    );
  });

  it("groups direct <div> children inside [role='feed'] even with distinct or missing classes while rejecting horizontal/empty rows", () => {
    const feed = document.createElement("div");
    feed.setAttribute("role", "feed");
    mockRect(feed, { top: 100, width: 700, height: 1200 });

    const post1 = document.createElement("div");
    post1.className = "obf_a1";
    post1.textContent = "Post without shared class 1";

    const post2 = document.createElement("div");
    post2.className = "obf_b2";
    post2.textContent = "Post without shared class 2";

    const post3 = document.createElement("div");
    post3.textContent = "Classless feed post 3";

    const emptyPlaceholder = document.createElement("div");
    const undersized = document.createElement("div");
    undersized.textContent = "Tiny separator";

    feed.append(post1, emptyPlaceholder, undersized, post2, post3);
    document.body.appendChild(feed);

    mockRect(post1, { top: 120, width: 680, height: 240 });
    mockRect(emptyPlaceholder, { top: 380, width: 680, height: 180 });
    mockRect(undersized, { top: 570, width: 680, height: 40 });
    mockRect(post2, { top: 620, width: 680, height: 260 });
    mockRect(post3, { top: 900, width: 680, height: 220 });

    expect(detectPosts(document, window).map((p) => p.element)).toEqual([
      post1,
      post2,
      post3,
    ]);

    // Horizontal children inside [role="feed"] must still be rejected
    document.body.innerHTML = "";
    const horizontalFeed = document.createElement("div");
    horizontalFeed.setAttribute("role", "feed");
    mockRect(horizontalFeed, { top: 100, width: 700, height: 300 });
    for (let i = 0; i < 3; i += 1) {
      const tile = document.createElement("div");
      tile.textContent = `Horizontal tile ${i}`;
      horizontalFeed.appendChild(tile);
      mockRect(tile, { left: i * 240, top: 110, width: 250, height: 180 });
    }
    document.body.appendChild(horizontalFeed);

    expect(detectPosts(document, window)).toEqual([]);
  });

  it("does not short-circuit on a single stray [role='article'] when a real feed exists, while keeping single-post fallback and adapter filters", () => {
    // Case 1: 1 stray [role="feed"] [role="article"] at bottom must not block >= 2 [role="main"] [role="article"]
    const main = document.createElement("div");
    main.setAttribute("role", "main");
    mockRect(main, { top: 60, width: 700, height: 2000 });

    const mainPost1 = document.createElement("div");
    mainPost1.setAttribute("role", "article");
    mainPost1.textContent = "Main post 1";
    const mainPost2 = document.createElement("div");
    mainPost2.setAttribute("role", "article");
    mainPost2.textContent = "Main post 2";

    const feedWithStray = document.createElement("div");
    feedWithStray.setAttribute("role", "feed");
    const strayArticle = document.createElement("div");
    strayArticle.setAttribute("role", "article");
    strayArticle.textContent = "Stray bottom article";
    feedWithStray.appendChild(strayArticle);

    main.append(mainPost1, mainPost2, feedWithStray);
    document.body.appendChild(main);

    mockRect(mainPost1, { top: 100, width: 640, height: 260 });
    mockRect(mainPost2, { top: 400, width: 640, height: 260 });
    mockRect(strayArticle, { top: 1600, width: 640, height: 220 });

    expect(
      detectPosts(document, window, { hostname: "www.facebook.com" }).map(
        (p) => p.element,
      ),
    ).toEqual([mainPost1, mainPost2, strayArticle]);

    // Case 2: 1 stray [role="article"] inside [role="feed"] must not block >= 2 real [role="feed"] > div posts,
    // and adapter-filtered comments must not leak into semantic fallback
    document.body.innerHTML = "";
    const fbMain = document.createElement("div");
    fbMain.setAttribute("role", "main");
    const fbFeed = document.createElement("div");
    fbFeed.setAttribute("role", "feed");
    mockRect(fbMain, { top: 60, width: 700, height: 4200 });
    mockRect(fbFeed, { top: 200, width: 680, height: 3800 });

    const realDiv1 = document.createElement("div");
    realDiv1.className = "x1";
    realDiv1.textContent = "Real FB post 1";
    const comment1 = document.createElement("div");
    comment1.setAttribute("role", "article");
    comment1.setAttribute("aria-label", "Comment by Alice");
    comment1.textContent = "Filtered comment 1";
    realDiv1.appendChild(comment1);

    const realDiv2 = document.createElement("div");
    realDiv2.className = "x2";
    realDiv2.textContent = "Real FB post 2";
    const comment2 = document.createElement("div");
    comment2.setAttribute("role", "article");
    comment2.setAttribute("aria-label", "Bình luận của Nam");
    comment2.textContent = "Filtered comment 2";
    realDiv2.appendChild(comment2);

    const strayBottomPost = document.createElement("div");
    const strayInnerArticle = document.createElement("div");
    strayInnerArticle.setAttribute("role", "article");
    strayInnerArticle.textContent = "Stray bottom article card";
    strayBottomPost.appendChild(strayInnerArticle);

    fbFeed.append(realDiv1, realDiv2, strayBottomPost);
    fbMain.appendChild(fbFeed);
    document.body.appendChild(fbMain);

    mockRect(realDiv1, { top: 220, width: 640, height: 300 });
    mockRect(comment1, { top: 420, width: 600, height: 80 });
    mockRect(realDiv2, { top: 560, width: 640, height: 300 });
    mockRect(comment2, { top: 760, width: 600, height: 80 });
    mockRect(strayBottomPost, { top: 3600, width: 640, height: 280 });
    mockRect(strayInnerArticle, { top: 3600, width: 640, height: 280 });

    expect(
      detectPosts(document, window, { hostname: "www.facebook.com" }).map(
        (p) => p.element,
      ),
    ).toEqual([realDiv1, realDiv2, strayBottomPost]);

    // Case 3: Single post fallback is still preserved on adapter permalink pages
    document.body.innerHTML = "";
    const singleUnit = document.createElement("div");
    singleUnit.setAttribute("data-pagelet", "FeedUnit_0");
    singleUnit.textContent = "Single Facebook permalink post";
    document.body.appendChild(singleUnit);
    mockRect(singleUnit, { top: 120, width: 640, height: 420 });

    expect(
      detectPosts(document, window, { hostname: "www.facebook.com" }).map(
        (p) => p.element,
      ),
    ).toEqual([singleUnit]);
  });
});

describe("detector: detectStickyHeaderHeight", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    setViewport(1280, 800, 0);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("measures fixed and stuck sticky top headers, including stacked bars and elementsFromPoint hits", () => {
    const topBar = document.createElement("header");
    topBar.style.position = "fixed";
    const subBar = document.createElement("div");
    subBar.style.position = "sticky";
    const nestedSticky = document.createElement("div");
    nestedSticky.style.position = "sticky";
    const deepHost = document.createElement("div");
    deepHost.appendChild(nestedSticky);

    document.body.append(topBar, subBar, deepHost);
    mockRect(topBar, { top: 0, width: 1280, height: 56 });
    mockRect(subBar, { top: 8, width: 900, height: 40 });
    mockRect(nestedSticky, { top: 10, width: 1000, height: 90 });

    Object.defineProperty(document, "elementsFromPoint", {
      value: vi.fn((_x: number, y: number) => (y <= 24 ? [nestedSticky] : [])),
      configurable: true,
    });

    // nestedSticky bottom = 10 + 90 = 100; subBar bottom = 48; topBar bottom = 56
    expect(detectStickyHeaderHeight(document, window)).toBe(100);
  });

  it("ignores unstuck sticky, narrow, overly tall, hidden, and off-screen headers", () => {
    const unstuck = document.createElement("header");
    unstuck.style.position = "sticky";

    const narrow = document.createElement("nav");
    narrow.style.position = "fixed";

    const tooTall = document.createElement("header");
    tooTall.style.position = "fixed";

    const hidden = document.createElement("header");
    hidden.style.position = "fixed";
    hidden.style.display = "none";

    const offscreen = document.createElement("header");
    offscreen.style.position = "fixed";

    const staticHeader = document.createElement("header");
    staticHeader.style.position = "static";

    document.body.append(
      unstuck,
      narrow,
      tooTall,
      hidden,
      offscreen,
      staticHeader,
    );

    mockRect(unstuck, { top: 120, width: 1280, height: 60 });
    mockRect(narrow, { top: 0, width: 500, height: 60 });
    mockRect(tooTall, { top: 0, width: 1280, height: 180 });
    mockRect(hidden, { top: 0, width: 1280, height: 64 });
    mockRect(offscreen, { top: -80, width: 1280, height: 60 });
    mockRect(staticHeader, { top: 0, width: 1280, height: 70 });

    expect(detectStickyHeaderHeight(document, window)).toBe(0);
  });
});
