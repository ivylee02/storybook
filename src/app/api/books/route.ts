import { NextRequest, NextResponse } from "next/server";
import { listBooks } from "@/lib/server/books";

export function GET(request: NextRequest) {
  const userId = request.nextUrl.searchParams.get("userId") || "sister";
  return NextResponse.json({ books: listBooks({ userId }) });
}

