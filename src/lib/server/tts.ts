import { createHash } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import OpenAI from "openai";
import { getDb } from "./db";
import { ensureDataPaths } from "./paths";

export type SynthesizeSpeechInput = {
  input: string;
  model: string;
  voice: string;
};

export type SynthesizeSpeech = (input: SynthesizeSpeechInput) => Promise<Buffer>;

export type SegmentAudioResult = {
  fileName: string;
  url: string;
  cached: boolean;
};

type SegmentRow = {
  id: number;
  text: string;
};

type CacheRow = {
  file_name: string;
};

export class MissingOpenAIKeyError extends Error {
  constructor() {
    super("OPENAI_API_KEY is required to generate speech audio.");
    this.name = "MissingOpenAIKeyError";
  }
}

function contentHash(input: string) {
  return createHash("sha256").update(input).digest("hex");
}

export async function synthesizeWithOpenAI({
  input,
  model,
  voice,
}: SynthesizeSpeechInput): Promise<Buffer> {
  if (!process.env.OPENAI_API_KEY) {
    throw new MissingOpenAIKeyError();
  }

  const client = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });
  const response = await client.audio.speech.create({
    model,
    voice: voice as never,
    input,
    instructions:
      "Read like a warm, patient older sibling helping a child enjoy an English story. Keep a clear pace.",
    response_format: "mp3",
  });

  return Buffer.from(await response.arrayBuffer());
}

export async function getOrCreateSegmentAudio({
  dataDir,
  segmentId,
  model = "gpt-4o-mini-tts",
  voice = "coral",
  synthesize = synthesizeWithOpenAI,
}: {
  dataDir?: string;
  segmentId: number;
  model?: string;
  voice?: string;
  synthesize?: SynthesizeSpeech;
}): Promise<SegmentAudioResult> {
  const paths = ensureDataPaths(dataDir);
  const db = getDb(dataDir);
  const segment = db
    .prepare("SELECT id, text FROM segments WHERE id = @segmentId")
    .get({ segmentId }) as SegmentRow | undefined;

  if (!segment) {
    throw new Error(`Segment not found: ${segmentId}`);
  }

  const hash = contentHash(`${model}:${voice}:${segment.text}`);
  const cached = db
    .prepare(
      `SELECT file_name
       FROM audio_cache
       WHERE segment_id = @segmentId
        AND model = @model
        AND voice = @voice
        AND content_hash = @hash`,
    )
    .get({ segmentId, model, voice, hash }) as CacheRow | undefined;

  if (cached && existsSync(path.join(paths.audioDir, cached.file_name))) {
    return {
      fileName: cached.file_name,
      url: `/api/audio/${cached.file_name}`,
      cached: true,
    };
  }

  const audio = await synthesize({
    input: segment.text,
    model,
    voice,
  });
  const fileName = `${segment.id}-${hash.slice(0, 20)}.mp3`;
  writeFileSync(path.join(paths.audioDir, fileName), audio);
  db.prepare(
    `INSERT INTO audio_cache
      (segment_id, model, voice, content_hash, file_name, created_at)
     VALUES
      (@segmentId, @model, @voice, @hash, @fileName, @createdAt)
     ON CONFLICT(segment_id, model, voice, content_hash) DO UPDATE SET
      file_name = excluded.file_name,
      created_at = excluded.created_at`,
  ).run({
    segmentId,
    model,
    voice,
    hash,
    fileName,
    createdAt: new Date().toISOString(),
  });

  return {
    fileName,
    url: `/api/audio/${fileName}`,
    cached: false,
  };
}
