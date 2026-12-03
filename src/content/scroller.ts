import { getDocumentHostname } from "./adapters";
import {
  detectPosts,
  detectScrollContainer,
  detectStickyHeaderHeight,
} from "./detector";

export const POST_MARGIN = 16;
export const TALL_POST_STEP_RATIO = 0.75;
export const FALLBACK_VIEWPORT_RATIO = 0.5;
export const BOTTOM_VISIBILITY_TOLERANCE = 24;
export const TOP_VISIBILITY_TOLERANCE = 24;
export const RAPID_PRESS_WINDOW_MS = 450;
export const POSITION_EPSILON = 2;
export const MAX_SNAP_GAP_RATIO = 1;

export type AlignMode = "center" | "top";
export type ScrollBehaviorMode = "smooth" | "instant";
export type ScrollDirection = 1 | -1;

/**
 * Vertical document coordinates for a post candidate.
 */
export interface PostMetrics {
  top: number;
  bottom: number;
  height: number;
}

/**
 * Current viewport and scroll bounds used for pure scroll target calculation.
 */
export interface ViewportMetrics {
  scrollY: number;
  viewportHeight: number;
  maxScrollY: number;
  stickyHeaderHeight: number;
}

/**
 * Result of computing the next scroll position.
 */
export interface ScrollPlan {
  targetY: number;
  mode: "snap" | "tall-step" | "fallback" | "boundary";
  postIndex: number | null;
}

/**
 * Configuration options for creating a stateful Space scroller.
 */
export interface SpaceScrollerOptions {
  win?: Window;
  doc?: Document;
  hostname?: string;
  alignMode?: AlignMode;
  scrollBehavior?: ScrollBehaviorMode;
  rapidPressWindowMs?: number;
  now?: () => number;
}

/**
 * Stateful scroller that queries posts on-demand and tracks pending smooth-scroll targets.
 */
export interface SpaceScroller {
  scroll(direction: ScrollDirection): ScrollPlan;
  resetPendingTarget(): void;
}

/**
 * Computes the maximum vertical scroll offset for the document or an internal scroll container.
 */
export function getMaxScrollY(
  doc: Document,
  win: Window,
  scrollContainer: Element | null = null,
): number {
  if (scrollContainer !== null) {
    const clientHeight =
      scrollContainer.clientHeight > 0
        ? scrollContainer.clientHeight
        : scrollContainer.getBoundingClientRect().height;
    return Math.max(0, scrollContainer.scrollHeight - clientHeight);
  }

  const docHeight = Math.max(
    doc.documentElement?.scrollHeight ?? 0,
    doc.body?.scrollHeight ?? 0,
  );
  return Math.max(0, docHeight - win.innerHeight);
}

/**
 * Pure planner that selects the next scroll Y target given current posts,
 * viewport dimensions, sticky header height, direction, and alignment mode.
 */
