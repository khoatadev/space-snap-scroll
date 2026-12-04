import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertChromiumManifest } from "./manifest-targets.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const distDir = path.resolve(rootDir, "dist");
const chromiumDistDir = path.resolve(rootDir, "dist-chromium");
const artifactsDir = path.resolve(rootDir, "web-ext-artifacts");

function parseArgs(argv) {
  let expectVersion = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--expect-version") {
      const value = argv[i + 1];
      if (!value || value.startsWith("-")) {
        throw new Error("Missing value for --expect-version");
      }
      expectVersion = value.trim();
      i += 1;
    } else if (arg.startsWith("--expect-version=")) {
      const value = arg.slice("--expect-version=".length).trim();
      if (!value) {
        throw new Error("Missing value for --expect-version");
      }
      expectVersion = value;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return { expectVersion };
}

function readVersion(filePath, label) {
  const raw = readFileSync(filePath, "utf8");
  const parsed = JSON.parse(raw);
  if (typeof parsed.version !== "string" || parsed.version.trim() === "") {
    throw new Error(`Missing or invalid version in ${label}`);
  }
  return parsed.version.trim();
}

function runCommand(command, args, stepName) {
  const result = spawnSync(command, args, {
    cwd: rootDir,
    stdio: "inherit",
  });

  if (result.error) {
    throw new Error(`${stepName} failed to start: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(`${stepName} failed with exit code ${result.status}`);
  }
}

function resolveWebExtBin() {
  const binName = process.platform === "win32" ? "web-ext.cmd" : "web-ext";
  const binPath = path.resolve(rootDir, "node_modules", ".bin", binName);
  if (!existsSync(binPath)) {
    throw new Error(
      `Local web-ext binary not found at ${binPath}. Run "npm install" first.`,
    );
  }
  return binPath;
}

function warnIfDirtyWorkingTree() {
  const status = spawnSync("git", ["status", "--porcelain"], {
    cwd: rootDir,
    encoding: "utf8",
  });

  if (status.error || status.status !== 0) {
    console.warn(
      "Warning: Could not inspect git working tree status; source zip reflects committed HEAD.",
    );
    return;
  }

  if (status.stdout.trim().length > 0) {
    console.warn(
      "Warning: Working tree has uncommitted changes. Source zip will reflect committed HEAD only.",
    );
  }
}

function runPackage() {
  const { expectVersion } = parseArgs(process.argv.slice(2));

  const pkgVersion = readVersion(
    path.resolve(rootDir, "package.json"),
    "package.json",
  );
  const manifestVersion = readVersion(
    path.resolve(rootDir, "public/manifest.json"),
    "public/manifest.json",
  );

  const versionMismatch =
    pkgVersion !== manifestVersion ||
    (expectVersion !== null &&
      (pkgVersion !== expectVersion || manifestVersion !== expectVersion));

  if (versionMismatch) {
    const details = [
      `package.json=${pkgVersion}`,
      `public/manifest.json=${manifestVersion}`,
    ];
    if (expectVersion !== null) {
      details.push(`expected=${expectVersion}`);
    }
    throw new Error(`Version mismatch: ${details.join(", ")}`);
  }

  const npmBin = process.platform === "win32" ? "npm.cmd" : "npm";
  runCommand(npmBin, ["run", "build"], "Build");

  const webExtBin = resolveWebExtBin();
  runCommand(
    webExtBin,
    ["lint", "--source-dir", distDir],
    "web-ext lint",
  );

  mkdirSync(artifactsDir, { recursive: true });

  const extensionZipName = `space-snap-scroll-${pkgVersion}.zip`;
  runCommand(
    webExtBin,
    [
      "build",
      "--source-dir",
      distDir,
      "--artifacts-dir",
      artifactsDir,
      "--filename",
      extensionZipName,
      "--overwrite-dest",
    ],
    "web-ext build",
  );

  const chromiumManifestPath = path.resolve(chromiumDistDir, "manifest.json");
  const chromiumManifest = JSON.parse(
    readFileSync(chromiumManifestPath, "utf8"),
  );
  assertChromiumManifest(chromiumManifest, pkgVersion);

  const chromiumZipName = `space-snap-scroll-${pkgVersion}-chromium.zip`;
  runCommand(
    webExtBin,
    [
      "build",
      "--source-dir",
      chromiumDistDir,
      "--artifacts-dir",
      artifactsDir,
      "--filename",
      chromiumZipName,
      "--overwrite-dest",
    ],
    "web-ext build (chromium)",
  );

  warnIfDirtyWorkingTree();

  const sourceZipName = `space-snap-scroll-${pkgVersion}-source.zip`;
  const sourceZipRelative = path.join("web-ext-artifacts", sourceZipName);
  runCommand(
    "git",
    ["archive", "--format=zip", "--output", sourceZipRelative, "HEAD"],
    "git archive",
  );

  console.log(`Created extension zip: web-ext-artifacts/${extensionZipName}`);
  console.log(`Created Chromium zip: web-ext-artifacts/${chromiumZipName}`);
  console.log(`Created source zip: web-ext-artifacts/${sourceZipName}`);
}

try {
  runPackage();
} catch (error) {
  console.error(
    "Package failed:",
    error instanceof Error ? error.message : String(error),
  );
  process.exitCode = 1;
}
