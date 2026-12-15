import * as XLSX from "xlsx";
import { jsPDF as JsPdfClass } from "jspdf";
import PptxGenJS from "pptxgenjs";
import { formatDateTime, formatShortDate } from "../data/demoReports";
import { getOperatorDisplayName } from "../i18n";
import type { TranslationBundle } from "../i18n";
import type {
  AiFinalReportDeck,
  EntryType,
  FieldReport,
  Language,
} from "../types";

interface ExportReportsParams {
  reports: FieldReport[];
  entryType: EntryType;
  heading: string;
  lang: Language;
  t: TranslationBundle;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getFileSlug(entryType: EntryType): string {
  const datePart = new Date().toISOString().slice(0, 10);
  return `office-${entryType}-reports-${datePart}`;
}

function buildRows(reports: FieldReport[], lang: Language, t: TranslationBundle) {
  return reports.map((r, idx) => ({
    sNo: idx + 1,
    refNo: r.fileNumber || "-",
    section: getOperatorDisplayName(r.operator, lang),
    department: r.location,
    workType: t.workType[r.workType],
    details: r.details,
    workRecordedDate: r.workRecordedDate
      ? formatShortDate(r.workRecordedDate, lang)
      : "-",
    workCheckMeasuredDate: r.workCheckMeasuredDate
      ? formatShortDate(r.workCheckMeasuredDate, lang)
      : "-",
    qaQcDate: r.qaQcDate ? formatShortDate(r.qaQcDate, lang) : "-",
    status: t.status[r.status],
    logged: formatDateTime(r.timestamp, lang),
  }));
}

function escapeFormulaString(value: string): string {
  return value.replace(/"/g, '""');
}

function setFormulaCell(
  ws: XLSX.WorkSheet,
  addr: string,
  formula: string,
  cachedValue: number,
  numFmt?: string
): void {
  ws[addr] = {
    t: "n",
    v: cachedValue,
    f: formula,
    ...(numFmt ? { z: numFmt } : {}),
  };
}

function appendCategoryFormulaSummary(
  ws: XLSX.WorkSheet,
  existingRowsCount: number,
  dataRowCount: number,
  pendingCount: number,
  inProgressCount: number,
  completedCount: number,
  lang: Language,
  t: TranslationBundle
): void {
  if (dataRowCount <= 0) return;

  const startDataRow = 5;
  const endDataRow = 4 + dataRowCount;
  const headerRow = existingRowsCount + 2; // 1-indexed (leaves 1 blank row)
  const totalRow = headerRow + 1;
  const pendingRow = headerRow + 2;
  const inProgressRow = headerRow + 3;
  const completedRow = headerRow + 4;

  XLSX.utils.sheet_add_aoa(
    ws,
    [
      [
        lang === "te" ? "ఆటో-లెక్కింపు సారాంశం" : "Auto-Calculated Summary",
        lang === "te" ? "సంఖ్య" : "Count",
        lang === "te" ? "శాతం %" : "Share %",
      ],
      [t.statTotal ? (lang === "te" ? "మొత్తం ఎంట్రీలు" : "Total Entries") : "Total", dataRowCount, 1],
      [t.statPending, pendingCount, dataRowCount > 0 ? pendingCount / dataRowCount : 0],
      [t.statInProgress, inProgressCount, dataRowCount > 0 ? inProgressCount / dataRowCount : 0],
      [t.statCompleted, completedCount, dataRowCount > 0 ? completedCount / dataRowCount : 0],
    ],
    { origin: `A${headerRow}` }
  );

  setFormulaCell(ws, `B${totalRow}`, `COUNT(A${startDataRow}:A${endDataRow})`, dataRowCount);
  setFormulaCell(ws, `C${totalRow}`, `IF(B${totalRow}>0,B${totalRow}/B${totalRow},0)`, 1, "0.0%");

  setFormulaCell(
    ws,
    `B${pendingRow}`,
    `COUNTIF(J${startDataRow}:J${endDataRow},"${escapeFormulaString(t.status.pending)}")`,
    pendingCount
  );
  setFormulaCell(
    ws,
    `C${pendingRow}`,
    `IF(B${totalRow}>0,B${pendingRow}/B${totalRow},0)`,
    dataRowCount > 0 ? pendingCount / dataRowCount : 0,
    "0.0%"
  );

  setFormulaCell(
    ws,
    `B${inProgressRow}`,
    `COUNTIF(J${startDataRow}:J${endDataRow},"${escapeFormulaString(t.status.in_progress)}")`,
    inProgressCount
  );
  setFormulaCell(
    ws,
    `C${inProgressRow}`,
    `IF(B${totalRow}>0,B${inProgressRow}/B${totalRow},0)`,
    dataRowCount > 0 ? inProgressCount / dataRowCount : 0,
    "0.0%"
  );

  setFormulaCell(
    ws,
    `B${completedRow}`,
    `COUNTIF(J${startDataRow}:J${endDataRow},"${escapeFormulaString(t.status.completed)}")`,
    completedCount
  );
  setFormulaCell(
    ws,
    `C${completedRow}`,
    `IF(B${totalRow}>0,B${completedRow}/B${totalRow},0)`,
    dataRowCount > 0 ? completedCount / dataRowCount : 0,
    "0.0%"
  );
}

export function exportReportsToExcel({
  reports,
  entryType,
  heading,
  lang,
  t,
}: ExportReportsParams): void {
  const rows = buildRows(reports, lang, t);
  const pendingCount = reports.filter((r) => r.status === "pending").length;
  const inProgressCount = reports.filter((r) => r.status === "in_progress").length;
  const completedCount = reports.filter((r) => r.status === "completed").length;

  const sheetData: Array<Array<string | number>> = [
    [t.deptBanner],
    [
      `${t.brandTitle} — ${heading}  |  ${t.printGeneratedOn}: ${formatDateTime(new Date().toISOString(), lang)}`,
      "",
      t.printSummaryLine(reports.length, pendingCount, inProgressCount, completedCount),
    ],
    [],
    [
      t.printColSNo,
      t.printColRefNo,
      t.printColSection,
      t.printColDept,
      t.printColWorkType,
      t.printColDetails,
      t.lblWorkRecordedDate,
      t.lblWorkCheckMeasuredDate,
      t.lblQaQcDate,
      t.printColStatus,
      t.printColLogged,
    ],
    ...rows.map((row) => [
      row.sNo,
      row.refNo,
      row.section,
      row.department,
      row.workType,
      row.details,
      row.workRecordedDate,
      row.workCheckMeasuredDate,
      row.qaQcDate,
      row.status,
      row.logged,
    ]),
  ];

  const worksheet = XLSX.utils.aoa_to_sheet(sheetData);
  appendCategoryFormulaSummary(
    worksheet,
    sheetData.length,
    rows.length,
    pendingCount,
    inProgressCount,
    completedCount,
    lang,
    t
  );
  worksheet["!cols"] = [
    { wch: 24 },
    { wch: 24 },
    { wch: 22 },
    { wch: 22 },
    { wch: 18 },
    { wch: 46 },
    { wch: 16 },
    { wch: 18 },
    { wch: 14 },
    { wch: 14 },
    { wch: 20 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Reports");
  XLSX.writeFile(workbook, `${getFileSlug(entryType)}.xlsx`);
}

export function exportReportsToWord({
  reports,
  entryType,
  heading,
  lang,
  t,
}: ExportReportsParams): void {
  const rows = buildRows(reports, lang, t);
  const pendingCount = reports.filter((r) => r.status === "pending").length;
  const inProgressCount = reports.filter((r) => r.status === "in_progress").length;
  const completedCount = reports.filter((r) => r.status === "completed").length;
  const generatedStr = formatDateTime(new Date().toISOString(), lang);
  const summaryStr = t.printSummaryLine(
    reports.length,
    pendingCount,
    inProgressCount,
    completedCount
  );

  const tableRowsHtml = rows
    .map(
      (row) => `
      <tr>
        <td style="text-align:center;">${row.sNo}</td>
        <td>${escapeHtml(row.refNo)}</td>
        <td>${escapeHtml(row.section)}</td>
        <td>${escapeHtml(row.department)}</td>
        <td>${escapeHtml(row.workType)}</td>
        <td>${escapeHtml(row.details)}</td>
        <td style="white-space:nowrap;">${escapeHtml(row.workRecordedDate)}</td>
        <td style="white-space:nowrap;">${escapeHtml(row.workCheckMeasuredDate)}</td>
        <td style="white-space:nowrap;">${escapeHtml(row.qaQcDate)}</td>
        <td style="white-space:nowrap;font-weight:600;">${escapeHtml(row.status)}</td>
        <td style="white-space:nowrap;">${escapeHtml(row.logged)}</td>
      </tr>`
    )
    .join("");

  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40"
      lang="${lang}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(heading)}</title>
<style>
  @page {
    size: A4 landscape;
    margin: 12mm;
  }
  body {
    font-family: "Noto Sans Telugu", "Calibri", "Arial", sans-serif;
    color: #0f172a;
    font-size: 10pt;
    margin: 0;
  }
  h1 {
    font-size: 14pt;
    margin: 0 0 4px 0;
    color: #0f172a;
  }
  .meta {
    font-size: 9pt;
    color: #475569;
    margin-bottom: 12px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    table-layout: auto;
  }
  th, td {
    border: 1px solid #cbd5e1;
    padding: 5px 6px;
    text-align: left;
    vertical-align: top;
    font-size: 8.5pt;
  }
  th {
    background-color: #f1f5f9;
    color: #0f172a;
    font-weight: 700;
  }
</style>
</head>
<body>
  <div class="meta" style="margin-bottom:4px;font-weight:600;color:#1e293b;">${escapeHtml(t.deptBanner)}</div>
  <h1>${escapeHtml(t.brandTitle)} — ${escapeHtml(heading)}</h1>
  <div class="meta">
    ${escapeHtml(t.printGeneratedOn)}: ${escapeHtml(generatedStr)} &nbsp;|&nbsp; ${escapeHtml(summaryStr)}
  </div>
  <table>
    <thead>
      <tr>
        <th>${escapeHtml(t.printColSNo)}</th>
        <th>${escapeHtml(t.printColRefNo)}</th>
        <th>${escapeHtml(t.printColSection)}</th>
        <th>${escapeHtml(t.printColDept)}</th>
        <th>${escapeHtml(t.printColWorkType)}</th>
        <th>${escapeHtml(t.printColDetails)}</th>
        <th>${escapeHtml(t.lblWorkRecordedDate)}</th>
        <th>${escapeHtml(t.lblWorkCheckMeasuredDate)}</th>
        <th>${escapeHtml(t.lblQaQcDate)}</th>
        <th>${escapeHtml(t.printColStatus)}</th>
        <th>${escapeHtml(t.printColLogged)}</th>
      </tr>
    </thead>
    <tbody>
      ${tableRowsHtml}
    </tbody>
  </table>
</body>
</html>`;

  const blob = new Blob(["\uFEFF" + html], {
    type: "application/msword;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${getFileSlug(entryType)}.doc`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const CATEGORY_SHEETS: Array<{ key: EntryType; sheetName: string }> = [
  { key: "report", sheetName: "Reports" },
  { key: "file", sheetName: "Bill_Files" },
  { key: "mb", sheetName: "MBs" },
  { key: "eoat", sheetName: "EOAT_Agreements" },
  { key: "letter", sheetName: "Letters_CL_EL" },
  { key: "estimate", sheetName: "Estimates_TS" },
  { key: "nomination", sheetName: "Nominations_WO" },
  { key: "tender", sheetName: "Tenders_LOA" },
  { key: "court", sheetName: "Court_Files" },
  { key: "rti", sheetName: "RTI_Files" },
  { key: "grievance", sheetName: "Grievance_Files" },
];

export interface StructuredExcelSheet {
  sheetName: string;
  headers: string[];
  rows: string[][];
}

function sanitizeSheetName(raw: string, used: Set<string>): string {
  const cleaned = raw.replace(/[\\/?*[\]:]/g, "_").trim() || "Sheet";
  let candidate = cleaned.slice(0, 31);
  let counter = 2;
  while (used.has(candidate)) {
    const suffix = `_${counter}`;
    candidate = `${cleaned.slice(0, 31 - suffix.length)}${suffix}`;
    counter += 1;
  }
  used.add(candidate);
  return candidate;
}

export function buildAllCategoriesWorkbookBuffer({
  reports,
  sectionLabel,
  lang,
  t,
}: {
  reports: FieldReport[];
  sectionLabel: string;
  lang: Language;
  t: TranslationBundle;
}): ArrayBuffer {
  const workbook = createAllCategoriesWorkbook({
    reports,
    sectionLabel,
    lang,
    t,
  });
  return XLSX.write(workbook, {
    type: "array",
    bookType: "xlsx",
    cellStyles: true,
  }) as ArrayBuffer;
}

export function exportAllCategoriesWorkbook({
  reports,
  sectionLabel,
  lang,
  t,
}: {
  reports: FieldReport[];
  sectionLabel: string;
  lang: Language;
  t: TranslationBundle;
}): void {
  const workbook = createAllCategoriesWorkbook({
    reports,
    sectionLabel,
    lang,
    t,
  });
  const datePart = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(workbook, `office-register-${datePart}.xlsx`, {
    bookType: "xlsx",
    cellStyles: true,
  });
}

function createAllCategoriesWorkbook({
  reports,
  sectionLabel,
  lang,
  t,
}: {
  reports: FieldReport[];
  sectionLabel: string;
  lang: Language;
  t: TranslationBundle;
}): XLSX.WorkBook {
  const workbook = XLSX.utils.book_new();
  const usedNames = new Set<string>();
  const generatedAt = formatDateTime(new Date().toISOString(), lang);

  const categoryLabels: Record<EntryType, string> = {
    report: t.tabReports,
    file: t.tabFiles,
    mb: t.tabMbs,
    eoat: t.tabEoat,
    letter: t.tabLetters,
    estimate: t.tabEstimates,
    nomination: t.tabNominations,
    tender: t.tabTenders,
    court: t.tabCourt,
    rti: t.tabRti,
    grievance: t.tabGrievance,
  };

  // Reserve "Summary" sheet name first, build category sheets first so Summary can link cross-sheet formulas
  const summarySheetName = sanitizeSheetName("Summary", usedNames);
  const categorySheetMeta: Array<{
    key: EntryType;
    sheetName: string | null;
    count: number;
    pending: number;
    inProgress: number;
    completed: number;
  }> = [];
  const builtCategorySheets: Array<{ name: string; ws: XLSX.WorkSheet }> = [];

  for (const cat of CATEGORY_SHEETS) {
    const catItems = reports.filter((r) => r.entryType === cat.key);
    const pendingCount = catItems.filter((r) => r.status === "pending").length;
    const inProgressCount = catItems.filter((r) => r.status === "in_progress").length;
    const completedCount = catItems.filter((r) => r.status === "completed").length;

    if (catItems.length === 0) {
      categorySheetMeta.push({
        key: cat.key,
        sheetName: null,
        count: 0,
        pending: 0,
        inProgress: 0,
        completed: 0,
      });
      continue;
    }

    const actualSheetName = sanitizeSheetName(cat.sheetName, usedNames);
    const rows = buildRows(catItems, lang, t);
    const aoa: Array<Array<string | number>> = [
      [t.deptBanner],
      [`${t.brandTitle} — ${categoryLabels[cat.key]} (${catItems.length})  |  ${t.printGeneratedOn}: ${generatedAt}`],
      [],
      [
        t.printColSNo,
        t.printColRefNo,
        t.printColSection,
        t.printColDept,
        t.printColWorkType,
        t.printColDetails,
        t.lblWorkRecordedDate,
        t.lblWorkCheckMeasuredDate,
        t.lblQaQcDate,
        t.printColStatus,
        t.printColLogged,
      ],
      ...rows.map((row) => [
        row.sNo,
        row.refNo,
        row.section,
        row.department,
        row.workType,
        row.details,
        row.workRecordedDate,
        row.workCheckMeasuredDate,
        row.qaQcDate,
        row.status,
        row.logged,
      ]),
    ];

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    appendCategoryFormulaSummary(
      ws,
      aoa.length,
      rows.length,
      pendingCount,
      inProgressCount,
      completedCount,
      lang,
      t
    );
    ws["!cols"] = [
      { wch: 24 },
      { wch: 24 },
      { wch: 22 },
      { wch: 22 },
      { wch: 18 },
      { wch: 46 },
      { wch: 16 },
      { wch: 18 },
      { wch: 14 },
      { wch: 14 },
      { wch: 20 },
    ];

    builtCategorySheets.push({ name: actualSheetName, ws });
    categorySheetMeta.push({
      key: cat.key,
      sheetName: actualSheetName,
      count: catItems.length,
      pending: pendingCount,
      inProgress: inProgressCount,
      completed: completedCount,
    });
  }

  // Build Summary Sheet with live cross-sheet formulas
  const totalPending = reports.filter((r) => r.status === "pending").length;
  const totalInProgress = reports.filter((r) => r.status === "in_progress").length;
  const totalCompleted = reports.filter((r) => r.status === "completed").length;

  const summaryRows: Array<Array<string | number>> = [
    [t.deptBanner],
    [`${t.brandTitle} — ${sectionLabel}  |  ${t.printGeneratedOn}: ${generatedAt}`],
    [],
    [
      lang === "te" ? "వర్గం" : "Category",
      lang === "te" ? "మొత్తం" : "Total",
      t.statPending,
      t.statInProgress,
      t.statCompleted,
      lang === "te" ? "పూర్తి %" : "Completion %",
    ],
  ];

  const catStartRow = 5;
  for (const meta of categorySheetMeta) {
    const pct = meta.count > 0 ? meta.completed / meta.count : 0;
    summaryRows.push([
      categoryLabels[meta.key],
      meta.count,
      meta.pending,
      meta.inProgress,
      meta.completed,
      pct,
    ]);
  }
  const catEndRow = catStartRow + categorySheetMeta.length - 1;
  const grandTotalRow = catEndRow + 1;

  summaryRows.push([
    lang === "te" ? "మొత్తం అన్ని వర్గాలు" : "Grand Total",
    reports.length,
    totalPending,
    totalInProgress,
    totalCompleted,
    reports.length > 0 ? totalCompleted / reports.length : 0,
  ]);

  // Section breakdown
  const sectionMap = new Map<string, FieldReport[]>();
  for (const r of reports) {
    const list = sectionMap.get(r.operator) ?? [];
    list.push(r);
    sectionMap.set(r.operator, list);
  }

  const sectionEntries = Array.from(sectionMap.entries()).sort(
    (a, b) => b[1].length - a[1].length
  );
  let secStartRow = 0;
  let secEndRow = 0;
  let secTotalRow = 0;

  if (sectionEntries.length > 0) {
    summaryRows.push([]);
    summaryRows.push([
      t.printColSection,
      lang === "te" ? "మొత్తం" : "Total",
      t.statPending,
      t.statInProgress,
      t.statCompleted,
      lang === "te" ? "పూర్తి %" : "Completion %",
    ]);
    secStartRow = summaryRows.length + 1;
    for (const [sec, list] of sectionEntries) {
      const p = list.filter((r) => r.status === "pending").length;
      const ip = list.filter((r) => r.status === "in_progress").length;
      const c = list.filter((r) => r.status === "completed").length;
      summaryRows.push([
        getOperatorDisplayName(sec, lang),
        list.length,
        p,
        ip,
        c,
        list.length > 0 ? c / list.length : 0,
      ]);
    }
    secEndRow = summaryRows.length;
    secTotalRow = secEndRow + 1;
    summaryRows.push([
      lang === "te" ? "సెక్షన్ల మొత్తం" : "Sections Total",
      reports.length,
      totalPending,
      totalInProgress,
      totalCompleted,
      reports.length > 0 ? totalCompleted / reports.length : 0,
    ]);
  }

  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);

  // Inject live Excel formulas into Category rows of Summary
  categorySheetMeta.forEach((meta, idx) => {
    const r = catStartRow + idx;
    const pct = meta.count > 0 ? meta.completed / meta.count : 0;
    if (meta.sheetName) {
      const escapedSheet = meta.sheetName.replace(/'/g, "''");
      const endDataRow = 4 + meta.count;
      setFormulaCell(
        summarySheet,
        `B${r}`,
        `COUNT('${escapedSheet}'!A5:A${endDataRow})`,
        meta.count
      );
      setFormulaCell(
        summarySheet,
        `C${r}`,
        `COUNTIF('${escapedSheet}'!J5:J${endDataRow},"${escapeFormulaString(t.status.pending)}")`,
        meta.pending
      );
      setFormulaCell(
        summarySheet,
        `D${r}`,
        `COUNTIF('${escapedSheet}'!J5:J${endDataRow},"${escapeFormulaString(t.status.in_progress)}")`,
        meta.inProgress
      );
      setFormulaCell(
        summarySheet,
        `E${r}`,
        `COUNTIF('${escapedSheet}'!J5:J${endDataRow},"${escapeFormulaString(t.status.completed)}")`,
        meta.completed
      );
    }
    setFormulaCell(summarySheet, `F${r}`, `IF(B${r}>0,E${r}/B${r},0)`, pct, "0.0%");
  });

  // Grand Total row formulas
  setFormulaCell(
    summarySheet,
    `B${grandTotalRow}`,
    `SUM(B${catStartRow}:B${catEndRow})`,
    reports.length
  );
  setFormulaCell(
    summarySheet,
    `C${grandTotalRow}`,
    `SUM(C${catStartRow}:C${catEndRow})`,
    totalPending
  );
  setFormulaCell(
    summarySheet,
    `D${grandTotalRow}`,
    `SUM(D${catStartRow}:D${catEndRow})`,
    totalInProgress
  );
  setFormulaCell(
    summarySheet,
    `E${grandTotalRow}`,
    `SUM(E${catStartRow}:E${catEndRow})`,
    totalCompleted
  );
  setFormulaCell(
    summarySheet,
    `F${grandTotalRow}`,
    `IF(B${grandTotalRow}>0,E${grandTotalRow}/B${grandTotalRow},0)`,
    reports.length > 0 ? totalCompleted / reports.length : 0,
    "0.0%"
  );

  // Section breakdown row & total formulas
  if (sectionEntries.length > 0) {
    sectionEntries.forEach(([, list], idx) => {
      const r = secStartRow + idx;
      const c = list.filter((item) => item.status === "completed").length;
      setFormulaCell(summarySheet, `B${r}`, `SUM(C${r}:E${r})`, list.length);
      setFormulaCell(
        summarySheet,
        `F${r}`,
        `IF(B${r}>0,E${r}/B${r},0)`,
        list.length > 0 ? c / list.length : 0,
        "0.0%"
      );
    });

    setFormulaCell(
      summarySheet,
      `B${secTotalRow}`,
      `SUM(B${secStartRow}:B${secEndRow})`,
      reports.length
    );
    setFormulaCell(
      summarySheet,
      `C${secTotalRow}`,
      `SUM(C${secStartRow}:C${secEndRow})`,
      totalPending
    );
    setFormulaCell(
      summarySheet,
      `D${secTotalRow}`,
      `SUM(D${secStartRow}:D${secEndRow})`,
      totalInProgress
    );
    setFormulaCell(
      summarySheet,
      `E${secTotalRow}`,
      `SUM(E${secStartRow}:E${secEndRow})`,
      totalCompleted
    );
    setFormulaCell(
      summarySheet,
      `F${secTotalRow}`,
      `IF(B${secTotalRow}>0,E${secTotalRow}/B${secTotalRow},0)`,
      reports.length > 0 ? totalCompleted / reports.length : 0,
      "0.0%"
    );
  }

  summarySheet["!cols"] = [
    { wch: 30 },
    { wch: 12 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 15 },
  ];

  XLSX.utils.book_append_sheet(workbook, summarySheet, summarySheetName);
  for (const sheet of builtCategorySheets) {
    XLSX.utils.book_append_sheet(workbook, sheet.ws, sheet.name);
  }

  return workbook;
}

function isPlainNumericLiteral(value: string): boolean {
  if (!/^-?\d+(\.\d+)?$/.test(value)) return false;
  // Preserve leading-zero codes such as "0042" as text
  if (/^-?0\d+$/.test(value)) return false;
  return Number.isFinite(Number(value));
}

export function exportStructuredSheetsToExcel(
  sheets: StructuredExcelSheet[],
  filePrefix = "dvr-ai-export"
): void {
  const workbook = XLSX.utils.book_new();
  const usedNames = new Set<string>();

  for (const sheet of sheets) {
    const headers = Array.isArray(sheet.headers) ? sheet.headers : [];
    const rows = Array.isArray(sheet.rows) ? sheet.rows : [];
    const aoa: Array<Array<string | number>> = [];
    if (headers.length > 0) {
      aoa.push(headers.map((h) => String(h ?? "")));
    }
    for (const r of rows) {
      const cells = Array.isArray(r) ? r : [r];
      aoa.push(cells.map((cell) => String(cell ?? "")));
    }
    if (aoa.length === 0) {
      aoa.push(["Empty"]);
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const headerOffset = headers.length > 0 ? 1 : 0;

    // Convert formulas (=...) and numeric strings in data rows into real Excel formulas / numbers
    for (let rIdx = headerOffset; rIdx < aoa.length; rIdx++) {
      for (let cIdx = 0; cIdx < aoa[rIdx].length; cIdx++) {
        const raw = String(aoa[rIdx][cIdx] ?? "").trim();
        const addr = XLSX.utils.encode_cell({ r: rIdx, c: cIdx });
        if (raw.startsWith("=") && raw.length > 1) {
          ws[addr] = { t: "n", f: raw.slice(1) };
        } else if (isPlainNumericLiteral(raw)) {
          ws[addr] = { t: "n", v: Number(raw) };
        }
      }
    }

    const colCount = aoa.reduce((max, row) => Math.max(max, row.length), 1);
    ws["!cols"] = Array.from({ length: colCount }, (_, colIdx) => {
      let maxLen = 12;
      for (const row of aoa.slice(0, 100)) {
        const len = String(row[colIdx] ?? "").length;
        if (len + 3 > maxLen) maxLen = len + 3;
      }
      return { wch: Math.min(maxLen, 48) };
    });

    XLSX.utils.book_append_sheet(
      workbook,
      ws,
      sanitizeSheetName(sheet.sheetName || "Sheet", usedNames)
    );
  }

  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(workbook, `${filePrefix}-${stamp}.xlsx`);
}

// ============================================================================
// PDF EXPORT ENGINE (2x HiDPI Canvas -> jsPDF A4 Landscape with Telugu font)
// ============================================================================

const PDF_PAGE_WIDTH_PT = 841.89; // A4 landscape width in points
const PDF_PAGE_HEIGHT_PT = 595.28; // A4 landscape height in points
const PDF_CANVAS_W = 1684; // 2x crisp A4 landscape width
const PDF_CANVAS_H = 1190; // 2x crisp A4 landscape height
const PDF_FONT_FAMILY =
  '"Plus Jakarta Sans", "Noto Sans Telugu", system-ui, -apple-system, sans-serif';

interface PdfTableColumn {
  label: string;
  width: number;
  align?: "left" | "center" | "right";
}

interface PdfCellSpec {
  text: string;
  color?: string;
  bold?: boolean;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  maxWidth: number,
  maxLines = 6
): string[] {
  const cleaned = String(rawText ?? "").replace(/\s+/g, " ").trim() || "-";
  if (ctx.measureText(cleaned).width <= maxWidth) {
    return [cleaned];
  }

  const words = cleaned.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        if (lines.length >= maxLines) break;
        current = "";
      }
      // Handle ultra-long single tokens cleanly
      if (ctx.measureText(word).width > maxWidth) {
        let slice = "";
        for (const ch of word) {
          if (ctx.measureText(slice + ch).width <= maxWidth) {
            slice += ch;
          } else {
            if (slice) {
              lines.push(slice);
              if (lines.length >= maxLines) break;
            }
            slice = ch;
          }
        }
        if (lines.length >= maxLines) break;
        current = slice;
      } else {
        current = word;
      }
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  if (lines.length === maxLines) {
    const last = lines[maxLines - 1];
    if (ctx.measureText(last).width > maxWidth - 12) {
      let trimmed = last;
      while (trimmed.length > 1 && ctx.measureText(`${trimmed}...`).width > maxWidth) {
        trimmed = trimmed.slice(0, -1);
      }
      lines[maxLines - 1] = `${trimmed}...`;
    }
  }

  return lines.length > 0 ? lines : ["-"];
}

function createPdfPageCanvas(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement("canvas");
  canvas.width = PDF_CANVAS_W;
  canvas.height = PDF_CANVAS_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Unable to initialize 2D canvas for PDF export.");
  }
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, PDF_CANVAS_W, PDF_CANVAS_H);
  ctx.textBaseline = "top";
  return { canvas, ctx };
}

function drawPdfHeaderBanner(
  ctx: CanvasRenderingContext2D,
  deptBanner: string,
  title: string,
  subtitle: string
): number {
  const marginX = 56;
  const contentW = PDF_CANVAS_W - marginX * 2;

  ctx.fillStyle = "#1e1b4b"; // deep indigo banner strip
  ctx.fillRect(marginX, 42, contentW, 8);

  ctx.fillStyle = "#4338ca";
  ctx.font = `600 18px ${PDF_FONT_FAMILY}`;
  ctx.fillText(deptBanner, marginX, 62);

  ctx.fillStyle = "#0f172a";
  ctx.font = `700 28px ${PDF_FONT_FAMILY}`;
  ctx.fillText(title, marginX, 90);

  ctx.fillStyle = "#475569";
  ctx.font = `500 17px ${PDF_FONT_FAMILY}`;
  ctx.fillText(subtitle, marginX, 128);

  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(marginX, 158);
  ctx.lineTo(marginX + contentW, 158);
  ctx.stroke();

  return 174;
}

function drawPdfContinuationHeader(
  ctx: CanvasRenderingContext2D,
  sectionTitle: string
): number {
  const marginX = 56;
  const contentW = PDF_CANVAS_W - marginX * 2;
  ctx.fillStyle = "#334155";
  ctx.font = `600 18px ${PDF_FONT_FAMILY}`;
  ctx.fillText(sectionTitle, marginX, 46);
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(marginX, 76);
  ctx.lineTo(marginX + contentW, 76);
  ctx.stroke();
  return 90;
}

function renderPdfTableAcrossPages(opts: {
  pages: HTMLCanvasElement[];
  currentCanvas: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D };
  cursorY: number;
  sectionBannerTitle: string;
  tableHeading?: string;
  columns: PdfTableColumn[];
  rows: PdfCellSpec[][];
}): {
  currentCanvas: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D };
  cursorY: number;
} {
  const marginX = 56;
  const bottomLimit = PDF_CANVAS_H - 64;
  const cellPadX = 10;
  const cellPadY = 9;
  const lineH = 22;
  let { currentCanvas, cursorY } = opts;

  const drawTableHeader = (yPos: number): number => {
    const ctx = currentCanvas.ctx;
    const headerH = 44;
    let x = marginX;
    ctx.fillStyle = "#f1f5f9";
    const totalW = opts.columns.reduce((sum, c) => sum + c.width, 0);
    ctx.fillRect(marginX, yPos, totalW, headerH);

    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1;
    ctx.strokeRect(marginX, yPos, totalW, headerH);

    ctx.font = `700 16px ${PDF_FONT_FAMILY}`;
    for (const col of opts.columns) {
      ctx.strokeStyle = "#cbd5e1";
      ctx.strokeRect(x, yPos, col.width, headerH);
      ctx.fillStyle = "#0f172a";
      const lines = wrapCanvasText(ctx, col.label, col.width - cellPadX * 2, 2);
      const startLineY = yPos + (lines.length === 1 ? 12 : 4);
      lines.forEach((ln, idx) => {
        if (col.align === "center") {
          const w = ctx.measureText(ln).width;
          ctx.fillText(ln, x + Math.max(cellPadX, (col.width - w) / 2), startLineY + idx * 17);
        } else {
          ctx.fillText(ln, x + cellPadX, startLineY + idx * 17);
        }
      });
      x += col.width;
    }
    return yPos + headerH;
  };

  if (opts.tableHeading) {
    if (cursorY + 95 > bottomLimit) {
      opts.pages.push(currentCanvas.canvas);
      currentCanvas = createPdfPageCanvas();
      cursorY = drawPdfContinuationHeader(currentCanvas.ctx, opts.sectionBannerTitle);
    }
    currentCanvas.ctx.fillStyle = "#1e293b";
    currentCanvas.ctx.font = `700 20px ${PDF_FONT_FAMILY}`;
    currentCanvas.ctx.fillText(opts.tableHeading, marginX, cursorY);
    cursorY += 32;
  }

  if (cursorY + 90 > bottomLimit) {
    opts.pages.push(currentCanvas.canvas);
    currentCanvas = createPdfPageCanvas();
    cursorY = drawPdfContinuationHeader(currentCanvas.ctx, opts.sectionBannerTitle);
  }

  cursorY = drawTableHeader(cursorY);

  opts.rows.forEach((rowCells, rowIdx) => {
    const ctx = currentCanvas.ctx;
    ctx.font = `500 16px ${PDF_FONT_FAMILY}`;
    const wrappedPerCol = opts.columns.map((col, colIdx) => {
      const cell = rowCells[colIdx] ?? { text: "-" };
      if (cell.bold) ctx.font = `700 16px ${PDF_FONT_FAMILY}`;
      else ctx.font = `500 16px ${PDF_FONT_FAMILY}`;
      return wrapCanvasText(ctx, cell.text, col.width - cellPadX * 2, 6);
    });

    const maxLines = Math.max(1, ...wrappedPerCol.map((l) => l.length));
    const rowH = Math.max(38, maxLines * lineH + cellPadY * 2);

    if (cursorY + rowH > bottomLimit) {
      opts.pages.push(currentCanvas.canvas);
      currentCanvas = createPdfPageCanvas();
      cursorY = drawPdfContinuationHeader(currentCanvas.ctx, opts.sectionBannerTitle);
      cursorY = drawTableHeader(cursorY);
    }

    const activeCtx = currentCanvas.ctx;
    const totalW = opts.columns.reduce((sum, c) => sum + c.width, 0);
    if (rowIdx % 2 === 1) {
      activeCtx.fillStyle = "#f8fafc";
      activeCtx.fillRect(marginX, cursorY, totalW, rowH);
    }

    let x = marginX;
    opts.columns.forEach((col, colIdx) => {
      const cell = rowCells[colIdx] ?? { text: "-" };
      const lines = wrappedPerCol[colIdx];
      activeCtx.strokeStyle = "#cbd5e1";
      activeCtx.lineWidth = 1;
      activeCtx.strokeRect(x, cursorY, col.width, rowH);

      activeCtx.fillStyle = cell.color || "#0f172a";
      activeCtx.font = cell.bold
        ? `700 16px ${PDF_FONT_FAMILY}`
        : `500 16px ${PDF_FONT_FAMILY}`;

      lines.forEach((ln, lineIdx) => {
        const ly = cursorY + cellPadY + lineIdx * lineH;
        if (col.align === "center") {
          const w = activeCtx.measureText(ln).width;
          activeCtx.fillText(ln, x + Math.max(cellPadX, (col.width - w) / 2), ly);
        } else if (col.align === "right") {
          const w = activeCtx.measureText(ln).width;
          activeCtx.fillText(ln, x + Math.max(cellPadX, col.width - cellPadX - w), ly);
        } else {
          activeCtx.fillText(ln, x + cellPadX, ly);
        }
      });

      x += col.width;
    });

    cursorY += rowH;
  });

  return { currentCanvas, cursorY: cursorY + 24 };
}

function finalizeCanvasPagesToPdf(
  pages: HTMLCanvasElement[],
  lang: Language,
  t: TranslationBundle,
  fileName: string
): void {
  const pdf = new JsPdfClass({
    orientation: "landscape",
    unit: "pt",
    format: "a4",
    compress: true,
  });

  const totalPages = pages.length;
  pages.forEach((canvas, idx) => {
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#64748b";
      ctx.font = `500 15px ${PDF_FONT_FAMILY}`;
      const footerLeft = `${t.brandTitle} · ${t.deptBanner}`;
      const footerRight =
        lang === "te"
          ? `పేజీ ${idx + 1} / ${totalPages}`
          : `Page ${idx + 1} of ${totalPages}`;
      ctx.fillText(footerLeft, 56, PDF_CANVAS_H - 40);
      const rw = ctx.measureText(footerRight).width;
      ctx.fillText(footerRight, PDF_CANVAS_W - 56 - rw, PDF_CANVAS_H - 40);
    }

    if (idx > 0) {
      pdf.addPage([PDF_PAGE_WIDTH_PT, PDF_PAGE_HEIGHT_PT], "landscape");
    }
    const imgData = canvas.toDataURL("image/png");
    pdf.addImage(
      imgData,
      "PNG",
      0,
      0,
      PDF_PAGE_WIDTH_PT,
      PDF_PAGE_HEIGHT_PT,
      undefined,
      "FAST"
    );
  });

