export const CHROMIUM_MIN_VERSION = "120";

function isPlainObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function toChromiumManifest(manifest) {
  if (!isPlainObject(manifest)) {
    throw new TypeError("Expected manifest to be a plain object");
  }

  const result = {};
  for (const [key, value] of Object.entries(manifest)) {
    if (key === "browser_specific_settings") {
      continue;
    }
    result[key] = value;
  }
  result.minimum_chrome_version = CHROMIUM_MIN_VERSION;
  return result;
}

export function assertChromiumManifest(manifest, expectedVersion) {
  if (!isPlainObject(manifest)) {
    throw new Error(
      "Chromium manifest check failed: manifest must be a plain object",
    );
  }
  if (manifest.version !== expectedVersion) {
    throw new Error(
      `Chromium manifest check failed: expected version ${expectedVersion}, got ${String(manifest.version)}`,
    );
  }
  if (Object.hasOwn(manifest, "browser_specific_settings")) {
    throw new Error(
      "Chromium manifest check failed: browser_specific_settings must be omitted",
    );
  }
  if (
    typeof manifest.minimum_chrome_version !== "string" ||
    manifest.minimum_chrome_version.trim() === ""
  ) {
    throw new Error(
      "Chromium manifest check failed: missing minimum_chrome_version",
    );
  }
}
