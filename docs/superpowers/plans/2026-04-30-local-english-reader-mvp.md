# Local English Reader MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a LAN-hosted English reading assistant where the computer manages EPUB imports and the iPad reads prepared books with OpenAI TTS audio.

**Architecture:** Use a Next.js App Router project. Server code owns EPUB parsing, SQLite persistence, local file storage, OpenAI TTS generation, and Claude-compatible AI fallback. React pages provide a compact admin page and a touch-friendly reading page.

**Tech Stack:** Next.js, React, TypeScript, Tailwind CSS, SQLite via `better-sqlite3`, `jszip`, `fast-xml-parser`, `html-to-text`, OpenAI SDK, Anthropic SDK, Vitest.

---

### Task 1: Project Scaffold

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `next.config.ts`
- Create: `postcss.config.mjs`
- Create: `vitest.config.ts`
- Create: `src/app/layout.tsx`
- Create: `src/app/globals.css`
- Create: `.env.example`

- [ ] Initialize a Next.js TypeScript app with Tailwind-compatible CSS and Vitest.
- [ ] Install runtime dependencies for EPUB parsing, SQLite, OpenAI, and Anthropic.
- [ ] Add `npm run test`, `npm run build`, `npm run lint`, and `npm run dev` scripts.
- [ ] Verify the scaffold with `npm run test` and `npm run build`.

### Task 2: Core EPUB And Segment Logic

**Files:**
- Create: `src/lib/reading/sentences.ts`
- Create: `src/lib/reading/segments.ts`
- Create: `src/lib/epub/parseEpub.ts`
- Test: `src/lib/reading/segments.test.ts`
- Test: `src/lib/epub/parseEpub.test.ts`

- [ ] Write failing tests for sentence splitting and 3-5 sentence segment creation.
- [ ] Implement sentence splitting and segment creation.
- [ ] Write failing tests using a generated tiny EPUB zip.
- [ ] Implement EPUB metadata, spine chapter, and cover extraction.
- [ ] Verify with `npm run test -- src/lib/reading/segments.test.ts src/lib/epub/parseEpub.test.ts`.

### Task 3: Local Database And Storage

**Files:**
- Create: `src/lib/server/paths.ts`
- Create: `src/lib/server/db.ts`
- Create: `src/lib/server/books.ts`
- Test: `src/lib/server/books.test.ts`

- [ ] Write failing tests for importing an EPUB into a temporary data directory.
- [ ] Implement SQLite schema migration and data-directory helpers.
- [ ] Implement book import, segment insertion, prep fallback, and progress helpers.
- [ ] Verify with `npm run test -- src/lib/server/books.test.ts`.

### Task 4: API Routes

**Files:**
- Create: `src/app/api/books/route.ts`
- Create: `src/app/api/books/[bookId]/route.ts`
- Create: `src/app/api/upload/route.ts`
- Create: `src/app/api/progress/route.ts`
- Create: `src/app/api/tts/route.ts`
- Create: `src/app/api/audio/[fileName]/route.ts`
- Create: `src/app/api/discuss/route.ts`
- Create: `src/lib/server/tts.ts`
- Create: `src/lib/server/ai.ts`

- [ ] Expose book list, book detail, upload, progress, TTS, audio serving, and discussion endpoints.
- [ ] Cache OpenAI MP3 output by segment content hash.
- [ ] Return setup-friendly errors when `OPENAI_API_KEY` is missing.
- [ ] Use local discussion fallback when `ANTHROPIC_API_KEY` is missing.

### Task 5: Admin And Reader UI

**Files:**
- Create: `src/app/page.tsx`
- Create: `src/app/admin/page.tsx`
- Create: `src/app/reader/[bookId]/page.tsx`
- Create: `src/components/BookShelf.tsx`
- Create: `src/components/Reader.tsx`
- Create: `src/components/UserSwitcher.tsx`
- Create: `src/components/StatusPill.tsx`
- Create: `src/lib/client/api.ts`

- [ ] Build a bookshelf usable from desktop and iPad.
- [ ] Build a computer-oriented admin upload page.
- [ ] Build a touch-friendly reader with sentence highlighting, audio playback, progress save, vocabulary cards, and discussion prompts.
- [ ] Keep iPad upload out of the reader flow.

### Task 6: Verification

**Files:**
- Modify: `README.md`

- [ ] Document local setup, environment keys, LAN access, and MVP limitations.
- [ ] Run `npm run test`.
- [ ] Run `npm run lint`.
- [ ] Run `npm run build`.
- [ ] Start `npm run dev -- --hostname 0.0.0.0` and inspect the app in a browser.
