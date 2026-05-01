import { existsSync } from "node:fs";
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
  deleteBook,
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
        <item id="map" href="images/map.png" media-type="image/png"/>
        <item id="c1" href="c1.xhtml" media-type="application/xhtml+xml"/>
      </manifest>
      <spine><itemref idref="c1"/></spine>
    </package>`,
  );
  zip.file("OPS/images/map.png", Buffer.from([9, 8, 7, 6]));
  zip.file(
    "OPS/c1.xhtml",
    `<html xmlns="http://www.w3.org/1999/xhtml">
      <body>
        <h1>First Night</h1>
        <p>Mia packed a small lantern. She heard rain on the roof. Her brother opened the map. They followed the silver path. A fox-shaped cloud crossed the moon. The children laughed softly. Home still glowed behind them.</p>
        <p><img src="images/map.png" alt="A hand-drawn map"/></p>
      </body>
    </html>`,
  );

  return zip.generateAsync({ type: "nodebuffer" });
}

async function createImageOnlyEpub(): Promise<Buffer> {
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
        <dc:title>Picture Pages</dc:title>
        <dc:creator>Image Maker</dc:creator>
      </metadata>
      <manifest>
        <item id="img1" href="page-1.jpg" media-type="image/jpeg"/>
        <item id="c1" href="c1.xhtml" media-type="application/xhtml+xml"/>
      </manifest>
      <spine><itemref idref="c1"/></spine>
    </package>`,
  );
  zip.file("OPS/page-1.jpg", Buffer.from([255, 216, 255, 217]));
  zip.file(
    "OPS/c1.xhtml",
    `<html xmlns="http://www.w3.org/1999/xhtml">
      <body><p><img src="page-1.jpg"/></p></body>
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
    expect(detail?.segments[0]?.images).toEqual([
      expect.objectContaining({
        imageIndex: 0,
        mediaType: "image/png",
        alt: "A hand-drawn map",
        url: expect.stringMatching(
          new RegExp(`/api/books/${book.id}/assets/.+map\\.png$`),
        ),
      }),
    ]);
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

  it("replaces previously imported copies of the same title and author", async () => {
    const dataDir = await makeTempDataDir();

    const first = await importBookFromBuffer({
      dataDir,
      fileName: "lantern-trip-first.epub",
      buffer: await createStoryEpub(),
    });
    saveProgress({
      dataDir,
      userId: "sister",
      bookId: first.id,
      chapterIndex: 0,
      segmentIndex: 1,
      sentenceIndex: 0,
    });

    const second = await importBookFromBuffer({
      dataDir,
      fileName: "lantern-trip-second.epub",
      buffer: await createStoryEpub(),
    });

    expect(second.replacedCount).toBe(1);
    expect(listBooks({ dataDir, userId: "sister" })).toEqual([
      expect.objectContaining({
        id: second.id,
        title: "Lantern Trip",
        progressLabel: "未开始",
      }),
    ]);
    expect(getBookDetail({ dataDir, bookId: first.id, userId: "sister" })).toBeNull();
  });

  it("deletes a book record and its local files", async () => {
    const dataDir = await makeTempDataDir();

    const book = await importBookFromBuffer({
      dataDir,
      fileName: "lantern-trip.epub",
      buffer: await createStoryEpub(),
    });
    const detail = getBookDetail({ dataDir, bookId: book.id, userId: "sister" });
    const imageUrl = detail?.segments[0]?.images[0]?.url ?? "";
    const imageFileName = decodeURIComponent(imageUrl.split("/").pop() ?? "");
    const imagePath = path.join(dataDir, "assets", book.id, imageFileName);

    expect(existsSync(imagePath)).toBe(true);
    expect(deleteBook({ dataDir, bookId: book.id })).toBe(true);
    expect(listBooks({ dataDir, userId: "sister" })).toEqual([]);
    expect(getBookDetail({ dataDir, bookId: book.id, userId: "sister" })).toBeNull();
    expect(existsSync(imagePath)).toBe(false);
    expect(deleteBook({ dataDir, bookId: book.id })).toBe(false);
  });

  it("marks image-only EPUB files as no_text instead of ready", async () => {
    const dataDir = await makeTempDataDir();

    const book = await importBookFromBuffer({
      dataDir,
      fileName: "picture-pages.epub",
      buffer: await createImageOnlyEpub(),
    });

    expect(book).toEqual(
      expect.objectContaining({
        title: "Picture Pages",
        chapterCount: 1,
        segmentCount: 0,
        prepStatus: "no_text",
      }),
    );

    const detail = getBookDetail({ dataDir, bookId: book.id, userId: "sister" });
    expect(detail?.chapters[0]?.images).toEqual([
      expect.objectContaining({
        imageIndex: 0,
        mediaType: "image/jpeg",
        url: expect.stringMatching(
          new RegExp(`/api/books/${book.id}/assets/.+page-1\\.jpg$`),
        ),
      }),
    ]);
  });
});
