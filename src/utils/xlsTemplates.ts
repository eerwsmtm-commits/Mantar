import * as XLSX from "xlsx";
import { formatDateTime, formatShortDate } from "../data/demoReports";
import { getOperatorDisplayName } from "../i18n";
import type { TranslationBundle } from "../i18n";
import type { EntryType, FieldReport, Language } from "../types";
import { createPmajayCollectorWorkbook } from "./xlsSheetEditor";

export type TemplateFieldKey =
  | "none"
  | "sNo"
  | "refNo"
  | "section"
  | "department"
  | "workType"
  | "details"
  | "workRecordedDate"
  | "workCheckMeasuredDate"
  | "qaQcDate"
  | "status"
  | "entryType"
  | "logged";

export interface TemplateColumnMapping {
  colIndex: number;
  colLetter: string;
  headerLabel: string;
  field: TemplateFieldKey;
}

export type CellAccessRule = "locked" | "required";

export interface SavedXlsTemplate {
  id: string;
  userId: string;
  name: string;
  fileName: string;
  sizeBytes: number;
  sheetNames: string[];
  targetSheet: string;
  headerRow: number; // 1-indexed
  startRow: number; // 1-indexed
  categoryFilter: "all" | EntryType;
  formulaCount: number;
  columns: TemplateColumnMapping[];
  cellRules?: Record<string, Record<string, CellAccessRule>>;
  strictRequiredLock?: boolean;
  createdAt: string;
  updatedAt: string;
  binary: ArrayBuffer;
}

const DB_NAME = "dvr-xls-templates-db";
const DB_VERSION = 1;
const STORE_NAME = "templates";

function openTemplatesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("userId", "userId", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Unable to open template storage."));
  });
}

export async function listSavedXlsTemplates(
  userId: string
): Promise<SavedXlsTemplate[]> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return [];
  const db = await openTemplatesDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const index = store.index("userId");
    const req = index.getAll(userId);
    req.onsuccess = () => {
      const items = (req.result as SavedXlsTemplate[]) ?? [];
      items.sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
      resolve(items);
    };
    req.onerror = () =>
      reject(req.error ?? new Error("Failed to load XLS templates."));
  });
}

export async function saveXlsTemplate(
  template: SavedXlsTemplate
): Promise<void> {
  const db = await openTemplatesDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(template);
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error("Failed to save XLS template."));
  });
}

export async function deleteXlsTemplate(id: string): Promise<void> {
  const db = await openTemplatesDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error("Failed to delete XLS template."));
  });
}

function guessFieldFromHeader(header: string): TemplateFieldKey {
  const h = header.toLowerCase().trim();
  if (!h) return "none";

  if (
    h === "s.no" ||
    h === "sno" ||
    h === "sl.no" ||
    h === "sl no" ||
    h === "sr no" ||
    h.includes("క్ర.సం") ||
    h.includes("serial")
  ) {
    return "sNo";
  }
  if (
    h.includes("work recorded") ||
    h.includes("recorded date") ||
    h.includes("పని నమోదు")
  ) {
    return "workRecordedDate";
  }
  if (
    h.includes("check measur") ||
    h.includes("చెక్ మెజర్")
  ) {
    return "workCheckMeasuredDate";
  }
  if (h.includes("qa/qc") || h.includes("qaqc") || h.includes("qc date")) {
    return "qaQcDate";
  }
  if (
    h.includes("status") ||
    h.includes("స్థితి") ||
    h.includes("stage")
  ) {
    return "status";
  }
  if (
    h.includes("category") ||
    h.includes("వర్గం") ||
    h.includes("entry type")
  ) {
    return "entryType";
  }
  if (
    h.includes("section") ||
    h.includes("సెక్షన్") ||
    h.includes("sub division") ||
    h.includes("subdivision")
  ) {
    return "section";
  }
  if (
    h.includes("dept") ||
    h.includes("department") ||
    h.includes("desk") ||
    h.includes("విభాగం") ||
    h.includes("డెస్క్")
  ) {
    return "department";
  }
  if (h.includes("work type") || h.includes("పని రకం")) {
    return "workType";
  }
  if (
    h.includes("ref") ||
    h.includes("file no") ||
    h.includes("rc.no") ||
    h.includes("mb no") ||
    h.includes("wp no") ||
    h.includes("rti") ||
    h.includes("pgrs") ||
    h.includes("grievance no") ||
    h.includes("నం.") ||
    h.includes("నంబర్")
  ) {
    return "refNo";
  }
  if (
    h.includes("detail") ||
    h.includes("description") ||
    h.includes("subject") ||
    h.includes("work name") ||
    h.includes("remarks") ||
    h.includes("వివరాలు") ||
    h.includes("విషయం")
  ) {
    return "details";
  }
  if (
    h.includes("logged") ||
    h.includes("timestamp") ||
    h.includes("created") ||
    h.includes("నమోదు సమయం")
  ) {
    return "logged";
  }

  return "none";
}

