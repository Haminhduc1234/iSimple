import { LunarDateInfo } from "@/types";

const PI = Math.PI;
const TIMEZONE = 7; // Việt Nam (UTC+7)

const CAN = ["Giáp", "Ất", "Bính", "Đinh", "Mậu", "Kỷ", "Canh", "Tân", "Nhâm", "Quý"];
const CHI = ["Tý", "Sửu", "Dần", "Mão", "Thìn", "Tỵ", "Ngọ", "Mùi", "Thân", "Dậu", "Tuất", "Hợi"];

const CHI_HOURS = [
  "Tý (23h-1h)",
  "Sửu (1h-3h)",
  "Dần (3h-5h)",
  "Mão (5h-7h)",
  "Thìn (7h-9h)",
  "Tỵ (9h-11h)",
  "Ngọ (11h-13h)",
  "Mùi (13h-15h)",
  "Thân (15h-17h)",
  "Dậu (17h-19h)",
  "Tuất (19h-21h)",
  "Hợi (21h-23h)",
];

// Giờ Hoàng Đạo theo Chi của ngày (index 0..11)
const HOANG_DAO_HOURS: Record<number, number[]> = {
  0: [0, 1, 3, 6, 8, 9], // Tý, Ngọ
  6: [0, 1, 3, 6, 8, 9],
  1: [2, 3, 5, 8, 10, 11], // Sửu, Mùi
  7: [2, 3, 5, 8, 10, 11],
  2: [0, 1, 4, 5, 7, 10], // Dần, Thân
  8: [0, 1, 4, 5, 7, 10],
  3: [0, 2, 3, 6, 7, 9], // Mão, Dậu
  9: [0, 2, 3, 6, 7, 9],
  4: [2, 4, 5, 8, 9, 11], // Thìn, Tuất
  10: [2, 4, 5, 8, 9, 11],
  5: [1, 4, 6, 7, 10, 11], // Tỵ, Hợi
  11: [1, 4, 6, 7, 10, 11],
};

// Ngày Hoàng Đạo theo tháng âm lịch (1..12) -> các Chi tốt
const HOANG_DAO_DAYS_BY_MONTH: Record<number, number[]> = {
  1: [0, 1, 5, 7],
  7: [0, 1, 5, 7],
  2: [2, 3, 7, 9],
  8: [2, 3, 7, 9],
  3: [4, 5, 9, 11],
  9: [4, 5, 9, 11],
  4: [6, 7, 11, 1],
  10: [6, 7, 11, 1],
  5: [8, 9, 1, 3],
  11: [8, 9, 1, 3],
  6: [10, 11, 3, 5],
  12: [10, 11, 3, 5],
};

const SOLAR_HOLIDAYS: Record<string, string> = {
  "1-1": "Tết Dương lịch",
  "14-2": "Lễ Tình nhân (Valentine)",
  "8-3": "Quốc tế Phụ nữ",
  "30-4": "Giải phóng miền Nam",
  "1-5": "Quốc tế Lao động",
  "1-6": "Quốc tế Thiếu nhi",
  "2-9": "Quốc khánh Việt Nam",
  "20-10": "Phụ nữ Việt Nam",
  "20-11": "Nhà giáo Việt Nam",
  "24-12": "Lễ Giáng sinh",
};

const LUNAR_HOLIDAYS: Record<string, string> = {
  "1-1": "Mùng 1 Tết Nguyên Đán",
  "2-1": "Mùng 2 Tết Nguyên Đán",
  "3-1": "Mùng 3 Tết Nguyên Đán",
  "15-1": "Rằm tháng Giêng (Tết Nguyên Tiêu)",
  "10-3": "Giỗ Tổ Hùng Vương",
  "15-4": "Lễ Phật Đản",
  "5-5": "Tết Đoan Ngọ",
  "15-7": "Lễ Vu Lan",
  "15-8": "Tết Trung Thu",
  "23-12": "Ông Công Ông Táo",
};

function INT(d: number): number {
  return Math.floor(d);
}

