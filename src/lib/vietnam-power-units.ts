export type EvnRegion = "EVNHANOI" | "EVNNPC" | "EVNCPC" | "EVNSPC" | "EVNHCMC";

export interface PowerProvinceUnit {
  code: string;
  name: string;
  evnRegion: EvnRegion;
  mergedFrom: string[];
  npcCompanyCode?: string;
}

export const EVN_REGION_INFO: Record<
  EvnRegion,
  { label: string; shortLabel: string; portalUrl: string; customerPrefixes: string[] }
> = {
  EVNHANOI: {
    label: "EVNHANOI (TP. Hà Nội)",
    shortLabel: "EVNHANOI",
    portalUrl: "https://evnhanoi.vn",
    customerPrefixes: ["PD"],
  },
  EVNNPC: {
    label: "EVNNPC (Miền Bắc)",
    shortLabel: "EVNNPC",
    portalUrl: "https://cskh.npc.com.vn/DichVuTTCSKH/DichVuTTCSKHSPC",
    customerPrefixes: ["PA"],
  },
  EVNCPC: {
    label: "EVNCPC (Miền Trung & Tây Nguyên)",
    shortLabel: "EVNCPC",
    portalUrl: "https://cskh.cpc.vn/tra-cuu/lich-tam-ngung-cung-cap-dien",
    customerPrefixes: ["PC", "PP"],
  },
  EVNSPC: {
    label: "EVNSPC (Miền Nam)",
    shortLabel: "EVNSPC",
    portalUrl: "https://www.cskh.evnspc.vn/TraCuu/LichNgungGiamCungCapDien",
    customerPrefixes: ["PB", "PK"],
  },
  EVNHCMC: {
    label: "EVNHCMC (TP. Hồ Chí Minh)",
    shortLabel: "EVNHCMC",
    portalUrl: "https://cskh.evnhcmc.vn/TraCuu/lichMatDien",
    customerPrefixes: ["PE"],
  },
};

/**
 * Danh mục 34 đơn vị hành chính cấp tỉnh mới (Nghị quyết 202/2025/QH15)
 * ánh xạ sang Tổng công ty Điện lực EVN & danh sách các tỉnh/thành cũ hợp nhất.
 */