function countFormulasInWorkbook(wb: XLSX.WorkBook): number {
  let count = 0;
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    if (!ws) continue;
    for (const key of Object.keys(ws)) {
      if (key.startsWith("!")) continue;
      const cell = ws[key] as XLSX.CellObject | undefined;
      if (cell && cell.f) {
        count += 1;
      }
    }
  }
  return count;
}

function findLikelyHeaderRow(ws: XLSX.WorkSheet): number {
  const ref = ws["!ref"];
  if (!ref) return 1;
  const range = XLSX.utils.decode_range(ref);
  const maxScanRow = Math.min(range.e.r, 14);
  const maxScanCol = Math.min(range.e.c, 25);

  let bestRow = range.s.r + 1;
  let bestScore = -1;

  for (let r = range.s.r; r <= maxScanRow; r++) {
    let textCount = 0;
    let formulaCount = 0;
    let mappedCount = 0;

    for (let c = range.s.c; c <= maxScanCol; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = ws[addr] as XLSX.CellObject | undefined;
      if (!cell) continue;
      if (cell.f) {
        formulaCount += 1;
        continue;
      }
      const val = String(cell.v ?? "").trim();
      if (val.length > 0) {
        textCount += 1;
        if (guessFieldFromHeader(val) !== "none") {
          mappedCount += 1;
        }
      }
    }

    if (formulaCount > 0 || textCount < 2) continue;
    const score = mappedCount * 5 + textCount;
    if (score > bestScore) {
      bestScore = score;
      bestRow = r + 1; // 1-indexed
    }
  }

  return bestRow;
}

export function detectSheetColumns(
  binary: ArrayBuffer,
  targetSheet: string,
  requestedHeaderRow?: number
): { columns: TemplateColumnMapping[]; detectedHeaderRow: number } {
  const wb = XLSX.read(binary.slice(0), {
    type: "array",
    cellFormula: true,
    cellNF: true,
    cellStyles: true,
  });

  const ws = wb.Sheets[targetSheet] ?? wb.Sheets[wb.SheetNames[0]];
  if (!ws || !ws["!ref"]) {
    return { columns: [], detectedHeaderRow: requestedHeaderRow ?? 1 };
  }

  const range = XLSX.utils.decode_range(ws["!ref"]);
  const headerRow1 =
    requestedHeaderRow && requestedHeaderRow >= 1
      ? requestedHeaderRow
      : findLikelyHeaderRow(ws);
  const rIdx = headerRow1 - 1;

  const maxCol = Math.min(Math.max(range.e.c, 10), 25);
  const columns: TemplateColumnMapping[] = [];
  const usedFields = new Set<TemplateFieldKey>();

  for (let c = 0; c <= maxCol; c++) {
    const addr = XLSX.utils.encode_cell({ r: rIdx, c });
    const cell = ws[addr] as XLSX.CellObject | undefined;
    const rawHeader = cell && cell.v !== undefined ? String(cell.v).trim() : "";

    if (!rawHeader && c > range.e.c) break;
    if (!rawHeader && c > 12) continue;

    let guessed = guessFieldFromHeader(rawHeader);
    if (guessed !== "none" && usedFields.has(guessed)) {
      guessed = "none";
    }
    if (guessed !== "none") {
      usedFields.add(guessed);
    }

    columns.push({
      colIndex: c,
      colLetter: XLSX.utils.encode_col(c),
      headerLabel: rawHeader || `Column ${XLSX.utils.encode_col(c)}`,
      field: guessed,
    });
  }

  // Trim trailing unmapped empty columns
  while (
    columns.length > 0 &&
    columns[columns.length - 1].field === "none" &&
    columns[columns.length - 1].headerLabel.startsWith("Column ")
  ) {
    columns.pop();
  }

  return { columns, detectedHeaderRow: headerRow1 };
}

