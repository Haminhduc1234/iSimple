import { NextRequest, NextResponse } from "next/server";
import { getFirebaseAdmin } from "@/lib/firebase-admin";
import {
  EVN_REGION_INFO,
  EvnRegion,
  PowerProvinceUnit,
  findProvinceUnit,
  normalizeVietnamese,
} from "@/lib/vietnam-power-units";

export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 2 * 60 * 60 * 1000; // 2 giờ
const FETCH_TIMEOUT_MS = 8000;

export interface PowerOutageItem {
  id: string;
  unitName: string;
  date: string;
  startTime: string;
  endTime: string;
  area: string;
  reason: string;
  status?: string;
}

interface CachePayload {
  province: string;
  date: string;
  evnRegion: EvnRegion;
  available: boolean;
  items: PowerOutageItem[];
  message: string;
  updatedAt: number;
}

function formatDateDMY(isoDate: string): string {
  const [y, m, d] = isoDate.split("-");
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function stripHtml(raw: string): string {
  return decodeHtmlEntities(
    raw.replace(/<br\s*\/?>/gi, ", ").replace(/<[^>]+>/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim();
}

function isGarbageTemplateText(text: string): boolean {
  return (
    /item\.[A-Z0-9_]+/i.test(text) ||
    /["']\s*\+\s*[a-zA-Z_$]/.test(text) ||
    /\$\{[^}]+\}/.test(text) ||
    /\{\{[^}]+\}\}/.test(text)
  );
}

function extractDateAndTime(raw: string, fallbackDateISO: string): { date: string; time: string } {
  const trimmed = raw.trim();
  const isoMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{1,2}:\d{2})/);
  if (isoMatch) {
    return { date: isoMatch[1], time: isoMatch[2].padStart(5, "0") };
  }
  const timeMatch = trimmed.match(/(\d{1,2}:\d{2})/);
  return {
    date: fallbackDateISO,
    time: timeMatch ? timeMatch[1].padStart(5, "0") : "",
  };
}

/**
 * Parse bảng 6 cột từ endpoint EVNNPC:
 * [0] Điện lực | [1] Ngày | [2] Thời Gian Từ | [3] Thời Gian Đến | [4] Khu Vực | [5] Lý Do
 */
function parseEvnNpcOutageTable(
  html: string,
  fallbackUnitName: string,
  fallbackDateISO: string
): PowerOutageItem[] {
  const items: PowerOutageItem[] = [];
  const cleanedHtml = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");

  const tbodyMatch = cleanedHtml.match(/<tbody[\s\S]*?<\/tbody>/i);
  const scope = tbodyMatch ? tbodyMatch[0] : cleanedHtml;
  const rowMatches = scope.match(/<tr[\s\S]*?<\/tr>/gi) || [];

  for (let i = 0; i < rowMatches.length; i++) {
    const row = rowMatches[i];
    if (/<th/i.test(row)) continue;
    const cells = Array.from(row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)).map((m) =>
      stripHtml(m[1])
    );
    if (cells.length < 5) continue;

    const unitName = cells[0] || fallbackUnitName;
    const rawFrom = cells[2] || "";
    const rawTo = cells[3] || "";
    const area = cells[4] || "";
    const reason = cells[5] || "";

    if (!area || isGarbageTemplateText(area)) continue;
    const normArea = normalizeVietnamese(area);
    if (normArea.includes("khong co lich") || normArea.includes("khong co du lieu")) {
      continue;
    }

    const fromParsed = extractDateAndTime(rawFrom, fallbackDateISO);
    const toParsed = extractDateAndTime(rawTo, fromParsed.date);

    items.push({
      id: `${unitName}-${fromParsed.date}-${fromParsed.time}-${i}`.replace(/\s+/g, "_"),
      unitName,
      date: fromParsed.date,
      startTime: fromParsed.time,
      endTime: toParsed.time,
      area,
      reason: reason || "Tạm ngừng cung cấp điện theo kế hoạch",
    });
  }

  return items;
}

async function fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "application/json,text/html;q=0.9,*/*;q=0.8",
        "Accept-Language": "vi-VN,vi;q=0.9",
        Referer: "https://cskh.npc.com.vn/DichVuTTCSKH/DichVuTTCSKHSPC",
        ...(init?.headers || {}),
      },
      cache: "no-store",
    });
  } finally {
    clearTimeout(timer);
  }
}

interface NpcSubUnit {
  code: string;
  name: string;
}

