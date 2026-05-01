import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { getBookCoverPath } from "@/lib/server/books";

type RouteContext = {
  params: Promise<{ bookId: string }>;
};

function contentTypeFor(filePath: string) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  return "image/jpeg";
}

export async function GET(_request: Request, context: RouteContext) {
  const { bookId } = await context.params;
  const coverPath = getBookCoverPath({ bookId });

  if (!coverPath) {
    return NextResponse.json({ error: "Cover not found" }, { status: 404 });
  }

  return new NextResponse(await readFile(coverPath), {
    headers: {
      "content-type": contentTypeFor(coverPath),
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
}

