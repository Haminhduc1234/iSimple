import { NextRequest, NextResponse } from "next/server";
import {
  EXPENSE_CATEGORY_NAMES,
  INCOME_CATEGORY_NAMES,
  ParsedVoiceTransaction,
  parseVietnameseTransactionText,
} from "@/lib/voiceParser";
import { TransactionType } from "@/types";

interface ParseVoiceBody {
  text?: string;
  audioBase64?: string;
  mimeType?: string;
  todayISO?: string;
  fixedType?: TransactionType;
}

function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function normalizeParsedResult(
  raw: Partial<ParsedVoiceTransaction>,
  todayISO: string,
  fallbackText?: string,
  fixedType?: TransactionType
): ParsedVoiceTransaction {
  const type: TransactionType = fixedType
    ? fixedType
    : raw.type === "income"
      ? "income"
      : "expense";
  const validCategories: readonly string[] =
    type === "income" ? INCOME_CATEGORY_NAMES : EXPENSE_CATEGORY_NAMES;

  const amountNum = Number(raw.amount);
  const amount = Number.isFinite(amountNum) && amountNum > 0 ? Math.round(amountNum) : 0;

  const category =
    typeof raw.category === "string" && validCategories.includes(raw.category)
      ? raw.category
      : "";

  const date =
    typeof raw.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.date)
      ? raw.date
      : todayISO;

  const note =
    typeof raw.note === "string" && raw.note.trim()
      ? raw.note.trim()
      : (fallbackText || "").trim();

  const transcript =
    typeof raw.transcript === "string" && raw.transcript.trim()
      ? raw.transcript.trim()
      : fallbackText?.trim();

  return { type, amount, category, date, note, transcript };
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as ParseVoiceBody;
    const text = body.text?.trim() || "";
    const audioBase64 = body.audioBase64?.trim() || "";
    const mimeType = body.mimeType?.split(";")[0]?.trim() || "audio/webm";
    const fixedType: TransactionType | undefined =
      body.fixedType === "income" || body.fixedType === "expense"
        ? body.fixedType
        : undefined;
    const todayISO =
      body.todayISO && /^\d{4}-\d{2}-\d{2}$/.test(body.todayISO)
        ? body.todayISO
        : getTodayISO();

    if (!text && !audioBase64) {
      return NextResponse.json(
        { ok: false, error: "Thiếu dữ liệu giọng nói để phân tích." },
        { status: 400 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      if (text) {
        return NextResponse.json({
          ok: true,
          source: "fallback",
          data: parseVietnameseTransactionText(text, todayISO, fixedType),
        });
      }
      return NextResponse.json(
        {
          ok: false,
          error:
            "Trình duyệt này cần ghi âm gửi lên server nhưng chưa cấu hình GEMINI_API_KEY.",
        },
        { status: 400 }
      );
    }

    const prompt = [
      "Bạn là trợ lý bóc tách giao dịch thu chi cá nhân bằng tiếng Việt.",
      `Ngày hôm nay là ${todayISO} (định dạng YYYY-MM-DD).`,
      "Hãy trích xuất thông tin giao dịch từ nội dung giọng nói và trả về JSON thuần theo đúng schema:",
      `{ "type": "expense" | "income", "amount": number, "category": string, "date": "YYYY-MM-DD", "note": string, "transcript": string }`,
      "Quy tắc bắt buộc:",
      fixedType
        ? `- Người dùng đang ở tab "${fixedType === "income" ? "Thu" : "Chi"}", nên type BẮT BUỘC phải là "${fixedType}".`
        : '- Nếu câu bắt đầu bằng "Thu" (hoặc nói về nhận tiền, lương, thưởng, bán hàng, hoàn tiền...) -> type = "income".\n- Nếu câu bắt đầu bằng "Chi" (hoặc nói về tiêu tiền, mua, ăn, uống, trả tiền...) -> type = "expense".',
      `- Nếu type = "expense", category PHẢI thuộc danh sách: ${EXPENSE_CATEGORY_NAMES.join(", ")}.`,
      `- Nếu type = "income", category PHẢI thuộc danh sách: ${INCOME_CATEGORY_NAMES.join(", ")}.`,
      '- Nếu không khớp danh mục cụ thể nhưng vẫn hiểu là khoản thu/chi hợp lệ, chọn "Khác".',
      "- amount là số nguyên VNĐ (ví dụ: 45k -> 45000, 1 triệu rưỡi -> 1500000, 2 lít -> 200000, 5 xị -> 50000). Nếu không có số tiền, trả về 0.",
      "- date tính theo ngày hôm nay nếu nói 'hôm qua', 'hôm kia', 'sáng nay', 'ngày DD/MM'... Mặc định là hôm nay.",
      "- note là nội dung 'Cái gì' ngắn gọn, tự nhiên (bỏ chữ Thu/Chi và bỏ số tiền, ví dụ 'Chi ăn phở 45k' -> note: 'Ăn phở').",
      "- transcript là câu tiếng Việt đầy đủ đã nghe được.",
      text ? `Nội dung cần phân tích: "${text}"` : "Hãy nghe file âm thanh đính kèm và phân tích.",
    ].join("\n");

    const parts: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    > = [{ text: prompt }];

    if (audioBase64) {
      parts.push({
        inlineData: {
          mimeType,
          data: audioBase64,
        },
      });
    }

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.1,
          },
        }),
      }
    );

    if (!geminiRes.ok) {
      if (text) {
        return NextResponse.json({
          ok: true,
          source: "fallback",
          data: parseVietnameseTransactionText(text, todayISO, fixedType),
        });
      }
      return NextResponse.json(
        { ok: false, error: "Không thể phân tích giọng nói qua Gemini API." },
        { status: 502 }
      );
    }

    const geminiJson = (await geminiRes.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const rawText =
      geminiJson.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";

    if (!rawText) {
      if (text) {
        return NextResponse.json({
          ok: true,
          source: "fallback",
          data: parseVietnameseTransactionText(text, todayISO, fixedType),
        });
      }
      return NextResponse.json(
        { ok: false, error: "Không nhận được kết quả phân tích từ AI." },
        { status: 502 }
      );
    }

    const parsedJson = JSON.parse(rawText) as Partial<ParsedVoiceTransaction>;
    const normalized = normalizeParsedResult(parsedJson, todayISO, text, fixedType);

    return NextResponse.json({
      ok: true,
      source: "gemini",
      data: normalized,
    });
  } catch (err) {
    console.error("parse-voice error:", err);
    return NextResponse.json(
      { ok: false, error: "Lỗi xử lý dữ liệu giọng nói." },
      { status: 500 }
    );
  }
}
