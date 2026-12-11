import { TransactionType } from "@/types";

export const EXPENSE_CATEGORY_NAMES = [
  "Ăn uống",
  "Di chuyển",
  "Mua sắm",
  "Hóa đơn",
  "Giải trí",
  "Sức khỏe",
  "Khác",
] as const;

export const INCOME_CATEGORY_NAMES = [
  "Lương",
  "Thưởng",
  "Kinh doanh",
  "Đầu tư",
  "Khác",
] as const;

export interface ParsedVoiceTransaction {
  type: TransactionType;
  amount: number;
  category: string;
  date: string;
  note: string;
  transcript?: string;
}

const INCOME_KEYWORDS = [
  "nhận",
  "lương",
  "thưởng",
  "thu nhập",
  "tiền về",
  "được cho",
  "được tặng",
  "bán hàng",
  "bán được",
  "hoàn tiền",
  "cổ tức",
  "lãi",
  "doanh thu",
];

const EXPENSE_CATEGORY_KEYWORDS: { category: string; keywords: string[] }[] = [
  {
    category: "Ăn uống",
    keywords: [
      "ăn",
      "uống",
      "phở",
      "bún",
      "cơm",
      "cháo",
      "bánh",
      "cafe",
      "cà phê",
      "trà sữa",
      "nước",
      "nhậu",
      "bia",
      "lẩu",
      "nướng",
      "đồ ăn",
      "bữa sáng",
      "bữa trưa",
      "bữa tối",
      "siêu thị",
      "chợ",
      "thịt",
      "cá",
      "rau",
    ],
  },
  {
    category: "Di chuyển",
    keywords: [
      "xăng",
      "đổ xăng",
      "grab",
      "be",
      "xanh sm",
      "taxi",
      "xe ôm",
      "gửi xe",
      "đỗ xe",
      "vé xe",
      "vé tàu",
      "vé máy bay",
      "cao tốc",
      "rửa xe",
      "sửa xe",
      "thay nhớt",
      "đi lại",
    ],
  },
  {
    category: "Mua sắm",
    keywords: [
      "mua",
      "quần",
      "áo",
      "giày",
      "dép",
      "túi",
      "mỹ phẩm",
      "son",
      "shopee",
      "lazada",
      "tiki",
      "tiktok",
      "đồ dùng",
      "gia dụng",
      "quà",
    ],
  },
  {
    category: "Hóa đơn",
    keywords: [
      "hóa đơn",
      "tiền điện",
      "tiền nước",
      "điện",
      "nước",
      "internet",
      "wifi",
      "mạng",
      "4g",
      "điện thoại",
      "tiền nhà",
      "thuê nhà",
      "phòng trọ",
      "chung cư",
      "phí quản lý",
      "gas",
      "rác",
    ],
  },
  {
    category: "Giải trí",
    keywords: [
      "xem phim",
      "rạp",
      "vé phim",
      "game",
      "nạp game",
      "du lịch",
      "khách sạn",
      "karaoke",
      "bi a",
      "bida",
      "netflix",
      "spotify",
      "chơi",
    ],
  },
  {
    category: "Sức khỏe",
    keywords: [
      "thuốc",
      "mua thuốc",
      "khám",
      "bệnh viện",
      "phòng khám",
      "bác sĩ",
      "nha khoa",
      "răng",
      "gym",
      "tập",
      "thể dục",
      "bảo hiểm",
      "y tế",
      "vitamin",
    ],
  },
];

const INCOME_CATEGORY_KEYWORDS: { category: string; keywords: string[] }[] = [
  { category: "Lương", keywords: ["lương", "ứng lương", "trả lương"] },
  { category: "Thưởng", keywords: ["thưởng", "kpi", "hoa hồng", "lì xì", "biếu"] },
  { category: "Kinh doanh", keywords: ["bán", "doanh thu", "khách trả", "chốt đơn", "buôn"] },
  { category: "Đầu tư", keywords: ["lãi", "cổ tức", "chứng khoán", "tiết kiệm", "crypto", "vàng"] },
];

