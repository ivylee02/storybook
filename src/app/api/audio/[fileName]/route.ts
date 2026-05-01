import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { resolveDataPaths } from "@/lib/server/paths";

type RouteContext = {
  params: Promise<{ fileName: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const { fileName } = await context.params;

  if (fileName.includes("/") || fileName.includes("\\")) {
    return NextResponse.json({ error: "Invalid audio file" }, { status: 400 });
  }

  const filePath = path.join(resolveDataPaths().audioDir, fileName);

  try {
    return new NextResponse(await readFile(filePath), {
      headers: {
        "content-type": "audio/mpeg",
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "Audio not found" }, { status: 404 });
  }
}

