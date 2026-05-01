import { NextResponse } from "next/server";
import { importBookFromBuffer } from "@/lib/server/books";
import { normalizeEpubUpload } from "@/lib/server/uploadValidation";

export async function POST(request: Request) {
  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing EPUB file" }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const upload = await normalizeEpubUpload({
    fileName: file.name,
    buffer,
  });

  if (!upload.ok) {
    return NextResponse.json({ error: upload.error }, { status: 400 });
  }

  try {
    const book = await importBookFromBuffer({
      fileName: upload.fileName,
      buffer: upload.buffer,
    });

    return NextResponse.json({ book, note: upload.note }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? `EPUB 解析失败：${error.message}`
            : "EPUB 解析失败。",
      },
      { status: 400 },
    );
  }
}
