import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getSiteAdapter,
  matchesDomain,
  normalizeHostname,
} from "../src/content/adapters";
import {
  detectPosts,
  detectScrollContainer,
  detectStickyHeaderHeight,
} from "../src/content/detector";
import { shouldInterceptSpace } from "../src/content/guard";
import { createSpaceScroller } from "../src/content/scroller";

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
  docScrollHeight = 800,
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
  Object.defineProperty(document.documentElement, "scrollHeight", {
    value: docScrollHeight,
    configurable: true,
  });
}

function setContainerScrollMetrics(
  el: Element,
  metrics: {
    clientHeight: number;
    clientWidth: number;
    scrollHeight: number;
    scrollTop?: number;
    scrollLeft?: number;
    clientTop?: number;
  },
): void {
  Object.defineProperty(el, "clientHeight", {
    value: metrics.clientHeight,
    configurable: true,
  });
  Object.defineProperty(el, "clientWidth", {
    value: metrics.clientWidth,
    configurable: true,
  });
  Object.defineProperty(el, "scrollHeight", {
    value: metrics.scrollHeight,
    configurable: true,
  });
  Object.defineProperty(el, "scrollTop", {
    value: metrics.scrollTop ?? 0,
    writable: true,
    configurable: true,
  });
  Object.defineProperty(el, "scrollLeft", {
    value: metrics.scrollLeft ?? 0,
    writable: true,
    configurable: true,
  });
  Object.defineProperty(el, "clientTop", {
    value: metrics.clientTop ?? 0,
    configurable: true,
  });
}

describe("adapters: hostname normalization & site matching", () => {
  it("normalizes hostnames and matches subdomains while rejecting lookalike domains", () => {
    expect(normalizeHostname("  WWW.Facebook.COM. ")).toBe("facebook.com");
    expect(matchesDomain("m.facebook.com", "facebook.com")).toBe(true);
    expect(matchesDomain("old.reddit.com", "reddit.com")).toBe(true);
    expect(matchesDomain("mobile.twitter.com", "twitter.com")).toBe(true);
    expect(matchesDomain("notfacebook.com", "facebook.com")).toBe(false);
    expect(matchesDomain("myx.com", "x.com")).toBe(false);

    expect(getSiteAdapter("www.facebook.com")?.id).toBe("facebook");
    expect(getSiteAdapter("m.facebook.com")?.id).toBe("facebook");
    expect(getSiteAdapter("x.com")?.id).toBe("x");
    expect(getSiteAdapter("mobile.twitter.com")?.id).toBe("x");
    expect(getSiteAdapter("old.reddit.com")?.id).toBe("reddit");
    expect(getSiteAdapter("www.threads.net")?.id).toBe("threads");
    expect(getSiteAdapter("threads.com")?.id).toBe("threads");
    expect(getSiteAdapter("m.linkedin.com")?.id).toBe("linkedin");
    expect(getSiteAdapter("example.com")).toBeNull();
  });
});