  pdf.save(fileName);
}


function statusHexColor(status: FieldReport["status"]): string {
  if (status === "completed") return "#047857";
  if (status === "in_progress") return "#1d4ed8";
  return "#b45309";
}

function buildReportPdfColumns(t: TranslationBundle): PdfTableColumn[] {
  // Total width = 1572 px (matches 1684 - 56*2)
  return [
    { label: t.printColSNo, width: 58, align: "center" },
    { label: t.printColRefNo, width: 132 },
    { label: t.printColSection, width: 196 },
    { label: t.printColDept, width: 162 },
    { label: t.printColWorkType, width: 120 },
    { label: t.printColDetails, width: 344 },
    { label: t.lblWorkRecordedDate, width: 108, align: "center" },
    { label: t.lblWorkCheckMeasuredDate, width: 112, align: "center" },
    { label: t.lblQaQcDate, width: 102, align: "center" },
    { label: t.printColStatus, width: 108, align: "center" },
    { label: t.printColLogged, width: 130 },
  ];
}

function buildReportPdfRowCells(
  reports: FieldReport[],
  lang: Language,
  t: TranslationBundle
): PdfCellSpec[][] {
  const rows = buildRows(reports, lang, t);
  return rows.map((row, idx) => {
    const rawStatus = reports[idx]?.status ?? "pending";
    return [
      { text: String(row.sNo), bold: true },
      { text: row.refNo, color: "#3730a3", bold: true },
      { text: row.section },
      { text: row.department },
      { text: row.workType },
      { text: row.details },
      { text: row.workRecordedDate },
      { text: row.workCheckMeasuredDate },
      { text: row.qaQcDate },
      { text: row.status, color: statusHexColor(rawStatus), bold: true },
      { text: row.logged, color: "#475569" },
    ];
  });
}

