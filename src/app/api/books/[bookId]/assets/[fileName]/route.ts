import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";
import { getBookAsset } from "@/lib/server/books";

type RouteContext = {
  params: Promise<{ bookId: string; fileName: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const { bookId, fileName } = await context.params;

  if (fileName.includes("/") || fileName.includes("\\")) {
    return NextResponse.json({ error: "Invalid image file" }, { status: 400 });
  }

  const asset = getBookAsset({ bookId, fileName });

  if (!asset) {
    return NextResponse.json({ error: "Image not found" }, { status: 404 });
  }

  try {
    return new NextResponse(await readFile(asset.file_path), {
      headers: {
        "content-type": asset.media_type,
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "Image not found" }, { status: 404 });
  }
}
