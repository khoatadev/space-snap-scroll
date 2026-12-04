import {
  copyFileSync,
  cpSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { toChromiumManifest } from "./manifest-targets.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const distDir = path.resolve(rootDir, "dist");
const chromiumDistDir = path.resolve(rootDir, "dist-chromium");
const publicDir = path.resolve(rootDir, "public");
const sourceManifestPath = path.resolve(publicDir, "manifest.json");
const isWatch = process.argv.includes("--watch");

function buildChromiumTarget() {
  let rawManifest;
  try {
    rawManifest = readFileSync(sourceManifestPath, "utf8");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Failed to read source manifest (${sourceManifestPath}): ${message}`,
    );
  }

  let parsedManifest;
  try {
    parsedManifest = JSON.parse(rawManifest);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Failed to parse source manifest (${sourceManifestPath}): ${message}`,
    );
  }

  const chromiumManifest = toChromiumManifest(parsedManifest);

  rmSync(chromiumDistDir, { recursive: true, force: true });
  cpSync(distDir, chromiumDistDir, { recursive: true });
  writeFileSync(
    path.resolve(chromiumDistDir, "manifest.json"),
    `${JSON.stringify(chromiumManifest, null, 2)}\n`,
    "utf8",
  );
}

async function runBuild() {
  rmSync(distDir, { recursive: true, force: true });
  mkdirSync(distDir, { recursive: true });

  await build({
    configFile: false,
    root: rootDir,
    publicDir,
    build: {
      outDir: distDir,
      emptyOutDir: false,
      copyPublicDir: true,
      sourcemap: false,
      minify: isWatch ? false : "esbuild",
      watch: isWatch ? {} : null,
      lib: {
        entry: path.resolve(rootDir, "src/content/index.ts"),
        name: "SpaceSnapScrollContent",
        formats: ["iife"],
        fileName: () => "content.js",
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  const popupDist = path.resolve(distDir, "popup");
  mkdirSync(popupDist, { recursive: true });
  for (const file of ["popup.html", "popup.css"]) {
    copyFileSync(
      path.resolve(rootDir, "src/popup", file),
      path.resolve(popupDist, file),
    );
  }

  await build({
    configFile: false,
    root: rootDir,
    publicDir: false,
    build: {
      outDir: popupDist,
      emptyOutDir: false,
      sourcemap: false,
      minify: isWatch ? false : "esbuild",
      watch: isWatch ? {} : null,
      lib: {
        entry: path.resolve(rootDir, "src/popup/popup.ts"),
        name: "SpaceSnapScrollPopup",
        formats: ["iife"],
        fileName: () => "popup.js",
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });

  if (!isWatch) {
    buildChromiumTarget();
  }
}

try {
  await runBuild();
} catch (error) {
  console.error("Build failed:", error);
  process.exitCode = 1;
}
