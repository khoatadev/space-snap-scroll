export type SiteAdapterId =
  | "facebook"
  | "x"
  | "reddit"
  | "threads"
  | "linkedin";

/**
 * Site-specific feed selector configuration and element filter for social platforms.
 */
export interface SiteAdapter {
  id: SiteAdapterId;
  domains: readonly string[];
  postSelectors: readonly string[];
  excludeSelector?: string;
  filterElement?: (el: Element) => boolean;
  collectExtraCandidates?: (
    doc: Document,
    scrollContainer: Element | null,
  ) => readonly (readonly Element[])[];
  scrollContainerSelectors?: readonly string[];
}

const FACEBOOK_MIN_POST_WIDTH = 240;
const FACEBOOK_MIN_POST_HEIGHT = 80;
const FACEBOOK_ROW_TOP_THRESHOLD_PX = 40;
const FACEBOOK_MIN_ROW_PROGRESSION_RATIO = 0.6;
const FACEBOOK_MIN_COLUMN_WIDTH_RATIO = 0.45;
const FACEBOOK_MAX_MAIN_CHECKS = 200;
const FACEBOOK_MAX_WRAPPER_UNWRAP_DEPTH = 5;
const FACEBOOK_TRAY_ITEM_MIN_SIZE = 80;
const FACEBOOK_MAX_TRAY_UNWRAP_DEPTH = 3;

const FACEBOOK_COMMENT_LABEL_PATTERN =
  /^(?:comment|reply)\b|\b(?:comment|reply)\s+by\b|bình luận|phản hồi/i;
const FACEBOOK_COMMENT_ROOT_SELECTOR =
  '[data-testid="UFI2CommentsList/root_depth_0"]';
const FACEBOOK_EXPLICIT_POST_SELECTOR =
  '[data-pagelet^="FeedUnit_"], [aria-posinset], [role="article"]';
const FACEBOOK_COMPOSER_LABEL_PATTERN = /create a post|tạo bài viết/i;
const FACEBOOK_COMPOSER_BUTTON_PATTERN =
  /what's on your mind|bạn đang nghĩ gì|write something\.\.\.|bạn viết gì đi/i;
const FACEBOOK_STORIES_REELS_LABEL_PATTERN =
  /\bstories\b|\breels\b|reels and short videos|create story|tin của bạn|tạo tin|thước phim/i;
const FACEBOOK_PAGELET_NOISE_PATTERN = /composer|stories|reels|loading/i;
const FACEBOOK_FEED_HEADING_PATTERN =
  /news\s*feed|feed\s*posts?|bảng\s*feed|bảng\s*tin|bài\s*viết|\bposts?\b/i;
const FACEBOOK_LOADING_SELECTOR =
  '[data-visualcompletion="loading-state"], [aria-busy="true"]';
const FACEBOOK_EXCLUDED_CONTAINER_SELECTOR =
  '[role="complementary"], [role="navigation"], [role="banner"], [role="dialog"], [role="alertdialog"]';
const FACEBOOK_EXCLUDE_SELECTOR =
  '[role="complementary"], [role="navigation"], [role="banner"], [role="dialog"], [role="alertdialog"], [data-visualcompletion="loading-state"], [data-pagelet*="Stories"], [data-pagelet*="Composer"]';
const FACEBOOK_NON_CONTENT_TAGS = new Set([
  "header",
  "nav",
  "footer",
  "aside",
  "form",
  "table",
  "svg",
  "script",
  "style",
  "iframe",
  "noscript",
  "template",
]);
const FACEBOOK_IGNORED_WRAPPER_SIBLING_TAGS = new Set([
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "span",
  "script",
  "style",
  "noscript",
  "template",
]);
const MEDIA_CONTENT_SELECTOR = "img, video, iframe, canvas, svg, picture";
const NON_LOADING_MEDIA_SELECTOR = "img, video, iframe, canvas, picture";

/**
 * Normalizes a hostname for consistent domain matching (lowercase, no leading www., no trailing dot).
 */