describe("adapters: social platform post selectors & filters", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    document.documentElement.style.overflowY = "";
    document.body.style.overflowY = "";
    setViewport(1280, 800, 0, 2400);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("matches Facebook FeedUnit posts while filtering nested comments, loading placeholders, and sidebars", () => {
    const feed = document.createElement("div");
    feed.setAttribute("role", "feed");

    const unit1 = document.createElement("div");
    unit1.setAttribute("data-pagelet", "FeedUnit_0");
    const postArticle1 = document.createElement("div");
    postArticle1.setAttribute("role", "article");
    postArticle1.textContent = "Facebook post one";
    const nestedComment = document.createElement("div");
    nestedComment.setAttribute("role", "article");
    nestedComment.setAttribute("aria-label", "Comment by Alice");
    nestedComment.textContent = "Nested comment";
    postArticle1.appendChild(nestedComment);
    unit1.appendChild(postArticle1);

    const loadingUnit = document.createElement("div");
    loadingUnit.setAttribute("data-pagelet", "FeedUnit_loading");
    loadingUnit.setAttribute("data-visualcompletion", "loading-state");
    loadingUnit.textContent = "Loading";

    const emptyUnit = document.createElement("div");
    emptyUnit.setAttribute("data-pagelet", "FeedUnit_empty");

    const unit2 = document.createElement("div");
    unit2.setAttribute("data-pagelet", "FeedUnit_1");
    unit2.textContent = "Facebook post two";

    const sidebar = document.createElement("aside");
    sidebar.setAttribute("role", "complementary");
    const sidebarCard = document.createElement("div");
    sidebarCard.setAttribute("data-pagelet", "FeedUnit_ad");
    sidebarCard.textContent = "Sponsored sidebar";
    sidebar.appendChild(sidebarCard);

    feed.append(unit1, loadingUnit, emptyUnit, unit2);
    document.body.append(feed, sidebar);

    mockRect(unit1, { top: 100, width: 620, height: 320 });
    mockRect(postArticle1, { top: 100, width: 620, height: 320 });
    mockRect(nestedComment, { top: 320, width: 580, height: 90 });
    mockRect(loadingUnit, { top: 440, width: 620, height: 200 });
    mockRect(emptyUnit, { top: 660, width: 620, height: 180 });
    mockRect(unit2, { top: 860, width: 620, height: 280 });
    mockRect(sidebarCard, { top: 100, width: 320, height: 260 });

    const feedUnitPosts = detectPosts(document, window, {
      hostname: "www.facebook.com",
    });
    expect(feedUnitPosts.map((p) => p.element)).toEqual([unit1, unit2]);

    // Fallback to [role="feed"] [role="article"] when FeedUnit_ is absent
    document.body.innerHTML = "";
    const feed2 = document.createElement("div");
    feed2.setAttribute("role", "feed");

    const fbPost1 = document.createElement("div");
    fbPost1.setAttribute("role", "article");
    fbPost1.textContent = "Main post 1";
    const nestedFbComment = document.createElement("div");
    nestedFbComment.setAttribute("role", "article");
    nestedFbComment.textContent = "Reply inside post";
    fbPost1.appendChild(nestedFbComment);

    const standaloneCommentEn = document.createElement("div");
    standaloneCommentEn.setAttribute("role", "article");
    standaloneCommentEn.setAttribute("aria-label", "Comment by Alice");
    standaloneCommentEn.textContent = "Standalone English comment";

    const standaloneCommentVi = document.createElement("div");
    standaloneCommentVi.setAttribute("role", "article");
    standaloneCommentVi.setAttribute("aria-label", "Bình luận của Nam");
    standaloneCommentVi.textContent = "Bình luận tiếng Việt";

    const fbPost2 = document.createElement("div");
    fbPost2.setAttribute("role", "article");
    fbPost2.textContent = "Main post 2";

    feed2.append(
      fbPost1,
      standaloneCommentEn,
      standaloneCommentVi,
      fbPost2,
    );
    document.body.appendChild(feed2);

    mockRect(fbPost1, { top: 80, width: 600, height: 300 });
    mockRect(nestedFbComment, { top: 260, width: 560, height: 90 });
    mockRect(standaloneCommentEn, { top: 400, width: 560, height: 100 });
    mockRect(standaloneCommentVi, { top: 520, width: 560, height: 100 });
    mockRect(fbPost2, { top: 640, width: 600, height: 280 });

    const roleArticlePosts = detectPosts(document, window, {
      hostname: "m.facebook.com",
    });
    expect(roleArticlePosts.map((p) => p.element)).toEqual([fbPost1, fbPost2]);
  });

  it("matches X/Twitter tweets while ignoring sidebar articles and empty skeletons", () => {
    const primary = document.createElement("div");
    primary.setAttribute("data-testid", "primaryColumn");

    const tweet1 = document.createElement("article");
    tweet1.setAttribute("data-testid", "tweet");
    tweet1.textContent = "First tweet";

    const emptyTweet = document.createElement("article");
    emptyTweet.setAttribute("data-testid", "tweet");

    const tweet2 = document.createElement("article");
    tweet2.setAttribute("data-testid", "tweet");
    const mediaImg = document.createElement("img");
    tweet2.appendChild(mediaImg);

    const sidebar = document.createElement("div");
    sidebar.setAttribute("data-testid", "sidebarColumn");
    const sidebarTweet = document.createElement("article");
    sidebarTweet.setAttribute("data-testid", "tweet");
    sidebarTweet.textContent = "Sidebar promo";
    sidebar.appendChild(sidebarTweet);

    primary.append(tweet1, emptyTweet, tweet2);
    document.body.append(primary, sidebar);

    mockRect(tweet1, { top: 100, width: 600, height: 180 });
    mockRect(emptyTweet, { top: 300, width: 600, height: 180 });
    mockRect(tweet2, { top: 500, width: 600, height: 240 });
    mockRect(sidebarTweet, { top: 120, width: 320, height: 180 });

    expect(
      detectPosts(document, window, { hostname: "x.com" }).map((p) => p.element),
    ).toEqual([tweet1, tweet2]);
    expect(
      detectPosts(document, window, { hostname: "twitter.com" }).map(
        (p) => p.element,
      ),
    ).toEqual([tweet1, tweet2]);
  });

  it("matches Reddit shreddit, post-container, and old Reddit posts while excluding comments and protecting Shadow DOM composer input", () => {
    const post1 = document.createElement("shreddit-post");
    const shadow1 = post1.attachShadow({ mode: "open" });
    const shadowBody = document.createElement("div");
    shadowBody.textContent = "Reddit shadow post 1";
    shadow1.appendChild(shadowBody);

    const comment = document.createElement("shreddit-comment");
    const nestedArticle = document.createElement("div");
    nestedArticle.setAttribute("role", "article");
    nestedArticle.textContent = "Comment body";
    comment.appendChild(nestedArticle);

    const composer = document.createElement("shreddit-composer");
    const composerShadow = composer.attachShadow({ mode: "open" });
    const composerInput = document.createElement("div");
    composerInput.setAttribute("contenteditable", "true");
    composerInput.tabIndex = 0;
    composerShadow.appendChild(composerInput);

    const post2 = document.createElement("shreddit-post");
    post2.textContent = "Reddit post 2";

    document.body.append(post1, comment, composer, post2);
    mockRect(post1, { top: 80, width: 700, height: 320 });
    mockRect(comment, { top: 420, width: 680, height: 160 });
    mockRect(nestedArticle, { top: 430, width: 660, height: 140 });
    mockRect(post2, { top: 620, width: 700, height: 280 });

    expect(
      detectPosts(document, window, { hostname: "www.reddit.com" }).map(
        (p) => p.element,
      ),
    ).toEqual([post1, post2]);

    composerInput.focus();
    const spaceInComposer = new KeyboardEvent("keydown", {
      key: " ",
      code: "Space",
      bubbles: true,
      cancelable: true,
      composed: true,
    });
    expect(shouldInterceptSpace(spaceInComposer, document)).toBe(false);

    // New Reddit [data-testid="post-container"]
    document.body.innerHTML = "";
    const container1 = document.createElement("div");
    container1.setAttribute("data-testid", "post-container");
    container1.textContent = "New Reddit 1";
    const container2 = document.createElement("div");
    container2.setAttribute("data-testid", "post-container");
    container2.textContent = "New Reddit 2";
    const commentBox = document.createElement("div");
    commentBox.setAttribute("data-testid", "comment");
    const nestedInComment = document.createElement("div");
    nestedInComment.setAttribute("data-testid", "post-container");
    nestedInComment.textContent = "Quoted inside comment";
    commentBox.appendChild(nestedInComment);
    document.body.append(container1, commentBox, container2);

    mockRect(container1, { top: 80, width: 640, height: 260 });
    mockRect(nestedInComment, { top: 360, width: 600, height: 120 });
    mockRect(container2, { top: 500, width: 640, height: 260 });

    expect(
      detectPosts(document, window, { hostname: "reddit.com" }).map(
        (p) => p.element,
      ),
    ).toEqual([container1, container2]);

    // Old Reddit #siteTable > .thing.link excluding .thing.comment
    document.body.innerHTML = "";
    const siteTable = document.createElement("div");
    siteTable.id = "siteTable";
    const link1 = document.createElement("div");
    link1.className = "thing link";
    link1.textContent = "Old Reddit 1";
    const oldComment = document.createElement("div");
    oldComment.className = "thing comment";
    oldComment.textContent = "Old Reddit comment";
    const link2 = document.createElement("div");
    link2.className = "thing link";
    link2.textContent = "Old Reddit 2";
    siteTable.append(link1, oldComment, link2);
    document.body.appendChild(siteTable);

    mockRect(link1, { top: 60, width: 800, height: 120 });
    mockRect(oldComment, { top: 200, width: 800, height: 120 });
    mockRect(link2, { top: 340, width: 800, height: 120 });

    expect(
      detectPosts(document, window, { hostname: "old.reddit.com" }).map(
        (p) => p.element,
      ),
    ).toEqual([link1, link2]);
  });

  it("matches Threads pressable containers while deduplicating nested quotes and skipping nav chrome", () => {
    const header = document.createElement("header");
    const navPressable = document.createElement("div");
    navPressable.setAttribute("data-pressable-container", "true");
    navPressable.textContent = "Home";
    header.appendChild(navPressable);

    const main = document.createElement("main");
    const thread1 = document.createElement("div");
    thread1.setAttribute("data-pressable-container", "true");
    thread1.textContent = "Thread post 1";
    const quoted = document.createElement("div");
    quoted.setAttribute("data-pressable-container", "true");
    quoted.textContent = "Quoted thread";
    thread1.appendChild(quoted);

    const thread2 = document.createElement("div");
    thread2.setAttribute("data-pressable-container", "true");
    thread2.textContent = "Thread post 2";

    main.append(thread1, thread2);
    document.body.append(header, main);

    mockRect(navPressable, { top: 10, width: 220, height: 80 });
    mockRect(thread1, { top: 100, width: 600, height: 240 });
    mockRect(quoted, { top: 200, width: 560, height: 110 });
    mockRect(thread2, { top: 380, width: 600, height: 220 });

    expect(
      detectPosts(document, window, { hostname: "www.threads.net" }).map(
        (p) => p.element,
      ),
    ).toEqual([thread1, thread2]);
    expect(
      detectPosts(document, window, { hostname: "threads.com" }).map(
        (p) => p.element,
      ),
    ).toEqual([thread1, thread2]);
  });

  it("matches LinkedIn feed updates while excluding nested comments and empty placeholders", () => {
    const update1 = document.createElement("div");
    update1.setAttribute("data-view-name", "feed-full-update");
    update1.textContent = "LinkedIn update 1";
    const comment = document.createElement("div");
    comment.className = "comments-comment-item";
    comment.setAttribute("data-view-name", "feed-full-update");
    comment.textContent = "Comment item";
    update1.appendChild(comment);

    const emptyUpdate = document.createElement("div");
    emptyUpdate.setAttribute("data-view-name", "feed-full-update");

    const update2 = document.createElement("div");
    update2.setAttribute("data-view-name", "feed-full-update");
    update2.textContent = "LinkedIn update 2";

    document.body.append(update1, emptyUpdate, update2);
    mockRect(update1, { top: 100, width: 560, height: 280 });
    mockRect(comment, { top: 280, width: 520, height: 90 });
    mockRect(emptyUpdate, { top: 400, width: 560, height: 200 });
    mockRect(update2, { top: 620, width: 560, height: 260 });

    expect(
      detectPosts(document, window, { hostname: "www.linkedin.com" }).map(
        (p) => p.element,
      ),
    ).toEqual([update1, update2]);

    // Legacy urn / feed-shared-update-v2 selectors
    document.body.innerHTML = "";
    const legacy1 = document.createElement("div");
    legacy1.className = "feed-shared-update-v2";
    legacy1.textContent = "Legacy update 1";
    const legacyComment = document.createElement("div");
    legacyComment.className = "comments-comment-entity";
    legacyComment.setAttribute("data-urn", "urn:li:activity:999");
    legacyComment.textContent = "Nested entity";
    legacy1.appendChild(legacyComment);

    const legacy2 = document.createElement("div");
    legacy2.setAttribute("data-urn", "urn:li:activity:12345");
    legacy2.textContent = "Legacy update 2";

    document.body.append(legacy1, legacy2);
    mockRect(legacy1, { top: 80, width: 560, height: 240 });
    mockRect(legacyComment, { top: 220, width: 520, height: 80 });
    mockRect(legacy2, { top: 360, width: 560, height: 240 });

    expect(
      detectPosts(document, window, { hostname: "linkedin.com" }).map(
        (p) => p.element,
      ),
    ).toEqual([legacy1, legacy2]);
  });

  it("falls back to generic post detection when a matched site DOM lacks adapter selectors", () => {
    const main = document.createElement("main");
    mockRect(main, { top: 40, width: 700, height: 900 });

    const cards: Element[] = [];
    for (let i = 0; i < 3; i += 1) {
      const card = document.createElement("div");
      card.className = "post-card";
      card.textContent = `Generic fallback card ${i}`;
      main.appendChild(card);
      mockRect(card, { top: 60 + i * 240, width: 660, height: 200 });
      cards.push(card);
    }
    document.body.appendChild(main);

    const posts = detectPosts(document, window, {
      hostname: "www.linkedin.com",
    });
    expect(posts.map((p) => p.element)).toEqual(cards);
  });
});

