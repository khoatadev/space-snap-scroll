export const MIN_POST_HEIGHT = 60;
export const MIN_POST_WIDTH = 180;
export const CARD_MIN_HEIGHT = 80;
export const CARD_MIN_WIDTH = 240;
export const STICKY_HEADER_MAX_TOP = 10;
export const STICKY_HEADER_MIN_WIDTH_RATIO = 0.5;
export const STICKY_HEADER_MAX_HEIGHT = 160;
export const MAX_CONTAINER_CHECKS = 400;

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

/**
 * Document-space geometry for a detected post element.
 */
export interface DetectedPost {
  element: Element;
  top: number;
  bottom: number;
  height: number;
  width: number;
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

/**
 * Measures the effective height of any sticky or fixed top header bar so snap
 * alignment does not tuck post tops underneath navigation overlays.
 */
export function detectStickyHeaderHeight(
  doc: Document = document,
  win: Window = window,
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

  if (doc.body !== null) {
    for (const child of doc.body.children) {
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

  return Math.min(STICKY_HEADER_MAX_HEIGHT, Math.max(0, Math.round(maxBottom)));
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
    top: rect.top + win.scrollY,
    bottom: rect.bottom + win.scrollY,
    height: rect.height,
    width: rect.width,
  };
}

function findCardSearchRoot(doc: Document, win: Window): Element | null {
  const mainCandidates = doc.querySelectorAll(
    "main, [role='main'], [role='feed']",
  );
  for (const candidate of mainCandidates) {
    if (isHiddenOrDetached(candidate)) {
      continue;
    }
    const style = win.getComputedStyle(candidate);
    if (isComputedHidden(style)) {
      continue;
    }
    if (candidate.getBoundingClientRect().width >= CARD_MIN_WIDTH) {
      return candidate;
    }
  }
  return doc.body;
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
    const childTag = child.tagName.toLowerCase();
    if (!CARD_CHILD_TAGS.has(childTag)) {
      continue;
    }

    if (childTag === "li" && isListContainer) {
      addGroupEntry(groups, "li:__list__", child);
      continue;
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

function scoreCardGroup(
  elements: readonly Element[],
  containerWidth: number,
  win: Window,
): { posts: DetectedPost[]; score: number } | null {
  const valid: DetectedPost[] = [];
  for (const el of elements) {
    if (!hasCardContent(el)) {
      continue;
    }
    const measured = measureValidCandidate(
      el,
      win,
      CARD_MIN_WIDTH,
      CARD_MIN_HEIGHT,
    );
    if (measured !== null) {
      valid.push(measured);
    }
  }

  if (valid.length < 2) {
    return null;
  }

  const sorted = sortPostsByTop(valid);
  const distinctRows = countDistinctVerticalRows(sorted);
  if (
    distinctRows < 2 ||
    distinctRows < Math.ceil(sorted.length * MIN_ROW_PROGRESSION_RATIO)
  ) {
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

function detectRepeatingCardPosts(doc: Document, win: Window): DetectedPost[] {
  const root = findCardSearchRoot(doc, win);
  if (root === null) {
    return [];
  }

  const queue: Element[] = [root];
  let checkedCount = 0;
  let bestMatch: { posts: DetectedPost[]; score: number } | null = null;

  for (let idx = 0; idx < queue.length && checkedCount < MAX_CONTAINER_CHECKS; idx += 1) {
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
      const scored = scoreCardGroup(elements, containerWidth, win);
      if (scored !== null && (bestMatch === null || scored.score > bestMatch.score)) {
        bestMatch = scored;
      }
    }

    for (const child of container.children) {
      if (!shouldSkipSubtree(child)) {
        queue.push(child);
      }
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

/**
 * Queries the current DOM for top-level visible posts using semantic articles
 * first and falling back to a repeating-card list heuristic.
 */
export function detectPosts(
  doc: Document = document,
  win: Window = window,
): DetectedPost[] {
  const rawSemantic = doc.querySelectorAll("article, [role='article']");
  const measuredByElement = new Map<Element, DetectedPost>();
  const validSemanticElements: Element[] = [];

  for (const el of rawSemantic) {
    const measured = measureValidCandidate(
      el,
      win,
      MIN_POST_WIDTH,
      MIN_POST_HEIGHT,
    );
    if (measured !== null) {
      measuredByElement.set(el, measured);
      validSemanticElements.push(el);
    }
  }

  const topLevelSemanticElements = removeNestedElements(validSemanticElements);
  const semanticPosts: DetectedPost[] = [];
  for (const el of topLevelSemanticElements) {
    const post = measuredByElement.get(el);
    if (post !== undefined) {
      semanticPosts.push(post);
    }
  }

  const sortedSemantic = sortPostsByTop(semanticPosts);
  if (sortedSemantic.length >= 2) {
    return sortedSemantic;
  }

  const cardPosts = detectRepeatingCardPosts(doc, win);
  if (cardPosts.length >= 2) {
    return cardPosts;
  }

  if (sortedSemantic.length === 1) {
    return sortedSemantic;
  }

  return [];
}