export async function exportReportsToPdf({
  reports,
  entryType,
  heading,
  lang,
  t,
}: ExportReportsParams): Promise<void> {
  if (reports.length === 0) return;
  if (typeof document !== "undefined" && "fonts" in document) {
    await document.fonts.ready.catch(() => {});
  }

  const pendingCount = reports.filter((r) => r.status === "pending").length;
  const inProgressCount = reports.filter((r) => r.status === "in_progress").length;
  const completedCount = reports.filter((r) => r.status === "completed").length;
  const generatedStr = formatDateTime(new Date().toISOString(), lang);
  const summaryStr = t.printSummaryLine(
    reports.length,
    pendingCount,
    inProgressCount,
    completedCount
  );

  const pages: HTMLCanvasElement[] = [];
  let current = createPdfPageCanvas();
  const titleLine = `${t.brandTitle} — ${heading}`;
  const subtitleLine = `${t.printGeneratedOn}: ${generatedStr}   |   ${summaryStr}`;
  let cursorY = drawPdfHeaderBanner(current.ctx, t.deptBanner, titleLine, subtitleLine);

  const res = renderPdfTableAcrossPages({
    pages,
    currentCanvas: current,
    cursorY,
    sectionBannerTitle: titleLine,
    columns: buildReportPdfColumns(t),
    rows: buildReportPdfRowCells(reports, lang, t),
  });
  current = res.currentCanvas;
  pages.push(current.canvas);

  finalizeCanvasPagesToPdf(pages, lang, t, `${getFileSlug(entryType)}.pdf`);
}

