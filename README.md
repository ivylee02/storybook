# EnglishAI Reader

Local LAN-hosted English reading companion for children.

## Run Locally

```bash
npm install
cp .env.example .env.local
npm run dev -- --hostname 0.0.0.0
```

Open on the computer:

```text
http://localhost:3000
```

Open on the iPad from the same Wi-Fi:

```text
http://<computer-ip>:3000
```

## API Keys

Add keys to `.env.local`, then restart the dev server:

```bash
OPENAI_API_KEY=...
ANTHROPIC_API_KEY=...
ENGLISH_READER_DATA_DIR=./data
```

- `OPENAI_API_KEY` enables OpenAI TTS audio generation and MP3 caching.
- `ANTHROPIC_API_KEY` enables AI discussion replies. Without it, the app uses local fallback replies.

## MVP Flow

1. Use the computer management page at `/admin` to upload EPUB files.
2. The server extracts metadata, chapters, segments, and local fallback prep.
3. The iPad opens the bookshelf and reads from the same local server.
4. The reading page requests TTS audio for each segment and caches it under `data/audio`.
5. Discussion answers use a text box; on iPad, use the system keyboard dictation button for voice input.

## Current Limits

- EPUB only.
- No iPad-side file import.
- No PDF/OCR.
- No cloud sync.
- Sentence-level highlighting, not exact word-level karaoke timing.
- Browser microphone push-to-talk is intentionally deferred.

## Verification

```bash
npm run test
npm run lint
npm run build
```