export function normalizeHostname(hostname: string): string {
  return hostname
    .trim()
    .toLowerCase()
    .replace(/^www\./, "")
    .replace(/\.$/, "");
}

/**
 * Checks whether a hostname matches a target domain directly or as a subdomain.
 */
export function matchesDomain(hostname: string, domain: string): boolean {
  const normalizedHost = normalizeHostname(hostname);
  const normalizedDomain = normalizeHostname(domain);

  if (normalizedHost.length === 0 || normalizedDomain.length === 0) {
    return false;
  }

  return (
    normalizedHost === normalizedDomain ||
    normalizedHost.endsWith(`.${normalizedDomain}`)
  );
}

/**
 * Checks whether an element has visible text, shadow DOM content, or media nodes
 * so empty virtualized placeholders or loading skeletons are skipped.
 */
export function hasMeaningfulPostContent(el: Element): boolean {
  if (el.shadowRoot !== null) {
    if (
      el.shadowRoot.children.length > 0 ||
      (el.shadowRoot.textContent?.trim().length ?? 0) > 0
    ) {
      return true;
    }
  }

  if ((el.textContent?.trim().length ?? 0) > 0) {
    return true;
  }

  return el.querySelector(MEDIA_CONTENT_SELECTOR) !== null;
}

function isFacebookElementHidden(el: Element): boolean {
  return (
    !el.isConnected ||
    el.hasAttribute("hidden") ||
    el.getAttribute("aria-hidden") === "true"
  );
}

function hasNonLoadingText(node: Node): boolean {
  if (node.nodeType === 3) {
    return (node.textContent?.trim().length ?? 0) > 0;
  }
  if (node.nodeType !== 1) {
    return false;
  }
  const el = node as Element;
  if (el.matches(FACEBOOK_LOADING_SELECTOR) || isFacebookElementHidden(el)) {
    return false;
  }
  for (const child of el.childNodes) {
    if (hasNonLoadingText(child)) {
      return true;
    }
  }
  return false;
}

function hasNonLoadingContent(el: Element): boolean {
  if (hasNonLoadingText(el)) {
    return true;
  }
  for (const media of el.querySelectorAll(NON_LOADING_MEDIA_SELECTOR)) {
    if (
      !isFacebookElementHidden(media) &&
      media.closest(FACEBOOK_LOADING_SELECTOR) === null
    ) {
      return true;
    }
  }
  return false;
}

function hasHorizontalRowOfCards(container: Element): boolean {
  let count = 0;
  let minTop = Infinity;
  let maxTop = -Infinity;
  let minLeft = Infinity;
  let maxLeft = -Infinity;

  for (const child of container.children) {
    if (isFacebookElementHidden(child)) {
      continue;
    }
    const rect = child.getBoundingClientRect();
    if (
      rect.width < FACEBOOK_TRAY_ITEM_MIN_SIZE ||
      rect.height < FACEBOOK_TRAY_ITEM_MIN_SIZE
    ) {
      continue;
    }
    count += 1;
    minTop = Math.min(minTop, rect.top);
    maxTop = Math.max(maxTop, rect.top);
    minLeft = Math.min(minLeft, rect.left);
    maxLeft = Math.max(maxLeft, rect.left);
  }

  return (
    count >= 2 &&
    maxTop - minTop < FACEBOOK_ROW_TOP_THRESHOLD_PX &&
    maxLeft - minLeft >= FACEBOOK_TRAY_ITEM_MIN_SIZE
  );
}

