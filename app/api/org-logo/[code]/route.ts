import { NextResponse } from "next/server";
import { readOrgOverrides } from "@/lib/store";

export async function GET(
  _req: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const decodedCode = decodeURIComponent(code);
  const overrides = await readOrgOverrides();
  const ov = overrides[decodedCode] ?? overrides[decodedCode.toUpperCase()];
  const raw = ov?.logoUrl?.trim();

  if (!raw || !raw.startsWith("data:image/")) {
    return new NextResponse("Not Found", { status: 404 });
  }

  const match = raw.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) {
    return new NextResponse("Invalid image data", { status: 400 });
  }

  const mime = match[1];
  const buffer = Buffer.from(match[2], "base64");

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": mime,
      "Content-Length": String(buffer.byteLength),
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