async function fetchEvnNpcSubUnits(macty: string): Promise<NpcSubUnit[]> {
  const res = await fetchWithTimeout(
    `https://cskh.npc.com.vn/ThongTinKhachHang/GetDienLuc?macty=${encodeURIComponent(macty)}`
  );
  if (!res.ok) return [];

  const text = await res.text();
  // Ưu tiên parse JSON
  try {
    const json = JSON.parse(text) as unknown;
    const arr = Array.isArray(json)
      ? json
      : json && typeof json === "object" && Array.isArray((json as { data?: unknown[] }).data)
        ? (json as { data: unknown[] }).data
        : [];
    const units: NpcSubUnit[] = [];
    for (const raw of arr) {
      if (!raw || typeof raw !== "object") continue;
      const obj = raw as Record<string, unknown>;
      const code = String(
        obj.MA_DVIQLY ?? obj.MA_DVI ?? obj.maDvi ?? obj.madvi ?? obj.Id ?? obj.value ?? ""
      ).trim();
      const name = String(
        obj.TEN_DVI ?? obj.TEN_DVIQLY ?? obj.tenDvi ?? obj.Name ?? obj.text ?? code
      ).trim();
      if (code && code !== "0" && !code.startsWith("-")) {
        units.push({ code, name: decodeHtmlEntities(name) });
      }
    }
    if (units.length > 0) return units;
  } catch {
    // Fallback parse HTML <option>
  }

  const options = Array.from(
    text.matchAll(/<option[^>]*value=["']([^"']+)["'][^>]*>([\s\S]*?)<\/option>/gi)
  );
  return options
    .map((m) => ({
      code: m[1].trim(),
      name: stripHtml(m[2]),
    }))
    .filter((u) => u.code && u.code !== "0" && !u.code.startsWith("-"));
}

