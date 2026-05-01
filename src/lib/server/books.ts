import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import path from "node:path";
import sanitize from "sanitize-filename";
import { parseEpub } from "@/lib/epub/parseEpub";
import { createReadingSegments } from "@/lib/reading/segments";
import { getDb } from "./db";
import { ensureDataPaths } from "./paths";
import { createFallbackPrep, type SegmentPrep } from "./prep";

export type BookSummary = {
  id: string;
  title: string;
  author: string;
  coverUrl: string | null;
  prepStatus: string;
  chapterCount: number;
  segmentCount: number;
  progressLabel: string;
};

export type ChapterDetail = {
  index: number;
  title: string;
  href: string;
  text: string;
};

export type SegmentDetail = {
  id: number;
  chapterIndex: number;
  segmentIndex: number;
  text: string;
  sentences: string[];
  prep: SegmentPrep;
};

export type BookDetail = BookSummary & {
  chapters: ChapterDetail[];
  segments: SegmentDetail[];
  progress: ProgressState | null;
};

export type ProgressState = {
  bookId: string;
  userId: string;
  chapterIndex: number;
  segmentIndex: number;
  sentenceIndex: number;
};

type ImportBookInput = {
  dataDir?: string;
  fileName: string;
  buffer: Buffer;
};

type ScopedBookInput = {
  dataDir?: string;
  bookId: string;
  userId: string;
};

type SaveProgressInput = ProgressState & {
  dataDir?: string;
};

type BookRow = {
  id: string;
  title: string;
  author: string;
  cover_path: string | null;
  prep_status: string;
  chapter_count: number;
  segment_count: number;
  chapter_index: number | null;
  segment_index: number | null;
};

type ChapterRow = {
  chapter_index: number;
  title: string;
  href: string;
  text: string;
};

type SegmentRow = {
  id: number;
  chapter_index: number;
  segment_index: number;
  text: string;
  sentences_json: string;
  vocabulary_json: string;
  phrases_json: string;
  grammar_json: string;
  questions_json: string;
};

type ProgressRow = {
  user_id: string;
  book_id: string;
  chapter_index: number;
  segment_index: number;
  sentence_index: number;
};

type CoverRow = {
  cover_path: string | null;
};

function nowIso() {
  return new Date().toISOString();
}

function coverUrl(bookId: string, coverPath: string | null) {
  if (!coverPath) {
    return null;
  }

  return `/api/books/${bookId}/cover`;
}

function progressLabel(row: Pick<BookRow, "chapter_index" | "segment_index">) {
  if (row.chapter_index === null || row.segment_index === null) {
    return "未开始";
  }

  return `第 ${row.chapter_index + 1} 章 / 第 ${row.segment_index + 1} 段`;
}

function toBookSummary(row: BookRow): BookSummary {
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    coverUrl: coverUrl(row.id, row.cover_path),
    prepStatus: row.prep_status,
    chapterCount: row.chapter_count,
    segmentCount: row.segment_count,
    progressLabel: progressLabel(row),
  };
}

function safeFileName(fileName: string) {
  return sanitize(fileName) || "book.epub";
}

export async function importBookFromBuffer(input: ImportBookInput): Promise<BookSummary> {
  const paths = ensureDataPaths(input.dataDir);
  const db = getDb(input.dataDir);
  const id = randomUUID();
  const originalFileName = safeFileName(input.fileName);
  const uploadPath = path.join(paths.uploadsDir, `${id}-${originalFileName}`);
  const createdAt = nowIso();
  const parsed = await parseEpub(input.buffer);

  writeFileSync(uploadPath, input.buffer);

  const coverPath = parsed.cover
    ? path.join(paths.coversDir, `${id}-${safeFileName(parsed.cover.fileName)}`)
    : null;

  if (parsed.cover && coverPath) {
    writeFileSync(coverPath, parsed.cover.data);
  }

  const insert = db.transaction(() => {
    db.prepare(
      `INSERT INTO books
        (id, title, author, original_file_name, file_path, cover_path, prep_status, created_at)
       VALUES
        (@id, @title, @author, @originalFileName, @uploadPath, @coverPath, @prepStatus, @createdAt)`,
    ).run({
      id,
      title: parsed.title,
      author: parsed.author,
      originalFileName,
      uploadPath,
      coverPath,
      prepStatus: "ready",
      createdAt,
    });

    const insertChapter = db.prepare(
      `INSERT INTO chapters (book_id, chapter_index, title, href, text)
       VALUES (@bookId, @chapterIndex, @title, @href, @text)`,
    );
    const insertSegment = db.prepare(
      `INSERT INTO segments (book_id, chapter_index, segment_index, text, sentences_json)
       VALUES (@bookId, @chapterIndex, @segmentIndex, @text, @sentencesJson)`,
    );
    const insertPrep = db.prepare(
      `INSERT INTO segment_prep
        (segment_id, vocabulary_json, phrases_json, grammar_json, questions_json)
       VALUES
        (@segmentId, @vocabularyJson, @phrasesJson, @grammarJson, @questionsJson)`,
    );

    for (const chapter of parsed.chapters) {
      insertChapter.run({
        bookId: id,
        chapterIndex: chapter.index,
        title: chapter.title,
        href: chapter.href,
        text: chapter.text,
      });

      const segments = createReadingSegments(chapter.text);

      for (const segment of segments) {
        const result = insertSegment.run({
          bookId: id,
          chapterIndex: chapter.index,
          segmentIndex: segment.index,
          text: segment.text,
          sentencesJson: JSON.stringify(segment.sentences),
        });
        const prep = createFallbackPrep(segment.text);
        insertPrep.run({
          segmentId: Number(result.lastInsertRowid),
          vocabularyJson: JSON.stringify(prep.vocabulary),
          phrasesJson: JSON.stringify(prep.phrases),
          grammarJson: JSON.stringify(prep.grammar),
          questionsJson: JSON.stringify(prep.questions),
        });
      }
    }
  });

  insert();
  return listBooks({ dataDir: input.dataDir, userId: "sister" }).find(
    (book) => book.id === id,
  )!;
}

