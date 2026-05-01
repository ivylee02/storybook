import { randomUUID } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import sanitize from "sanitize-filename";
import { parseEpub } from "@/lib/epub/parseEpub";
import { createReadingSegments } from "@/lib/reading/segments";
import { getDb } from "./db";
import { ensureDataPaths } from "./paths";
import { createFallbackPrep, normalizeSegmentPrep, type SegmentPrep } from "./prep";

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

export type ImportedBookSummary = BookSummary & {
  replacedCount: number;
};

export type ChapterDetail = {
  index: number;
  title: string;
  href: string;
  text: string;
  images: SegmentImage[];
};

export type SegmentDetail = {
  id: number;
  chapterIndex: number;
  segmentIndex: number;
  text: string;
  sentences: string[];
  prep: SegmentPrep;
  images: SegmentImage[];
};

export type SegmentImage = {
  id: number;
  chapterIndex: number;
  imageIndex: number;
  fileName: string;
  mediaType: string;
  alt: string | null;
  url: string;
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

type ChapterImageRow = {
  id: number;
  chapter_index: number;
  image_index: number;
  file_name: string;
  file_path: string;
  media_type: string;
  alt: string | null;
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

type BookFileRow = {
  file_path: string;
  cover_path: string | null;
};

type BookIdRow = {
  id: string;
};

type AudioCacheRow = {
  file_name: string;
};

type AssetRow = {
  file_path: string;
  media_type: string;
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

function assetUrl(bookId: string, fileName: string) {
  return `/api/books/${bookId}/assets/${encodeURIComponent(fileName)}`;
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
    prepStatus: row.segment_count === 0 ? "no_text" : row.prep_status,
    chapterCount: row.chapter_count,
    segmentCount: row.segment_count,
    progressLabel: progressLabel(row),
  };
}

function safeFileName(fileName: string) {
  return sanitize(fileName) || "book.epub";
}

function safeAssetFileName({
  chapterIndex,
  imageIndex,
  fileName,
}: {
  chapterIndex: number;
  imageIndex: number;
  fileName: string;
}) {
  return safeFileName(
    `${String(chapterIndex + 1).padStart(2, "0")}-${String(imageIndex + 1).padStart(
      2,
      "0",
    )}-${fileName}`,
  );
}

export async function importBookFromBuffer(
  input: ImportBookInput,
): Promise<ImportedBookSummary> {
  const paths = ensureDataPaths(input.dataDir);
  const db = getDb(input.dataDir);
  const id = randomUUID();
  const originalFileName = safeFileName(input.fileName);
  const uploadPath = path.join(paths.uploadsDir, `${id}-${originalFileName}`);
  const createdAt = nowIso();
  const parsed = await parseEpub(input.buffer);
  const duplicateRows = db
    .prepare(
      `SELECT id
       FROM books
       WHERE lower(trim(title)) = lower(trim(@title))
         AND lower(trim(author)) = lower(trim(@author))`,
    )
    .all({ title: parsed.title, author: parsed.author }) as BookIdRow[];
  let replacedCount = 0;

  for (const duplicate of duplicateRows) {
    if (deleteBook({ dataDir: input.dataDir, bookId: duplicate.id })) {
      replacedCount += 1;
    }
  }

  writeFileSync(uploadPath, input.buffer);

  const coverPath = parsed.cover
    ? path.join(paths.coversDir, `${id}-${safeFileName(parsed.cover.fileName)}`)
    : null;
  const assetsBookDir = path.join(paths.assetsDir, id);

  if (parsed.cover && coverPath) {
    writeFileSync(coverPath, parsed.cover.data);
  }

  mkdirSync(assetsBookDir, { recursive: true });

  let insertedSegmentCount = 0;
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
    const insertImage = db.prepare(
      `INSERT INTO chapter_images
        (book_id, chapter_index, image_index, file_name, file_path, media_type, alt)
       VALUES
        (@bookId, @chapterIndex, @imageIndex, @fileName, @filePath, @mediaType, @alt)`,
    );

    for (const chapter of parsed.chapters) {
      insertChapter.run({
        bookId: id,
        chapterIndex: chapter.index,
        title: chapter.title,
        href: chapter.href,
        text: chapter.text,
      });

      for (const image of chapter.images) {
        const fileName = safeAssetFileName({
          chapterIndex: chapter.index,
          imageIndex: image.index,
          fileName: image.fileName,
        });
        const filePath = path.join(assetsBookDir, fileName);

        writeFileSync(filePath, image.data);
        insertImage.run({
          bookId: id,
          chapterIndex: chapter.index,
          imageIndex: image.index,
          fileName,
          filePath,
          mediaType: image.mediaType,
          alt: image.alt,
        });
      }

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
        insertedSegmentCount += 1;
        insertPrep.run({
          segmentId: Number(result.lastInsertRowid),
          vocabularyJson: JSON.stringify(prep.vocabulary),
          phrasesJson: JSON.stringify(prep.phrases),
          grammarJson: JSON.stringify(prep.grammar),
          questionsJson: JSON.stringify(prep.questions),
        });
      }
    }

    if (insertedSegmentCount === 0) {
      db.prepare("UPDATE books SET prep_status = 'no_text' WHERE id = @id").run({
        id,
      });
    }
  });

  insert();
  const book = listBooks({ dataDir: input.dataDir, userId: "sister" }).find(
    (book) => book.id === id,
  )!;

  return {
    ...book,
    replacedCount,
  };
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

  const rawChapters = (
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

  const imagesByChapter = (
    db
      .prepare(
        `SELECT id, chapter_index, image_index, file_name, file_path, media_type, alt
         FROM chapter_images
         WHERE book_id = @bookId
         ORDER BY chapter_index, image_index`,
      )
      .all({ bookId: input.bookId }) as ChapterImageRow[]
  ).reduce<Map<number, SegmentImage[]>>((imagesByChapter, row) => {
    const image: SegmentImage = {
      id: row.id,
      chapterIndex: row.chapter_index,
      imageIndex: row.image_index,
      fileName: row.file_name,
      mediaType: row.media_type,
      alt: row.alt,
      url: assetUrl(input.bookId, row.file_name),
    };
    const images = imagesByChapter.get(row.chapter_index) ?? [];
    images.push(image);
    imagesByChapter.set(row.chapter_index, images);
    return imagesByChapter;
  }, new Map());

  const chapters = rawChapters.map((chapter) => ({
    ...chapter,
    images: imagesByChapter.get(chapter.index) ?? [],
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
    prep: normalizeSegmentPrep(
      {
        vocabulary: JSON.parse(row.vocabulary_json),
        phrases: JSON.parse(row.phrases_json),
        grammar: JSON.parse(row.grammar_json),
        questions: JSON.parse(row.questions_json),
      },
      row.text,
    ),
    images: imagesByChapter.get(row.chapter_index) ?? [],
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

export function getBookAsset({
  dataDir,
  bookId,
  fileName,
}: {
  dataDir?: string;
  bookId: string;
  fileName: string;
}): AssetRow | null {
  const db = getDb(dataDir);
  const row = db
    .prepare(
      `SELECT file_path, media_type
       FROM chapter_images
       WHERE book_id = @bookId AND file_name = @fileName`,
    )
    .get({ bookId, fileName }) as AssetRow | undefined;

  return row ?? null;
}

export function deleteBook({
  dataDir,
  bookId,
}: {
  dataDir?: string;
  bookId: string;
}): boolean {
  const paths = ensureDataPaths(dataDir);
  const db = getDb(dataDir);
  const book = db
    .prepare("SELECT file_path, cover_path FROM books WHERE id = @bookId")
    .get({ bookId }) as BookFileRow | undefined;

  if (!book) {
    return false;
  }

  const images = db
    .prepare("SELECT file_path FROM chapter_images WHERE book_id = @bookId")
    .all({ bookId }) as Array<{ file_path: string }>;
  const audioFiles = db
    .prepare(
      `SELECT ac.file_name
       FROM audio_cache ac
       JOIN segments s ON s.id = ac.segment_id
       WHERE s.book_id = @bookId`,
    )
    .all({ bookId }) as AudioCacheRow[];

  const result = db.prepare("DELETE FROM books WHERE id = @bookId").run({ bookId });

  if (result.changes === 0) {
    return false;
  }

  const filesToRemove = [
    book.file_path,
    book.cover_path,
    ...images.map((image) => image.file_path),
    ...audioFiles.map((audio) => path.join(paths.audioDir, audio.file_name)),
  ].filter((filePath): filePath is string => Boolean(filePath));

  for (const filePath of filesToRemove) {
    rmSync(filePath, { force: true });
  }
  rmSync(path.join(paths.assetsDir, bookId), { force: true, recursive: true });

  return true;
}