export function computeNextScrollTarget(
  posts: readonly PostMetrics[],
  viewport: ViewportMetrics,
  direction: ScrollDirection,
  alignMode: AlignMode = "center",
): ScrollPlan {
  const maxScrollY = Math.max(0, Math.round(viewport.maxScrollY));
  const clampY = (y: number): number =>
    Math.max(0, Math.min(maxScrollY, Math.round(y)));

  const currentY = clampY(viewport.scrollY);
  const viewportHeight = Math.max(1, viewport.viewportHeight);
  const usableTop =
    viewport.stickyHeaderHeight > 0 &&
    viewport.stickyHeaderHeight < viewportHeight
      ? viewport.stickyHeaderHeight
      : 0;
  const usableHeight = Math.max(1, viewportHeight - usableTop);
  const fitThreshold = Math.max(0, usableHeight - 2 * POST_MARGIN);
  const tallStep = Math.max(
    1,
    Math.round(usableHeight * TALL_POST_STEP_RATIO),
  );
  const fallbackStep = Math.max(
    1,
    Math.round(usableHeight * FALLBACK_VIEWPORT_RATIO),
  );
  const maxUnseenGap = usableHeight * MAX_SNAP_GAP_RATIO;
  const viewportTop = currentY + usableTop;
  const viewportBottom = currentY + viewportHeight;

  const isTall = (post: PostMetrics): boolean => post.height > fitThreshold;
  const topTarget = (post: PostMetrics): number =>
    clampY(post.top - usableTop - POST_MARGIN);
  const bottomTarget = (post: PostMetrics): number =>
    clampY(post.bottom - viewportHeight + POST_MARGIN);
  const fittingTarget = (post: PostMetrics): number =>
    alignMode === "top"
      ? topTarget(post)
      : clampY(post.top - usableTop - (usableHeight - post.height) / 2);
  const entryDown = (post: PostMetrics): number =>
    isTall(post) ? topTarget(post) : fittingTarget(post);
  const entryUp = (post: PostMetrics): number =>
    isTall(post) ? bottomTarget(post) : fittingTarget(post);

  if (posts.length === 0) {
    const targetY = clampY(currentY + direction * fallbackStep);
    if (targetY === currentY) {
      return { targetY: currentY, mode: "boundary", postIndex: null };
    }
    return { targetY, mode: "fallback", postIndex: null };
  }

  if (direction === 1) {
    for (let i = posts.length - 1; i >= 0; i -= 1) {
      const post = posts[i];
      if (post === undefined || !isTall(post)) {
        continue;
      }

      const enteredPost =
        post.top <= viewportTop + POST_MARGIN + POSITION_EPSILON ||
        currentY >= topTarget(post) - POSITION_EPSILON;
      const bottomHidden =
        post.bottom > viewportBottom + BOTTOM_VISIBILITY_TOLERANCE;

      if (enteredPost && bottomHidden) {
        const stepTarget = clampY(
          Math.min(currentY + tallStep, bottomTarget(post)),
        );
        if (stepTarget > currentY + POSITION_EPSILON) {
          return { targetY: stepTarget, mode: "tall-step", postIndex: i };
        }
      }
    }

    for (let i = 0; i < posts.length; i += 1) {
      const post = posts[i];
      if (post === undefined) {
        continue;
      }
      const target = entryDown(post);
      if (target > currentY + POSITION_EPSILON) {
        if (post.top > viewportBottom + maxUnseenGap) {
          const fallbackTarget = clampY(
            Math.min(currentY + fallbackStep, target),
          );
          if (fallbackTarget > currentY + POSITION_EPSILON) {
            return {
              targetY: fallbackTarget,
              mode: "fallback",
              postIndex: null,
            };
          }
        }
        return { targetY: target, mode: "snap", postIndex: i };
      }
    }

    if (currentY < maxScrollY - POSITION_EPSILON) {
      return {
        targetY: clampY(currentY + fallbackStep),
        mode: "fallback",
        postIndex: null,
      };
    }

    return { targetY: maxScrollY, mode: "boundary", postIndex: null };
  }

  for (let i = posts.length - 1; i >= 0; i -= 1) {
    const post = posts[i];
    if (post === undefined || !isTall(post)) {
      continue;
    }

    const postTopTarget = topTarget(post);
    const postBottomTarget = bottomTarget(post);
    const withinTallPost =
      currentY <= postBottomTarget + POSITION_EPSILON &&
      currentY > postTopTarget + TOP_VISIBILITY_TOLERANCE;

    if (withinTallPost) {
      const stepTarget = clampY(Math.max(currentY - tallStep, postTopTarget));
      if (stepTarget < currentY - POSITION_EPSILON) {
        return { targetY: stepTarget, mode: "tall-step", postIndex: i };
      }
    }
  }

  for (let i = posts.length - 1; i >= 0; i -= 1) {
    const post = posts[i];
    if (post === undefined) {
      continue;
    }
    if (
      isTall(post) &&
      topTarget(post) >= currentY - TOP_VISIBILITY_TOLERANCE
    ) {
      continue;
    }
    const target = entryUp(post);
    if (target < currentY - POSITION_EPSILON) {
      if (post.bottom < viewportTop - maxUnseenGap) {
        const fallbackTarget = clampY(
          Math.max(currentY - fallbackStep, target),
        );
        if (fallbackTarget < currentY - POSITION_EPSILON) {
          return {
            targetY: fallbackTarget,
            mode: "fallback",
            postIndex: null,
          };
        }
      }
      return { targetY: target, mode: "snap", postIndex: i };
    }
  }

  if (currentY > POSITION_EPSILON) {
    return {
      targetY: clampY(currentY - fallbackStep),
      mode: "fallback",
      postIndex: null,
    };
  }

  return { targetY: 0, mode: "boundary", postIndex: null };
}

