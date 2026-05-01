import { NextResponse } from "next/server";
import { getServerInfo } from "@/lib/server/network";

export function GET(request: Request) {
  const url = new URL(request.url);
  const port = Number(url.port || process.env.PORT || 3000);

  return NextResponse.json(getServerInfo(port));
}