export async function exportAllCategoriesPdf({
  reports,
  sectionLabel,
  lang,
  t,
}: {
  reports: FieldReport[];
  sectionLabel: string;
  lang: Language;
  t: TranslationBundle;
}): Promise<void> {
  if (reports.length === 0) return;
  if (typeof document !== "undefined" && "fonts" in document) {
    await document.fonts.ready.catch(() => {});
  }

  const generatedStr = formatDateTime(new Date().toISOString(), lang);
  const totalPending = reports.filter((r) => r.status === "pending").length;
  const totalInProgress = reports.filter((r) => r.status === "in_progress").length;
  const totalCompleted = reports.filter((r) => r.status === "completed").length;

  const pages: HTMLCanvasElement[] = [];
  let current = createPdfPageCanvas();
  const mainTitle = `${t.brandTitle} — ${sectionLabel}`;
  const mainSub = `${t.printGeneratedOn}: ${generatedStr}   |   ${t.printSummaryLine(
    reports.length,
    totalPending,
    totalInProgress,
    totalCompleted
  )}`;
  let cursorY = drawPdfHeaderBanner(current.ctx, t.deptBanner, mainTitle, mainSub);

  const categoryLabels = getCategoryLabels(t);

  // Category-wise summary table
  const catSummaryCols: PdfTableColumn[] = [
    { label: lang === "te" ? "వర్గం" : "Category", width: 572 },
    { label: lang === "te" ? "మొత్తం" : "Total", width: 200, align: "center" },
    { label: t.statPending, width: 200, align: "center" },
    { label: t.statInProgress, width: 200, align: "center" },
    { label: t.statCompleted, width: 200, align: "center" },
    { label: lang === "te" ? "పూర్తి %" : "Completion %", width: 200, align: "center" },
  ];

  const catSummaryRows: PdfCellSpec[][] = CATEGORY_SHEETS.map((cat) => {
    const items = reports.filter((r) => r.entryType === cat.key);
    const p = items.filter((r) => r.status === "pending").length;
    const ip = items.filter((r) => r.status === "in_progress").length;
    const c = items.filter((r) => r.status === "completed").length;
    const pct = items.length > 0 ? `${Math.round((c / items.length) * 100)}%` : "0%";
    return [
      { text: categoryLabels[cat.key], bold: true },
      { text: String(items.length), bold: true },
      { text: String(p), color: "#b45309" },
      { text: String(ip), color: "#1d4ed8" },
      { text: String(c), color: "#047857" },
      { text: pct, bold: true },
    ];
  });

  const grandPct =
    reports.length > 0 ? `${Math.round((totalCompleted / reports.length) * 100)}%` : "0%";
  catSummaryRows.push([
    { text: lang === "te" ? "మొత్తం అన్ని వర్గాలు" : "Grand Total", bold: true },
    { text: String(reports.length), bold: true },
    { text: String(totalPending), color: "#b45309", bold: true },
    { text: String(totalInProgress), color: "#1d4ed8", bold: true },
    { text: String(totalCompleted), color: "#047857", bold: true },
    { text: grandPct, bold: true },
  ]);

  let res = renderPdfTableAcrossPages({
    pages,
    currentCanvas: current,
    cursorY,
    sectionBannerTitle: mainTitle,
    tableHeading: lang === "te" ? "11 విభాగాల సారాంశం" : "11-Category Executive Summary",
    columns: catSummaryCols,
    rows: catSummaryRows,
  });
  current = res.currentCanvas;
  cursorY = res.cursorY;

  // Each non-empty category detail table
  const detailCols = buildReportPdfColumns(t);
  for (const cat of CATEGORY_SHEETS) {
    const items = reports.filter((r) => r.entryType === cat.key);
    if (items.length === 0) continue;
    res = renderPdfTableAcrossPages({
      pages,
      currentCanvas: current,
      cursorY,
      sectionBannerTitle: mainTitle,
      tableHeading: `${categoryLabels[cat.key]} (${items.length})`,
      columns: detailCols,
      rows: buildReportPdfRowCells(items, lang, t),
    });
    current = res.currentCanvas;
    cursorY = res.cursorY;
  }

  pages.push(current.canvas);
  const datePart = new Date().toISOString().slice(0, 10);
  finalizeCanvasPagesToPdf(pages, lang, t, `office-register-${datePart}.pdf`);
}

