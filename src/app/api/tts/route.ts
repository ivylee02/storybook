import { NextResponse } from "next/server";
import { getOrCreateSegmentAudio, MissingOpenAIKeyError } from "@/lib/server/tts";

export async function POST(request: Request) {
  const body = await request.json();
  const segmentId = Number(body.segmentId);

  if (!Number.isFinite(segmentId)) {
    return NextResponse.json({ error: "segmentId is required" }, { status: 400 });
  }

  try {
    const audio = await getOrCreateSegmentAudio({
      segmentId,
      model: String(body.model || "gpt-4o-mini-tts"),
      voice: String(body.voice || "coral"),
    });
    return NextResponse.json({ audio });
  } catch (error) {
    if (error instanceof MissingOpenAIKeyError) {
      return NextResponse.json(
        {
          error:
            "还没有配置 OpenAI TTS。请在 .env.local 添加 OPENAI_API_KEY，然后重启服务。",
        },
        { status: 409 },
      );
    }

    throw error;
  }
}