describe("adapters: Facebook multi-tier feed detection & noise filtering", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    document.documentElement.style.overflowY = "";
    document.body.style.overflowY = "";
    setViewport(1280, 800, 0, 5000);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("matches vertical aria-posinset posts while rejecting horizontal Stories/Reels carousels across Facebook subdomains", () => {
    const main = document.createElement("div");
    main.setAttribute("role", "main");
    mockRect(main, { top: 56, width: 700, height: 2600 });

    const feed = document.createElement("div");
    feed.setAttribute("role", "feed");
    mockRect(feed, { top: 280, width: 680, height: 2200 });

    // Horizontal Stories carousel with aria-posinset on the same row
    const storiesCarousel = document.createElement("div");
    storiesCarousel.setAttribute("aria-label", "Stories");
    for (let i = 0; i < 3; i += 1) {
      const story = document.createElement("div");
      story.setAttribute("aria-posinset", String(i + 1));
      story.textContent = `Story ${i + 1}`;
      storiesCarousel.appendChild(story);
      mockRect(story, { left: i * 140, top: 120, width: 200, height: 140 });
    }

    const post1 = document.createElement("div");
    post1.setAttribute("aria-posinset", "1");
    post1.textContent = "Aria posinset post 1";

    const post2 = document.createElement("div");
    post2.setAttribute("aria-posinset", "2");
    post2.textContent = "Aria posinset post 2";

    feed.append(post1, post2);
    main.append(storiesCarousel, feed);
    document.body.appendChild(main);

    mockRect(post1, { top: 300, width: 640, height: 320 });
    mockRect(post2, { top: 660, width: 640, height: 340 });

    for (const host of [
      "www.facebook.com",
      "web.facebook.com",
      "m.facebook.com",
    ]) {
      expect(
        detectPosts(document, window, { hostname: host }).map((p) => p.element),
      ).toEqual([post1, post2]);
    }

    // Also test horizontal aria-posinset inside [role="main"] when [role="feed"] is absent,
    // falling back cleanly to vertical [role="main"] [aria-posinset] only when vertical
    document.body.innerHTML = "";
    const mainOnly = document.createElement("div");
    mainOnly.setAttribute("role", "main");
    mockRect(mainOnly, { top: 56, width: 700, height: 2000 });

    const horizontalReels = document.createElement("div");
    for (let i = 0; i < 3; i += 1) {
      const reelTile = document.createElement("div");
      reelTile.setAttribute("aria-posinset", String(i + 1));
      reelTile.textContent = `Reel ${i + 1}`;
      horizontalReels.appendChild(reelTile);
      mockRect(reelTile, { left: i * 210, top: 80, width: 200, height: 260 });
    }

    const verticalWrap = document.createElement("div");
    const vPost1 = document.createElement("div");
    vPost1.className = "v1";
    vPost1.textContent = "Vertical main post 1";
    const vPost2 = document.createElement("div");
    vPost2.className = "v2";
    vPost2.textContent = "Vertical main post 2";
    verticalWrap.append(vPost1, vPost2);
    mainOnly.append(horizontalReels, verticalWrap);
    document.body.appendChild(mainOnly);

    mockRect(horizontalReels, { top: 80, width: 660, height: 260 });
    mockRect(verticalWrap, { top: 380, width: 660, height: 900 });
    mockRect(vPost1, { top: 400, width: 640, height: 300 });
    mockRect(vPost2, { top: 740, width: 640, height: 300 });

    // Horizontal [role="main"] [aria-posinset] is rejected -> structural fallback picks vPost1, vPost2
    expect(
      detectPosts(document, window, { hostname: "www.facebook.com" }).map(
        (p) => p.element,
      ),
    ).toEqual([vPost1, vPost2]);
  });

  it("unwraps [role='feed'] > div wrappers and filters Composer, Stories/Reels trays, skeletons, comments, sidebars, and dialogs", () => {
    const main = document.createElement("div");
    main.setAttribute("role", "main");
    mockRect(main, { top: 56, width: 720, height: 4200 });

    const feed = document.createElement("div");
    feed.setAttribute("role", "feed");
    mockRect(feed, { top: 80, width: 680, height: 4000 });

    // 1. Composer variants (data-pagelet, aria-label, button text)
    const composerPagelet = document.createElement("div");
    composerPagelet.setAttribute("data-pagelet", "FeedComposer");
    composerPagelet.textContent = "Create post";

    const composerEn = document.createElement("div");
    const composerRegion = document.createElement("div");
    composerRegion.setAttribute("role", "region");
    composerRegion.setAttribute("aria-label", "Create a post");
    composerRegion.textContent = "Photo/Video";
    composerEn.appendChild(composerRegion);

    const composerVi = document.createElement("div");
    const composerViBtn = document.createElement("div");
    composerViBtn.setAttribute("role", "button");
    composerViBtn.textContent = "Bạn đang nghĩ gì thế?";
    composerVi.appendChild(composerViBtn);

    // 2. Unlabelled horizontal Stories/Reels tray (with title wrapper) & labelled tray
    const unlabelledTray = document.createElement("div");
    const trayHeader = document.createElement("span");
    trayHeader.textContent = "Stories";
    const trayRow = document.createElement("div");
    for (let i = 0; i < 3; i += 1) {
      const card = document.createElement("div");
      card.textContent = `Card ${i}`;
      trayRow.appendChild(card);
      mockRect(card, { left: i * 130, top: 280, width: 110, height: 190 });
    }
    unlabelledTray.append(trayHeader, trayRow);

    const labelledReelsTray = document.createElement("div");
    const reelsRegion = document.createElement("div");
    reelsRegion.setAttribute("role", "region");
    reelsRegion.setAttribute("aria-label", "Reels and short videos");
    reelsRegion.textContent = "Watch reels";
    labelledReelsTray.appendChild(reelsRegion);

    // 3. Posts inside a single wrapper <div> (with obfuscated/missing classes)
    const postsWrapper = document.createElement("div");

    const realPost1 = document.createElement("div");
    realPost1.className = "obf_x1";
    realPost1.textContent = "Real post 1 with nested comment and spinner";
    const commentSpinner = document.createElement("div");
    commentSpinner.setAttribute("aria-busy", "true");
    commentSpinner.textContent = "Loading comments...";
    const nestedEnComment = document.createElement("div");
    nestedEnComment.setAttribute("aria-label", "Comment by Bob");
    nestedEnComment.textContent = "Nice post!";
    const ufiRoot = document.createElement("div");
    ufiRoot.setAttribute("data-testid", "UFI2CommentsList/root_depth_0");
    const ufiReply = document.createElement("div");
    ufiReply.textContent = "Nested UFI reply";
    ufiRoot.appendChild(ufiReply);
    realPost1.append(commentSpinner, nestedEnComment, ufiRoot);

    const skeletonBusy = document.createElement("div");
    skeletonBusy.setAttribute("aria-busy", "true");
    skeletonBusy.textContent = "Loading...";

    const skeletonWrapper = document.createElement("div");
    const skeletonInner = document.createElement("div");
    skeletonInner.setAttribute("data-visualcompletion", "loading-state");
    const skeletonSvg = document.createElement("svg");
    skeletonInner.appendChild(skeletonSvg);
    skeletonWrapper.appendChild(skeletonInner);

    const standaloneReplyEn = document.createElement("div");
    standaloneReplyEn.setAttribute("aria-label", "Reply by Carol");
    standaloneReplyEn.textContent = "English reply";

    const standaloneCommentVi = document.createElement("div");
    standaloneCommentVi.setAttribute("aria-label", "Bình luận của Minh");
    standaloneCommentVi.textContent = "Bình luận tiếng Việt";

    const standaloneReplyVi = document.createElement("div");
    standaloneReplyVi.setAttribute("aria-label", "Phản hồi của Lan");
    standaloneReplyVi.textContent = "Phản hồi tiếng Việt";

    const realPost2 = document.createElement("div");
    realPost2.textContent = "Real post 2 without class";
    const reelsShareLink = document.createElement("a");
    reelsShareLink.setAttribute("aria-label", "Share to Reels");
    reelsShareLink.textContent = "Share";
    realPost2.appendChild(reelsShareLink);

    postsWrapper.append(
      realPost1,
      skeletonBusy,
      skeletonWrapper,
      standaloneReplyEn,
      standaloneCommentVi,
      standaloneReplyVi,
      realPost2,
    );

    feed.append(
      composerPagelet,
      composerEn,
      composerVi,
      unlabelledTray,
      labelledReelsTray,
      postsWrapper,
    );
    main.appendChild(feed);

    // Sidebar and modal [role="dialog"]
    const sidebar = document.createElement("aside");
    sidebar.setAttribute("role", "complementary");
    const sidebarFeed = document.createElement("div");
    sidebarFeed.setAttribute("role", "feed");
    const sidebarItem1 = document.createElement("div");
    sidebarItem1.textContent = "Contacts 1";
    const sidebarItem2 = document.createElement("div");
    sidebarItem2.textContent = "Contacts 2";
    sidebarFeed.append(sidebarItem1, sidebarItem2);
    sidebar.appendChild(sidebarFeed);

    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    const dialogPost1 = document.createElement("div");
    dialogPost1.setAttribute("role", "article");
    dialogPost1.textContent = "Dialog photo post 1";
    const dialogPost2 = document.createElement("div");
    dialogPost2.setAttribute("role", "article");
    dialogPost2.textContent = "Dialog photo post 2";
    dialog.append(dialogPost1, dialogPost2);

    document.body.append(main, sidebar, dialog);

    mockRect(composerPagelet, { top: 80, width: 640, height: 110 });
    mockRect(composerEn, { top: 200, width: 640, height: 110 });
    mockRect(composerVi, { top: 320, width: 640, height: 110 });
    mockRect(unlabelledTray, { top: 440, width: 640, height: 220 });
    mockRect(trayRow, { top: 470, width: 640, height: 190 });
    mockRect(labelledReelsTray, { top: 680, width: 640, height: 210 });
    mockRect(postsWrapper, { top: 910, width: 660, height: 2400 });
    mockRect(realPost1, { top: 920, width: 640, height: 340 });
    mockRect(nestedEnComment, { top: 1140, width: 600, height: 90 });
    mockRect(ufiReply, { top: 1200, width: 580, height: 80 });
    mockRect(skeletonBusy, { top: 1290, width: 640, height: 180 });
    mockRect(skeletonWrapper, { top: 1490, width: 640, height: 180 });
    mockRect(standaloneReplyEn, { top: 1690, width: 600, height: 90 });
    mockRect(standaloneCommentVi, { top: 1800, width: 600, height: 90 });
    mockRect(standaloneReplyVi, { top: 1910, width: 600, height: 90 });
    mockRect(realPost2, { top: 2020, width: 640, height: 320 });
    mockRect(sidebarItem1, { top: 100, width: 280, height: 120 });
    mockRect(sidebarItem2, { top: 240, width: 280, height: 120 });
    mockRect(dialogPost1, { top: 120, width: 520, height: 240 });
    mockRect(dialogPost2, { top: 380, width: 520, height: 240 });

    expect(
      detectPosts(document, window, { hostname: "www.facebook.com" }).map(
        (p) => p.element,
      ),
    ).toEqual([realPost1, realPost2]);
  });

  it("detects Facebook News Feed, Group, and Profile structural <div> lists inside [role='main'] when FeedUnit_, aria-posinset, role='feed', and role='article' are absent", () => {
    // Variant A: <h3> News Feed heading-anchored list (Vietnamese & English) with Composer & Stories above
    const main = document.createElement("div");
    main.setAttribute("role", "main");
    mockRect(main, { top: 56, width: 700, height: 2600 });

    const composer = document.createElement("div");
    composer.setAttribute("aria-label", "Tạo bài viết");
    composer.textContent = "Bạn đang nghĩ gì?";

    const stories = document.createElement("div");
    stories.setAttribute("aria-label", "Tin của bạn");
    stories.textContent = "Tạo tin";

    const heading = document.createElement("h3");
    heading.textContent = "Bài viết trên Bảng feed";

    const listWrapper = document.createElement("div");
    const hPost1 = document.createElement("div");
    hPost1.className = "cls_alpha";
    hPost1.textContent = "News Feed post 1";
    const hPost2 = document.createElement("div");
    hPost2.className = "cls_beta";
    hPost2.textContent = "News Feed post 2";
    listWrapper.append(hPost1, hPost2);

    const trailingLoading = document.createElement("div");
    trailingLoading.setAttribute("data-visualcompletion", "loading-state");
    trailingLoading.textContent = "Loading";

    main.append(composer, stories, heading, listWrapper, trailingLoading);
    document.body.appendChild(main);

    mockRect(composer, { top: 70, width: 640, height: 120 });
    mockRect(stories, { top: 210, width: 640, height: 200 });
    mockRect(listWrapper, { top: 430, width: 660, height: 900 });
    mockRect(hPost1, { top: 440, width: 640, height: 320 });
    mockRect(hPost2, { top: 800, width: 640, height: 340 });
    mockRect(trailingLoading, { top: 1180, width: 640, height: 180 });

    expect(
      detectPosts(document, window, { hostname: "www.facebook.com" }).map(
        (p) => p.element,
      ),
    ).toEqual([hPost1, hPost2]);

    // Variant B: Group/Profile 2-column layout without <h3> heading (left intro column + right posts column)
    document.body.innerHTML = "";
    const profileMain = document.createElement("div");
    profileMain.setAttribute("role", "main");
    mockRect(profileMain, { top: 56, width: 1000, height: 2200 });

    const twoCol = document.createElement("div");
    mockRect(twoCol, { top: 80, width: 980, height: 2000 });

    const leftIntroCol = document.createElement("div");
    mockRect(leftIntroCol, { left: 20, top: 100, width: 320, height: 600 });
    const introCard1 = document.createElement("div");
    introCard1.textContent = "Intro bio";
    const introCard2 = document.createElement("div");
    introCard2.textContent = "Photos";
    leftIntroCol.append(introCard1, introCard2);
    mockRect(introCard1, { left: 20, top: 110, width: 320, height: 200 });
    mockRect(introCard2, { left: 20, top: 330, width: 320, height: 220 });

    const rightPostsCol = document.createElement("div");
    mockRect(rightPostsCol, { left: 360, top: 100, width: 600, height: 1800 });
    const gPost1 = document.createElement("div");
    gPost1.className = "grp_1";
    gPost1.textContent = "Group post 1";
    const gPost2 = document.createElement("div");
    gPost2.className = "grp_2";
    gPost2.textContent = "Group post 2";
    const gPost3 = document.createElement("div");
    gPost3.textContent = "Group post 3";
    rightPostsCol.append(gPost1, gPost2, gPost3);

    mockRect(gPost1, { left: 360, top: 120, width: 580, height: 340 });
    mockRect(gPost2, { left: 360, top: 490, width: 580, height: 380 });
    mockRect(gPost3, { left: 360, top: 900, width: 580, height: 320 });

    twoCol.append(leftIntroCol, rightPostsCol);
    profileMain.appendChild(twoCol);
    document.body.appendChild(profileMain);

    expect(
      detectPosts(document, window, { hostname: "web.facebook.com" }).map(
        (p) => p.element,
      ),
    ).toEqual([gPost1, gPost2, gPost3]);
  });

  it("preserves single permalink post fallback without splitting its inner divs", () => {
    const main = document.createElement("div");
    main.setAttribute("role", "main");
    mockRect(main, { top: 56, width: 700, height: 1200 });

    const singleArticle = document.createElement("div");
    singleArticle.setAttribute("role", "article");
    const authorHeading = document.createElement("h3");
    authorHeading.textContent = "Posts by Jane Doe";
    const bodyBlock = document.createElement("div");
    bodyBlock.textContent = "Permalink post text content";
    const attachmentBlock = document.createElement("div");
    attachmentBlock.textContent = "Permalink attachment preview";
    singleArticle.append(authorHeading, bodyBlock, attachmentBlock);

    main.appendChild(singleArticle);
    document.body.appendChild(main);

    mockRect(singleArticle, { top: 100, width: 640, height: 540 });
    mockRect(bodyBlock, { top: 160, width: 620, height: 180 });
    mockRect(attachmentBlock, { top: 360, width: 620, height: 220 });

    expect(
      detectPosts(document, window, { hostname: "www.facebook.com" }).map(
        (p) => p.element,
      ),
    ).toEqual([singleArticle]);
  });

  it("integrates with createSpaceScroller on Facebook News Feed: skips Composer/Stories/dialogs, handles tall posts, infinite scroll, and Shift+Space", () => {
    setViewport(1280, 800, 0, 5000);
    Object.defineProperty(window, "scrollX", { value: 0, configurable: true });
    const scrollToSpy = vi
      .spyOn(window, "scrollTo")
      .mockImplementation(() => {});

    const stickyNav = document.createElement("div");
    stickyNav.setAttribute("role", "banner");
    stickyNav.style.position = "fixed";
    mockRect(stickyNav, { top: 0, width: 1280, height: 56 });

    const main = document.createElement("div");
    main.setAttribute("role", "main");
    const feed = document.createElement("div");
    feed.setAttribute("role", "feed");

    const composer = document.createElement("div");
    composer.setAttribute("data-pagelet", "FeedComposer");
    composer.textContent = "What's on your mind?";

    const stories = document.createElement("div");
    stories.setAttribute("aria-label", "Stories");
    stories.textContent = "Story strip";

    const feedWrapper = document.createElement("div");
    // usableHeight = 800 - 56 = 744; fitThreshold = 744 - 32 = 712
    // p1 (short, height 300): top = 500 -> center = 500 - 56 - (744 - 300)/2 = 222
    const p1 = document.createElement("div");
    p1.textContent = "Short Facebook post 1";
    // p2 (tall, height 1200 > 712): top = 900 -> topTarget = 900 - 56 - 16 = 828
    // bottom = 2100 -> bottomTarget = 2100 - 800 + 16 = 1316 (1 step: 828 + 558 = 1386 -> clamps 1316)
    const p2 = document.createElement("div");
    p2.textContent = "Tall Facebook post 2";
    // p3 (short, height 300): top = 2200 -> center = 2200 - 56 - 222 = 1922
    const p3 = document.createElement("div");
    p3.textContent = "Short Facebook post 3";

    feedWrapper.append(p1, p2, p3);
    feed.append(composer, stories, feedWrapper);
    main.appendChild(feed);

    // Background popup dialog should be ignored
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    const dialogArticle1 = document.createElement("div");
    dialogArticle1.setAttribute("role", "article");
    dialogArticle1.textContent = "Notification dialog 1";
    const dialogArticle2 = document.createElement("div");
    dialogArticle2.setAttribute("role", "article");
    dialogArticle2.textContent = "Notification dialog 2";
    dialog.append(dialogArticle1, dialogArticle2);

    document.body.append(stickyNav, main, dialog);

    let currentScrollY = 0;
    const syncRects = (): void => {
      mockRect(main, { top: 56 - currentScrollY, width: 700, height: 4800 });
      mockRect(feed, { top: 80 - currentScrollY, width: 680, height: 4700 });
      mockRect(composer, {
        top: 80 - currentScrollY,
        width: 640,
        height: 120,
      });
      mockRect(stories, {
        top: 220 - currentScrollY,
        width: 640,
        height: 220,
      });
      mockRect(feedWrapper, {
        top: 480 - currentScrollY,
        width: 660,
        height: 3600,
      });
      mockRect(p1, { top: 500 - currentScrollY, width: 640, height: 300 });
      mockRect(p2, { top: 900 - currentScrollY, width: 640, height: 1200 });
      mockRect(p3, { top: 2200 - currentScrollY, width: 640, height: 300 });
      mockRect(dialogArticle1, { top: 100, width: 420, height: 140 });
      mockRect(dialogArticle2, { top: 260, width: 420, height: 140 });
    };
    syncRects();

    let nowMs = 1000;
    const scroller = createSpaceScroller({
      win: window,
      doc: document,
      hostname: "www.facebook.com",
      now: (): number => nowMs,
      scrollBehavior: "smooth",
    });

    const advance = (dir: 1 | -1): ReturnType<typeof scroller.scroll> => {
      nowMs += 600;
      const plan = scroller.scroll(dir);
      currentScrollY = plan.targetY;
      Object.defineProperty(window, "scrollY", {
        value: currentScrollY,
        configurable: true,
      });
      syncRects();
      return plan;
    };

    // 1. Skips Composer + Stories -> snaps to p1
    expect(advance(1)).toEqual({ targetY: 222, mode: "snap", postIndex: 0 });
    // 2. Enters tall post p2 at topTarget
    expect(advance(1)).toEqual({ targetY: 828, mode: "snap", postIndex: 1 });
    // 3. Steps inside tall post p2 to bottomTarget
    expect(advance(1)).toEqual({
      targetY: 1316,
      mode: "tall-step",
      postIndex: 1,
    });
    // 4. Snaps to p3
    expect(advance(1)).toEqual({ targetY: 1922, mode: "snap", postIndex: 2 });

    // 5. Infinite scroll appends p4 below p3 (top = 2650 -> center = 2650 - 56 - 222 = 2372)
    const p4 = document.createElement("div");
    p4.textContent = "Infinite scroll Facebook post 4";
    feedWrapper.appendChild(p4);
    mockRect(p4, { top: 2650 - currentScrollY, width: 640, height: 300 });

    expect(advance(1)).toEqual({ targetY: 2372, mode: "snap", postIndex: 3 });

    // 6. Shift+Space steps back cleanly to p3, bottom of p2, top of p2, and p1
    expect(advance(-1)).toEqual({ targetY: 1922, mode: "snap", postIndex: 2 });
    expect(advance(-1)).toEqual({ targetY: 1316, mode: "snap", postIndex: 1 });
    expect(advance(-1)).toEqual({
      targetY: 828,
      mode: "tall-step",
      postIndex: 1,
    });
    expect(advance(-1)).toEqual({ targetY: 222, mode: "snap", postIndex: 0 });
    expect(scrollToSpy).toHaveBeenCalledTimes(9);
  });
});

