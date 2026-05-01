import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import JSZip from "jszip";
import { afterEach, describe, expect, it } from "vitest";
import {
  getBookDetail,
  getProgress,
  importBookFromBuffer,
  listBooks,
  saveProgress,
} from "./books";

const tempDirs: string[] = [];

async function makeTempDataDir() {
  const dir = await mkdtemp(path.join(tmpdir(), "english-reader-"));
  tempDirs.push(dir);
  return dir;
}

async function createStoryEpub(): Promise<Buffer> {
  const zip = new JSZip();
  zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
  zip.file(
    "META-INF/container.xml",
    `<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
      <rootfiles>
        <rootfile full-path="OPS/package.opf" media-type="application/oebps-package+xml"/>
      </rootfiles>
    </container>`,
  );
  zip.file(
    "OPS/package.opf",
    `<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
      <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
        <dc:title>Lantern Trip</dc:title>
        <dc:creator>Ivy Reader</dc:creator>
      </metadata>
      <manifest>
        <item id="c1" href="c1.xhtml" media-type="application/xhtml+xml"/>
      </manifest>
      <spine><itemref idref="c1"/></spine>
    </package>`,
  );
  zip.file(
    "OPS/c1.xhtml",
    `<html xmlns="http://www.w3.org/1999/xhtml">
      <body>
        <h1>First Night</h1>
        <p>Mia packed a small lantern. She heard rain on the roof. Her brother opened the map. They followed the silver path. A fox-shaped cloud crossed the moon. The children laughed softly. Home still glowed behind them.</p>
      </body>
    </html>`,
  );

  return zip.generateAsync({ type: "nodebuffer" });
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true })));
});

describe("book storage", () => {
  it("imports an EPUB into local storage with chapters, segments, and fallback prep", async () => {
    const dataDir = await makeTempDataDir();

    const book = await importBookFromBuffer({
      dataDir,
      fileName: "lantern-trip.epub",
      buffer: await createStoryEpub(),
    });

    expect(book.title).toBe("Lantern Trip");
    expect(book.author).toBe("Ivy Reader");
    expect(book.chapterCount).toBe(1);
    expect(book.segmentCount).toBe(2);
    expect(book.prepStatus).toBe("ready");

    const summaries = listBooks({ dataDir, userId: "sister" });
    expect(summaries).toEqual([
      expect.objectContaining({
        id: book.id,
        title: "Lantern Trip",
        progressLabel: "未开始",
        segmentCount: 2,
      }),
    ]);

    const detail = getBookDetail({ dataDir, bookId: book.id, userId: "sister" });
    expect(detail?.chapters).toHaveLength(1);
    expect(detail?.segments).toEqual([
      expect.objectContaining({
        chapterIndex: 0,
        segmentIndex: 0,
        sentences: [
          "Mia packed a small lantern.",
          "She heard rain on the roof.",
          "Her brother opened the map.",
          "They followed the silver path.",
        ],
      }),
      expect.objectContaining({
        chapterIndex: 0,
        segmentIndex: 1,
        sentences: [
          "A fox-shaped cloud crossed the moon.",
          "The children laughed softly.",
          "Home still glowed behind them.",
        ],
      }),
    ]);
    expect(detail?.segments[0]?.prep.questions).toHaveLength(3);
  });

  it("saves and reads per-user progress", async () => {
    const dataDir = await makeTempDataDir();
    const book = await importBookFromBuffer({
      dataDir,
      fileName: "lantern-trip.epub",
      buffer: await createStoryEpub(),
    });

    saveProgress({
      dataDir,
      userId: "sister",
      bookId: book.id,
      chapterIndex: 0,
      segmentIndex: 1,
      sentenceIndex: 2,
    });

    expect(getProgress({ dataDir, userId: "sister", bookId: book.id })).toEqual({
      bookId: book.id,
      userId: "sister",
      chapterIndex: 0,
      segmentIndex: 1,
      sentenceIndex: 2,
    });

    expect(listBooks({ dataDir, userId: "sister" })[0]?.progressLabel).toBe(
      "第 1 章 / 第 2 段",
    );
  });
});