export function jdFromDate(dd: number, mm: number, yy: number): number {
  const a = INT((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;
  let jd =
    dd +
    INT((153 * m + 2) / 5) +
    365 * y +
    INT(y / 4) -
    INT(y / 100) +
    INT(y / 400) -
    32045;
  if (jd < 2299161) {
    jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - 32083;
  }
  return jd;
}

export function jdToDate(jd: number): [number, number, number] {
  let a: number, b: number, c: number;
  if (jd > 2299160) {
    a = jd + 32044;
    b = INT((4 * a + 3) / 146097);
    c = a - INT((b * 146097) / 4);
  } else {
    b = 0;
    c = jd + 32082;
  }
  const d = INT((4 * c + 3) / 1461);
  const e = c - INT((1461 * d) / 4);
  const m = INT((5 * e + 2) / 153);
  const day = e - INT((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * INT(m / 10);
  const year = b * 100 + d - 4800 + INT(m / 10);
  return [day, month, year];
}

function getNewMoonDay(k: number, timeZone: number): number {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const dr = PI / 180;
  let Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  Jd1 = Jd1 + 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
  C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
  C1 = C1 - 0.0004 * Math.sin(dr * 3 * Mpr);
  C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
  C1 = C1 - 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
  C1 = C1 - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
  C1 = C1 + 0.001 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
  let deltat: number;
  if (T < -11) {
    deltat = 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3;
  } else {
    deltat = -0.000278 + 0.000265 * T + 0.000262 * T2;
  }
  const JdNew = Jd1 + C1 - deltat;
  return INT(JdNew + 0.5 + timeZone / 24);
}

function getSunLongitude(jdn: number, timeZone: number): number {
  const T = (jdn - 2451545.5 - timeZone / 24) / 36525;
  const T2 = T * T;
  const dr = PI / 180;
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
  DL = DL + (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M);
  let L = L0 + DL;
  L = L * dr;
  L = L - PI * 2 * INT(L / (PI * 2));
  return INT((L / PI) * 6);
}

function getLunarMonth11(yy: number, timeZone: number): number {
  const off = jdFromDate(31, 12, yy) - 2415021;
  const k = INT(off / 29.530588853);
  let nm = getNewMoonDay(k, timeZone);
  const sunLong = getSunLongitude(nm, timeZone);
  if (sunLong >= 9) {
    nm = getNewMoonDay(k - 1, timeZone);
  }
  return nm;
}

function getLeapMonthOffset(a11: number, timeZone: number): number {
  const k = INT((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let last = 0;
  let i = 1;
  let arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
  do {
    last = arc;
    i++;
    arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
  } while (arc !== last && i < 14);
  return i - 1;
}

export function convertSolar2Lunar(
  dd: number,
  mm: number,
  yy: number,
  timeZone = TIMEZONE
): [number, number, number, boolean] {
  const dayNumber = jdFromDate(dd, mm, yy);
  const k = INT((dayNumber - 2415021.076998695) / 29.530588853);
  let monthStart = getNewMoonDay(k + 1, timeZone);
  if (monthStart > dayNumber) {
    monthStart = getNewMoonDay(k, timeZone);
  }
  let a11 = getLunarMonth11(yy, timeZone);
  let b11 = a11;
  let lunarYear: number;
  if (a11 >= monthStart) {
    lunarYear = yy;
    a11 = getLunarMonth11(yy - 1, timeZone);
  } else {
    lunarYear = yy + 1;
    b11 = getLunarMonth11(yy + 1, timeZone);
  }
  const lunarDay = dayNumber - monthStart + 1;
  const diff = INT((monthStart - a11) / 29);
  let lunarLeap = false;
  let lunarMonth = diff + 11;
  if (b11 - a11 > 365) {
    const leapMonthDiff = getLeapMonthOffset(a11, timeZone);
    if (diff >= leapMonthDiff) {
      lunarMonth = diff + 10;
      if (diff === leapMonthDiff) {
        lunarLeap = true;
      }
    }
  }
  if (lunarMonth > 12) {
    lunarMonth = lunarMonth - 12;
  }
  if (lunarMonth >= 11 && diff < 4) {
    lunarYear -= 1;
  }
  return [lunarDay, lunarMonth, lunarYear, lunarLeap];
}

export function convertLunar2Solar(
  lunarDay: number,
  lunarMonth: number,
  lunarYear: number,
  lunarLeap = false,
  timeZone = TIMEZONE
): [number, number, number] {
  let a11: number, b11: number;
  if (lunarMonth < 11) {
    a11 = getLunarMonth11(lunarYear - 1, timeZone);
    b11 = getLunarMonth11(lunarYear, timeZone);
  } else {
    a11 = getLunarMonth11(lunarYear, timeZone);
    b11 = getLunarMonth11(lunarYear + 1, timeZone);
  }
  let off = lunarMonth - 11;
  if (off < 0) {
    off += 12;
  }
  if (b11 - a11 > 365) {
    const leapOff = getLeapMonthOffset(a11, timeZone);
    let leapMonth = leapOff - 2;
    if (leapMonth < 0) {
      leapMonth += 12;
    }
    if (lunarLeap && lunarMonth !== leapMonth) {
      return [0, 0, 0];
    } else if (lunarLeap || off >= leapOff) {
      off += 1;
    }
  }
  const k = INT(0.5 + (a11 - 2415021.076998695) / 29.530588853);
  const monthStart = getNewMoonDay(k + off, timeZone);
  return jdToDate(monthStart + lunarDay - 1);
}

export function getHolidayName(
  dd: number,
  mm: number,
  lunarDay: number,
  lunarMonth: number,
  isLeap: boolean
): { solarHoliday?: string; lunarHoliday?: string } {
  const solarHoliday = SOLAR_HOLIDAYS[`${dd}-${mm}`];
  const lunarHoliday = !isLeap ? LUNAR_HOLIDAYS[`${lunarDay}-${lunarMonth}`] : undefined;
  return { solarHoliday, lunarHoliday };
}

export function getLunarDateInfo(dd: number, mm: number, yy: number): LunarDateInfo {
  const [lunarDay, lunarMonth, lunarYear, isLeap] = convertSolar2Lunar(dd, mm, yy);
  const jd = jdFromDate(dd, mm, yy);

  const canYear = CAN[(lunarYear + 6) % 10];
  const chiYear = CHI[(lunarYear + 8) % 12];
  const canChiYear = `${canYear} ${chiYear}`;

  const canMonthIndex = (lunarYear * 12 + lunarMonth + 3) % 10;
  const chiMonthIndex = (lunarMonth + 1) % 12;
  const canChiMonth = `${CAN[canMonthIndex]} ${CHI[chiMonthIndex]}`;

  const canDayIndex = (jd + 9) % 10;
  const chiDayIndex = (jd + 1) % 12;
  const canChiDay = `${CAN[canDayIndex]} ${CHI[chiDayIndex]}`;

  const gioHoangDaoIndices = HOANG_DAO_HOURS[chiDayIndex] || [];
  const gioHoangDao = gioHoangDaoIndices.map((idx) => CHI_HOURS[idx]);

  const hoangDaoChiList = HOANG_DAO_DAYS_BY_MONTH[lunarMonth] || [];
  const isHoangDaoDay = hoangDaoChiList.includes(chiDayIndex);

  const { solarHoliday, lunarHoliday } = getHolidayName(dd, mm, lunarDay, lunarMonth, isLeap);

  return {
    lunarDay,
    lunarMonth,
    lunarYear,
    isLeap,
    jd,
    canChiYear,
    canChiMonth,
    canChiDay,
    gioHoangDao,
    solarHoliday,
    lunarHoliday,
    isHoangDaoDay,
  };
}

export function getWeekdayNameVi(date: Date): string {
  const names = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
  return names[date.getDay()];
}

export function doesEventOccurOnDate(
  ev: {
    date: string;
    isSolarRecurring?: boolean;
    isLunarRecurring?: boolean;
    lunarDay?: number;
    lunarMonth?: number;
  },
  dateISO: string,
  lunarInfo?: { lunarDay: number; lunarMonth: number; isLeap: boolean }
): boolean {
  if (ev.date === dateISO) return true;
  if (ev.isSolarRecurring && ev.date.length === 10 && dateISO.length === 10) {
    if (ev.date.slice(5) === dateISO.slice(5)) return true;
  }
  if (ev.isLunarRecurring && ev.lunarDay && ev.lunarMonth) {
    let info = lunarInfo;
    if (!info) {
      const [y, m, d] = dateISO.split("-").map(Number);
      if (!y || !m || !d) return false;
      const [ld, lm, , isLeap] = convertSolar2Lunar(d, m, y);
      info = { lunarDay: ld, lunarMonth: lm, isLeap };
    }
    if (!info.isLeap && info.lunarDay === ev.lunarDay && info.lunarMonth === ev.lunarMonth) {
      return true;
    }
  }
  return false;
}
