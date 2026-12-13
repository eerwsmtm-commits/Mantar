import * as XLSX from "xlsx";
import { formatDateTime, formatShortDate } from "../data/demoReports";
import { getOperatorDisplayName } from "../i18n";
import type { TranslationBundle } from "../i18n";
import type { EntryType, FieldReport, Language } from "../types";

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
    [`${t.brandTitle} — ${heading}`],
    [
      `${t.deptBanner}  |  ${t.printGeneratedOn}: ${formatDateTime(new Date().toISOString(), lang)}`,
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
      [`${categoryLabels[cat.key]} (${catItems.length})`],
      [`${t.deptBanner}  |  ${t.printGeneratedOn}: ${generatedAt}`],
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
    [`${t.brandTitle} — ${sectionLabel}`],
    [`${t.deptBanner}  |  ${t.printGeneratedOn}: ${generatedAt}`],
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