/**
 * Creates a scroller that queries posts on demand and tracks pending smooth-scroll
 * targets so rapid consecutive Space presses do not stall on mid-animation scrollY.
 */
export function createSpaceScroller(
  options: SpaceScrollerOptions = {},
): SpaceScroller {
  const win = options.win ?? window;
  const doc = options.doc ?? document;
  const alignMode = options.alignMode ?? "center";
  const scrollBehavior = options.scrollBehavior ?? "smooth";
  const rapidPressWindowMs =
    options.rapidPressWindowMs ?? RAPID_PRESS_WINDOW_MS;
  const now = options.now ?? ((): number => Date.now());

  let pendingTargetY: number | null = null;
  let pendingContainer: Element | null = null;
  let pendingExpiresAt = 0;

  return {
    scroll(direction: ScrollDirection): ScrollPlan {
      const timestamp = now();
      const hostname = options.hostname ?? getDocumentHostname(doc, win);
      const scrollContainer = detectScrollContainer(doc, win, hostname);

      const currentScrollY =
        scrollContainer !== null ? scrollContainer.scrollTop : win.scrollY;
      const viewportHeight =
        scrollContainer !== null
          ? scrollContainer.clientHeight > 0
            ? scrollContainer.clientHeight
            : scrollContainer.getBoundingClientRect().height
          : win.innerHeight;

      let referenceY = currentScrollY;
      if (
        pendingTargetY !== null &&
        timestamp <= pendingExpiresAt &&
        pendingContainer === scrollContainer &&
        (pendingContainer === null || pendingContainer.isConnected)
      ) {
        referenceY = pendingTargetY;
      } else {
        pendingTargetY = null;
        pendingContainer = null;
      }

      const posts = detectPosts(doc, win, { hostname, scrollContainer });
      const stickyHeaderHeight = detectStickyHeaderHeight(
        doc,
        win,
        scrollContainer,
      );
      const maxScrollY = getMaxScrollY(doc, win, scrollContainer);

      const plan = computeNextScrollTarget(
        posts,
        {
          scrollY: referenceY,
          viewportHeight,
          maxScrollY,
          stickyHeaderHeight,
        },
        direction,
        alignMode,
      );

      if (
        plan.mode !== "boundary" ||
        Math.abs(plan.targetY - referenceY) >= 1
      ) {
        if (scrollContainer !== null) {
          if (typeof scrollContainer.scrollTo === "function") {
            scrollContainer.scrollTo({
              top: plan.targetY,
              left: scrollContainer.scrollLeft,
              behavior: scrollBehavior,
            });
          } else {
            scrollContainer.scrollTop = plan.targetY;
          }
        } else {
          win.scrollTo({
            top: plan.targetY,
            left: win.scrollX,
            behavior: scrollBehavior,
          });
        }
      }

      if (plan.mode !== "boundary") {
        if (scrollBehavior === "smooth") {
          pendingTargetY = plan.targetY;
          pendingContainer = scrollContainer;
          pendingExpiresAt = timestamp + rapidPressWindowMs;
        } else {
          pendingTargetY = null;
          pendingContainer = null;
        }
      }

      return plan;
    },
    resetPendingTarget(): void {
      pendingTargetY = null;
      pendingContainer = null;
      pendingExpiresAt = 0;
    },
  };
}