function isHorizontalTrayContainer(el: Element): boolean {
  let current: Element = el;
  for (let depth = 0; depth < FACEBOOK_MAX_TRAY_UNWRAP_DEPTH; depth += 1) {
    if (hasHorizontalRowOfCards(current)) {
      return true;
    }
    if (current.children.length !== 1) {
      break;
    }
    const onlyChild = current.children[0];
    if (onlyChild === undefined) {
      break;
    }
    current = onlyChild;
  }

  if (hasHorizontalRowOfCards(current)) {
    return true;
  }

  const elHeight = el.getBoundingClientRect().height;
  if (elHeight <= 0) {
    return false;
  }

  for (const child of current.children) {
    if (
      child.tagName.toLowerCase() !== "div" ||
      isFacebookElementHidden(child)
    ) {
      continue;
    }
    if (child.getBoundingClientRect().height >= elHeight * 0.65) {
      if (hasHorizontalRowOfCards(child)) {
        return true;
      }
      if (child.children.length === 1 && child.children[0] !== undefined) {
        if (hasHorizontalRowOfCards(child.children[0])) {
          return true;
        }
      }
    }
  }

  return false;
}

function filterFacebookPost(el: Element): boolean {
  if (el.getAttribute("aria-busy") === "true") {
    return false;
  }

  const pagelet = el.getAttribute("data-pagelet")?.trim();
  if (pagelet !== undefined && FACEBOOK_PAGELET_NOISE_PATTERN.test(pagelet)) {
    return false;
  }

  if (
    el.querySelector(FACEBOOK_LOADING_SELECTOR) !== null &&
    !hasNonLoadingContent(el)
  ) {
    return false;
  }

  const ariaLabel = el.getAttribute("aria-label")?.trim();
  if (ariaLabel !== undefined && ariaLabel.length > 0) {
    if (
      FACEBOOK_COMMENT_LABEL_PATTERN.test(ariaLabel) ||
      FACEBOOK_COMPOSER_LABEL_PATTERN.test(ariaLabel) ||
      FACEBOOK_STORIES_REELS_LABEL_PATTERN.test(ariaLabel)
    ) {
      return false;
    }
  }

  if (el.closest(FACEBOOK_COMMENT_ROOT_SELECTOR) !== null) {
    return false;
  }

  let parent = el.parentElement;
  while (
    parent !== null &&
    !parent.matches('[role="feed"], [role="main"], main, body')
  ) {
    const parentPagelet = parent.getAttribute("data-pagelet")?.trim();
    if (
      parentPagelet !== undefined &&
      /composer|stories|reels/i.test(parentPagelet)
    ) {
      return false;
    }
    const parentLabel = parent.getAttribute("aria-label")?.trim();
    if (
      parentLabel !== undefined &&
      parentLabel.length > 0 &&
      (FACEBOOK_COMPOSER_LABEL_PATTERN.test(parentLabel) ||
        FACEBOOK_STORIES_REELS_LABEL_PATTERN.test(parentLabel))
    ) {
      return false;
    }
    parent = parent.parentElement;
  }

  const isExplicitPost =
    el.matches(FACEBOOK_EXPLICIT_POST_SELECTOR) ||
    el.querySelector('[data-pagelet^="FeedUnit_"], [aria-posinset]') !== null;

  if (!isExplicitPost) {
    for (const desc of el.querySelectorAll("[data-pagelet]")) {
      const descPagelet = desc.getAttribute("data-pagelet")?.trim();
      if (
        descPagelet !== undefined &&
        /composer|stories|reels/i.test(descPagelet)
      ) {
        return false;
      }
    }

    for (const desc of el.querySelectorAll("[aria-label]")) {
      const descLabel = desc.getAttribute("aria-label")?.trim();
      if (descLabel === undefined || descLabel.length === 0) {
        continue;
      }
      const isNonLinkNonButtonOrRegion =
        !desc.matches('a, [role="link"], button, [role="button"]') ||
        desc.matches('[role="region"]');
      if (
        isNonLinkNonButtonOrRegion &&
        FACEBOOK_COMPOSER_LABEL_PATTERN.test(descLabel)
      ) {
        return false;
      }
      if (
        desc.matches(
          '[role="region"], [role="list"], [role="grid"], section, div[aria-label]',
        ) &&
        !desc.matches('[role="button"], [role="link"]') &&
        FACEBOOK_STORIES_REELS_LABEL_PATTERN.test(descLabel)
      ) {
        return false;
      }
    }

    for (const btn of el.querySelectorAll('button, [role="button"]')) {
      const btnText = btn.textContent?.trim();
      if (
        btnText !== undefined &&
        btnText.length > 0 &&
        FACEBOOK_COMPOSER_BUTTON_PATTERN.test(btnText)
      ) {
        return false;
      }
    }

    if (isHorizontalTrayContainer(el)) {
      return false;
    }
  }

  return hasMeaningfulPostContent(el);
}

