import { NextResponse } from "next/server";
import { createDiscussionReply } from "@/lib/server/ai";

export async function POST(request: Request) {
  const body = await request.json();

  if (!body.question || !body.answer || !body.segmentText) {
    return NextResponse.json(
      { error: "question, answer, and segmentText are required" },
      { status: 400 },
    );
  }

  const reply = await createDiscussionReply({
    question: String(body.question),
    answer: String(body.answer),
    segmentText: String(body.segmentText),
    childName: body.childName ? String(body.childName) : undefined,
  });

  return NextResponse.json({ reply });
}