export function listBooks({
  dataDir,
  userId,
}: {
  dataDir?: string;
  userId: string;
}): BookSummary[] {
  const db = getDb(dataDir);
  const rows = db
    .prepare(
      `SELECT
        b.id,
        b.title,
        b.author,
        b.cover_path,
        b.prep_status,
        COUNT(DISTINCT c.id) AS chapter_count,
        COUNT(DISTINCT s.id) AS segment_count,
        p.chapter_index,
        p.segment_index
       FROM books b
       LEFT JOIN chapters c ON c.book_id = b.id
       LEFT JOIN segments s ON s.book_id = b.id
       LEFT JOIN progress p ON p.book_id = b.id AND p.user_id = @userId
       GROUP BY b.id, p.chapter_index, p.segment_index
       ORDER BY b.created_at DESC`,
    )
    .all({ userId }) as BookRow[];

  return rows.map(toBookSummary);
}

export function getBookDetail(input: ScopedBookInput): BookDetail | null {
  const db = getDb(input.dataDir);
  const summary = listBooks({
    dataDir: input.dataDir,
    userId: input.userId,
  }).find((book) => book.id === input.bookId);

  if (!summary) {
    return null;
  }

  const chapters = (
    db
      .prepare(
        `SELECT chapter_index, title, href, text
         FROM chapters
         WHERE book_id = @bookId
         ORDER BY chapter_index`,
      )
      .all({ bookId: input.bookId }) as ChapterRow[]
  ).map((row) => ({
    index: row.chapter_index,
    title: row.title,
    href: row.href,
    text: row.text,
  }));

  const segments = (
    db
      .prepare(
        `SELECT
          s.id,
          s.chapter_index,
          s.segment_index,
          s.text,
          s.sentences_json,
          sp.vocabulary_json,
          sp.phrases_json,
          sp.grammar_json,
          sp.questions_json
         FROM segments s
         JOIN segment_prep sp ON sp.segment_id = s.id
         WHERE s.book_id = @bookId
         ORDER BY s.chapter_index, s.segment_index`,
      )
      .all({ bookId: input.bookId }) as SegmentRow[]
  ).map((row) => ({
    id: row.id,
    chapterIndex: row.chapter_index,
    segmentIndex: row.segment_index,
    text: row.text,
    sentences: JSON.parse(row.sentences_json) as string[],
    prep: {
      vocabulary: JSON.parse(row.vocabulary_json),
      phrases: JSON.parse(row.phrases_json),
      grammar: JSON.parse(row.grammar_json),
      questions: JSON.parse(row.questions_json),
    },
  }));

  return {
    ...summary,
    chapters,
    segments,
    progress: getProgress(input),
  };
}

export function saveProgress(input: SaveProgressInput) {
  const db = getDb(input.dataDir);
  db.prepare(
    `INSERT INTO progress
      (user_id, book_id, chapter_index, segment_index, sentence_index, updated_at)
     VALUES
      (@userId, @bookId, @chapterIndex, @segmentIndex, @sentenceIndex, @updatedAt)
     ON CONFLICT(user_id, book_id) DO UPDATE SET
      chapter_index = excluded.chapter_index,
      segment_index = excluded.segment_index,
      sentence_index = excluded.sentence_index,
      updated_at = excluded.updated_at`,
  ).run({
    userId: input.userId,
    bookId: input.bookId,
    chapterIndex: input.chapterIndex,
    segmentIndex: input.segmentIndex,
    sentenceIndex: input.sentenceIndex,
    updatedAt: nowIso(),
  });
}

export function getProgress(input: ScopedBookInput): ProgressState | null {
  const db = getDb(input.dataDir);
  const row = db
    .prepare(
      `SELECT user_id, book_id, chapter_index, segment_index, sentence_index
       FROM progress
       WHERE user_id = @userId AND book_id = @bookId`,
    )
    .get({ userId: input.userId, bookId: input.bookId }) as ProgressRow | undefined;

  if (!row) {
    return null;
  }

  return {
    userId: row.user_id,
    bookId: row.book_id,
    chapterIndex: row.chapter_index,
    segmentIndex: row.segment_index,
    sentenceIndex: row.sentence_index,
  };
}

export function getBookCoverPath({
  dataDir,
  bookId,
}: {
  dataDir?: string;
  bookId: string;
}): string | null {
  const db = getDb(dataDir);
  const row = db
    .prepare("SELECT cover_path FROM books WHERE id = @bookId")
    .get({ bookId }) as CoverRow | undefined;

  return row?.cover_path ?? null;
}
