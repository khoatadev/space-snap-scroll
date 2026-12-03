import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const distDir = path.resolve(rootDir, "dist");
const publicDir = path.resolve(rootDir, "public");
const isWatch = process.argv.includes("--watch");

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
}

try {
  await runBuild();
} catch (error) {
  console.error("Build failed:", error);
  process.exitCode = 1;
}
