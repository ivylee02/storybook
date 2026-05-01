import { NextRequest, NextResponse } from "next/server";
import { deleteBook, getBookDetail } from "@/lib/server/books";

type RouteContext = {
  params: Promise<{ bookId: string }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const { bookId } = await context.params;
  const userId = request.nextUrl.searchParams.get("userId") || "sister";
  const book = getBookDetail({ bookId, userId });

  if (!book) {
    return NextResponse.json({ error: "Book not found" }, { status: 404 });
  }

  return NextResponse.json({ book });
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { bookId } = await context.params;
  const deleted = deleteBook({ bookId });

  if (!deleted) {
    return NextResponse.json({ error: "Book not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
