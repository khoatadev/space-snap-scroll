import {
  type SiteAdapter,
  getDocumentHostname,
  getSiteAdapter,
} from "./adapters";

export const MIN_POST_HEIGHT = 60;
export const MIN_POST_WIDTH = 180;
export const CARD_MIN_HEIGHT = 80;
export const CARD_MIN_WIDTH = 240;
export const STICKY_HEADER_MAX_TOP = 10;
export const STICKY_HEADER_MIN_WIDTH_RATIO = 0.5;
export const STICKY_HEADER_MAX_HEIGHT = 160;
export const MAX_CONTAINER_CHECKS = 400;
export const MAX_SCROLL_CONTAINER_CHECKS = 300;

const HEADER_CANDIDATE_SELECTOR =
  "header, nav, [role='banner'], [role='navigation'], [style*='fixed'], [style*='sticky']";
const HEADER_SKIP_TAGS = new Set([
  "script",
  "style",
  "link",
  "meta",
  "noscript",
  "template",
]);
const NON_CONTENT_CONTAINER_TAGS = new Set([
  "header",
  "nav",
  "footer",
  "aside",
  "script",
  "style",
  "svg",
  "noscript",
  "template",
  "iframe",
  "form",
  "table",
]);
const NON_CONTENT_ROLES = new Set([
  "banner",
  "navigation",
  "contentinfo",
  "complementary",
]);
const CARD_CHILD_TAGS = new Set(["div", "li", "section"]);
const LIST_CONTAINER_TAGS = new Set(["ul", "ol"]);
const ROW_TOP_THRESHOLD_PX = 40;
const MIN_ROW_PROGRESSION_RATIO = 0.6;
const MIN_CARD_CONTAINER_WIDTH_RATIO = 0.45;
const WINDOW_SCROLLABLE_MIN_RANGE = 40;
const CONTAINER_SCROLLABLE_MIN_RANGE = 20;
const MIN_SCROLL_CONTAINER_HEIGHT_RATIO = 0.4;
const MIN_SCROLL_CONTAINER_WIDTH_RATIO = 0.35;
const SCROLLABLE_OVERFLOW_VALUES = new Set(["auto", "scroll", "overlay"]);
const LOCKED_OVERFLOW_VALUES = new Set(["hidden", "clip"]);

/**
 * Scroll-space geometry for a detected post element.
 */
export interface DetectedPost {
  element: Element;
  top: number;
  bottom: number;
  height: number;
  width: number;
}

/**
 * Options for customizing post detection per hostname or active scroll container.
 */
export interface DetectPostsOptions {
  hostname?: string;
  scrollContainer?: Element | null;
}

function isHiddenOrDetached(el: Element): boolean {
  return (
    !el.isConnected ||
    el.hasAttribute("hidden") ||
    el.getAttribute("aria-hidden") === "true"
  );
}

function isComputedHidden(style: CSSStyleDeclaration): boolean {
  return (
    style.display === "none" ||
    style.visibility === "hidden" ||
    style.visibility === "collapse"
  );
}

function shouldSkipSubtree(el: Element): boolean {
  if (NON_CONTENT_CONTAINER_TAGS.has(el.tagName.toLowerCase())) {
    return true;
  }
  const role = el.getAttribute("role")?.trim().toLowerCase();
  return role !== undefined && NON_CONTENT_ROLES.has(role);
}

function sortPostsByTop(posts: DetectedPost[]): DetectedPost[] {
  return [...posts].sort((a, b) => a.top - b.top || a.bottom - b.bottom);
}

function getEffectiveOverflowY(style: CSSStyleDeclaration): string {
  const overflowY = style.overflowY?.trim().toLowerCase();
  if (overflowY !== undefined && overflowY.length > 0) {
    return overflowY;
  }

  const overflow = style.overflow?.trim().toLowerCase();
  if (overflow === undefined || overflow.length === 0) {
    return "";
  }

  const tokens = overflow.split(/\s+/);
  if (tokens.length >= 2) {
    return tokens[1] ?? "";
  }
  return tokens[0] ?? "";
}