function queryFacebookScopeAll(
  doc: Document,
  scrollContainer: Element | null,
  selector: string,
): Element[] {
  const scope: Document | Element = scrollContainer ?? doc;
  const matches = Array.from(scope.querySelectorAll(selector));
  if (scrollContainer !== null && scrollContainer.matches(selector)) {
    return [scrollContainer, ...matches];
  }
  return matches;
}

function isValidFacebookRoot(el: Element): boolean {
  return (
    !isFacebookElementHidden(el) &&
    el.closest(FACEBOOK_EXCLUDED_CONTAINER_SELECTOR) === null
  );
}

function getDirectDivChildren(container: Element): Element[] {
  const divs: Element[] = [];
  for (const child of container.children) {
    if (
      child.tagName.toLowerCase() === "div" &&
      !isFacebookElementHidden(child)
    ) {
      divs.push(child);
    }
  }
  return divs;
}

function unwrapSingleDivContainer(container: Element): Element {
  let current = container;
  for (let depth = 0; depth < FACEBOOK_MAX_WRAPPER_UNWRAP_DEPTH; depth += 1) {
    const divChildren = getDirectDivChildren(current);
    if (divChildren.length !== 1) {
      break;
    }
    const onlyDiv = divChildren[0];
    if (
      onlyDiv === undefined ||
      onlyDiv.matches(FACEBOOK_EXPLICIT_POST_SELECTOR)
    ) {
      break;
    }

    let hasSubstantialSibling = false;
    for (const child of current.children) {
      if (child === onlyDiv || isFacebookElementHidden(child)) {
        continue;
      }
      if (!FACEBOOK_IGNORED_WRAPPER_SIBLING_TAGS.has(child.tagName.toLowerCase())) {
        hasSubstantialSibling = true;
        break;
      }
    }
    if (hasSubstantialSibling) {
      break;
    }

    current = onlyDiv;
  }
  return current;
}

interface FacebookDivGroupMetrics {
  container: Element;
  items: Element[];
  totalHeight: number;
  score: number;
}

function measureFacebookDivGroup(
  container: Element,
  elements: readonly Element[],
  requireColumnWidth: boolean,
): FacebookDivGroupMetrics | null {
  const measured: Array<{ el: Element; top: number; height: number; width: number }> =
    [];

  for (const el of elements) {
    if (
      isFacebookElementHidden(el) ||
      el.closest(FACEBOOK_EXCLUDE_SELECTOR) !== null ||
      !filterFacebookPost(el)
    ) {
      continue;
    }
    const rect = el.getBoundingClientRect();
    if (
      rect.width < FACEBOOK_MIN_POST_WIDTH ||
      rect.height < FACEBOOK_MIN_POST_HEIGHT
    ) {
      continue;
    }
    measured.push({
      el,
      top: rect.top,
      height: rect.height,
      width: rect.width,
    });
  }

  if (measured.length < 2) {
    return null;
  }

  measured.sort((a, b) => a.top - b.top);

  let distinctRows = 0;
  let lastRowTop = -Infinity;
  let totalHeight = 0;
  let totalWidth = 0;
  const items: Element[] = [];

  for (const item of measured) {
    if (
      distinctRows === 0 ||
      item.top - lastRowTop >= FACEBOOK_ROW_TOP_THRESHOLD_PX
    ) {
      distinctRows += 1;
      lastRowTop = item.top;
    }
    totalHeight += item.height;
    totalWidth += item.width;
    items.push(item.el);
  }

  if (
    distinctRows < 2 ||
    distinctRows < Math.ceil(measured.length * FACEBOOK_MIN_ROW_PROGRESSION_RATIO)
  ) {
    return null;
  }

  const avgWidth = totalWidth / measured.length;
  if (requireColumnWidth) {
    const containerWidth = container.getBoundingClientRect().width;
    if (
      containerWidth > 0 &&
      avgWidth < containerWidth * FACEBOOK_MIN_COLUMN_WIDTH_RATIO
    ) {
      return null;
    }
  }

  const countBonus = measured.length >= 3 ? 1_000_000 : 0;
  return {
    container,
    items,
    totalHeight,
    score: countBonus + totalHeight + avgWidth * 0.01,
  };
}

