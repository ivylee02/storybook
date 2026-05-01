# Local English Reader Design

## Goal

Build a LAN-hosted children's English reading assistant. A parent uses the computer to upload EPUB books and manage preparation. A child reads from an iPad browser on the same LAN.

## MVP Scope

- Computer-side admin page uploads EPUB files.
- Server parses EPUB metadata, chapters, and reading units.
- Server stores books, chapters, reading units, progress, generated prep, and audio cache locally.
- iPad-side reader shows the bookshelf and reading experience only.
- TTS uses OpenAI Speech API from the server and caches generated audio.
- Reader uses sentence-level highlighting for the first version.
- Child discussion answers use a text input. On iPad, the system keyboard dictation button can provide spoken input without browser microphone access.
- AI prep and discussion use Claude when `ANTHROPIC_API_KEY` is configured, with a deterministic local fallback when not configured.

## Non-Goals For MVP

- Native iPad app.
- App Store distribution.
- iPad EPUB import.
- Browser microphone push-to-talk.
- PDF support.
- Cloud sync.
- Exact word-level karaoke timing.

## Architecture

The app is a Next.js local server with React pages and API routes. The server owns durable state through SQLite plus a local `data/` directory for uploaded EPUBs, cover images, and generated MP3 files. The iPad connects to the same server over the LAN and never needs access to local files.

## Data Model

- `books`: book metadata, upload path, cover path, prep status.
- `chapters`: ordered chapter text extracted from EPUB spine.
- `segments`: 3-5 sentence reading units.
- `segment_prep`: vocabulary, explanations, phrases, grammar notes, and discussion questions.
- `progress`: per reader profile current book, chapter, segment, and sentence position.
- `audio_cache`: generated OpenAI TTS audio files per segment, voice, model, and content hash.

## Reading Flow

1. Parent uploads an EPUB from the computer admin page.
2. Server extracts the book, chapters, segments, metadata, and cover.
3. Server generates local prep immediately; Claude enrichment can run when a key is available.
4. Child opens the LAN URL on iPad, picks a book, and starts from saved progress.
5. Reader requests OpenAI audio for the active segment. Cached MP3 is reused.
6. Audio playback drives sentence-level highlighting by elapsed-time proportion.
7. The child answers discussion prompts in a text box, optionally using iPad keyboard dictation.
8. Progress is saved after segment changes and discussion.

## Runtime Configuration

Use `.env.local`:

```bash
OPENAI_API_KEY=...
ANTHROPIC_API_KEY=...
```

If `OPENAI_API_KEY` is missing, the reader remains usable for text reading but audio generation displays a setup message. If `ANTHROPIC_API_KEY` is missing, prep and discussion use local fallback prompts.