function computeScrollTopOffset(
  win: Window,
  scrollContainer: Element | null,
): number {
  if (scrollContainer === null) {
    return win.scrollY;
  }

  const containerRect = scrollContainer.getBoundingClientRect();
  return (
    scrollContainer.scrollTop - containerRect.top - scrollContainer.clientTop
  );
}

function collectHeaderChildren(
  root: Element,
  candidates: Set<Element>,
): void {
  for (const child of root.children) {
    if (HEADER_SKIP_TAGS.has(child.tagName.toLowerCase())) {
      continue;
    }
    candidates.add(child);
    for (const grandChild of child.children) {
      if (!HEADER_SKIP_TAGS.has(grandChild.tagName.toLowerCase())) {
        candidates.add(grandChild);
      }
    }
  }
}

/**
 * Detects an internal scrollable container when the document window is locked
 * or non-scrollable (common in SPA feeds) or an internal feed container is already actively scrolled.
 */
export function detectScrollContainer(
  doc: Document = document,
  win: Window = window,
  hostname?: string,
): Element | null {
  const viewportWidth = win.innerWidth;
  const viewportHeight = win.innerHeight;
  if (viewportWidth <= 0 || viewportHeight <= 0) {
    return null;
  }

  const docScrollHeight = Math.max(
    doc.documentElement?.scrollHeight ?? 0,
    doc.body?.scrollHeight ?? 0,
  );
  const docOverflowY =
    doc.documentElement !== null
      ? getEffectiveOverflowY(win.getComputedStyle(doc.documentElement))
      : "";
  const bodyOverflowY =
    doc.body !== null
      ? getEffectiveOverflowY(win.getComputedStyle(doc.body))
      : "";

  // Body only establishes its own scroll container when html has non-visible overflow.
  const canBodyBeScrollContainer =
    LOCKED_OVERFLOW_VALUES.has(docOverflowY) ||
    SCROLLABLE_OVERFLOW_VALUES.has(docOverflowY);

  const isWindowLocked =
    LOCKED_OVERFLOW_VALUES.has(docOverflowY) ||
    (LOCKED_OVERFLOW_VALUES.has(bodyOverflowY) &&
      !SCROLLABLE_OVERFLOW_VALUES.has(docOverflowY));
  const windowScrollableRange = Math.max(0, docScrollHeight - viewportHeight);
  const isWindowScrollable =
    !isWindowLocked && windowScrollableRange > WINDOW_SCROLLABLE_MIN_RANGE;

  if (win.scrollY > 0 && !isWindowLocked) {
    return null;
  }

  const minHeight = Math.min(
    200,
    viewportHeight * MIN_SCROLL_CONTAINER_HEIGHT_RATIO,
  );
  const minWidth = Math.min(
    240,
    viewportWidth * MIN_SCROLL_CONTAINER_WIDTH_RATIO,
  );

  const isValidScrollContainer = (
    el: Element,
  ): {
    visibleWidth: number;
    clientHeight: number;
    scrollRange: number;
  } | null => {
    if (
      el === doc.documentElement ||
      (el === doc.body && !canBodyBeScrollContainer) ||
      isHiddenOrDetached(el) ||
      shouldSkipSubtree(el)
    ) {
      return null;
    }

    const style = win.getComputedStyle(el);
    if (isComputedHidden(style)) {
      return null;
    }

    if (!SCROLLABLE_OVERFLOW_VALUES.has(getEffectiveOverflowY(style))) {
      return null;
    }

    const rect = el.getBoundingClientRect();
    const clientHeight = el.clientHeight > 0 ? el.clientHeight : rect.height;
    const visibleWidth = rect.width > 0 ? rect.width : el.clientWidth;
    const scrollRange = el.scrollHeight - clientHeight;

    if (
      scrollRange <= CONTAINER_SCROLLABLE_MIN_RANGE ||
      clientHeight < minHeight ||
      visibleWidth < minWidth
    ) {
      return null;
    }

    if (
      isWindowScrollable &&
      (el.scrollTop <= 0 ||
        clientHeight < viewportHeight * 0.5 ||
        visibleWidth < viewportWidth * 0.5)
    ) {
      return null;
    }

    return { visibleWidth, clientHeight, scrollRange };
  };

  const candidates = new Set<Element>();
  const resolvedHostname = hostname ?? getDocumentHostname(doc, win);
  const adapter = getSiteAdapter(resolvedHostname);
  if (adapter?.scrollContainerSelectors !== undefined) {
    for (const selector of adapter.scrollContainerSelectors) {
      for (const el of doc.querySelectorAll(selector)) {
        candidates.add(el);
      }
    }
  }

  for (const el of doc.querySelectorAll("main, [role='main'], [role='feed']")) {
    candidates.add(el);
  }

  if (canBodyBeScrollContainer && doc.body !== null) {
    candidates.add(doc.body);
  }

  if (!isWindowScrollable && doc.body !== null) {
    const queue: Element[] = [...doc.body.children];
    let checkedCount = 0;

    for (
      let idx = 0;
      idx < queue.length && checkedCount < MAX_SCROLL_CONTAINER_CHECKS;
      idx += 1
    ) {
      const current = queue[idx];
      if (current === undefined || shouldSkipSubtree(current)) {
        continue;
      }
      checkedCount += 1;
      candidates.add(current);

      for (const child of current.children) {
        if (!shouldSkipSubtree(child)) {
          queue.push(child);
        }
      }
    }
  }

  let bestContainer: Element | null = null;
  let bestScore = -Infinity;

  for (const el of candidates) {
    const metrics = isValidScrollContainer(el);
    if (metrics === null) {
      continue;
    }

    const tag = el.tagName.toLowerCase();
    const role = el.getAttribute("role")?.trim().toLowerCase();
    const isMainOrFeed =
      tag === "main" ||
      role === "main" ||
      role === "feed" ||
      (el !== doc.body &&
        el.querySelector("main, [role='main'], [role='feed']") !== null);

    const score =
      (el.scrollTop > 0 ? 2_000_000 : 0) +
      (isMainOrFeed ? 1_000_000 : 0) +
      metrics.visibleWidth * metrics.clientHeight +
      Math.min(metrics.scrollRange, 10_000);

    if (score > bestScore) {
      bestScore = score;
      bestContainer = el;
    }
  }

  return bestContainer;
}