function collectFollowingSiblingDivs(startAfter: Element): Element[] {
  const divs: Element[] = [];
  let sibling = startAfter.nextElementSibling;
  while (sibling !== null) {
    if (
      sibling.tagName.toLowerCase() === "div" &&
      !isFacebookElementHidden(sibling)
    ) {
      divs.push(sibling);
    }
    sibling = sibling.nextElementSibling;
  }
  return divs;
}

function shouldSkipFacebookMainSubtree(el: Element): boolean {
  if (isFacebookElementHidden(el)) {
    return true;
  }
  if (FACEBOOK_NON_CONTENT_TAGS.has(el.tagName.toLowerCase())) {
    return true;
  }
  if (
    el.matches(FACEBOOK_EXCLUDED_CONTAINER_SELECTOR) ||
    el.matches(
      '[data-pagelet*="Stories"], [data-pagelet*="Composer"], [data-visualcompletion="loading-state"]',
    ) ||
    el.matches(FACEBOOK_EXPLICIT_POST_SELECTOR)
  ) {
    return true;
  }
  return false;
}

function collectFacebookExtraCandidates(
  doc: Document,
  scrollContainer: Element | null,
): readonly (readonly Element[])[] {
  const groups: Element[][] = [];
  const validFeeds = queryFacebookScopeAll(doc, scrollContainer, '[role="feed"]').filter(
    isValidFacebookRoot,
  );
  const validMains = queryFacebookScopeAll(doc, scrollContainer, '[role="main"]').filter(
    isValidFacebookRoot,
  );

  // Tier 3: Direct <div> children of valid [role="feed"] (unwrapping single wrapper <div>s)
  for (const feedEl of validFeeds) {
    const unwrappedFeed = unwrapSingleDivContainer(feedEl);
    const unwrappedDivs = getDirectDivChildren(unwrappedFeed);
    if (unwrappedDivs.length > 0) {
      groups.push(unwrappedDivs);
    }

    if (unwrappedDivs.length >= 2) {
      const passing = unwrappedDivs.filter(
        (el) =>
          el.closest(FACEBOOK_EXCLUDE_SELECTOR) === null &&
          filterFacebookPost(el),
      );
      if (passing.length === 1) {
        const onlyRemaining = passing[0];
        if (
          onlyRemaining !== undefined &&
          !onlyRemaining.matches(FACEBOOK_EXPLICIT_POST_SELECTOR)
        ) {
          const innerContainer = unwrapSingleDivContainer(onlyRemaining);
          const innerDivs = getDirectDivChildren(innerContainer);
          if (innerDivs.length >= 2) {
            groups.push(innerDivs);
          }
        }
      }
    }
  }

  // Tier 4: [role="article"] inside [role="feed"] then [role="main"]
  const feedArticles: Element[] = [];
  for (const feedEl of validFeeds) {
    for (const article of feedEl.querySelectorAll('[role="article"]')) {
      feedArticles.push(article);
    }
  }
  if (feedArticles.length > 0) {
    groups.push(feedArticles);
  }

  const mainArticles: Element[] = [];
  for (const mainEl of validMains) {
    for (const article of mainEl.querySelectorAll('[role="article"]')) {
      mainArticles.push(article);
    }
  }
  if (mainArticles.length > 0) {
    groups.push(mainArticles);
  }

  // Tier 5a: Structural <h3> News Feed heading-anchored list inside [role="main"]
  for (const mainEl of validMains) {
    for (const heading of mainEl.querySelectorAll("h3")) {
      if (
        heading.closest(FACEBOOK_EXCLUDED_CONTAINER_SELECTOR) !== null ||
        heading.closest(FACEBOOK_EXPLICIT_POST_SELECTOR) !== null ||
        heading.closest('[data-pagelet*="Stories"], [data-pagelet*="Composer"]') !==
          null
      ) {
        continue;
      }
      const headingText = heading.textContent?.trim();
      if (
        headingText === undefined ||
        !FACEBOOK_FEED_HEADING_PATTERN.test(headingText)
      ) {
        continue;
      }

      let followingDivs = collectFollowingSiblingDivs(heading);
      if (
        followingDivs.length === 0 &&
        heading.parentElement !== null &&
        heading.parentElement !== mainEl
      ) {
        const parent = heading.parentElement;
        if (parent.closest(FACEBOOK_EXPLICIT_POST_SELECTOR) === null) {
          let onlyHeadingOrIgnored = true;
          for (const sibling of parent.children) {
            if (sibling === heading || isFacebookElementHidden(sibling)) {
              continue;
            }
            if (
              !FACEBOOK_IGNORED_WRAPPER_SIBLING_TAGS.has(
                sibling.tagName.toLowerCase(),
              )
            ) {
              onlyHeadingOrIgnored = false;
              break;
            }
          }
          if (onlyHeadingOrIgnored) {
            followingDivs = collectFollowingSiblingDivs(parent);
          }
        }
      }

      let candidateContainer: Element = heading.parentElement ?? mainEl;
      let candidates = followingDivs;
      if (followingDivs.length === 1) {
        const onlyDiv = followingDivs[0];
        if (
          onlyDiv !== undefined &&
          !onlyDiv.matches(FACEBOOK_EXPLICIT_POST_SELECTOR)
        ) {
          const unwrapped = unwrapSingleDivContainer(onlyDiv);
          candidateContainer = unwrapped;
          candidates = getDirectDivChildren(unwrapped);
        }
      }

      let measuredHeadingGroup = measureFacebookDivGroup(
        candidateContainer,
        candidates,
        false,
      );
      if (measuredHeadingGroup === null && followingDivs.length >= 2) {
        const passing = followingDivs.filter(
          (el) =>
            el.closest(FACEBOOK_EXCLUDE_SELECTOR) === null &&
            filterFacebookPost(el),
        );
        if (passing.length === 1) {
          const onlyRemaining = passing[0];
          if (
            onlyRemaining !== undefined &&
            !onlyRemaining.matches(FACEBOOK_EXPLICIT_POST_SELECTOR)
          ) {
            const unwrapped = unwrapSingleDivContainer(onlyRemaining);
            measuredHeadingGroup = measureFacebookDivGroup(
              unwrapped,
              getDirectDivChildren(unwrapped),
              false,
            );
          }
        }
      }
      if (measuredHeadingGroup !== null) {
        groups.push(measuredHeadingGroup.items);
      }
    }
  }

  // Tier 5b: Largest vertical <div> list column inside [role="main"]
  const qualifyingGroups: FacebookDivGroupMetrics[] = [];
  let checkedCount = 0;

  for (const mainEl of validMains) {
    if (checkedCount >= FACEBOOK_MAX_MAIN_CHECKS) {
      break;
    }

    const queue: Element[] = [mainEl];
    for (
      let idx = 0;
      idx < queue.length && checkedCount < FACEBOOK_MAX_MAIN_CHECKS;
      idx += 1
    ) {
      const container = queue[idx];
      if (container === undefined || shouldSkipFacebookMainSubtree(container)) {
        continue;
      }
      checkedCount += 1;

      const directDivs = getDirectDivChildren(container);
      if (directDivs.length >= 2) {
        const measuredGroup = measureFacebookDivGroup(
          container,
          directDivs,
          true,
        );
        if (measuredGroup !== null) {
          qualifyingGroups.push(measuredGroup);
        }
      }

      for (const child of container.children) {
        if (!shouldSkipFacebookMainSubtree(child)) {
          queue.push(child);
        }
      }
    }
  }

  let bestGroup: FacebookDivGroupMetrics | null = null;
  for (const groupA of qualifyingGroups) {
    let isLayoutWrapper = false;
    for (const groupB of qualifyingGroups) {
      if (groupB === groupA || groupB.items.length < groupA.items.length) {
        continue;
      }
      let containingCount = 0;
      let containingItem: Element | null = null;
      for (const itemA of groupA.items) {
        if (itemA === groupB.container || itemA.contains(groupB.container)) {
          containingCount += 1;
          containingItem = itemA;
        }
      }
      if (
        containingCount === 1 &&
        containingItem !== null &&
        groupB.totalHeight >= containingItem.getBoundingClientRect().height * 0.5
      ) {
        isLayoutWrapper = true;
        break;
      }
    }

    if (
      !isLayoutWrapper &&
      (bestGroup === null || groupA.score > bestGroup.score)
    ) {
      bestGroup = groupA;
    }
  }

  if (bestGroup !== null) {
    groups.push(bestGroup.items);
  }

  return groups;
}

