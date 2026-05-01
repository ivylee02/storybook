import { NextRequest, NextResponse } from "next/server";
import { getProgress, saveProgress } from "@/lib/server/books";

export function GET(request: NextRequest) {
  const bookId = request.nextUrl.searchParams.get("bookId");
  const userId = request.nextUrl.searchParams.get("userId") || "sister";

  if (!bookId) {
    return NextResponse.json({ error: "bookId is required" }, { status: 400 });
  }

  return NextResponse.json({ progress: getProgress({ bookId, userId }) });
}

export async function POST(request: Request) {
  const body = await request.json();

  if (!body.bookId || !body.userId) {
    return NextResponse.json(
      { error: "bookId and userId are required" },
      { status: 400 },
    );
  }

  saveProgress({
    bookId: String(body.bookId),
    userId: String(body.userId),
    chapterIndex: Number(body.chapterIndex ?? 0),
    segmentIndex: Number(body.segmentIndex ?? 0),
    sentenceIndex: Number(body.sentenceIndex ?? 0),
  });

  return NextResponse.json({ ok: true });
}