/**
 * Measures the effective height of any sticky or fixed top header bar so snap
 * alignment does not tuck post tops underneath navigation overlays.
 */
export function detectStickyHeaderHeight(
  doc: Document = document,
  win: Window = window,
  scrollContainer: Element | null = null,
): number {
  const viewportWidth = win.innerWidth;
  const viewportHeight = win.innerHeight;
  if (viewportWidth <= 0 || viewportHeight <= 0) {
    return 0;
  }

  const candidates = new Set<Element>();
  for (const el of doc.querySelectorAll(HEADER_CANDIDATE_SELECTOR)) {
    candidates.add(el);
  }

  if (scrollContainer !== null) {
    const containerRect = scrollContainer.getBoundingClientRect();
    const containerTop = containerRect.top + scrollContainer.clientTop;
    const containerWidth =
      containerRect.width > 0
        ? containerRect.width
        : scrollContainer.clientWidth;

    collectHeaderChildren(scrollContainer, candidates);

    if (typeof doc.elementsFromPoint === "function") {
      const probeXBase =
        containerRect.width > 0 ? containerRect.left : 0;
      const probeWidth =
        containerWidth > 0 ? containerWidth : viewportWidth;
      const probeXRatios = [0.25, 0.5, 0.75];
      const probeOffsets = [4, 24];

      for (const ratio of probeXRatios) {
        const x = Math.round(probeXBase + probeWidth * ratio);
        if (x < 0 || x >= viewportWidth) {
          continue;
        }
        for (const offset of probeOffsets) {
          const y = Math.round(containerTop + offset);
          if (y < 0 || y >= viewportHeight) {
            continue;
          }
          for (const el of doc.elementsFromPoint(x, y)) {
            candidates.add(el);
          }
        }
      }
    }

    const minHeaderWidth = containerWidth * STICKY_HEADER_MIN_WIDTH_RATIO;
    let maxOverlap = 0;

    for (const el of candidates) {
      if (
        el === scrollContainer ||
        el.contains(scrollContainer) ||
        !el.isConnected ||
        el.hasAttribute("hidden")
      ) {
        continue;
      }

      const style = win.getComputedStyle(el);
      if (isComputedHidden(style)) {
        continue;
      }

      if (style.position !== "fixed" && style.position !== "sticky") {
        continue;
      }

      const rect = el.getBoundingClientRect();
      const overlapsHorizontally =
        containerRect.width <= 0 ||
        (rect.right > containerRect.left && rect.left < containerRect.right);

      if (
        !overlapsHorizontally ||
        rect.height <= 0 ||
        rect.height > STICKY_HEADER_MAX_HEIGHT ||
        rect.width < minHeaderWidth ||
        rect.top > containerTop + STICKY_HEADER_MAX_TOP ||
        rect.bottom <= containerTop
      ) {
        continue;
      }

      maxOverlap = Math.max(maxOverlap, rect.bottom - containerTop);
    }

    return Math.min(
      STICKY_HEADER_MAX_HEIGHT,
      Math.max(0, Math.round(maxOverlap)),
    );
  }

  if (doc.body !== null) {
    collectHeaderChildren(doc.body, candidates);
  }

  if (typeof doc.elementsFromPoint === "function") {
    const probeXRatios = [0.25, 0.5, 0.75];
    const probeYs = [4, 24];
    for (const ratio of probeXRatios) {
      const x = Math.round(viewportWidth * ratio);
      for (const y of probeYs) {
        if (y >= viewportHeight) {
          continue;
        }
        for (const el of doc.elementsFromPoint(x, y)) {
          candidates.add(el);
        }
      }
    }
  }

  const minHeaderWidth = viewportWidth * STICKY_HEADER_MIN_WIDTH_RATIO;
  let maxBottom = 0;

  for (const el of candidates) {
    if (!el.isConnected || el.hasAttribute("hidden")) {
      continue;
    }

    const style = win.getComputedStyle(el);
    if (isComputedHidden(style)) {
      continue;
    }

    if (style.position !== "fixed" && style.position !== "sticky") {
      continue;
    }

    const rect = el.getBoundingClientRect();
    if (
      rect.height <= 0 ||
      rect.height > STICKY_HEADER_MAX_HEIGHT ||
      rect.width < minHeaderWidth ||
      rect.top > STICKY_HEADER_MAX_TOP ||
      rect.bottom <= 0
    ) {
      continue;
    }

    maxBottom = Math.max(maxBottom, rect.bottom);
  }

  return Math.min(
    STICKY_HEADER_MAX_HEIGHT,
    Math.max(0, Math.round(maxBottom)),
  );
}

