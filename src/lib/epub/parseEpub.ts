import path from "node:path";
import { XMLParser } from "fast-xml-parser";
import { convert } from "html-to-text";
import JSZip from "jszip";

export type ParsedEpubChapter = {
  index: number;
  title: string;
  href: string;
  text: string;
};

export type ParsedEpubCover = {
  fileName: string;
  mediaType: string;
  data: Buffer;
};

export type ParsedEpub = {
  title: string;
  author: string;
  cover: ParsedEpubCover | null;
  chapters: ParsedEpubChapter[];
};

type XmlRecord = Record<string, unknown>;

const xmlParser = new XMLParser({
  attributeNamePrefix: "",
  ignoreAttributes: false,
  removeNSPrefix: true,
  textNodeName: "#text",
});

function asArray<T>(value: T | T[] | undefined): T[] {
  if (value === undefined) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

function asRecord(value: unknown): XmlRecord {
  return value && typeof value === "object" ? (value as XmlRecord) : {};
}

function textValue(value: unknown): string {
  if (typeof value === "string") {
    return value.trim();
  }
  if (typeof value === "number") {
    return String(value);
  }
  const record = asRecord(value);
  const text = record["#text"];
  return typeof text === "string" ? text.trim() : "";
}

function joinZipPath(basePath: string, href: string): string {
  return path.posix.normalize(path.posix.join(path.posix.dirname(basePath), href));
}

function fileNameFromHref(href: string): string {
  return path.posix.basename(href);
}

function cleanHtml(html: string): string {
  return convert(html, {
    wordwrap: false,
    selectors: [
      { selector: "a", options: { ignoreHref: true } },
      { selector: "img", format: "skip" },
      { selector: "h1", options: { uppercase: false } },
      { selector: "h2", options: { uppercase: false } },
      { selector: "h3", options: { uppercase: false } },
      { selector: "h4", options: { uppercase: false } },
      { selector: "h5", options: { uppercase: false } },
      { selector: "h6", options: { uppercase: false } },
    ],
  })
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractChapterTitle(text: string, fallback: string): string {
  const firstLine = text
    .split("\n")
    .map((line) => line.trim())
    .find(Boolean);

  return firstLine || fallback;
}

function extractLeadingHeading(html: string): {
  title: string | null;
  htmlWithoutHeading: string;
} {
  const heading = html.match(/<h[1-3][^>]*>[\s\S]*?<\/h[1-3]>/i);

  if (!heading) {
    return {
      title: null,
      htmlWithoutHeading: html,
    };
  }

  return {
    title: cleanHtml(heading[0]).replace(/\s+/g, " ").trim(),
    htmlWithoutHeading: html.replace(heading[0], ""),
  };
}

export async function parseEpub(buffer: Buffer): Promise<ParsedEpub> {
  const zip = await JSZip.loadAsync(buffer);
  const containerXml = await zip.file("META-INF/container.xml")?.async("string");

  if (!containerXml) {
    throw new Error("EPUB is missing META-INF/container.xml");
  }

  const container = asRecord(xmlParser.parse(containerXml));
  const rootfiles = asRecord(asRecord(container.container).rootfiles);
  const rootfile = asRecord(asArray(rootfiles.rootfile as XmlRecord | XmlRecord[])[0]);
  const opfPath = textValue(rootfile["full-path"]);

  if (!opfPath) {
    throw new Error("EPUB container does not point to an OPF package file");
  }

  const opfXml = await zip.file(opfPath)?.async("string");

  if (!opfXml) {
    throw new Error(`EPUB package file not found: ${opfPath}`);
  }

  const packageDocument = asRecord(xmlParser.parse(opfXml));
  const opfPackage = asRecord(packageDocument.package);
  const metadata = asRecord(opfPackage.metadata);
  const manifest = asRecord(opfPackage.manifest);
  const spine = asRecord(opfPackage.spine);
  const manifestItems = asArray(manifest.item as XmlRecord | XmlRecord[]).map(asRecord);
  const spineItems = asArray(spine.itemref as XmlRecord | XmlRecord[]).map(asRecord);

  const title = textValue(metadata.title) || "Untitled";
  const author = textValue(metadata.creator) || "Unknown Author";
  const coverId = asArray(metadata.meta as XmlRecord | XmlRecord[])
    .map(asRecord)
    .find((meta) => textValue(meta.name) === "cover");
  const coverItem =
    manifestItems.find((item) => textValue(item.id) === textValue(coverId?.content)) ??
    manifestItems.find((item) => textValue(item.properties).includes("cover-image"));

  const cover = coverItem
    ? await zip
        .file(joinZipPath(opfPath, textValue(coverItem.href)))
        ?.async("nodebuffer")
        .then((data) => ({
          fileName: fileNameFromHref(textValue(coverItem.href)),
          mediaType: textValue(coverItem["media-type"]),
          data,
        }))
    : null;

  const chapters: ParsedEpubChapter[] = [];

  for (const itemref of spineItems) {
    const manifestItem = manifestItems.find(
      (item) => textValue(item.id) === textValue(itemref.idref),
    );

    if (!manifestItem || !textValue(manifestItem["media-type"]).includes("xhtml")) {
      continue;
    }

    const href = textValue(manifestItem.href);
    const chapterPath = joinZipPath(opfPath, href);
    const chapterHtml = await zip.file(chapterPath)?.async("string");

    if (!chapterHtml) {
      continue;
    }

    const heading = extractLeadingHeading(chapterHtml);
    const text = cleanHtml(heading.htmlWithoutHeading);
    chapters.push({
      index: chapters.length,
      title:
        heading.title || extractChapterTitle(text, `Chapter ${chapters.length + 1}`),
      href,
      text,
    });
  }

  return {
    title,
    author,
    cover: cover ?? null,
    chapters,
  };
}