// ============================================================================
// PPTX EXPORT ENGINE (16:9 Widescreen Executive Slides via PptxGenJS)
// ============================================================================

function getCategoryLabels(t: TranslationBundle): Record<EntryType, string> {
  return {
    report: t.tabReports,
    file: t.tabFiles,
    mb: t.tabMbs,
    eoat: t.tabEoat,
    letter: t.tabLetters,
    estimate: t.tabEstimates,
    nomination: t.tabNominations,
    tender: t.tabTenders,
    court: t.tabCourt,
    rti: t.tabRti,
    grievance: t.tabGrievance,
  };
}

function addPptTitleSlide(opts: {
  pptx: PptxGenJS;
  heading: string;
  subtitle: string;
  reports: FieldReport[];
  lang: Language;
  t: TranslationBundle;
}): void {
  const { pptx, heading, subtitle, reports, lang, t } = opts;
  const slide = pptx.addSlide();
  slide.background = { color: "F8FAFC" };

  // Deep indigo top header band
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 13.333,
    h: 1.55,
    fill: { color: "1E1B4B" },
  });

  slide.addText(t.deptBanner, {
    x: 0.65,
    y: 0.25,
    w: 12.0,
    h: 0.35,
    fontSize: 13,
    bold: true,
    color: "A5B4FC",
    fontFace: "Calibri",
  });

  slide.addText(`${t.brandTitle} — ${heading}`, {
    x: 0.65,
    y: 0.6,
    w: 12.0,
    h: 0.55,
    fontSize: 26,
    bold: true,
    color: "FFFFFF",
    fontFace: "Calibri",
  });

  slide.addText(subtitle, {
    x: 0.65,
    y: 1.15,
    w: 12.0,
    h: 0.3,
    fontSize: 12,
    color: "E0E7FF",
    fontFace: "Calibri",
  });

  const total = reports.length;
  const pending = reports.filter((r) => r.status === "pending").length;
  const inProgress = reports.filter((r) => r.status === "in_progress").length;
  const completed = reports.filter((r) => r.status === "completed").length;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  const kpis = [
    {
      label: lang === "te" ? "మొత్తం ఎంట్రీలు" : "Total Entries",
      value: String(total),
      accent: "312E81",
      bg: "FFFFFF",
    },
    {
      label: t.statPending,
      value: String(pending),
      accent: "B45309",
      bg: "FFFBEB",
    },
    {
      label: t.statInProgress,
      value: String(inProgress),
      accent: "1D4ED8",
      bg: "EFF6FF",
    },
    {
      label: `${t.statCompleted} (${pct}%)`,
      value: String(completed),
      accent: "047857",
      bg: "ECFDF5",
    },
  ];

  kpis.forEach((kpi, idx) => {
    const cardX = 0.65 + idx * 3.08;
    const cardY = 2.05;
    slide.addShape(pptx.ShapeType.roundRect, {
      x: cardX,
      y: cardY,
      w: 2.85,
      h: 1.65,
      fill: { color: kpi.bg },
      line: { color: "CBD5E1", pt: 1 },
      rectRadius: 0.08,
    });
    slide.addShape(pptx.ShapeType.rect, {
      x: cardX,
      y: cardY,
      w: 2.85,
      h: 0.08,
      fill: { color: kpi.accent },
    });
    slide.addText(kpi.label, {
      x: cardX + 0.2,
      y: cardY + 0.25,
      w: 2.45,
      h: 0.4,
      fontSize: 13,
      bold: true,
      color: "475569",
      fontFace: "Calibri",
    });
    slide.addText(kpi.value, {
      x: cardX + 0.2,
      y: cardY + 0.72,
      w: 2.45,
      h: 0.75,
      fontSize: 36,
      bold: true,
      color: kpi.accent,
      fontFace: "Calibri",
    });
  });

  // Top sections snapshot box at bottom of title slide
  const secCounts = new Map<string, { total: number; pending: number; completed: number }>();
  for (const r of reports) {
    const cur = secCounts.get(r.operator) ?? { total: 0, pending: 0, completed: 0 };
    cur.total += 1;
    if (r.status === "pending") cur.pending += 1;
    if (r.status === "completed") cur.completed += 1;
    secCounts.set(r.operator, cur);
  }
  const topSections = Array.from(secCounts.entries())
    .sort((a, b) => b[1].total - a[1].total)
    .slice(0, 6);

  if (topSections.length > 0) {
    slide.addText(
      lang === "te" ? "ప్రధాన సెక్షన్ల సారాంశం" : "Key Sections Overview",
      {
        x: 0.65,
        y: 4.05,
        w: 12.0,
        h: 0.38,
        fontSize: 14,
        bold: true,
        color: "1E293B",
        fontFace: "Calibri",
      }
    );

    const overviewRows: PptxGenJS.TableRow[] = [
      [
        {
          text: t.printColSection,
          options: { bold: true, fill: { color: "E2E8F0" }, color: "0F172A" },
        },
        {
          text: lang === "te" ? "మొత్తం" : "Total",
          options: { bold: true, fill: { color: "E2E8F0" }, color: "0F172A", align: "center" },
        },
        {
          text: t.statPending,
          options: { bold: true, fill: { color: "E2E8F0" }, color: "B45309", align: "center" },
        },
        {
          text: t.statCompleted,
          options: { bold: true, fill: { color: "E2E8F0" }, color: "047857", align: "center" },
        },
      ],
      ...topSections.map(([sec, counts]) => [
        { text: getOperatorDisplayName(sec, lang), options: { color: "0F172A" } },
        { text: String(counts.total), options: { bold: true, align: "center" as const } },
        { text: String(counts.pending), options: { color: "B45309", align: "center" as const } },
        { text: String(counts.completed), options: { color: "047857", align: "center" as const } },
      ]),
    ];

    slide.addTable(overviewRows, {
      x: 0.65,
      y: 4.48,
      w: 12.03,
      colW: [6.83, 1.7, 1.75, 1.75],
      fontSize: 11,
      fontFace: "Calibri",
      border: { type: "solid", color: "CBD5E1", pt: 0.75 },
      margin: [5, 8, 5, 8],
    });
  }

  slide.addText(`${t.brandTitle} · ${t.deptBanner}`, {
    x: 0.65,
    y: 7.05,
    w: 12.0,
    h: 0.3,
    fontSize: 10,
    color: "64748B",
    fontFace: "Calibri",
  });
}

function addPptSlideHeaderAndFooter(
  pptx: PptxGenJS,
  slide: PptxGenJS.Slide,
  title: string,
  subtitle: string,
  t: TranslationBundle,
  slideNumberLabel: string
): void {
  slide.background = { color: "FFFFFF" };
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 13.333,
    h: 0.88,
    fill: { color: "1E1B4B" },
  });
  slide.addText(title, {
    x: 0.5,
    y: 0.14,
    w: 9.5,
    h: 0.4,
    fontSize: 17,
    bold: true,
    color: "FFFFFF",
    fontFace: "Calibri",
  });
  slide.addText(subtitle, {
    x: 0.5,
    y: 0.52,
    w: 9.5,
    h: 0.26,
    fontSize: 10.5,
    color: "C7D2FE",
    fontFace: "Calibri",
  });
  slide.addText(slideNumberLabel, {
    x: 10.2,
    y: 0.25,
    w: 2.63,
    h: 0.35,
    fontSize: 11,
    bold: true,
    color: "E0E7FF",
    align: "right",
    fontFace: "Calibri",
  });
  slide.addText(`${t.brandTitle} · ${t.deptBanner}`, {
    x: 0.5,
    y: 7.12,
    w: 12.33,
    h: 0.25,
    fontSize: 9.5,
    color: "64748B",
    fontFace: "Calibri",
  });
}