/**
 * Filters out elements nested inside another element in the input list while
 * preserving first-seen order and deduplicating entries.
 */
export function removeNestedElements(elements: readonly Element[]): Element[] {
  const unique: Element[] = [];
  const elementSet = new Set<Element>();

  for (const el of elements) {
    if (!elementSet.has(el)) {
      elementSet.add(el);
      unique.push(el);
    }
  }

  return unique.filter((el) => {
    let parent = el.parentElement;
    while (parent !== null) {
      if (elementSet.has(parent)) {
        return false;
      }
      parent = parent.parentElement;
    }
    return true;
  });
}

function measureValidCandidate(
  el: Element,
  win: Window,
  minWidth: number,
  minHeight: number,
  topOffset: number,
): DetectedPost | null {
  if (isHiddenOrDetached(el)) {
    return null;
  }

  const style = win.getComputedStyle(el);
  if (isComputedHidden(style) || style.position === "fixed") {
    return null;
  }

  const rect = el.getBoundingClientRect();
  if (rect.width < minWidth || rect.height < minHeight) {
    return null;
  }

  return {
    element: el,
    top: rect.top + topOffset,
    bottom: rect.bottom + topOffset,
    height: rect.height,
    width: rect.width,
  };
}

function matchesAdapterFilters(
  el: Element,
  adapter: SiteAdapter | null,
): boolean {
  if (adapter === null) {
    return true;
  }
  if (
    adapter.excludeSelector !== undefined &&
    el.closest(adapter.excludeSelector) !== null
  ) {
    return false;
  }
  if (adapter.filterElement !== undefined && !adapter.filterElement(el)) {
    return false;
  }
  return true;
}

