import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { normalizeEpubUpload, validateEpubUpload } from "./uploadValidation";

async function createValidEpub(): Promise<Buffer> {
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
        <dc:title>Upload Test</dc:title>
      </metadata>
      <manifest/>
      <spine/>
    </package>`,
  );

  return zip.generateAsync({ type: "nodebuffer" });
}

describe("validateEpubUpload", () => {
  it("accepts a valid EPUB even when the browser-provided file name has no extension", async () => {
    await expect(
      validateEpubUpload({
        fileName: "AFS9837.tmp",
        buffer: await createValidEpub(),
      }),
    ).resolves.toEqual({ ok: true });
  });

  it("rejects a non-EPUB payload with a helpful message", async () => {
    await expect(
      validateEpubUpload({
        fileName: "story.epub",
        buffer: Buffer.from("not an epub"),
      }),
    ).resolves.toEqual({
      ok: false,
      error: "这个文件不是有效的 EPUB。请确认导入的是 .epub 电子书文件。",
    });
  });
});

describe("normalizeEpubUpload", () => {
  it("extracts a single EPUB wrapped inside a .epub.zip file", async () => {
    const epub = await createValidEpub();
    const wrapper = new JSZip();
    wrapper.file("Magic Tree House.epub", epub);

    await expect(
      normalizeEpubUpload({
        fileName: "Magic Tree House.epub.zip",
        buffer: await wrapper.generateAsync({ type: "nodebuffer" }),
      }),
    ).resolves.toEqual({
      ok: true,
      fileName: "Magic Tree House.epub",
      buffer: epub,
      note: "检测到外层 ZIP，已自动取出里面的 EPUB 文件。",
    });
  });

  it("strips a top-level folder that contains EPUB package files", async () => {
    const wrapper = new JSZip();
    wrapper.file("The Cat in the Hat.epub/mimetype", "application/epub+zip", {
      compression: "STORE",
    });
    wrapper.file(
      "The Cat in the Hat.epub/META-INF/container.xml",
      `<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
        <rootfiles>
          <rootfile full-path="OPS/package.opf" media-type="application/oebps-package+xml"/>
        </rootfiles>
      </container>`,
    );
    wrapper.file(
      "The Cat in the Hat.epub/OPS/package.opf",
      `<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
        <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
          <dc:title>The Cat in the Hat</dc:title>
        </metadata>
        <manifest/>
        <spine/>
      </package>`,
    );

    const normalized = await normalizeEpubUpload({
      fileName: "The Cat in the Hat.epub.zip",
      buffer: await wrapper.generateAsync({ type: "nodebuffer" }),
    });

    expect(normalized).toMatchObject({
      ok: true,
      fileName: "The Cat in the Hat.epub",
      note: "检测到 EPUB 内容在外层 ZIP 的文件夹里，已自动整理后导入。",
    });

    if (!normalized.ok) {
      throw new Error("Expected upload to normalize");
    }

    await expect(
      validateEpubUpload({
        fileName: normalized.fileName,
        buffer: normalized.buffer,
      }),
    ).resolves.toEqual({ ok: true });
  });
});
