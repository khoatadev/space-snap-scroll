# AGENTS.md — Space Snap Scroll

## Project Context
- **Summary**: Firefox / Zen Browser (Manifest V3) extension that turns `Space` / `Shift + Space` into smart post-snap scrolling so each article/post fits neatly in the viewport (with tall-post stepping, site feed adapters, half-screen fallback, and a lightweight popup).
- **Source of Truth**:
  - Product & technical specification: `SPEC.md`
  - Sequential implementation plan: `TASKS.md`

## Tech Stack & Commands
- **Stack**: TypeScript (strict), WebExtensions Manifest V3 (Gecko >= 140), Vite, Vitest (`jsdom`), ESLint (`typescript-eslint`), vanilla HTML/CSS popup (no UI framework, no background service worker).
- **Install**: `npm install`
- **Dev**: `npm run dev`
- **Build**: `npm run build`
- **Typecheck**: `npm run typecheck`
- **Lint / Format**: `npm run lint`
- **Extension lint**: `npm run lint:ext`
- **Package**: `npm run package` (optional `-- --expect-version X.Y.Z`)
- **Test**: `npm test`

## Structure & Coding Conventions
- **Key directories**:
  - `src/content/`: Content script entry, input safety guards, post/header/container detector, site adapters, and scroll alignment math.
  - `src/popup/`: Lightweight MV3 popup HTML/CSS/TS for global & per-site toggles and scroll/align settings.
  - `src/shared/`: Settings types, defaults, domain normalization, and cross-browser `storage.local` wrapper.
  - `public/`: MV3 `manifest.json` and PNG icons copied into `dist/`.
  - `scripts/`: Vite build orchestrator (`build.mjs`) emitting standalone IIFE `dist/content.js` + `dist/popup/`, and AMO packaging pipeline (`package.mjs`).
  - `tests/`: Vitest + `jsdom` unit/DOM tests mirroring `src/` modules.
- **Conventions**:
  - Use strict TypeScript with explicit return types on exported functions and `async`/`await` (no `.then()` chains).
  - Keep DOM queries pure/testable by accepting `document`/`window` or element inputs where practical so Vitest + `jsdom` can exercise logic deterministically.
  - Use `globalThis.browser ?? globalThis.chrome` wrapper for WebExtension APIs; never rely on inline scripts/handlers in HTML.

## Guardrails (Do / Don't)
- **Verify Before Done**: Always run relevant verification commands (build, typecheck, lint, tests) and confirm they pass before marking a task complete; never claim done without running and observing verification output.
- **Task Tracking & Spec Sync**: Update task status in `TASKS.md` (`[ ]` -> `[~]` -> `[x]`) after completing each task, and record a short note in the Deviations Log if anything meaningfully changed from `SPEC.md`.
- **Strict Scope & Dependencies**: Stay strictly within the current task's scope; do not implement out-of-scope features or add new packages/dependencies unless specified in `SPEC.md` or explicitly approved by the user.
- **Stop & Ask on Ambiguity**: If requirements are ambiguous, blocked, or conflict with `SPEC.md`, stop and ask the user instead of guessing.
- **Language Policy**: Write code, comments, identifiers, and commit messages in English; communicate and explain everything to the user in Vietnamese.
- **Commit Per Task, Never Auto-Push**: After verifying a task and updating `TASKS.md`, create a clean local Conventional Commit referencing the task ID (e.g., `feat(T01): ...`). **Never run `git push`** unless explicitly allowed by the user.
- **One Task Per Session & Scope Discipline**: Complete strictly **one task per session** (unless the user explicitly asks to continue to another task in the same session). If a task turns out significantly larger than planned or blocked by an unexpected dependency, stop and propose splitting it vertically in `TASKS.md` rather than forcing an oversized commit.
- **Project-Specific Rules**:
  - **Firefox / Zen MV3 First**: Keep `manifest_version: 3` with `browser_specific_settings.gecko` (`strict_min_version: "140.0"`, `data_collection_permissions`) and no background service worker; `dist/content.js` MUST be a self-contained IIFE bundle with zero external imports.
  - **Real Icons Only**: Never reference non-existent icon paths in `manifest.json`; omit icon fields until actual `16`/`48`/`128` PNG files exist.
  - **Zero Page Pollution & Low Latency**: Never inject floating overlays into web pages or run continuous heavy `MutationObserver` loops; compute post geometry on-demand on keydown (`< 16ms`).
  - **Input Safety First**: Never intercept `Space` inside editable elements (including Shadow DOM), IME composition, interactive controls, or fullscreen media.

## Session Execution Protocol
Follow this exact loop when implementing tasks in any session:
1. **Load Context**: Read `SPEC.md` and `TASKS.md` to confirm current progress and dependencies.
2. **Select Next Task**: Pick **one** next `[ ]` task whose `Depends on` tasks are all `[x]` (unless the user specifies another task ID).
3. **Start Task**: Mark the task `[~]` in `TASKS.md` before coding.
4. **Implement**: Build only what is required for that task, adhering to `SPEC.md` and the Guardrails above. If the task turns out significantly larger than planned or uncovers an unexpected prerequisite, stop and ask the user to split it vertically in `TASKS.md` rather than forcing an oversized diff.
5. **Verify**: Run all `Automated Checks` (build, typecheck, lint, tests — including tests for this slice) and observe them passing, AND verify the `User Demo / E2E Check` flow works (execute runnable CLI/API checks directly when possible and confirm manual UI test steps are accurate).
6. **Update Tracking**: Mark the task `[x]` in `TASKS.md`. If any approved adjustment differed from `SPEC.md`, add a note under the Deviations Log in `TASKS.md`.
7. **Local Commit**: Stage the task changes (including `TASKS.md`) and create a local Conventional Commit referencing the task ID (e.g., `feat(T01): ...`). Do **not** run `git push` unless explicitly permitted by the user.
8. **Report, User Test Guide, Review Prompt & Stop**: Summarize changes, automated verification results, and commit hash to the user in Vietnamese; print clear step-by-step **Hướng dẫn kiểm thử nhanh** matching the task's `Kiểm thử luồng đầu-cuối (User Demo / E2E Check)`; **stop after this single task** (do not start the next task unless explicitly asked); and print TWO ready-to-copy fenced `text` code blocks:
   - **Prompt review trên Codex** (for the completed task `<Txx>`): `$review-task <Txx>` (and if all tasks are now `[x]`, also include `$review-task --pr` to review the whole branch), with a 1-line Vietnamese note: if Codex returns `REQUEST CHANGES`, copy Codex's `/review-fix ...` block back into `agy` to verify before fixing.
   - **Prompt cho session mới**: the next eligible `[ ]` task (e.g., `Đọc SPEC.md và TASKS.md, sau đó thực hiện duy nhất T02 theo đúng quy trình và luật trong AGENTS.md.`), or note that all tasks are complete if this was the last task.