function isInsideNonContentContainer(el: Element): boolean {
  let current: Element | null = el;
  while (current !== null) {
    if (
      shouldSkipSubtree(current) ||
      current.getAttribute("role")?.trim().toLowerCase() === "dialog"
    ) {
      return true;
    }
    current = current.parentElement;
  }
  return false;
}

function isValidCardSearchRoot(el: Element, win: Window): boolean {
  if (isHiddenOrDetached(el) || isInsideNonContentContainer(el)) {
    return false;
  }
  const style = win.getComputedStyle(el);
  if (isComputedHidden(style)) {
    return false;
  }
  return el.getBoundingClientRect().width >= CARD_MIN_WIDTH;
}

function findCardSearchRoots(
  doc: Document,
  win: Window,
  scrollContainer: Element | null,
): Element[] {
  const roots: Element[] = [];
  const seen = new Set<Element>();
  const addRoot = (el: Element): void => {
    if (!seen.has(el)) {
      seen.add(el);
      roots.push(el);
    }
  };

  if (scrollContainer !== null) {
    if (scrollContainer.getAttribute("role")?.trim().toLowerCase() === "feed") {
      return [scrollContainer];
    }
    for (const feedEl of scrollContainer.querySelectorAll("[role='feed']")) {
      if (isValidCardSearchRoot(feedEl, win)) {
        addRoot(feedEl);
      }
    }
    addRoot(scrollContainer);
    return roots;
  }

  for (const feedEl of doc.querySelectorAll("[role='feed']")) {
    if (isValidCardSearchRoot(feedEl, win)) {
      addRoot(feedEl);
    }
  }

  let foundMain = false;
  for (const selector of ["[role='main']", "main"] as const) {
    for (const candidate of doc.querySelectorAll(selector)) {
      if (isValidCardSearchRoot(candidate, win)) {
        addRoot(candidate);
        foundMain = true;
        break;
      }
    }
    if (foundMain) {
      break;
    }
  }

  if (!foundMain && doc.body !== null) {
    addRoot(doc.body);
  }

  return roots;
}

function addGroupEntry(
  groups: Map<string, Element[]>,
  key: string,
  el: Element,
): void {
  const existing = groups.get(key);
  if (existing !== undefined) {
    existing.push(el);
  } else {
    groups.set(key, [el]);
  }
}

function groupRepeatingChildren(container: Element): Map<string, Element[]> {
  const groups = new Map<string, Element[]>();
  const containerTag = container.tagName.toLowerCase();
  const containerRole = container.getAttribute("role")?.trim().toLowerCase();
  const isListContainer =
    LIST_CONTAINER_TAGS.has(containerTag) ||
    containerRole === "list" ||
    containerRole === "feed";

  for (const child of container.children) {
    if (shouldSkipSubtree(child)) {
      continue;
    }

    const childTag = child.tagName.toLowerCase();
    if (!CARD_CHILD_TAGS.has(childTag)) {
      continue;
    }

    if (childTag === "li" && isListContainer) {
      addGroupEntry(groups, "li:__list__", child);
      continue;
    }

    if (childTag === "div" && containerRole === "feed") {
      addGroupEntry(groups, "div:__feed__", child);
    }

    for (const cls of child.classList) {
      if (cls.length > 0) {
        addGroupEntry(groups, `${childTag}:.${cls}`, child);
      }
    }

    for (const attr of ["data-testid", "data-type", "role"] as const) {
      const value = child.getAttribute(attr)?.trim();
      if (value !== undefined && value.length > 0) {
        addGroupEntry(groups, `${childTag}:[${attr}=${value}]`, child);
      }
    }
  }

  return groups;
}