function addPptSectionBreakdownSlides(opts: {
  pptx: PptxGenJS;
  reports: FieldReport[];
  heading: string;
  lang: Language;
  t: TranslationBundle;
  startSlideNum: number;
}): number {
  const { pptx, reports, heading, lang, t } = opts;
  const map = new Map<string, FieldReport[]>();
  for (const r of reports) {
    const arr = map.get(r.operator) ?? [];
    arr.push(r);
    map.set(r.operator, arr);
  }
  const entries = Array.from(map.entries()).sort((a, b) => b[1].length - a[1].length);
  if (entries.length === 0) return opts.startSlideNum;

  const pageSize = 10;
  let slideNum = opts.startSlideNum;
  for (let i = 0; i < entries.length; i += pageSize) {
    const chunk = entries.slice(i, i + pageSize);
    const slide = pptx.addSlide();
    const title =
      lang === "te"
        ? `సెక్షన్ వారీగా స్థితి — ${heading}`
        : `Section-wise Breakdown — ${heading}`;
    addPptSlideHeaderAndFooter(
      pptx,
      slide,
      title,
      t.deptBanner,
      t,
      `${lang === "te" ? "స్లైడ్" : "Slide"} ${slideNum}`
    );

    const tableRows: PptxGenJS.TableRow[] = [
      [
        { text: t.printColSection, options: { bold: true, fill: { color: "F1F5F9" }, color: "0F172A" } },
        { text: lang === "te" ? "మొత్తం" : "Total", options: { bold: true, fill: { color: "F1F5F9" }, align: "center" } },
        { text: t.statPending, options: { bold: true, fill: { color: "F1F5F9" }, color: "B45309", align: "center" } },
        { text: t.statInProgress, options: { bold: true, fill: { color: "F1F5F9" }, color: "1D4ED8", align: "center" } },
        { text: t.statCompleted, options: { bold: true, fill: { color: "F1F5F9" }, color: "047857", align: "center" } },
        { text: lang === "te" ? "పూర్తి %" : "Completion %", options: { bold: true, fill: { color: "F1F5F9" }, align: "center" } },
      ],
      ...chunk.map(([sec, list], idx) => {
        const p = list.filter((r) => r.status === "pending").length;
        const ip = list.filter((r) => r.status === "in_progress").length;
        const c = list.filter((r) => r.status === "completed").length;
        const pct = list.length > 0 ? `${Math.round((c / list.length) * 100)}%` : "0%";
        const bg = idx % 2 === 1 ? "F8FAFC" : "FFFFFF";
        return [
          { text: getOperatorDisplayName(sec, lang), options: { fill: { color: bg }, color: "0F172A" } },
          { text: String(list.length), options: { fill: { color: bg }, bold: true, align: "center" as const } },
          { text: String(p), options: { fill: { color: bg }, color: "B45309", align: "center" as const } },
          { text: String(ip), options: { fill: { color: bg }, color: "1D4ED8", align: "center" as const } },
          { text: String(c), options: { fill: { color: bg }, color: "047857", align: "center" as const } },
          { text: pct, options: { fill: { color: bg }, bold: true, align: "center" as const } },
        ];
      }),
    ];

    slide.addTable(tableRows, {
      x: 0.5,
      y: 1.12,
      w: 12.33,
      colW: [5.53, 1.36, 1.36, 1.36, 1.36, 1.36],
      fontSize: 11,
      fontFace: "Calibri",
      border: { type: "solid", color: "CBD5E1", pt: 0.75 },
      margin: [6, 8, 6, 8],
    });
    slideNum += 1;
  }

  return slideNum;
}

function addPptDetailSlides(opts: {
  pptx: PptxGenJS;
  reports: FieldReport[];
  heading: string;
  lang: Language;
  t: TranslationBundle;
  startSlideNum: number;
}): number {
  const { pptx, reports, heading, lang, t } = opts;
  const built = buildRows(reports, lang, t);
  const pageSize = 7;
  let slideNum = opts.startSlideNum;

  for (let i = 0; i < built.length; i += pageSize) {
    const chunk = built.slice(i, i + pageSize);
    const slide = pptx.addSlide();
    const rangeLabel = `${i + 1}–${i + chunk.length} / ${built.length}`;
    addPptSlideHeaderAndFooter(
      pptx,
      slide,
      `${heading} (${rangeLabel})`,
      t.deptBanner,
      t,
      `${lang === "te" ? "స్లైడ్" : "Slide"} ${slideNum}`
    );

    const rows: PptxGenJS.TableRow[] = [
      [
        { text: t.printColSNo, options: { bold: true, fill: { color: "F1F5F9" }, align: "center" } },
        { text: t.printColRefNo, options: { bold: true, fill: { color: "F1F5F9" } } },
        { text: t.printColSection, options: { bold: true, fill: { color: "F1F5F9" } } },
        { text: t.printColDept, options: { bold: true, fill: { color: "F1F5F9" } } },
        { text: t.printColDetails, options: { bold: true, fill: { color: "F1F5F9" } } },
        { text: lang === "te" ? "తేదీలు" : "Dates", options: { bold: true, fill: { color: "F1F5F9" } } },
        { text: t.printColStatus, options: { bold: true, fill: { color: "F1F5F9" }, align: "center" } },
      ],
      ...chunk.map((row, idx) => {
        const raw = reports[i + idx];
        const statusColor = statusHexColor(raw?.status ?? "pending").replace("#", "");
        const bg = idx % 2 === 1 ? "F8FAFC" : "FFFFFF";
        const dateSummary = [
          raw?.workRecordedDate ? `Rec: ${raw.workRecordedDate}` : "",
          raw?.workCheckMeasuredDate ? `CM: ${raw.workCheckMeasuredDate}` : "",
          raw?.qaQcDate ? `QA: ${raw.qaQcDate}` : "",
        ]
          .filter(Boolean)
          .join("\n") || row.logged;
        const shortDetails =
          row.details.length > 150 ? `${row.details.slice(0, 147)}...` : row.details;

        return [
          { text: String(row.sNo), options: { fill: { color: bg }, bold: true, align: "center" as const } },
          { text: row.refNo, options: { fill: { color: bg }, color: "3730A3", bold: true } },
          { text: row.section, options: { fill: { color: bg } } },
          { text: `${row.department}\n(${row.workType})`, options: { fill: { color: bg } } },
          { text: shortDetails, options: { fill: { color: bg } } },
          { text: dateSummary, options: { fill: { color: bg }, color: "475569" } },
          {
            text: row.status,
            options: { fill: { color: bg }, color: statusColor, bold: true, align: "center" as const },
          },
        ];
      }),
    ];

    slide.addTable(rows, {
      x: 0.45,
      y: 1.08,
      w: 12.43,
      colW: [0.58, 1.35, 1.88, 1.72, 4.18, 1.52, 1.2],
      fontSize: 9.5,
      fontFace: "Calibri",
      border: { type: "solid", color: "CBD5E1", pt: 0.75 },
      margin: [5, 6, 5, 6],
      valign: "top",
    });

    slideNum += 1;
  }

  return slideNum;
}

export async function exportReportsToPpt({
  reports,
  entryType,
  heading,
  lang,
  t,
}: ExportReportsParams): Promise<void> {
  if (reports.length === 0) return;

  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.author = t.brandTitle;
  pptx.company = t.deptBanner;
  pptx.subject = heading;
  pptx.title = `${t.brandTitle} — ${heading}`;

  const generatedStr = formatDateTime(new Date().toISOString(), lang);
  addPptTitleSlide({
    pptx,
    heading,
    subtitle: `${t.printGeneratedOn}: ${generatedStr}`,
    reports,
    lang,
    t,
  });

  let nextSlide = 2;
  nextSlide = addPptSectionBreakdownSlides({
    pptx,
    reports,
    heading,
    lang,
    t,
    startSlideNum: nextSlide,
  });
  addPptDetailSlides({
    pptx,
    reports,
    heading,
    lang,
    t,
    startSlideNum: nextSlide,
  });

  await pptx.writeFile({ fileName: `${getFileSlug(entryType)}.pptx` });
}

