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
  scrollContainerSelectors?: readonly string[];
}

const FACEBOOK_COMMENT_LABEL_PATTERN =
  /^(?:comment|reply)\b|\b(?:comment|reply)\s+by\b|bình luận|phản hồi/i;
const FACEBOOK_COMMENT_ROOT_SELECTOR =
  '[data-testid="UFI2CommentsList/root_depth_0"]';
const MEDIA_CONTENT_SELECTOR = "img, video, iframe, canvas, svg, picture";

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

function filterFacebookPost(el: Element): boolean {
  if (el.getAttribute("aria-busy") === "true") {
    return false;
  }

  const ariaLabel = el.getAttribute("aria-label")?.trim();
  if (
    ariaLabel !== undefined &&
    ariaLabel.length > 0 &&
    FACEBOOK_COMMENT_LABEL_PATTERN.test(ariaLabel)
  ) {
    return false;
  }

  if (el.closest(FACEBOOK_COMMENT_ROOT_SELECTOR) !== null) {
    return false;
  }

  return hasMeaningfulPostContent(el);
}

export const SITE_ADAPTERS: readonly SiteAdapter[] = [
  {
    id: "facebook",
    domains: ["facebook.com"],
    postSelectors: [
      '[data-pagelet^="FeedUnit_"]',
      '[role="feed"] [role="article"]',
      '[role="main"] [role="article"]',
    ],
    excludeSelector:
      '[role="complementary"], [role="navigation"], [role="banner"], [data-visualcompletion="loading-state"]',
    filterElement: filterFacebookPost,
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
