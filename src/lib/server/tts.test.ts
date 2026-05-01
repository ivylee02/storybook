import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import JSZip from "jszip";
import { afterEach, describe, expect, it } from "vitest";
import { getBookDetail, importBookFromBuffer } from "./books";
import { getOrCreateSegmentAudio } from "./tts";

const tempDirs: string[] = [];

async function makeTempDataDir() {
  const dir = await mkdtemp(path.join(tmpdir(), "english-reader-tts-"));
  tempDirs.push(dir);
  return dir;
}

async function createOneSegmentEpub(): Promise<Buffer> {
  const zip = new JSZip();
  zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
  zip.file(
    "META-INF/container.xml",
    `<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
      <rootfiles>
        <rootfile full-path="book/package.opf" media-type="application/oebps-package+xml"/>
      </rootfiles>
    </container>`,
  );
  zip.file(
    "book/package.opf",
    `<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
      <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
        <dc:title>Audio Story</dc:title>
        <dc:creator>Open Voice</dc:creator>
      </metadata>
      <manifest><item id="c1" href="c1.xhtml" media-type="application/xhtml+xml"/></manifest>
      <spine><itemref idref="c1"/></spine>
    </package>`,
  );
  zip.file(
    "book/c1.xhtml",
    `<html xmlns="http://www.w3.org/1999/xhtml"><body><p>Hello there. Reading is fun.</p></body></html>`,
  );
  return zip.generateAsync({ type: "nodebuffer" });
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true })));
});

describe("getOrCreateSegmentAudio", () => {
  it("writes generated audio once and returns the cached file on later calls", async () => {
    const dataDir = await makeTempDataDir();
    const book = await importBookFromBuffer({
      dataDir,
      fileName: "audio-story.epub",
      buffer: await createOneSegmentEpub(),
    });
    const detail = getBookDetail({ dataDir, bookId: book.id, userId: "sister" });
    const segmentId = detail?.segments[0]?.id;

    if (!segmentId) {
      throw new Error("Expected imported book to have a segment");
    }

    let calls = 0;
    const first = await getOrCreateSegmentAudio({
      dataDir,
      segmentId,
      model: "gpt-4o-mini-tts",
      voice: "coral",
      synthesize: async ({ input }) => {
        calls += 1;
        return Buffer.from(`audio:${input}`);
      },
    });
    const second = await getOrCreateSegmentAudio({
      dataDir,
      segmentId,
      model: "gpt-4o-mini-tts",
      voice: "coral",
      synthesize: async () => {
        throw new Error("synthesize should not be called for cached audio");
      },
    });

    expect(first.cached).toBe(false);
    expect(second.cached).toBe(true);
    expect(second.fileName).toBe(first.fileName);
    expect(calls).toBe(1);
  });
});
