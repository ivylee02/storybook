import path from "node:path";
import { mkdirSync } from "node:fs";

export type DataPaths = {
  dataDir: string;
  dbPath: string;
  uploadsDir: string;
  coversDir: string;
  audioDir: string;
  assetsDir: string;
};

export function resolveDataPaths(dataDir?: string): DataPaths {
  const root = dataDir
    ? path.resolve(dataDir)
    : process.env.ENGLISH_READER_DATA_DIR
      ? path.resolve(process.env.ENGLISH_READER_DATA_DIR)
      : path.join(process.cwd(), "data");

  return {
    dataDir: root,
    dbPath: path.join(root, "reader.sqlite"),
    uploadsDir: path.join(root, "uploads"),
    coversDir: path.join(root, "covers"),
    audioDir: path.join(root, "audio"),
    assetsDir: path.join(root, "assets"),
  };
}

export function ensureDataPaths(dataDir?: string): DataPaths {
  const paths = resolveDataPaths(dataDir);
  mkdirSync(paths.dataDir, { recursive: true });
  mkdirSync(paths.uploadsDir, { recursive: true });
  mkdirSync(paths.coversDir, { recursive: true });
  mkdirSync(paths.audioDir, { recursive: true });
  mkdirSync(paths.assetsDir, { recursive: true });
  return paths;
}