function hasCardContent(el: Element): boolean {
  return (
    el.children.length > 0 || (el.textContent?.trim().length ?? 0) > 0
  );
}

function countDistinctVerticalRows(sortedPosts: readonly DetectedPost[]): number {
  let rows = 0;
  let lastRowTop = -Infinity;

  for (const post of sortedPosts) {
    if (rows === 0 || post.top - lastRowTop >= ROW_TOP_THRESHOLD_PX) {
      rows += 1;
      lastRowTop = post.top;
    }
  }

  return rows;
}

function hasVerticalDistribution(sortedPosts: readonly DetectedPost[]): boolean {
  const distinctRows = countDistinctVerticalRows(sortedPosts);
  return (
    distinctRows >= 2 &&
    distinctRows >= Math.ceil(sortedPosts.length * MIN_ROW_PROGRESSION_RATIO)
  );
}

function scoreCardGroup(
  elements: readonly Element[],
  containerWidth: number,
  win: Window,
  topOffset: number,
  adapter: SiteAdapter | null,
): { posts: DetectedPost[]; score: number } | null {
  const valid: DetectedPost[] = [];
  for (const el of elements) {
    if (!hasCardContent(el) || !matchesAdapterFilters(el, adapter)) {
      continue;
    }
    const measured = measureValidCandidate(
      el,
      win,
      CARD_MIN_WIDTH,
      CARD_MIN_HEIGHT,
      topOffset,
    );
    if (measured !== null) {
      valid.push(measured);
    }
  }

  if (valid.length < 2) {
    return null;
  }

  const sorted = sortPostsByTop(valid);
  if (!hasVerticalDistribution(sorted)) {
    return null;
  }

  let totalHeight = 0;
  let totalWidth = 0;
  for (const post of sorted) {
    totalHeight += post.height;
    totalWidth += post.width;
  }
  const avgWidth = totalWidth / sorted.length;

  if (
    containerWidth > 0 &&
    avgWidth < containerWidth * MIN_CARD_CONTAINER_WIDTH_RATIO
  ) {
    return null;
  }

  const countBonus = sorted.length >= 3 ? 1_000_000 : 0;
  return {
    posts: sorted,
    score: countBonus + totalHeight + avgWidth * 0.01,
  };
}

function detectRepeatingCardPosts(
  doc: Document,
  win: Window,
  scrollContainer: Element | null,
  topOffset: number,
  adapter: SiteAdapter | null,
): DetectedPost[] {
  const roots = findCardSearchRoots(doc, win, scrollContainer);
  if (roots.length === 0) {
    return [];
  }

  let checkedCount = 0;
  let bestMatch: { posts: DetectedPost[]; score: number } | null = null;

  for (const root of roots) {
    if (checkedCount >= MAX_CONTAINER_CHECKS) {
      break;
    }

    const queue: Element[] = [root];
    for (
      let idx = 0;
      idx < queue.length && checkedCount < MAX_CONTAINER_CHECKS;
      idx += 1
    ) {
      const container = queue[idx];
      if (container === undefined || shouldSkipSubtree(container)) {
        continue;
      }
      checkedCount += 1;

      const groups = groupRepeatingChildren(container);
      let containerWidth: number | null = null;

      for (const elements of groups.values()) {
        if (elements.length < 2) {
          continue;
        }
        if (containerWidth === null) {
          containerWidth = container.getBoundingClientRect().width;
        }
        const scored = scoreCardGroup(
          elements,
          containerWidth,
          win,
          topOffset,
          adapter,
        );
        if (
          scored !== null &&
          (bestMatch === null || scored.score > bestMatch.score)
        ) {
          bestMatch = scored;
        }
      }

      for (const child of container.children) {
        if (!shouldSkipSubtree(child)) {
          queue.push(child);
        }
      }
    }

    if (bestMatch !== null) {
      break;
    }
  }

  if (bestMatch === null) {
    return [];
  }

  const byElement = new Map<Element, DetectedPost>();
  for (const post of bestMatch.posts) {
    byElement.set(post.element, post);
  }

  const dedupedElements = removeNestedElements(
    bestMatch.posts.map((post) => post.element),
  );
  const result: DetectedPost[] = [];
  for (const el of dedupedElements) {
    const post = byElement.get(el);
    if (post !== undefined) {
      result.push(post);
    }
  }

  return sortPostsByTop(result);
}