export async function exportAllCategoriesPpt({
  reports,
  sectionLabel,
  lang,
  t,
}: {
  reports: FieldReport[];
  sectionLabel: string;
  lang: Language;
  t: TranslationBundle;
}): Promise<void> {
  if (reports.length === 0) return;

  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.author = t.brandTitle;
  pptx.company = t.deptBanner;
  pptx.subject = sectionLabel;
  pptx.title = `${t.brandTitle} — ${sectionLabel}`;

  const generatedStr = formatDateTime(new Date().toISOString(), lang);
  addPptTitleSlide({
    pptx,
    heading: sectionLabel,
    subtitle: `${t.printGeneratedOn}: ${generatedStr}`,
    reports,
    lang,
    t,
  });

  // Slide 2: 11-Category Executive Summary Table
  const categoryLabels = getCategoryLabels(t);
  const summarySlide = pptx.addSlide();
  addPptSlideHeaderAndFooter(
    pptx,
    summarySlide,
    lang === "te" ? "11 విభాగాల సారాంశం" : "11-Category Executive Summary",
    t.deptBanner,
    t,
    `${lang === "te" ? "స్లైడ్" : "Slide"} 2`
  );

  const totalPending = reports.filter((r) => r.status === "pending").length;
  const totalInProgress = reports.filter((r) => r.status === "in_progress").length;
  const totalCompleted = reports.filter((r) => r.status === "completed").length;

  const summaryTableRows: PptxGenJS.TableRow[] = [
    [
      { text: lang === "te" ? "వర్గం" : "Category", options: { bold: true, fill: { color: "F1F5F9" } } },
      { text: lang === "te" ? "మొత్తం" : "Total", options: { bold: true, fill: { color: "F1F5F9" }, align: "center" } },
      { text: t.statPending, options: { bold: true, fill: { color: "F1F5F9" }, color: "B45309", align: "center" } },
      { text: t.statInProgress, options: { bold: true, fill: { color: "F1F5F9" }, color: "1D4ED8", align: "center" } },
      { text: t.statCompleted, options: { bold: true, fill: { color: "F1F5F9" }, color: "047857", align: "center" } },
      { text: lang === "te" ? "పూర్తి %" : "Completion %", options: { bold: true, fill: { color: "F1F5F9" }, align: "center" } },
    ],
    ...CATEGORY_SHEETS.map((cat, idx) => {
      const items = reports.filter((r) => r.entryType === cat.key);
      const p = items.filter((r) => r.status === "pending").length;
      const ip = items.filter((r) => r.status === "in_progress").length;
      const c = items.filter((r) => r.status === "completed").length;
      const pct = items.length > 0 ? `${Math.round((c / items.length) * 100)}%` : "0%";
      const bg = idx % 2 === 1 ? "F8FAFC" : "FFFFFF";
      return [
        { text: categoryLabels[cat.key], options: { fill: { color: bg }, bold: true } },
        { text: String(items.length), options: { fill: { color: bg }, bold: true, align: "center" as const } },
        { text: String(p), options: { fill: { color: bg }, color: "B45309", align: "center" as const } },
        { text: String(ip), options: { fill: { color: bg }, color: "1D4ED8", align: "center" as const } },
        { text: String(c), options: { fill: { color: bg }, color: "047857", align: "center" as const } },
        { text: pct, options: { fill: { color: bg }, bold: true, align: "center" as const } },
      ];
    }),
    [
      { text: lang === "te" ? "మొత్తం అన్ని వర్గాలు" : "Grand Total", options: { bold: true, fill: { color: "E0E7FF" } } },
      { text: String(reports.length), options: { bold: true, fill: { color: "E0E7FF" }, align: "center" } },
      { text: String(totalPending), options: { bold: true, fill: { color: "E0E7FF" }, color: "B45309", align: "center" } },
      { text: String(totalInProgress), options: { bold: true, fill: { color: "E0E7FF" }, color: "1D4ED8", align: "center" } },
      { text: String(totalCompleted), options: { bold: true, fill: { color: "E0E7FF" }, color: "047857", align: "center" } },
      {
        text: reports.length > 0 ? `${Math.round((totalCompleted / reports.length) * 100)}%` : "0%",
        options: { bold: true, fill: { color: "E0E7FF" }, align: "center" },
      },
    ],
  ];

  summarySlide.addTable(summaryTableRows, {
    x: 0.5,
    y: 1.05,
    w: 12.33,
    colW: [5.33, 1.4, 1.4, 1.4, 1.4, 1.4],
    fontSize: 10.5,
    fontFace: "Calibri",
    border: { type: "solid", color: "CBD5E1", pt: 0.75 },
    margin: [4, 8, 4, 8],
  });

  let nextSlide = 3;
  nextSlide = addPptSectionBreakdownSlides({
    pptx,
    reports,
    heading: sectionLabel,
    lang,
    t,
    startSlideNum: nextSlide,
  });

  for (const cat of CATEGORY_SHEETS) {
    const items = reports.filter((r) => r.entryType === cat.key);
    if (items.length === 0) continue;
    nextSlide = addPptDetailSlides({
      pptx,
      reports: items,
      heading: categoryLabels[cat.key],
      lang,
      t,
      startSlideNum: nextSlide,
    });
  }

  const datePart = new Date().toISOString().slice(0, 10);
  await pptx.writeFile({ fileName: `office-register-${datePart}.pptx` });
}

// ============================================================================
// AI-ANALYZED FINAL REPORT -> PDF & PPTX DECK EXPORTS
// ============================================================================

function kpiTonePalette(tone?: "neutral" | "amber" | "blue" | "emerald"): {
  accent: string;
  bg: string;
  text: string;
} {
  if (tone === "amber") return { accent: "#b45309", bg: "#fffbeb", text: "#b45309" };
  if (tone === "blue") return { accent: "#1d4ed8", bg: "#eff6ff", text: "#1d4ed8" };
  if (tone === "emerald") return { accent: "#047857", bg: "#ecfdf5", text: "#047857" };
  return { accent: "#312e81", bg: "#f8fafc", text: "#0f172a" };
}

function buildAutoPdfColumns(headers: string[]): PdfTableColumn[] {
  const totalWidth = PDF_CANVAS_W - 112; // 1572
  const count = Math.max(1, headers.length);
  const weights = headers.map((h) => {
    const low = h.toLowerCase();
    if (low.includes("s.no") || low === "#" || low.includes("క్ర.సం")) return 0.55;
    if (
      low.includes("detail") ||
      low.includes("action") ||
      low.includes("finding") ||
      low.includes("summary") ||
      low.includes("వివరాలు") ||
      low.includes("చర్య")
    ) {
      return 2.1;
    }
    if (
      low.includes("count") ||
      low.includes("total") ||
      low.includes("pct") ||
      low.includes("%") ||
      low.includes("status") ||
      low.includes("మొత్తం") ||
      low.includes("స్థితి")
    ) {
      return 0.85;
    }
    return 1.25;
  });
  const sumWeights = weights.reduce((s, w) => s + w, 0) || count;
  let used = 0;
  return headers.map((label, idx) => {
    const isLast = idx === headers.length - 1;
    const width = isLast
      ? Math.max(80, totalWidth - used)
      : Math.max(76, Math.round((weights[idx] / sumWeights) * totalWidth));
    used += width;
    const low = label.toLowerCase();
    const align: "left" | "center" =
      low.includes("s.no") ||
      low === "#" ||
      low.includes("total") ||
      low.includes("status") ||
      low.includes("%") ||
      low.includes("మొత్తం")
        ? "center"
        : "left";
    return { label, width, align };
  });
}

export async function exportAiDeckToPdf(
  deck: AiFinalReportDeck,
  lang: Language,
  t: TranslationBundle,
  filePrefix = "ai-final-report"
): Promise<void> {
  if (typeof document !== "undefined" && "fonts" in document) {
    await document.fonts.ready.catch(() => {});
  }

  const generatedStr = formatDateTime(deck.generatedAt || new Date().toISOString(), lang);
  const pages: HTMLCanvasElement[] = [];
  let current = createPdfPageCanvas();
  const mainTitle = deck.title || (lang === "te" ? "AI తుది నివేదిక" : "AI Final Report");
  const mainSub = `${deck.subtitle || t.deptBanner}   |   ${t.printGeneratedOn}: ${generatedStr}`;
  let cursorY = drawPdfHeaderBanner(current.ctx, t.deptBanner, mainTitle, mainSub);

  const marginX = 56;
  const contentW = PDF_CANVAS_W - marginX * 2;
  const bottomLimit = PDF_CANVAS_H - 64;

  const ensureSpace = (neededH: number) => {
    if (cursorY + neededH > bottomLimit) {
      pages.push(current.canvas);
      current = createPdfPageCanvas();
      cursorY = drawPdfContinuationHeader(current.ctx, mainTitle);
    }
  };

  // KPI strip
  if (deck.kpis.length > 0) {
    ensureSpace(130);
    const count = Math.min(4, deck.kpis.length);
    const gap = 18;
    const cardW = (contentW - gap * (count - 1)) / count;
    const cardH = 112;
    deck.kpis.slice(0, 4).forEach((kpi, idx) => {
      const x = marginX + idx * (cardW + gap);
      const pal = kpiTonePalette(kpi.tone);
      current.ctx.fillStyle = pal.bg;
      current.ctx.fillRect(x, cursorY, cardW, cardH);
      current.ctx.strokeStyle = "#cbd5e1";
      current.ctx.lineWidth = 1.5;
      current.ctx.strokeRect(x, cursorY, cardW, cardH);
      current.ctx.fillStyle = pal.accent;
      current.ctx.fillRect(x, cursorY, cardW, 6);

      current.ctx.fillStyle = "#475569";
      current.ctx.font = `600 16px ${PDF_FONT_FAMILY}`;
      const labelLines = wrapCanvasText(current.ctx, kpi.label, cardW - 28, 2);
      labelLines.forEach((ln, li) => {
        current.ctx.fillText(ln, x + 14, cursorY + 16 + li * 20);
      });

      current.ctx.fillStyle = pal.text;
      current.ctx.font = `700 32px ${PDF_FONT_FAMILY}`;
      current.ctx.fillText(kpi.value, x + 14, cursorY + 62);
    });
    cursorY += cardH + 26;
  }

  // Executive Summary box
  if (deck.executiveSummary) {
    current.ctx.font = `500 17px ${PDF_FONT_FAMILY}`;
    const summaryLines = wrapCanvasText(current.ctx, deck.executiveSummary, contentW - 36, 12);
    const boxH = 54 + summaryLines.length * 25;
    ensureSpace(boxH + 16);
    current.ctx.fillStyle = "#f8fafc";
    current.ctx.fillRect(marginX, cursorY, contentW, boxH);
    current.ctx.strokeStyle = "#cbd5e1";
    current.ctx.lineWidth = 1.25;
    current.ctx.strokeRect(marginX, cursorY, contentW, boxH);

    current.ctx.fillStyle = "#1e1b4b";
    current.ctx.font = `700 18px ${PDF_FONT_FAMILY}`;
    current.ctx.fillText(
      lang === "te" ? "AI కార్యనిర్వాహక సారాంశం" : "AI Executive Summary",
      marginX + 18,
      cursorY + 14
    );

    current.ctx.fillStyle = "#1e293b";
    current.ctx.font = `500 17px ${PDF_FONT_FAMILY}`;
    summaryLines.forEach((ln, li) => {
      current.ctx.fillText(ln, marginX + 18, cursorY + 46 + li * 25);
    });
    cursorY += boxH + 24;
  }

  // Linked Google Sheet note if present
  if (deck.linkedGoogleSheet?.spreadsheetUrl) {
    ensureSpace(46);
    current.ctx.fillStyle = "#047857";
    current.ctx.font = `600 15px ${PDF_FONT_FAMILY}`;
    current.ctx.fillText(
      `${lang === "te" ? "లింక్ చేసిన Google Sheet" : "Linked Google Sheet"}: ${deck.linkedGoogleSheet.spreadsheetUrl}`,
      marginX,
      cursorY
    );
    cursorY += 32;
  }

  // Render each AI Slide section (bullets + slide table)
  deck.slides.forEach((slide, idx) => {
    const hasBullets = Boolean(slide.bullets && slide.bullets.length > 0);
    const hasTable = Boolean(
      slide.tableHeaders &&
        slide.tableHeaders.length > 0 &&
        slide.tableRows &&
        slide.tableRows.length > 0
    );
    if (!hasBullets && !hasTable) return;

    ensureSpace(88);
    current.ctx.fillStyle = "#1e1b4b";
    current.ctx.font = `700 21px ${PDF_FONT_FAMILY}`;
    current.ctx.fillText(`${idx + 1}. ${slide.heading}`, marginX, cursorY);
    cursorY += 30;

    if (slide.subheading) {
      current.ctx.fillStyle = "#475569";
      current.ctx.font = `500 15px ${PDF_FONT_FAMILY}`;
      current.ctx.fillText(slide.subheading, marginX, cursorY);
      cursorY += 24;
    }

    if (hasBullets && slide.bullets) {
      current.ctx.font = `500 16px ${PDF_FONT_FAMILY}`;
      for (const bullet of slide.bullets) {
        const lines = wrapCanvasText(current.ctx, `• ${bullet}`, contentW - 24, 4);
        ensureSpace(lines.length * 23 + 8);
        current.ctx.fillStyle = "#0f172a";
        lines.forEach((ln, li) => {
          current.ctx.fillText(ln, marginX + (li === 0 ? 8 : 24), cursorY);
          cursorY += 23;
        });
        cursorY += 4;
      }
      cursorY += 10;
    }

    if (hasTable && slide.tableHeaders && slide.tableRows) {
      const cols = buildAutoPdfColumns(slide.tableHeaders);
      const cellRows: PdfCellSpec[][] = slide.tableRows.map((row) =>
        cols.map((_, ci) => ({ text: String(row[ci] ?? "-") }))
      );
      const res = renderPdfTableAcrossPages({
        pages,
        currentCanvas: current,
        cursorY,
        sectionBannerTitle: mainTitle,
        columns: cols,
        rows: cellRows,
      });
      current = res.currentCanvas;
      cursorY = res.cursorY;
    }
  });

  // Render full structured sheets at the end for complete auditability
  for (const sheet of deck.sheets) {
    if (!sheet.headers.length || !sheet.rows.length) continue;
    const cols = buildAutoPdfColumns(sheet.headers);
    const cellRows: PdfCellSpec[][] = sheet.rows.map((row) =>
      cols.map((_, ci) => ({ text: String(row[ci] ?? "-") }))
    );
    const res = renderPdfTableAcrossPages({
      pages,
      currentCanvas: current,
      cursorY,
      sectionBannerTitle: mainTitle,
      tableHeading: sheet.sheetName,
      columns: cols,
      rows: cellRows,
    });
    current = res.currentCanvas;
    cursorY = res.cursorY;
  }

  pages.push(current.canvas);
  const stamp = new Date().toISOString().slice(0, 10);
  finalizeCanvasPagesToPdf(pages, lang, t, `${filePrefix}-${stamp}.pdf`);
}

