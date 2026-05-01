import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { parseEpub } from "./parseEpub";

async function createTinyEpub(): Promise<Buffer> {
  const zip = new JSZip();

  zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
  zip.file(
    "META-INF/container.xml",
    `<?xml version="1.0"?>
    <container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
      <rootfiles>
        <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
      </rootfiles>
    </container>`,
  );
  zip.file(
    "OEBPS/content.opf",
    `<?xml version="1.0" encoding="UTF-8"?>
    <package xmlns="http://www.idpf.org/2007/opf" unique-identifier="bookid" version="3.0">
      <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
        <dc:title>Tiny Adventure</dc:title>
        <dc:creator>Mary Test</dc:creator>
        <meta name="cover" content="cover-image"/>
      </metadata>
      <manifest>
        <item id="cover-image" href="images/cover.png" media-type="image/png" properties="cover-image"/>
        <item id="tree-house-picture" href="images/tree-house.png" media-type="image/png"/>
        <item id="chapter-1" href="chapters/chapter1.xhtml" media-type="application/xhtml+xml"/>
        <item id="chapter-2" href="chapters/chapter2.xhtml" media-type="application/xhtml+xml"/>
      </manifest>
      <spine>
        <itemref idref="chapter-1"/>
        <itemref idref="chapter-2"/>
      </spine>
    </package>`,
  );
  zip.file("OEBPS/images/cover.png", Buffer.from([137, 80, 78, 71]));
  zip.file("OEBPS/images/tree-house.png", Buffer.from([1, 2, 3, 4]));
  zip.file(
    "OEBPS/chapters/chapter1.xhtml",
    `<!doctype html>
    <html xmlns="http://www.w3.org/1999/xhtml">
      <head><title>Chapter One</title></head>
      <body>
        <h1>Chapter One</h1>
        <p>Jack saw a bright tree house. Annie climbed the ladder.</p>
        <p><img src="../images/tree-house.png" alt="A tree house in the woods"/></p>
      </body>
    </html>`,
  );
  zip.file(
    "OEBPS/chapters/chapter2.xhtml",
    `<!doctype html>
    <html xmlns="http://www.w3.org/1999/xhtml">
      <head><title>Chapter Two</title></head>
      <body>
        <h1>Chapter Two</h1>
        <p>The wind began to blow. The room spun faster and faster.</p>
      </body>
    </html>`,
  );

  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

describe("parseEpub", () => {
  it("extracts metadata, cover image, and spine-ordered chapters", async () => {
    const parsed = await parseEpub(await createTinyEpub());

    expect(parsed.title).toBe("Tiny Adventure");
    expect(parsed.author).toBe("Mary Test");
    expect(parsed.cover).toEqual({
      fileName: "cover.png",
      mediaType: "image/png",
      data: Buffer.from([137, 80, 78, 71]),
    });
    expect(parsed.chapters).toEqual([
      {
        index: 0,
        title: "Chapter One",
        href: "chapters/chapter1.xhtml",
        text: "Jack saw a bright tree house. Annie climbed the ladder.",
        images: [
          {
            index: 0,
            href: "../images/tree-house.png",
            fileName: "tree-house.png",
            mediaType: "image/png",
            alt: "A tree house in the woods",
            data: Buffer.from([1, 2, 3, 4]),
          },
        ],
      },
      {
        index: 1,
        title: "Chapter Two",
        href: "chapters/chapter2.xhtml",
        text: "The wind began to blow. The room spun faster and faster.",
        images: [],
      },
    ]);
  });
});