const BODY_OVERRIDDEN_PROPS = [
  "clientHeight",
  "clientWidth",
  "scrollHeight",
  "scrollTop",
  "scrollLeft",
  "clientTop",
  "scrollTo",
] as const;

function resetBodyOverrides(): void {
  document.documentElement.style.overflow = "";
  document.documentElement.style.overflowY = "";
  document.body.style.overflow = "";
  document.body.style.overflowY = "";
  document.body.style.height = "";
  for (const prop of BODY_OVERRIDDEN_PROPS) {
    if (Object.prototype.hasOwnProperty.call(document.body, prop)) {
      Reflect.deleteProperty(document.body, prop);
    }
  }
}

describe("adapters & scroller: dynamic nested scroll container", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    resetBodyOverrides();
    setViewport(1280, 800, 0, 800);
  });

  afterEach(() => {
    resetBodyOverrides();
    vi.restoreAllMocks();
  });

  it("detects main overflow-y container when document scrolling is locked and ignores smaller sidebars", () => {
    document.documentElement.style.overflowY = "hidden";
    document.body.style.overflowY = "hidden";

    const sidebar = document.createElement("aside");
    sidebar.style.overflowY = "auto";
    setContainerScrollMetrics(sidebar, {
      clientHeight: 700,
      clientWidth: 300,
      scrollHeight: 1600,
    });
    mockRect(sidebar, { left: 0, top: 60, width: 300, height: 700 });

    const main = document.createElement("main");
    main.style.overflowY = "auto";
    setContainerScrollMetrics(main, {
      clientHeight: 740,
      clientWidth: 820,
      scrollHeight: 3200,
    });
    mockRect(main, { left: 320, top: 60, width: 820, height: 740 });

    document.body.append(sidebar, main);

    expect(detectScrollContainer(document, window, "x.com")).toBe(main);
  });

  it("returns null for normal window-scrollable pages so window scrolling remains the default", () => {
    setViewport(1280, 800, 0, 3000);

    const main = document.createElement("main");
    main.style.overflowY = "auto";
    setContainerScrollMetrics(main, {
      clientHeight: 700,
      clientWidth: 800,
      scrollHeight: 1200,
      scrollTop: 0,
    });
    mockRect(main, { top: 60, width: 800, height: 700 });
    document.body.appendChild(main);

    expect(detectScrollContainer(document, window, "example.com")).toBeNull();
  });

  it("scrolls nested SPA container with accurate container-relative coordinates, internal sticky headers, rapid presses, and infinite scroll", () => {
    document.documentElement.style.overflowY = "hidden";

    // External app bar sits above <main> and should NOT be subtracted twice from container scroll space
    const globalHeader = document.createElement("header");
    globalHeader.style.position = "fixed";
    mockRect(globalHeader, { top: 0, width: 1280, height: 60 });

    const main = document.createElement("main");
    main.style.overflowY = "auto";
    setContainerScrollMetrics(main, {
      clientHeight: 740,
      clientWidth: 720,
      scrollHeight: 4000,
      scrollTop: 0,
      scrollLeft: 12,
    });
    mockRect(main, { left: 200, top: 60, width: 720, height: 740 });

    // Sticky sub-header inside <main> overlapping top 40px of container
    const subHeader = document.createElement("div");
    subHeader.style.position = "sticky";
    mockRect(subHeader, { left: 200, top: 60, width: 720, height: 40 });

    const t1 = document.createElement("article");
    t1.setAttribute("data-testid", "tweet");
    t1.textContent = "Tweet 1";
    const t2 = document.createElement("article");
    t2.setAttribute("data-testid", "tweet");
    t2.textContent = "Tweet 2";

    main.append(subHeader, t1, t2);
    document.body.append(globalHeader, main);

    // Viewport rect top = 460 -> inside container (top=60, scrollTop=0) => containerTop = 460 - 60 = 400
    // usableTop = 40 (internal sticky), usableHeight = 700 -> center target = 400 - 40 - (700 - 200)/2 = 110
    mockRect(t1, { left: 220, top: 460, width: 680, height: 200 });
    // Viewport rect top = 960 -> containerTop = 900 -> center target = 900 - 40 - 250 = 610
    mockRect(t2, { left: 220, top: 960, width: 680, height: 200 });

    expect(detectStickyHeaderHeight(document, window, main)).toBe(40);

    const winScrollToSpy = vi
      .spyOn(window, "scrollTo")
      .mockImplementation(() => {});
    const mainScrollToMock = vi.fn();
    Object.defineProperty(main, "scrollTo", {
      value: mainScrollToMock,
      configurable: true,
    });

    let nowMs = 1000;
    const scroller = createSpaceScroller({
      win: window,
      doc: document,
      hostname: "x.com",
      now: (): number => nowMs,
      rapidPressWindowMs: 450,
    });

    const p1 = scroller.scroll(1);
    expect(p1).toEqual({ targetY: 110, mode: "snap", postIndex: 0 });
    expect(winScrollToSpy).not.toHaveBeenCalled();
    expect(mainScrollToMock).toHaveBeenNthCalledWith(1, {
      top: 110,
      left: 12,
      behavior: "smooth",
    });

    // Rapid press before scrollTop finishes updating -> uses pendingTargetY = 110
    nowMs = 1200;
    const p2 = scroller.scroll(1);
    expect(p2).toEqual({ targetY: 610, mode: "snap", postIndex: 1 });
    expect(mainScrollToMock).toHaveBeenNthCalledWith(2, {
      top: 610,
      left: 12,
      behavior: "smooth",
    });

    // Simulate container actually scrolled to 610 and infinite scroll appending t3
    main.scrollTop = 610;
    mockRect(t1, { left: 220, top: 460 - 610, width: 680, height: 200 });
    mockRect(t2, { left: 220, top: 960 - 610, width: 680, height: 200 });

    const t3 = document.createElement("article");
    t3.setAttribute("data-testid", "tweet");
    t3.textContent = "Infinite scroll Tweet 3";
    main.appendChild(t3);
    // Container-space top = 1400 -> viewport rect top = 1400 - 610 + 60 = 850
    // center target = 1400 - 40 - 250 = 1110
    mockRect(t3, { left: 220, top: 850, width: 680, height: 200 });
    nowMs = 2000;

    const p3 = scroller.scroll(1);
    expect(p3).toEqual({ targetY: 1110, mode: "snap", postIndex: 2 });
    expect(mainScrollToMock).toHaveBeenNthCalledWith(3, {
      top: 1110,
      left: 12,
      behavior: "smooth",
    });
  });

  it("detects and scrolls document.body when html overflow is locked and body is overflow-y auto", () => {
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflowY = "auto";
    document.body.style.height = "100vh";

    setContainerScrollMetrics(document.body, {
      clientHeight: 800,
      clientWidth: 1280,
      scrollHeight: 2400,
      scrollTop: 0,
      scrollLeft: 0,
    });
    mockRect(document.body, { left: 0, top: 0, width: 1280, height: 800 });

    const a1 = document.createElement("article");
    const a2 = document.createElement("article");
    document.body.append(a1, a2);
    mockRect(a1, { left: 100, top: 500, width: 700, height: 300 });
    mockRect(a2, { left: 100, top: 1100, width: 700, height: 300 });

    expect(detectScrollContainer(document, window, "example.com")).toBe(
      document.body,
    );

    const winScrollToSpy = vi
      .spyOn(window, "scrollTo")
      .mockImplementation(() => {});
    const bodyScrollToMock = vi.fn();
    Object.defineProperty(document.body, "scrollTo", {
      value: bodyScrollToMock,
      configurable: true,
    });

    let nowMs = 1000;
    const scroller = createSpaceScroller({
      win: window,
      doc: document,
      hostname: "example.com",
      now: (): number => nowMs,
      rapidPressWindowMs: 450,
    });

    const forward = scroller.scroll(1);
    expect(forward).toEqual({ targetY: 250, mode: "snap", postIndex: 0 });
    expect(winScrollToSpy).not.toHaveBeenCalled();
    expect(bodyScrollToMock).toHaveBeenNthCalledWith(1, {
      top: 250,
      left: 0,
      behavior: "smooth",
    });

    // Simulate body scrolled to a2 (850) and Shift+Space back to a1
    document.body.scrollTop = 850;
    mockRect(a1, { left: 100, top: 500 - 850, width: 700, height: 300 });
    mockRect(a2, { left: 100, top: 1100 - 850, width: 700, height: 300 });
    nowMs = 2000;

    const backward = scroller.scroll(-1);
    expect(backward).toEqual({ targetY: 250, mode: "snap", postIndex: 0 });
    expect(winScrollToSpy).not.toHaveBeenCalled();
    expect(bodyScrollToMock).toHaveBeenNthCalledWith(2, {
      top: 250,
      left: 0,
      behavior: "smooth",
    });
  });

  it("keeps returning null when html overflow is not locked even if body has overflow-y auto", () => {
    setViewport(1280, 800, 0, 2400);
    document.body.style.overflowY = "auto";
    setContainerScrollMetrics(document.body, {
      clientHeight: 800,
      clientWidth: 1280,
      scrollHeight: 2400,
      scrollTop: 0,
    });
    mockRect(document.body, { left: 0, top: 0, width: 1280, height: 800 });

    expect(detectScrollContainer(document, window, "example.com")).toBeNull();
  });

  it("prefers an inner scrollable main container over document.body when html overflow is locked", () => {
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflowY = "auto";
    document.body.style.height = "100vh";
    setContainerScrollMetrics(document.body, {
      clientHeight: 800,
      clientWidth: 1280,
      scrollHeight: 860,
      scrollTop: 0,
    });
    mockRect(document.body, { left: 0, top: 0, width: 1280, height: 800 });

    const main = document.createElement("main");
    main.style.overflowY = "auto";
    setContainerScrollMetrics(main, {
      clientHeight: 740,
      clientWidth: 900,
      scrollHeight: 2400,
      scrollTop: 0,
    });
    mockRect(main, { left: 190, top: 60, width: 900, height: 740 });
    document.body.appendChild(main);

    expect(detectScrollContainer(document, window, "example.com")).toBe(main);
  });
});