export async function exportAiDeckToPptx(
  deck: AiFinalReportDeck,
  lang: Language,
  t: TranslationBundle,
  filePrefix = "ai-final-presentation"
): Promise<void> {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.author = t.brandTitle;
  pptx.company = t.deptBanner;
  pptx.subject = deck.title;
  pptx.title = deck.title;

  const generatedStr = formatDateTime(deck.generatedAt || new Date().toISOString(), lang);
  const totalSlides = Math.max(1, deck.slides.length);

  // Slide 1: Cover + Executive Summary + KPIs
  const cover = pptx.addSlide();
  cover.background = { color: "F8FAFC" };
  cover.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 13.333,
    h: 1.55,
    fill: { color: "1E1B4B" },
  });
  cover.addText(t.deptBanner, {
    x: 0.65,
    y: 0.22,
    w: 12.0,
    h: 0.32,
    fontSize: 12,
    bold: true,
    color: "A5B4FC",
    fontFace: "Calibri",
  });
  cover.addText(deck.title, {
    x: 0.65,
    y: 0.54,
    w: 12.0,
    h: 0.56,
    fontSize: 25,
    bold: true,
    color: "FFFFFF",
    fontFace: "Calibri",
  });
  cover.addText(`${deck.subtitle || ""}  ·  ${t.printGeneratedOn}: ${generatedStr}`, {
    x: 0.65,
    y: 1.12,
    w: 12.0,
    h: 0.3,
    fontSize: 11.5,
    color: "E0E7FF",
    fontFace: "Calibri",
  });

  if (deck.kpis.length > 0) {
    const kpiCount = Math.min(4, deck.kpis.length);
    const gap = 0.22;
    const totalW = 12.03;
    const cardW = (totalW - gap * (kpiCount - 1)) / kpiCount;
    deck.kpis.slice(0, 4).forEach((kpi, idx) => {
      const pal = kpiTonePalette(kpi.tone);
      const cardX = 0.65 + idx * (cardW + gap);
      const cardY = 1.82;
      cover.addShape(pptx.ShapeType.roundRect, {
        x: cardX,
        y: cardY,
        w: cardW,
        h: 1.48,
        fill: { color: pal.bg.replace("#", "") },
        line: { color: "CBD5E1", pt: 1 },
        rectRadius: 0.08,
      });
      cover.addShape(pptx.ShapeType.rect, {
        x: cardX,
        y: cardY,
        w: cardW,
        h: 0.08,
        fill: { color: pal.accent.replace("#", "") },
      });
      cover.addText(kpi.label, {
        x: cardX + 0.18,
        y: cardY + 0.22,
        w: cardW - 0.36,
        h: 0.38,
        fontSize: 12,
        bold: true,
        color: "475569",
        fontFace: "Calibri",
      });
      cover.addText(kpi.value, {
        x: cardX + 0.18,
        y: cardY + 0.66,
        w: cardW - 0.36,
        h: 0.65,
        fontSize: 30,
        bold: true,
        color: pal.text.replace("#", ""),
        fontFace: "Calibri",
      });
    });
  }

  // Executive Summary & first slide bullets on cover slide
  const coverBullets = deck.slides[0]?.bullets ?? [];
  const summaryTopY = deck.kpis.length > 0 ? 3.55 : 1.85;
  cover.addShape(pptx.ShapeType.roundRect, {
    x: 0.65,
    y: summaryTopY,
    w: 12.03,
    h: 7.0 - summaryTopY,
    fill: { color: "FFFFFF" },
    line: { color: "CBD5E1", pt: 1 },
    rectRadius: 0.08,
  });
  cover.addText(
    lang === "te" ? "AI కార్యనిర్వాహక సారాంశం" : "AI Executive Summary",
    {
      x: 0.88,
      y: summaryTopY + 0.18,
      w: 11.55,
      h: 0.34,
      fontSize: 14,
      bold: true,
      color: "1E1B4B",
      fontFace: "Calibri",
    }
  );
  const summaryBodyText = [
    deck.executiveSummary,
    ...coverBullets.map((b) => `• ${b}`),
  ]
    .filter(Boolean)
    .join("\n");
  cover.addText(summaryBodyText || deck.title, {
    x: 0.88,
    y: summaryTopY + 0.56,
    w: 11.55,
    h: 7.0 - summaryTopY - 0.72,
    fontSize: 12.5,
    color: "1E293B",
    valign: "top",
    fontFace: "Calibri",
  });

  if (deck.linkedGoogleSheet?.spreadsheetUrl) {
    cover.addText(`Google Sheet: ${deck.linkedGoogleSheet.spreadsheetUrl}`, {
      x: 0.65,
      y: 7.08,
      w: 12.03,
      h: 0.25,
      fontSize: 9.5,
      color: "047857",
      fontFace: "Calibri",
    });
  } else {
    cover.addText(`${t.brandTitle} · ${t.deptBanner}`, {
      x: 0.65,
      y: 7.08,
      w: 12.03,
      h: 0.25,
      fontSize: 9.5,
      color: "64748B",
      fontFace: "Calibri",
    });
  }
  if (deck.slides[0]?.speakerNotes) {
    cover.addNotes(deck.slides[0].speakerNotes);
  }

  // Subsequent AI slides
  const remainingSlides = deck.slides.slice(1);
  remainingSlides.forEach((s, idx) => {
    const slideNum = idx + 2;
    const slide = pptx.addSlide();
    addPptSlideHeaderAndFooter(
      pptx,
      slide,
      s.heading,
      s.subheading || deck.title,
      t,
      `${lang === "te" ? "స్లైడ్" : "Slide"} ${slideNum} / ${totalSlides}`
    );

    const hasBullets = Boolean(s.bullets && s.bullets.length > 0);
    const hasTable = Boolean(
      s.tableHeaders && s.tableHeaders.length > 0 && s.tableRows && s.tableRows.length > 0
    );

    let nextY = 1.08;
    if (hasBullets && s.bullets) {
      const boxH = hasTable ? 2.15 : 5.75;
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.55,
        y: nextY,
        w: 12.23,
        h: boxH,
        fill: { color: "F8FAFC" },
        line: { color: "CBD5E1", pt: 0.9 },
        rectRadius: 0.08,
      });
      const bulletItems = s.bullets.map((b) => ({
        text: b,
        options: {
          bullet: { code: "2022" },
          fontSize: hasTable ? 12 : 14.5,
          color: "0F172A",
          paraSpaceAfter: hasTable ? 6 : 10,
        },
      }));
      slide.addText(bulletItems, {
        x: 0.78,
        y: nextY + 0.16,
        w: 11.75,
        h: boxH - 0.3,
        valign: "top",
        fontFace: "Calibri",
      });
      nextY += boxH + 0.22;
    }

    if (hasTable && s.tableHeaders && s.tableRows) {
      const colCount = Math.max(1, s.tableHeaders.length);
      const totalTableW = 12.33;
      const colW = Array.from({ length: colCount }, () =>
        Number((totalTableW / colCount).toFixed(2))
      );
      const rows: PptxGenJS.TableRow[] = [
        s.tableHeaders.map((h) => ({
          text: h,
          options: {
            bold: true,
            fill: { color: "E2E8F0" },
            color: "0F172A",
          },
        })),
        ...s.tableRows.slice(0, hasBullets ? 8 : 14).map((row, rIdx) => {
          const bg = rIdx % 2 === 1 ? "F8FAFC" : "FFFFFF";
          return s.tableHeaders!.map((_, ci) => ({
            text: String(row[ci] ?? "-"),
            options: { fill: { color: bg }, color: "0F172A" },
          }));
        }),
      ];

      slide.addTable(rows, {
        x: 0.5,
        y: nextY,
        w: totalTableW,
        colW,
        fontSize: 10.5,
        fontFace: "Calibri",
        border: { type: "solid", color: "CBD5E1", pt: 0.75 },
        margin: [5, 7, 5, 7],
        valign: "top",
      });
    }

    if (s.speakerNotes) {
      slide.addNotes(s.speakerNotes);
    }
  });

  const stamp = new Date().toISOString().slice(0, 10);
  await pptx.writeFile({ fileName: `${filePrefix}-${stamp}.pptx` });
}