function finalizePostCandidates(
  elements: readonly Element[],
  measuredByElement: ReadonlyMap<Element, DetectedPost>,
): DetectedPost[] {
  const topLevelElements = removeNestedElements(elements);
  const posts: DetectedPost[] = [];

  for (const el of topLevelElements) {
    const post = measuredByElement.get(el);
    if (post !== undefined) {
      posts.push(post);
    }
  }

  return sortPostsByTop(posts);
}

function evaluateCandidateElements(
  elements: Iterable<Element>,
  win: Window,
  scrollContainer: Element | null,
  topOffset: number,
  adapter: SiteAdapter | null,
): DetectedPost[] {
  const measuredByElement = new Map<Element, DetectedPost>();
  const validElements: Element[] = [];

  for (const el of elements) {
    if (scrollContainer !== null && !scrollContainer.contains(el)) {
      continue;
    }
    if (!matchesAdapterFilters(el, adapter)) {
      continue;
    }

    const measured = measureValidCandidate(
      el,
      win,
      MIN_POST_WIDTH,
      MIN_POST_HEIGHT,
      topOffset,
    );
    if (measured !== null) {
      measuredByElement.set(el, measured);
      validElements.push(el);
    }
  }

  return finalizePostCandidates(validElements, measuredByElement);
}

/**
 * Queries the current DOM for top-level visible posts, prioritizing site-specific
 * adapters before falling back to semantic articles and repeating-card lists.
 */
export function detectPosts(
  doc: Document = document,
  win: Window = window,
  options: DetectPostsOptions = {},
): DetectedPost[] {
  const scrollContainer = options.scrollContainer ?? null;
  const hostname = options.hostname ?? getDocumentHostname(doc, win);
  const topOffset = computeScrollTopOffset(win, scrollContainer);
  const adapter = getSiteAdapter(hostname);
  let singleFallback: DetectedPost[] | null = null;

  if (adapter !== null) {
    for (const selector of adapter.postSelectors) {
      const adapterPosts = evaluateCandidateElements(
        doc.querySelectorAll(selector),
        win,
        scrollContainer,
        topOffset,
        adapter,
      );
      if (adapterPosts.length >= 2 && hasVerticalDistribution(adapterPosts)) {
        return adapterPosts;
      }
      if (adapterPosts.length === 1 && singleFallback === null) {
        singleFallback = adapterPosts;
      }
    }

    if (adapter.collectExtraCandidates !== undefined) {
      for (const candidateGroup of adapter.collectExtraCandidates(
        doc,
        scrollContainer,
      )) {
        const extraPosts = evaluateCandidateElements(
          candidateGroup,
          win,
          scrollContainer,
          topOffset,
          adapter,
        );
        if (extraPosts.length >= 2 && hasVerticalDistribution(extraPosts)) {
          return extraPosts;
        }
        if (extraPosts.length === 1 && singleFallback === null) {
          singleFallback = extraPosts;
        }
      }
    }
  }

  const sortedSemantic = evaluateCandidateElements(
    doc.querySelectorAll("article, [role='article']"),
    win,
    scrollContainer,
    topOffset,
    adapter,
  );
  if (sortedSemantic.length >= 2) {
    return sortedSemantic;
  }
  if (sortedSemantic.length === 1 && singleFallback === null) {
    singleFallback = sortedSemantic;
  }

  const cardPosts = detectRepeatingCardPosts(
    doc,
    win,
    scrollContainer,
    topOffset,
    adapter,
  );
  if (cardPosts.length >= 2) {
    return cardPosts;
  }

  if (singleFallback !== null) {
    return singleFallback;
  }

  return [];
}
