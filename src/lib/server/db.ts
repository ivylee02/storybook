import Database from "better-sqlite3";
import { ensureDataPaths } from "./paths";

const connections = new Map<string, Database.Database>();

export function getDb(dataDir?: string): Database.Database {
  const paths = ensureDataPaths(dataDir);
  const existing = connections.get(paths.dbPath);

  if (existing) {
    return existing;
  }

  const db = new Database(paths.dbPath);
  db.pragma("foreign_keys = ON");
  migrate(db);
  connections.set(paths.dbPath, db);
  return db;
}

function migrate(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS books (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      author TEXT NOT NULL,
      original_file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      cover_path TEXT,
      prep_status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chapters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      chapter_index INTEGER NOT NULL,
      title TEXT NOT NULL,
      href TEXT NOT NULL,
      text TEXT NOT NULL,
      UNIQUE(book_id, chapter_index)
    );

    CREATE TABLE IF NOT EXISTS segments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      chapter_index INTEGER NOT NULL,
      segment_index INTEGER NOT NULL,
      text TEXT NOT NULL,
      sentences_json TEXT NOT NULL,
      UNIQUE(book_id, chapter_index, segment_index)
    );

    CREATE TABLE IF NOT EXISTS segment_prep (
      segment_id INTEGER PRIMARY KEY REFERENCES segments(id) ON DELETE CASCADE,
      vocabulary_json TEXT NOT NULL,
      phrases_json TEXT NOT NULL,
      grammar_json TEXT NOT NULL,
      questions_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chapter_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      chapter_index INTEGER NOT NULL,
      image_index INTEGER NOT NULL,
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      media_type TEXT NOT NULL,
      alt TEXT,
      UNIQUE(book_id, chapter_index, image_index),
      UNIQUE(book_id, file_name)
    );

    CREATE TABLE IF NOT EXISTS progress (
      user_id TEXT NOT NULL,
      book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      chapter_index INTEGER NOT NULL,
      segment_index INTEGER NOT NULL,
      sentence_index INTEGER NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY(user_id, book_id)
    );

    CREATE TABLE IF NOT EXISTS audio_cache (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      segment_id INTEGER NOT NULL REFERENCES segments(id) ON DELETE CASCADE,
      model TEXT NOT NULL,
      voice TEXT NOT NULL,
      content_hash TEXT NOT NULL,
      file_name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(segment_id, model, voice, content_hash)
    );
  `);
}