export const SITE_ADAPTERS: readonly SiteAdapter[] = [
  {
    id: "facebook",
    domains: ["facebook.com"],
    postSelectors: [
      '[data-pagelet^="FeedUnit_"]',
      '[role="feed"] [aria-posinset]',
      '[role="main"] [aria-posinset]',
    ],
    excludeSelector: FACEBOOK_EXCLUDE_SELECTOR,
    filterElement: filterFacebookPost,
    collectExtraCandidates: collectFacebookExtraCandidates,
  },
  {
    id: "x",
    domains: ["x.com", "twitter.com"],
    postSelectors: [
      'article[data-testid="tweet"]',
      '[data-testid="primaryColumn"] article',
      "main article",
    ],
    excludeSelector:
      '[data-testid="sidebarColumn"], aside, [role="complementary"], nav',
    filterElement: hasMeaningfulPostContent,
  },
  {
    id: "reddit",
    domains: ["reddit.com"],
    postSelectors: [
      "shreddit-post",
      '[data-testid="post-container"]',
      "#siteTable > .thing.link",
      "shreddit-feed article, main article",
    ],
    excludeSelector:
      'shreddit-comment, .comment, [data-testid="comment"], aside, [role="complementary"], nav',
    filterElement: hasMeaningfulPostContent,
  },
  {
    id: "threads",
    domains: ["threads.net", "threads.com"],
    postSelectors: [
      'main [data-pressable-container="true"], [role="main"] [data-pressable-container="true"]',
      'main [role="article"], main article',
      '[data-pressable-container="true"]',
    ],
    excludeSelector:
      'header, nav, aside, [role="banner"], [role="navigation"], [role="complementary"]',
    filterElement: hasMeaningfulPostContent,
  },
  {
    id: "linkedin",
    domains: ["linkedin.com"],
    postSelectors: [
      '[data-view-name="feed-full-update"]',
      '.feed-shared-update-v2, [data-urn^="urn:li:activity:"], [data-urn^="urn:li:aggregate:"], [data-id^="urn:li:activity:"]',
      'main [role="article"], main article',
    ],
    excludeSelector:
      '.comments-comment-item, .comments-comment-entity, .comments-comments-list, aside, [role="complementary"], nav, header',
    filterElement: hasMeaningfulPostContent,
  },
];

/**
 * Returns the first matching site adapter for the given hostname, or null if none match.
 */
export function getSiteAdapter(hostname: string): SiteAdapter | null {
  for (const adapter of SITE_ADAPTERS) {
    for (const domain of adapter.domains) {
      if (matchesDomain(hostname, domain)) {
        return adapter;
      }
    }
  }

  return null;
}

/**
 * Safely reads the current hostname from a Window or Document instance.
 */
export function getDocumentHostname(
  doc: Document = document,
  win: Window = window,
): string {
  try {
    return win.location?.hostname || doc.location?.hostname || "";
  } catch {
    return "";
  }
}