export const VIETNAM_POWER_PROVINCES: PowerProvinceUnit[] = [
  // EVNHANOI
  { code: "ha-noi", name: "TP. Hà Nội", evnRegion: "EVNHANOI", mergedFrom: [] },

  // EVNNPC (Miền Bắc, từ Hà Tĩnh trở ra trừ Hà Nội)
  { code: "cao-bang", name: "Cao Bằng", evnRegion: "EVNNPC", mergedFrom: [] },
  { code: "dien-bien", name: "Điện Biên", evnRegion: "EVNNPC", mergedFrom: [] },
  { code: "lai-chau", name: "Lai Châu", evnRegion: "EVNNPC", mergedFrom: [] },
  { code: "lang-son", name: "Lạng Sơn", evnRegion: "EVNNPC", mergedFrom: [] },
  { code: "nghe-an", name: "Nghệ An", evnRegion: "EVNNPC", mergedFrom: [] },
  { code: "quang-ninh", name: "Quảng Ninh", evnRegion: "EVNNPC", mergedFrom: [] },
  { code: "son-la", name: "Sơn La", evnRegion: "EVNNPC", mergedFrom: [] },
  { code: "thanh-hoa", name: "Thanh Hóa", evnRegion: "EVNNPC", mergedFrom: [] },
  { code: "ha-tinh", name: "Hà Tĩnh", evnRegion: "EVNNPC", mergedFrom: [] },
  { code: "tuyen-quang", name: "Tuyên Quang", evnRegion: "EVNNPC", mergedFrom: ["Tuyên Quang", "Hà Giang"] },
  { code: "lao-cai", name: "Lào Cai", evnRegion: "EVNNPC", mergedFrom: ["Lào Cai", "Yên Bái"] },
  { code: "thai-nguyen", name: "Thái Nguyên", evnRegion: "EVNNPC", mergedFrom: ["Thái Nguyên", "Bắc Kạn"] },
  { code: "phu-tho", name: "Phú Thọ", evnRegion: "EVNNPC", mergedFrom: ["Phú Thọ", "Vĩnh Phúc", "Hòa Bình"] },
  { code: "bac-ninh", name: "Bắc Ninh", evnRegion: "EVNNPC", mergedFrom: ["Bắc Ninh", "Bắc Giang"] },
  { code: "hai-phong", name: "TP. Hải Phòng", evnRegion: "EVNNPC", mergedFrom: ["TP. Hải Phòng", "Hải Dương"] },
  { code: "hung-yen", name: "Hưng Yên", evnRegion: "EVNNPC", mergedFrom: ["Hưng Yên", "Thái Bình"] },
  { code: "ninh-binh", name: "Ninh Bình", evnRegion: "EVNNPC", mergedFrom: ["Ninh Bình", "Hà Nam", "Nam Định"], npcCompanyCode: "PN" },

  // EVNCPC (Miền Trung & Tây Nguyên)
  { code: "hue", name: "TP. Huế", evnRegion: "EVNCPC", mergedFrom: [] },
  { code: "quang-tri", name: "Quảng Trị", evnRegion: "EVNCPC", mergedFrom: ["Quảng Trị", "Quảng Bình"] },
  { code: "da-nang", name: "TP. Đà Nẵng", evnRegion: "EVNCPC", mergedFrom: ["TP. Đà Nẵng", "Quảng Nam"] },
  { code: "quang-ngai", name: "Quảng Ngãi", evnRegion: "EVNCPC", mergedFrom: ["Quảng Ngãi", "Kon Tum"] },
  { code: "gia-lai", name: "Gia Lai", evnRegion: "EVNCPC", mergedFrom: ["Gia Lai", "Bình Định"] },
  { code: "dak-lak", name: "Đắk Lắk", evnRegion: "EVNCPC", mergedFrom: ["Đắk Lắk", "Phú Yên"] },
  { code: "khanh-hoa", name: "Khánh Hòa", evnRegion: "EVNCPC", mergedFrom: ["Khánh Hòa", "Ninh Thuận"] },

  // EVNSPC (Miền Nam trừ TP.HCM)
  { code: "lam-dong", name: "Lâm Đồng", evnRegion: "EVNSPC", mergedFrom: ["Lâm Đồng", "Đắk Nông", "Bình Thuận"] },
  { code: "dong-nai", name: "Đồng Nai", evnRegion: "EVNSPC", mergedFrom: ["Đồng Nai", "Bình Phước"] },
  { code: "tay-ninh", name: "Tây Ninh", evnRegion: "EVNSPC", mergedFrom: ["Tây Ninh", "Long An"] },
  { code: "vinh-long", name: "Vĩnh Long", evnRegion: "EVNSPC", mergedFrom: ["Vĩnh Long", "Bến Tre", "Trà Vinh"] },
  { code: "can-tho", name: "TP. Cần Thơ", evnRegion: "EVNSPC", mergedFrom: ["TP. Cần Thơ", "Sóc Trăng", "Hậu Giang"] },
  { code: "dong-thap", name: "Đồng Tháp", evnRegion: "EVNSPC", mergedFrom: ["Đồng Tháp", "Tiền Giang"] },
  { code: "an-giang", name: "An Giang", evnRegion: "EVNSPC", mergedFrom: ["An Giang", "Kiên Giang"] },
  { code: "ca-mau", name: "Cà Mau", evnRegion: "EVNSPC", mergedFrom: ["Cà Mau", "Bạc Liêu"] },

  // EVNHCMC (TP. Hồ Chí Minh)
  { code: "ho-chi-minh", name: "TP. Hồ Chí Minh", evnRegion: "EVNHCMC", mergedFrom: ["TP. Hồ Chí Minh", "Bình Dương", "Bà Rịa - Vũng Tàu"] },
];

export function findProvinceUnit(code: string): PowerProvinceUnit | undefined {
  return VIETNAM_POWER_PROVINCES.find((p) => p.code === code);
}

export function detectEvnFromCustomerCode(rawCode: string): EvnRegion | null {
  const prefix = rawCode.trim().toUpperCase().slice(0, 2);
  if (!prefix) return null;
  for (const [region, info] of Object.entries(EVN_REGION_INFO) as Array<
    [EvnRegion, (typeof EVN_REGION_INFO)[EvnRegion]]
  >) {
    if (info.customerPrefixes.includes(prefix)) return region;
  }
  return null;
}

export function normalizeVietnamese(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}