export function createTemplateFromBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  userId: string
): SavedXlsTemplate {
  const wb = XLSX.read(buffer.slice(0), {
    type: "array",
    cellFormula: true,
    cellNF: true,
    cellStyles: true,
  });

  if (wb.SheetNames.length === 0) {
    throw new Error("The workbook has no worksheets.");
  }

  // Prefer the first non-Summary sheet if there are multiple tabs (e.g. Summary + Data)
  const nonSummarySheet = wb.SheetNames.find(
    (name) => !/^summary$/i.test(name.trim()) && !/^dashboard$/i.test(name.trim())
  );
  const targetSheet = nonSummarySheet ?? wb.SheetNames[0];
  const { columns, detectedHeaderRow } = detectSheetColumns(buffer, targetSheet);
  const formulaCount = countFormulasInWorkbook(wb);
  const baseName =
    fileName.replace(/\.(xlsx|xls|ods|csv)$/i, "").trim() || "Custom Register";
  const nowIso = new Date().toISOString();

  return {
    id: `tpl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    userId,
    name: baseName.slice(0, 60),
    fileName,
    sizeBytes: buffer.byteLength,
    sheetNames: wb.SheetNames,
    targetSheet,
    headerRow: detectedHeaderRow,
    startRow: detectedHeaderRow + 1,
    categoryFilter: "all",
    formulaCount,
    columns,
    createdAt: nowIso,
    updatedAt: nowIso,
    binary: buffer,
  };
}

export async function parseTemplateWorkbook(
  file: File,
  userId: string
): Promise<SavedXlsTemplate> {
  const buffer = await file.arrayBuffer();
  return createTemplateFromBuffer(buffer, file.name, userId);
}

function getCategoryLabel(entryType: EntryType, t: TranslationBundle): string {
  switch (entryType) {
    case "file":
      return t.tabFiles;
    case "mb":
      return t.tabMbs;
    case "eoat":
      return t.tabEoat;
    case "letter":
      return t.tabLetters;
    case "estimate":
      return t.tabEstimates;
    case "nomination":
      return t.tabNominations;
    case "tender":
      return t.tabTenders;
    case "court":
      return t.tabCourt;
    case "rti":
      return t.tabRti;
    case "grievance":
      return t.tabGrievance;
    default:
      return t.tabReports;
  }
}

function getFieldValue(
  report: FieldReport,
  rowIndex: number,
  field: TemplateFieldKey,
  lang: Language,
  t: TranslationBundle
): string | number {
  switch (field) {
    case "sNo":
      return rowIndex + 1;
    case "refNo":
      return report.fileNumber || "-";
    case "section":
      return getOperatorDisplayName(report.operator, lang);
    case "department":
      return report.location;
    case "workType":
      return t.workType[report.workType];
    case "details":
      return report.details;
    case "workRecordedDate":
      return report.workRecordedDate
        ? formatShortDate(report.workRecordedDate, lang)
        : "-";
    case "workCheckMeasuredDate":
      return report.workCheckMeasuredDate
        ? formatShortDate(report.workCheckMeasuredDate, lang)
        : "-";
    case "qaQcDate":
      return report.qaQcDate ? formatShortDate(report.qaQcDate, lang) : "-";
    case "status":
      return t.status[report.status];
    case "entryType":
      return getCategoryLabel(report.entryType, t);
    case "logged":
      return formatDateTime(report.timestamp, lang);
    default:
      return "";
  }
}

export function fillAndDownloadTemplate(
  template: SavedXlsTemplate,
  reports: FieldReport[],
  lang: Language,
  t: TranslationBundle
): number {
  if (template.targetSheet === "PMAJAY_Review") {
    const { binary, extractedRowCount } = createPmajayCollectorWorkbook(reports);
    const pmajayWb = XLSX.read(binary, {
      type: "array",
      cellFormula: true,
      cellNF: true,
      cellStyles: true,
    });
    const safeSlug =
      template.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "pmajay-collector-review";
    const datePart = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(pmajayWb, `${safeSlug}-${datePart}.xlsx`, {
      bookType: "xlsx",
      cellStyles: true,
    });
    return extractedRowCount;
  }

  const filteredReports =
    template.categoryFilter === "all"
      ? reports
      : reports.filter((r) => r.entryType === template.categoryFilter);

  const wb = XLSX.read(template.binary.slice(0), {
    type: "array",
    cellFormula: true,
    cellNF: true,
    cellStyles: true,
  });

  const targetSheetName = wb.Sheets[template.targetSheet]
    ? template.targetSheet
    : wb.SheetNames[0];
  const ws = wb.Sheets[targetSheetName];
  if (!ws) {
    throw new Error("Target worksheet not found in saved template.");
  }

  const activeMappings = template.columns.filter((col) => col.field !== "none");
  const startRowIdx = Math.max(template.startRow - 1, template.headerRow);
  const currentRange = ws["!ref"]
    ? XLSX.utils.decode_range(ws["!ref"])
    : { s: { r: 0, c: 0 }, e: { r: startRowIdx, c: 0 } };

  const sheetRules = template.cellRules?.[targetSheetName] ?? {};

  // Clear previously filled/sample non-formula, non-locked values in mapped columns from startRow down
  for (let r = startRowIdx; r <= currentRange.e.r; r++) {
    for (const col of activeMappings) {
      if (sheetRules[`${r}:${col.colIndex}`] === "locked") continue;
      const addr = XLSX.utils.encode_cell({ r, c: col.colIndex });
      const existing = ws[addr] as XLSX.CellObject | undefined;
      if (existing && !existing.f) {
        delete ws[addr];
      }
    }
  }

  // Write filtered records without overwriting formula cells (cell.f) or explicitly locked cells
  let maxRowWritten = currentRange.e.r;
  let maxColWritten = currentRange.e.c;

  filteredReports.forEach((report, idx) => {
    const r = startRowIdx + idx;
    if (r > maxRowWritten) maxRowWritten = r;

    for (const col of activeMappings) {
      if (col.colIndex > maxColWritten) maxColWritten = col.colIndex;
      if (sheetRules[`${r}:${col.colIndex}`] === "locked") continue;
      const addr = XLSX.utils.encode_cell({ r, c: col.colIndex });
      const existing = ws[addr] as XLSX.CellObject | undefined;
      if (existing && existing.f) {
        // Preserve existing formula cell in the template
        continue;
      }

      const value = getFieldValue(report, idx, col.field, lang, t);
      const cell: XLSX.CellObject =
        typeof value === "number"
          ? { t: "n", v: value }
          : { t: "s", v: value };

      if (existing?.s) {
        cell.s = existing.s;
      }
      if (existing?.z) {
        cell.z = existing.z;
      }
      ws[addr] = cell;
    }
  });

  ws["!ref"] = XLSX.utils.encode_range({
    s: { r: Math.min(currentRange.s.r, 0), c: Math.min(currentRange.s.c, 0) },
    e: { r: maxRowWritten, c: maxColWritten },
  });

  const safeSlug =
    template.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "custom-register";
  const datePart = new Date().toISOString().slice(0, 10);

  XLSX.writeFile(wb, `${safeSlug}-${datePart}.xlsx`, {
    bookType: "xlsx",
    cellStyles: true,
  });

  return filteredReports.length;
}
