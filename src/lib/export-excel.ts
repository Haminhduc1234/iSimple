import { Transaction } from "@/types";
import { formatVND } from "@/lib/format";

interface ExportTransactionsOptions {
  transactions: Transaction[];
  fromDate?: string;
  toDate?: string;
}

function formatDateVi(iso: string): string {
  const parts = iso.split("-");
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso;
}

function formatCompact(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? "-" : "";
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}tỷ`;
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, "")}tr`;
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)}k`;
  return `${sign}${Math.round(abs)}`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function renderFinancialChartBase64(
  transactions: Transaction[],
  totalIncome: number,
  totalExpense: number,
  subtitle: string
): string {
  const scale = 2;
  const W = 1120;
  const H = 680;
  const canvas = document.createElement("canvas");
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.scale(scale, scale);

  const balance = totalIncome - totalExpense;
  const font = `"Segoe UI", "Inter", system-ui, -apple-system, sans-serif`;

  // Background
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, W, H);

  // Header Banner
  const headerGrad = ctx.createLinearGradient(0, 0, W, 0);
  headerGrad.addColorStop(0, "#4f46e5");
  headerGrad.addColorStop(1, "#0ea5e9");
  drawRoundedRect(ctx, 24, 20, W - 48, 72, 16);
  ctx.fillStyle = headerGrad;
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.font = `700 22px ${font}`;
  ctx.fillText("BIỂU ĐỒ TÌNH HÌNH TÀI CHÍNH", 48, 52);
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  ctx.font = `500 13px ${font}`;
  ctx.fillText(subtitle, 48, 76);

  // 3 KPI Cards
  const kpis = [
    {
      label: "TỔNG THU",
      value: formatVND(totalIncome),
      bg: "#ecfdf5",
      border: "#a7f3d0",
      color: "#047857",
    },
    {
      label: "TỔNG CHI",
      value: formatVND(totalExpense),
      bg: "#fff1f2",
      border: "#fecdd3",
      color: "#be123c",
    },
    {
      label: "SỐ DƯ",
      value: `${balance < 0 ? "-" : ""}${formatVND(Math.abs(balance))}`,
      bg: balance >= 0 ? "#eff6ff" : "#fff1f2",
      border: balance >= 0 ? "#bfdbfe" : "#fecdd3",
      color: balance >= 0 ? "#1d4ed8" : "#be123c",
    },
  ];
  const cardW = (W - 48 - 32) / 3;
  kpis.forEach((k, idx) => {
    const x = 24 + idx * (cardW + 16);
    drawRoundedRect(ctx, x, 108, cardW, 74, 14);
    ctx.fillStyle = k.bg;
    ctx.fill();
    ctx.strokeStyle = k.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#64748b";
    ctx.font = `700 11px ${font}`;
    ctx.fillText(k.label, x + 20, 134);
    ctx.fillStyle = k.color;
    ctx.font = `800 22px ${font}`;
    ctx.fillText(k.value, x + 20, 166);
  });

  // Top-Left Card: Bar Chart (Tổng Thu / Tổng Chi / Số dư)
  const barCardX = 24;
  const barCardY = 200;
  const barCardW = 420;
  const barCardH = 240;
  drawRoundedRect(ctx, barCardX, barCardY, barCardW, barCardH, 16);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = "#0f172a";
  ctx.font = `700 14px ${font}`;
  ctx.fillText("So sánh Thu - Chi - Số dư", barCardX + 20, barCardY + 28);

  const barItems = [
    { label: "Tổng thu", value: totalIncome, color: "#10b981" },
    { label: "Tổng chi", value: totalExpense, color: "#f43f5e" },
    { label: "Số dư", value: Math.abs(balance), raw: balance, color: balance >= 0 ? "#3b82f6" : "#be123c" },
  ];
  const maxBar = Math.max(1, ...barItems.map((b) => b.value));
  const chartBottom = barCardY + barCardH - 36;
  const maxBarH = barCardH - 96;

  // grid lines
  ctx.strokeStyle = "#e2e8f0";
  ctx.setLineDash([4, 4]);
  for (let i = 0; i <= 3; i++) {
    const gy = chartBottom - (maxBarH * i) / 3;
    ctx.beginPath();
    ctx.moveTo(barCardX + 20, gy);
    ctx.lineTo(barCardX + barCardW - 20, gy);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  barItems.forEach((b, idx) => {
    const bw = 64;
    const gap = (barCardW - 40 - bw * 3) / 4;
    const bx = barCardX + 20 + gap + idx * (bw + gap);
    const bh = Math.max(4, (b.value / maxBar) * maxBarH);
    const by = chartBottom - bh;

    drawRoundedRect(ctx, bx, by, bw, bh, 8);
    ctx.fillStyle = b.color;
    ctx.fill();

    ctx.fillStyle = "#0f172a";
    ctx.font = `700 11px ${font}`;
    ctx.textAlign = "center";
    ctx.fillText(formatCompact(b.raw ?? b.value), bx + bw / 2, by - 7);

    ctx.fillStyle = "#475569";
    ctx.font = `600 12px ${font}`;
    ctx.fillText(b.label, bx + bw / 2, chartBottom + 20);
  });
  ctx.textAlign = "left";

  // Top-Right Card: Cumulative Line Chart
  const lineCardX = barCardX + barCardW + 16;
  const lineCardY = 200;
  const lineCardW = W - 24 - lineCardX;
  const lineCardH = 240;
  drawRoundedRect(ctx, lineCardX, lineCardY, lineCardW, lineCardH, 16);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "#e2e8f0";
  ctx.stroke();

  ctx.fillStyle = "#0f172a";
  ctx.font = `700 14px ${font}`;
  ctx.fillText("Xu hướng lũy kế theo ngày", lineCardX + 20, lineCardY + 28);

  // Legend
  const legends = [
    { label: "Thu", color: "#059669" },
    { label: "Chi", color: "#e11d48" },
    { label: "Chênh lệch", color: "#2563eb" },
  ];
  let lx = lineCardX + lineCardW - 220;
  legends.forEach((lg) => {
    ctx.fillStyle = lg.color;
    ctx.beginPath();
    ctx.arc(lx, lineCardY + 23, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#475569";
    ctx.font = `600 11px ${font}`;
    ctx.fillText(lg.label, lx + 8, lineCardY + 27);
    lx += lg.label === "Chênh lệch" ? 80 : 54;
  });

  // Group daily cumulative
  const dayMap = new Map<string, { income: number; expense: number }>();
  for (const t of transactions) {
    const prev = dayMap.get(t.date) || { income: 0, expense: 0 };
    if (t.type === "income") prev.income += t.amount;
    else prev.expense += t.amount;
    dayMap.set(t.date, prev);
  }
  const sortedDates = Array.from(dayMap.keys()).sort();
  let runInc = 0;
  let runExp = 0;
  const series = sortedDates.map((date) => {
    const d = dayMap.get(date)!;
    runInc += d.income;
    runExp += d.expense;
    return { date, income: runInc, expense: runExp, net: runInc - runExp };
  });

  const lpLeft = lineCardX + 54;
  const lpRight = lineCardX + lineCardW - 24;
  const lpTop = lineCardY + 52;
  const lpBottom = lineCardY + lineCardH - 36;
  const lpW = Math.max(10, lpRight - lpLeft);
  const lpH = Math.max(10, lpBottom - lpTop);

  const maxLine = Math.max(
    1,
    ...series.map((s) => Math.max(s.income, s.expense, s.net))
  );
  const minLine = Math.min(0, ...series.map((s) => s.net));
  const rangeLine = Math.max(1, maxLine - minLine);

  const getLX = (i: number) =>
    series.length <= 1 ? lpLeft + lpW / 2 : lpLeft + (i / (series.length - 1)) * lpW;
  const getLY = (v: number) => lpBottom - ((v - minLine) / rangeLine) * lpH;

  // horizontal grid
  ctx.strokeStyle = "#e2e8f0";
  ctx.setLineDash([4, 4]);
  for (let i = 0; i <= 3; i++) {
    const val = minLine + (rangeLine * i) / 3;
    const gy = getLY(val);
    ctx.beginPath();
    ctx.moveTo(lpLeft, gy);
    ctx.lineTo(lpRight, gy);
    ctx.stroke();
    ctx.fillStyle = "#94a3b8";
    ctx.font = `600 10px ${font}`;
    ctx.textAlign = "right";
    ctx.fillText(formatCompact(val), lpLeft - 8, gy + 3.5);
  }
  ctx.setLineDash([]);
  ctx.textAlign = "left";

  const drawSeries = (key: "income" | "expense" | "net", color: string) => {
    if (series.length === 0) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    series.forEach((s, i) => {
      const px = getLX(i);
      const py = getLY(s[key]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    if (series.length <= 25) {
      series.forEach((s, i) => {
        const px = getLX(i);
        const py = getLY(s[key]);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(px, py, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      });
    }
  };

  drawSeries("income", "#059669");
  drawSeries("expense", "#e11d48");
  drawSeries("net", "#2563eb");

  // x labels (sparse if many)
  const labelStep = Math.max(1, Math.ceil(series.length / 8));
  ctx.fillStyle = "#64748b";
  ctx.font = `600 10px ${font}`;
  ctx.textAlign = "center";
  series.forEach((s, i) => {
    if (i === 0 || i === series.length - 1 || i % labelStep === 0) {
      const [, mm, dd] = s.date.split("-");
      ctx.fillText(`${dd}/${mm}`, getLX(i), lpBottom + 18);
    }
  });
  ctx.textAlign = "left";

  // Bottom Card: Expense Breakdown by Category
  const catCardX = 24;
  const catCardY = 458;
  const catCardW = W - 48;
  const catCardH = H - catCardY - 22;
  drawRoundedRect(ctx, catCardX, catCardY, catCardW, catCardH, 16);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "#e2e8f0";
  ctx.stroke();

  ctx.fillStyle = "#0f172a";
  ctx.font = `700 14px ${font}`;
  ctx.fillText("Phân bổ chi tiêu theo danh mục", catCardX + 20, catCardY + 28);

  const catTotals = new Map<string, number>();
  for (const t of transactions) {
    if (t.type === "expense") {
      catTotals.set(t.category, (catTotals.get(t.category) || 0) + t.amount);
    }
  }
  const catEntries = Array.from(catTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  if (catEntries.length === 0) {
    ctx.fillStyle = "#94a3b8";
    ctx.font = `500 13px ${font}`;
    ctx.fillText("Không có khoản chi nào trong dữ liệu xuất.", catCardX + 20, catCardY + 72);
  } else {
    const catColors = ["#f43f5e", "#f97316", "#eab308", "#8b5cf6", "#0ea5e9", "#64748b"];
    const maxCat = Math.max(1, catEntries[0][1]);
    const barStartX = catCardX + 140;
    const barMaxW = catCardW - 300;
    const rowH = Math.min(28, (catCardH - 52) / catEntries.length);

    catEntries.forEach(([name, amt], idx) => {
      const ry = catCardY + 48 + idx * rowH;
      const pct = totalExpense > 0 ? Math.round((amt / totalExpense) * 100) : 0;

      ctx.fillStyle = "#334155";
      ctx.font = `600 12px ${font}`;
      ctx.textAlign = "right";
      ctx.fillText(name, barStartX - 14, ry + 13);

      drawRoundedRect(ctx, barStartX, ry + 2, barMaxW, 14, 7);
      ctx.fillStyle = "#f1f5f9";
      ctx.fill();

      const fillW = Math.max(6, (amt / maxCat) * barMaxW);
      drawRoundedRect(ctx, barStartX, ry + 2, fillW, 14, 7);
      ctx.fillStyle = catColors[idx % catColors.length];
      ctx.fill();

      ctx.fillStyle = "#0f172a";
      ctx.font = `700 11px ${font}`;
      ctx.textAlign = "left";
      ctx.fillText(`${formatVND(amt)} (${pct}%)`, barStartX + barMaxW + 12, ry + 13);
    });
  }

  return canvas.toDataURL("image/png").replace(/^data:image\/png;base64,/, "");
}

export async function exportTransactionsExcel({
  transactions,
  fromDate,
  toDate,
}: ExportTransactionsOptions): Promise<void> {
  if (transactions.length === 0) return;

  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "iSimple";
  workbook.created = new Date();

  let totalIncome = 0;
  let totalExpense = 0;
  for (const t of transactions) {
    if (t.type === "income") totalIncome += t.amount;
    else totalExpense += t.amount;
  }
  const balance = totalIncome - totalExpense;

  const rangeText =
    fromDate || toDate
      ? `Từ ${fromDate ? formatDateVi(fromDate) : "đầu"} đến ${toDate ? formatDateVi(toDate) : "nay"}`
      : `Toàn bộ dữ liệu (${transactions.length} giao dịch)`;
  const exportedAt = `Xuất lúc: ${new Date().toLocaleString("vi-VN")}`;

  // ====== SHEET 1: Lịch sử thu chi ======
  const sheet = workbook.addWorksheet("Lịch sử thu chi", {
    views: [{ state: "frozen", ySplit: 7 }],
  });

  // Title banner
  sheet.mergeCells("A1:H1");
  const titleCell = sheet.getCell("A1");
  titleCell.value = "BÁO CÁO LỊCH SỬ THU CHI";
  titleCell.font = { name: "Arial", size: 16, bold: true, color: { argb: "FFFFFFFF" } };
  titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4F46E5" } };
  titleCell.alignment = { vertical: "middle", horizontal: "center" };
  sheet.getRow(1).height = 34;

  sheet.mergeCells("A2:H2");
  const subCell = sheet.getCell("A2");
  subCell.value = `${rangeText}  •  ${exportedAt}`;
  subCell.font = { name: "Arial", size: 10, italic: true, color: { argb: "FF475569" } };
  subCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEF2FF" } };
  subCell.alignment = { vertical: "middle", horizontal: "center" };
  sheet.getRow(2).height = 20;

  sheet.getRow(3).height = 8;

  // Summary KPI row (rows 4 & 5)
  const kpiPairs: {
    startCol: string;
    endCol: string;
    label: string;
    value: number | string;
    bg: string;
    fg: string;
    isMoney?: boolean;
  }[] = [
    { startCol: "A", endCol: "B", label: "TỔNG THU", value: totalIncome, bg: "FFECFDF5", fg: "FF047857", isMoney: true },
    { startCol: "C", endCol: "D", label: "TỔNG CHI", value: totalExpense, bg: "FFFFF1F2", fg: "FFBE123C", isMoney: true },
    {
      startCol: "E",
      endCol: "F",
      label: "SỐ DƯ",
      value: balance,
      bg: balance >= 0 ? "FFEFF6FF" : "FFFFF1F2",
      fg: balance >= 0 ? "FF1D4ED8" : "FFBE123C",
      isMoney: true,
    },
    { startCol: "G", endCol: "H", label: "SỐ GIAO DỊCH", value: transactions.length, bg: "FFF1F5F9", fg: "FF334155" },
  ];

  sheet.getRow(4).height = 18;
  sheet.getRow(5).height = 26;
  kpiPairs.forEach((k) => {
    sheet.mergeCells(`${k.startCol}4:${k.endCol}4`);
    sheet.mergeCells(`${k.startCol}5:${k.endCol}5`);
    const lc = sheet.getCell(`${k.startCol}4`);
    lc.value = k.label;
    lc.font = { name: "Arial", size: 9, bold: true, color: { argb: "FF64748B" } };
    lc.alignment = { horizontal: "center", vertical: "middle" };
    lc.fill = { type: "pattern", pattern: "solid", fgColor: { argb: k.bg } };

    const vc = sheet.getCell(`${k.startCol}5`);
    vc.value = k.value;
    vc.font = { name: "Arial", size: 13, bold: true, color: { argb: k.fg } };
    vc.alignment = { horizontal: "center", vertical: "middle" };
    vc.fill = { type: "pattern", pattern: "solid", fgColor: { argb: k.bg } };
    if (k.isMoney) vc.numFmt = '#,##0" đ"';
  });

  sheet.getRow(6).height = 8;

  // Table header (row 7)
  const headers = [
    "Ngày",
    "Loại",
    "Danh mục",
    "Số tiền (VNĐ)",
    "Nguồn tiền",
    "Ghi chú",
    "Người tạo",
    "Người sửa",
  ];
  const headerRow = sheet.getRow(7);
  headerRow.values = headers;
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF334155" } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = {
      top: { style: "thin", color: { argb: "FFCBD5E1" } },
      bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
      left: { style: "thin", color: { argb: "FFCBD5E1" } },
      right: { style: "thin", color: { argb: "FFCBD5E1" } },
    };
  });

  // Track max width for auto-fit
  const colMaxLen = headers.map((h) => h.length);

  // Data rows
  transactions.forEach((t) => {
    const isIncome = t.type === "income";
    const rowValues = [
      formatDateVi(t.date),
      isIncome ? "Thu" : "Chi",
      t.category,
      t.amount,
      isIncome ? "" : t.fundName ? `Quỹ: ${t.fundName}` : "Khả dụng",
      t.note || "",
      t.createdByName || "",
      t.updatedByName || "",
    ];
    const row = sheet.addRow(rowValues);
    row.height = 22;

    const bgArgb = isIncome ? "FFECFDF5" : "FFFFF1F2";
    const amountColor = isIncome ? "FF047857" : "FFBE123C";

    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cell.font = {
        name: "Arial",
        size: 10,
        bold: colNumber === 2 || colNumber === 4,
        color: {
          argb:
            colNumber === 2 || colNumber === 4
              ? amountColor
              : "FF1E293B",
        },
      };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bgArgb } };
      cell.border = {
        top: { style: "thin", color: { argb: "FFE2E8F0" } },
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        left: { style: "thin", color: { argb: "FFE2E8F0" } },
        right: { style: "thin", color: { argb: "FFE2E8F0" } },
      };
      if (colNumber === 1 || colNumber === 2) {
        cell.alignment = { vertical: "middle", horizontal: "center" };
      } else if (colNumber === 4) {
        cell.numFmt = '#,##0" đ"';
        cell.alignment = { vertical: "middle", horizontal: "right" };
      } else {
        cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
      }

      const displayLen =
        colNumber === 4
          ? `${formatVND(t.amount)}`.length + 2
          : String(rowValues[colNumber - 1] ?? "").length;
      if (displayLen > colMaxLen[colNumber - 1]) {
        colMaxLen[colNumber - 1] = displayLen;
      }
    });
  });

  // Auto-filter on header row
  sheet.autoFilter = {
    from: "A7",
    to: `H${7 + transactions.length}`,
  };

  // Auto-fit column widths
  const minWidths = [13, 8, 16, 18, 18, 22, 16, 16];
  const maxWidths = [16, 12, 26, 24, 28, 48, 26, 26];
  headers.forEach((_, idx) => {
    const computed = colMaxLen[idx] + 4;
    sheet.getColumn(idx + 1).width = Math.max(minWidths[idx], Math.min(maxWidths[idx], computed));
  });

  // ====== SHEET 2: Biểu đồ tài chính ======
  const chartSheet = workbook.addWorksheet("Biểu đồ tài chính");
  chartSheet.views = [{ showGridLines: false }];
  const chartBase64 = renderFinancialChartBase64(
    transactions,
    totalIncome,
    totalExpense,
    `${rangeText}  •  ${exportedAt}`
  );
  if (chartBase64) {
    const imageId = workbook.addImage({
      base64: chartBase64,
      extension: "png",
    });
    chartSheet.addImage(imageId, {
      tl: { col: 0, row: 0 },
      ext: { width: 1008, height: 612 },
    });
  }

  // Trigger download
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const suffix =
    fromDate || toDate ? `_${fromDate || "dau"}_${toDate || "cuoi"}` : "";
  a.download = `lich-su-thu-chi${suffix}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}
