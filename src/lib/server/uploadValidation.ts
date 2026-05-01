import JSZip from "jszip";

export type UploadValidationResult =
  | {
      ok: true;
    }
  | {
      ok: false;
      error: string;
    };

export type NormalizedEpubUpload =
  | {
      ok: true;
      fileName: string;
      buffer: Buffer;
      note?: string;
    }
  | {
      ok: false;
      error: string;
    };

const INVALID_EPUB_MESSAGE =
  "这个文件不是有效的 EPUB。请确认导入的是 .epub 电子书文件。";

export async function validateEpubUpload({
  buffer,
}: {
  fileName: string;
  buffer: Buffer;
}): Promise<UploadValidationResult> {
  try {
    const zip = await JSZip.loadAsync(buffer);
    const mimetype = await zip.file("mimetype")?.async("string");
    const hasContainer = Boolean(zip.file("META-INF/container.xml"));

    if (mimetype?.trim() === "application/epub+zip" || hasContainer) {
      return { ok: true };
    }

    return {
      ok: false,
      error: INVALID_EPUB_MESSAGE,
    };
  } catch {
    return {
      ok: false,
      error: INVALID_EPUB_MESSAGE,
    };
  }
}

export async function normalizeEpubUpload({
  fileName,
  buffer,
}: {
  fileName: string;
  buffer: Buffer;
}): Promise<NormalizedEpubUpload> {
  const directValidation = await validateEpubUpload({ fileName, buffer });

  if (directValidation.ok) {
    return {
      ok: true,
      fileName: cleanUploadedFileName(fileName),
      buffer,
    };
  }

  try {
    const zip = await JSZip.loadAsync(buffer);
    const folderWrapped = await normalizeFolderWrappedEpub({
      zip,
      fileName,
    });

    if (folderWrapped) {
      return folderWrapped;
    }

    const epubFiles = Object.values(zip.files).filter(
      (entry) => !entry.dir && entry.name.toLowerCase().endsWith(".epub"),
    );

    if (epubFiles.length !== 1 || !epubFiles[0]) {
      return directValidation;
    }

    const innerBuffer = await epubFiles[0].async("nodebuffer");
    const innerValidation = await validateEpubUpload({
      fileName: epubFiles[0].name,
      buffer: innerBuffer,
    });

    if (!innerValidation.ok) {
      return innerValidation;
    }

    return {
      ok: true,
      fileName: cleanUploadedFileName(epubFiles[0].name),
      buffer: innerBuffer,
      note: "检测到外层 ZIP，已自动取出里面的 EPUB 文件。",
    };
  } catch {
    return directValidation;
  }
}

function cleanUploadedFileName(fileName: string) {
  return fileName.split(/[\\/]/).pop() || "book.epub";
}

async function normalizeFolderWrappedEpub({
  zip,
  fileName,
}: {
  zip: JSZip;
  fileName: string;
}): Promise<NormalizedEpubUpload | null> {
  const entries = Object.values(zip.files).filter((entry) => !entry.dir);
  const containerEntry = entries.find((entry) =>
    entry.name.toLowerCase().endsWith("/meta-inf/container.xml"),
  );

  if (!containerEntry) {
    return null;
  }

  const prefix = containerEntry.name.slice(
    0,
    containerEntry.name.length - "META-INF/container.xml".length,
  );

  if (!prefix) {
    return null;
  }

  const normalizedZip = new JSZip();

  for (const entry of entries) {
    if (!entry.name.startsWith(prefix)) {
      continue;
    }

    const strippedName = entry.name.slice(prefix.length);
    if (!strippedName) {
      continue;
    }

    normalizedZip.file(strippedName, await entry.async("nodebuffer"));
  }

  const normalizedBuffer = await normalizedZip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
  });
  const validation = await validateEpubUpload({
    fileName,
    buffer: normalizedBuffer,
  });

  if (!validation.ok) {
    return null;
  }

  return {
    ok: true,
    fileName: normalizedFileNameFromPrefixOrUpload(prefix, fileName),
    buffer: normalizedBuffer,
    note: "检测到 EPUB 内容在外层 ZIP 的文件夹里，已自动整理后导入。",
  };
}

function normalizedFileNameFromPrefixOrUpload(prefix: string, fileName: string) {
  const prefixName = cleanUploadedFileName(prefix.replace(/\/$/, ""));
  if (prefixName.toLowerCase().endsWith(".epub")) {
    return prefixName;
  }

  const cleaned = cleanUploadedFileName(fileName).replace(/\.zip$/i, "");
  if (cleaned.toLowerCase().endsWith(".epub")) {
    return cleaned;
  }

  return `${prefixName || "book"}.epub`;
}