function shiftISODate(baseISO: string, deltaDays: number): string {
  const [y, m, d] = baseISO.split("-").map(Number);
  if (!y || !m || !d) return baseISO;
  const dt = new Date(y, m - 1, d + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function parseDateFromText(lower: string, todayISO: string): string {
  if (lower.includes("hôm kia")) {
    return shiftISODate(todayISO, -2);
  }
  if (lower.includes("hôm qua")) {
    return shiftISODate(todayISO, -1);
  }
  const matchSlash = lower.match(/\bngày\s*(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?\b/);
  if (matchSlash) {
    const day = Number(matchSlash[1]);
    const month = Number(matchSlash[2]);
    const baseYear = Number(todayISO.slice(0, 4));
    const year = matchSlash[3]
      ? matchSlash[3].length === 2
        ? 2000 + Number(matchSlash[3])
        : Number(matchSlash[3])
      : baseYear;
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
  const matchWords = lower.match(/\bngày\s*(\d{1,2})\s*tháng\s*(\d{1,2})\b/);
  if (matchWords) {
    const day = Number(matchWords[1]);
    const month = Number(matchWords[2]);
    const year = Number(todayISO.slice(0, 4));
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
  return todayISO;
}

function parseAmountFromText(lower: string): number {
  if (/\bnửa\s*(triệu|củ)\b/.test(lower)) return 500_000;
  if (/\bnửa\s*(lít)\b/.test(lower)) return 50_000;

  // Dạng kết hợp: "1 triệu 5", "1tr5", "2 củ rưỡi", "50 nghìn", "45k", "2 lít", "5 xị"
  const compoundMillion = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:triệu|tr|củ)\s*(\d+|rưỡi)?\b/);
  if (compoundMillion) {
    const base = Number(compoundMillion[1].replace(",", "."));
    let extra = 0;
    if (compoundMillion[2] === "rưỡi") {
      extra = 500_000;
    } else if (compoundMillion[2]) {
      const tail = compoundMillion[2];
      extra = Number(tail) * Math.pow(10, 6 - tail.length);
    }
    return Math.round(base * 1_000_000 + extra);
  }

  const thousandMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:nghìn|ngàn|k|ka|ca)\s*(rưỡi)?\b/);
  if (thousandMatch) {
    const base = Number(thousandMatch[1].replace(",", "."));
    const extra = thousandMatch[2] === "rưỡi" ? 500 : 0;
    return Math.round(base * 1_000 + extra);
  }

  const litMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*lít\s*(rưỡi)?\b/);
  if (litMatch) {
    const base = Number(litMatch[1].replace(",", "."));
    const extra = litMatch[2] === "rưỡi" ? 50_000 : 0;
    return Math.round(base * 100_000 + extra);
  }

  const xiMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*xị\b/);
  if (xiMatch) {
    const base = Number(xiMatch[1].replace(",", "."));
    return Math.round(base * 10_000);
  }

  // Số có dấu chấm hoặc khoảng trắng ngăn cách hàng nghìn: 50.000, 50 000, 1.200.000
  const formattedMatch = lower.match(/\b(\d{1,3}(?:[.\s]\d{3})+)\b/);
  if (formattedMatch) {
    return Number(formattedMatch[1].replace(/[.\s]/g, ""));
  }

  // Số nguyên >= 1000 đứng độc lập (tránh nhầm với ngày/tháng)
  const plainMatches = lower.match(/\b\d{4,10}\b/g);
  if (plainMatches && plainMatches.length > 0) {
    return Number(plainMatches[0]);
  }

  return 0;
}

function cleanNoteFromVoice(rawText: string): string {
  let note = rawText.trim();
  // Bỏ tiền tố "Thu" / "Chi" ở đầu câu theo cú pháp "Thu/Chi + Cái gì + Số tiền"
  note = note.replace(/^(?:khoản\s+)?(?:thu|chi)(?=\s|$|[:.,!?-])[\s:,-]*/i, "").trim();
  // Bỏ phần số tiền + đơn vị ở cuối câu nếu còn
  note = note
    .replace(
      /(?:hết|mất|là|tổng)?\s*(?:nửa\s*(?:triệu|củ|lít)|\d+(?:[.,]\d+)?\s*(?:triệu|tr|củ|nghìn|ngàn|k|ka|ca|lít|xị)(?:\s*(?:\d+|rưỡi))?|\d{1,3}(?:[.\s]\d{3})+|\d{4,10})\s*(?:đồng|vnđ|vnd|đ)?$/i,
      ""
    )
    .trim();
  const finalNote = note || rawText.trim();
  return finalNote
    ? finalNote.charAt(0).toUpperCase() + finalNote.slice(1)
    : "";
}

export function parseVietnameseTransactionText(
  rawText: string,
  todayISO: string,
  fixedType?: TransactionType
): ParsedVoiceTransaction {
  const cleaned = rawText.trim();
  const lower = cleaned.toLowerCase();

  // Nếu đã chọn tab Thu/Chi thì dùng đúng loại đang chọn; ngược lại ưu tiên cú pháp "Thu ..." / "Chi ..."
  let type: TransactionType;
  if (fixedType) {
    type = fixedType;
  } else if (/^(?:khoản\s+)?thu(?=\s|$|[:.,!?-])/i.test(lower)) {
    type = "income";
  } else if (/^(?:khoản\s+)?chi(?=\s|$|[:.,!?-])/i.test(lower)) {
    type = "expense";
  } else if (
    /(?:^|\s)thu(?=\s|$|[:.,!?-])/i.test(lower) ||
    INCOME_KEYWORDS.some((kw) => lower.includes(kw))
  ) {
    type = "income";
  } else {
    type = "expense";
  }

  const amount = parseAmountFromText(lower);
  const date = parseDateFromText(lower, todayISO);

  const dictionary = type === "income" ? INCOME_CATEGORY_KEYWORDS : EXPENSE_CATEGORY_KEYWORDS;
  let category = "";
  for (const item of dictionary) {
    if (item.keywords.some((kw) => lower.includes(kw))) {
      category = item.category;
      break;
    }
  }
  if (!category && amount > 0) {
    category = "Khác";
  }

  const note = cleanNoteFromVoice(cleaned);

  return {
    type,
    amount,
    category,
    date,
    note,
    transcript: cleaned,
  };
}
