import { readFile } from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { AppTheme } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_THEMES: AppTheme[] = ["default", "christmas", "tet"];

function resolveIconFile(theme: AppTheme, rawSize: number, maskable: boolean): string {
  const size = rawSize >= 384 ? 512 : rawSize <= 184 ? 180 : 192;
  const suffix = maskable && size !== 180 ? "-maskable" : "";
  return `${theme}-${size}${suffix}.png`;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const rawTheme = (searchParams.get("theme") || "default") as AppTheme;
    const theme: AppTheme = VALID_THEMES.includes(rawTheme) ? rawTheme : "default";
    const rawSize = Number(searchParams.get("size") || "192");
    const maskable = searchParams.get("maskable") === "1";

    const fileName = resolveIconFile(theme, rawSize, maskable);
    const filePath = path.join(process.cwd(), "public", "icons", fileName);
    const buffer = await readFile(filePath);

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      },
    });
  } catch (err) {
    console.error("Lỗi đọc icon theo theme:", err);
    return new NextResponse("Icon not found", { status: 404 });
  }
}