async function fetchEvnNpcOutages(
  unit: PowerProvinceUnit,
  dateISO: string,
  specificMadvi?: string,
  specificUnitName?: string
): Promise<{ available: boolean; items: PowerOutageItem[]; message: string }> {
  const macty = unit.npcCompanyCode;
  const dmy = formatDateDMY(dateISO);

  if (!macty && !specificMadvi) {
    return {
      available: false,
      items: [],
      message: `Chưa cấu hình mã công ty điện lực chi tiết cho ${unit.name}. Bấm "Mở cổng EVN chính thức" để xem lịch đầy đủ.`,
    };
  }

  try {
    const subUnits: NpcSubUnit[] = specificMadvi
      ? [{ code: specificMadvi, name: specificUnitName || "Điện lực Yên Khánh" }]
      : await fetchEvnNpcSubUnits(macty!);
    if (subUnits.length === 0) {
      return {
        available: false,
        items: [],
        message: `Chưa lấy được danh sách điện lực trực thuộc ${unit.name} từ EVNNPC. Vui lòng mở trực tiếp cổng EVN chính thức.`,
      };
    }

    const allItems: PowerOutageItem[] = [];
    const seen = new Set<string>();
    const BATCH_SIZE = 5;

    for (let i = 0; i < subUnits.length; i += BATCH_SIZE) {
      const batch = subUnits.slice(i, i + BATCH_SIZE);
      const batchResults = await Promise.all(
        batch.map(async (sub) => {
          try {
            const url = `https://cskh.npc.com.vn/ThongTinKhachHang/LichNgungGiamCungCapDienSPC?madvi=${encodeURIComponent(sub.code)}&tuNgay=${encodeURIComponent(dmy)}&denNgay=${encodeURIComponent(dmy)}`;
            const res = await fetchWithTimeout(url);
            if (!res.ok) return [];
            const html = await res.text();
            return parseEvnNpcOutageTable(html, sub.name, dateISO);
          } catch {
            return [];
          }
        })
      );

      for (const list of batchResults) {
        for (const item of list) {
          const dedupeKey = `${item.unitName}|${item.date}|${item.startTime}|${item.endTime}|${normalizeVietnamese(item.area)}`;
          if (seen.has(dedupeKey)) continue;
          seen.add(dedupeKey);
          allItems.push(item);
        }
      }
    }

    allItems.sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.startTime.localeCompare(b.startTime) ||
        a.unitName.localeCompare(b.unitName)
    );

    return {
      available: true,
      items: allItems,
      message:
        allItems.length > 0
          ? `Đã lấy ${allItems.length} lịch cắt điện tại ${unit.name} (${subUnits.length} điện lực) ngày ${dmy}.`
          : `Không có lịch tạm ngừng cấp điện tại ${unit.name} ngày ${dmy}.`,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return {
      available: false,
      items: [],
      message: isAbort
        ? `Kết nối tới EVNNPC quá thời gian chờ. Bạn có thể mở trực tiếp cổng EVN chính thức bên dưới.`
        : `Không thể kết nối tới EVNNPC lúc này. Vui lòng mở trực tiếp cổng EVN chính thức.`,
    };
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const provinceCode = (searchParams.get("province") || "ninh-binh").trim().toLowerCase();
  const specificMadvi = (searchParams.get("madvi") || "").trim().toUpperCase();
  const specificUnitName = (searchParams.get("unitName") || "").trim();
  const todayISO = new Date().toISOString().slice(0, 10);
  const dateISO = /^\d{4}-\d{2}-\d{2}$/.test(searchParams.get("date") || "")
    ? (searchParams.get("date") as string)
    : todayISO;
  const forceRefresh = searchParams.get("refresh") === "1";

  const unit = findProvinceUnit(provinceCode);
  if (!unit) {
    return NextResponse.json(
      { ok: false, error: "Tỉnh/thành phố không hợp lệ." },
      { status: 400 }
    );
  }

  const regionInfo = EVN_REGION_INFO[unit.evnRegion];
  const cacheDocId = specificMadvi
    ? `${unit.code}_${specificMadvi}_${dateISO}`
    : `${unit.code}_${dateISO}`;
  const admin = getFirebaseAdmin();

  // 1. Kiểm tra cache Firestore (TTL 2 giờ)
  if (!forceRefresh && admin) {
    try {
      const snap = await admin
        .firestore()
        .collection("power_outage_cache")
        .doc(cacheDocId)
        .get();
      if (snap.exists) {
        const cached = snap.data() as CachePayload;
        const cachedItems = Array.isArray(cached.items) ? cached.items : [];
        const hasCorruptTemplate = cachedItems.some(
          (item) =>
            isGarbageTemplateText(item.area || "") || isGarbageTemplateText(item.reason || "")
        );
        if (
          cached &&
          !hasCorruptTemplate &&
          typeof cached.updatedAt === "number" &&
          Date.now() - cached.updatedAt < CACHE_TTL_MS
        ) {
          return NextResponse.json({
            ok: true,
            province: unit.code,
            provinceName: unit.name,
            mergedFrom: unit.mergedFrom,
            date: dateISO,
            evnRegion: unit.evnRegion,
            evnLabel: regionInfo.label,
            portalUrl: regionInfo.portalUrl,
            available: Boolean(cached.available),
            items: cachedItems,
            message: cached.message || "",
            cached: true,
            updatedAt: cached.updatedAt,
          });
        }
      }
    } catch {
      // Bỏ qua lỗi đọc cache, tiếp tục gọi nguồn
    }
  }

  // 2. Gọi nguồn EVN tương ứng
  let result: { available: boolean; items: PowerOutageItem[]; message: string };
  if (unit.evnRegion === "EVNNPC") {
    result = await fetchEvnNpcOutages(unit, dateISO, specificMadvi || undefined, specificUnitName || undefined);
  } else {
    result = {
      available: false,
      items: [],
      message: `Cổng ${regionInfo.shortLabel} hiện chưa hỗ trợ lấy tự động từ server. Bấm "Mở cổng EVN chính thức" để xem lịch cho ${unit.name}.`,
    };
  }

  const updatedAt = Date.now();

  // 3. Lưu cache Firestore khi có kết quả hợp lệ
  if (admin && result.available) {
    try {
      const payload: CachePayload = {
        province: unit.code,
        date: dateISO,
        evnRegion: unit.evnRegion,
        available: result.available,
        items: result.items,
        message: result.message,
        updatedAt,
      };
      await admin
        .firestore()
        .collection("power_outage_cache")
        .doc(cacheDocId)
        .set(payload);
    } catch {
      // Bỏ qua lỗi ghi cache
    }
  }

  return NextResponse.json({
    ok: true,
    province: unit.code,
    provinceName: unit.name,
    mergedFrom: unit.mergedFrom,
    date: dateISO,
    evnRegion: unit.evnRegion,
    evnLabel: regionInfo.label,
    portalUrl: regionInfo.portalUrl,
    available: result.available,
    items: result.items,
    message: result.message,
    cached: false,
    updatedAt,
  });
}
