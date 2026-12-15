import * as XLSX from "xlsx";
import type { FieldReport } from "../types";
import { extractPmajayRowsFromReports } from "./pmajayExtractor";

export interface EditableCellData {
  raw: string; // e.g. "=SUM(B5:B15)", "120", "Pending", ""
  numFmt?: string;
  style?: unknown;
}

export interface SheetMergeRange {
  s: { r: number; c: number };
  e: { r: number; c: number };
}

export interface EditableSheetGrid {
  name: string;
  rowCount: number;
  colCount: number;
  cells: Record<string, EditableCellData>; // key = `${r}:${c}` (0-indexed)
  merges?: SheetMergeRange[];
}

export interface EditableWorkbookModel {
  sheetOrder: string[];
  sheets: Record<string, EditableSheetGrid>;
}

export interface EvaluatedCellResult {
  display: string;
  value: string | number | boolean;
  isFormula: boolean;
  isError: boolean;
}

function cellKey(r: number, c: number): string {
  return `${r}:${c}`;
}

export function isPlainNumericValue(raw: string): boolean {
  const trimmed = raw.trim();
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) return false;
  if (/^-?0\d+$/.test(trimmed)) return false;
  return Number.isFinite(Number(trimmed));
}

export function loadWorkbookForEditing(binary: ArrayBuffer): EditableWorkbookModel {
  const wb = XLSX.read(binary.slice(0), {
    type: "array",
    cellFormula: true,
    cellNF: true,
    cellStyles: true,
  });

  const sheetOrder = [...wb.SheetNames];
  const sheets: Record<string, EditableSheetGrid> = {};

  for (const name of sheetOrder) {
    const ws = wb.Sheets[name];
    const cells: Record<string, EditableCellData> = {};
    let maxR = 19;
    let maxC = 10;

    if (ws && ws["!ref"]) {
      const range = XLSX.utils.decode_range(ws["!ref"]);
      maxR = Math.max(range.e.r + 5, 19);
      maxC = Math.max(range.e.c + 2, 10);

      for (const addr of Object.keys(ws)) {
        if (addr.startsWith("!")) continue;
        const decoded = XLSX.utils.decode_cell(addr);
        const cell = ws[addr] as XLSX.CellObject | undefined;
        if (!cell) continue;

        let raw = "";
        if (cell.f) {
          raw = `=${cell.f}`;
        } else if (cell.v !== undefined && cell.v !== null) {
          raw = String(cell.v);
        }

        if (raw !== "" || cell.z || cell.s) {
          cells[cellKey(decoded.r, decoded.c)] = {
            raw,
            numFmt: typeof cell.z === "string" ? cell.z : undefined,
            style: cell.s,
          };
        }
        if (decoded.r + 5 > maxR) maxR = decoded.r + 5;
        if (decoded.c + 2 > maxC) maxC = decoded.c + 2;
      }
    }

    const merges: SheetMergeRange[] = Array.isArray(ws?.["!merges"])
      ? ws["!merges"].map((m) => ({
          s: { r: m.s.r, c: m.s.c },
          e: { r: m.e.r, c: m.e.c },
        }))
      : [];

    sheets[name] = {
      name,
      rowCount: Math.min(maxR + 1, 500),
      colCount: Math.min(maxC + 1, 40),
      cells,
      merges,
    };
  }

  return { sheetOrder, sheets };
}

export function exportWorkbookModelToBinary(
  originalBinary: ArrayBuffer | null,
  model: EditableWorkbookModel
): { binary: ArrayBuffer; formulaCount: number } {
  const baseWb = originalBinary
    ? XLSX.read(originalBinary.slice(0), {
        type: "array",
        cellFormula: true,
        cellNF: true,
        cellStyles: true,
      })
    : XLSX.utils.book_new();

  const outWb = XLSX.utils.book_new();
  let formulaCount = 0;

  for (const sheetName of model.sheetOrder) {
    const grid = model.sheets[sheetName];
    if (!grid) continue;

    const existingWs = baseWb.Sheets[sheetName];
    const ws: XLSX.WorkSheet = {};

    if (existingWs) {
      if (existingWs["!cols"]) ws["!cols"] = existingWs["!cols"];
      if (existingWs["!rows"]) ws["!rows"] = existingWs["!rows"];
      if (existingWs["!merges"]) ws["!merges"] = existingWs["!merges"];
      // Never copy "!protect" so all cells remain editable in Excel / Sheets
    }

    if (grid.merges && grid.merges.length > 0) {
      ws["!merges"] = grid.merges.map((m) => ({
        s: { r: m.s.r, c: m.s.c },
        e: { r: m.e.r, c: m.e.c },
      }));
    }

    let maxR = 0;
    let maxC = 0;
    let hasAnyCell = false;

    for (const key of Object.keys(grid.cells)) {
      const cellData = grid.cells[key];
      if (!cellData) continue;
      const [rStr, cStr] = key.split(":");
      const r = Number(rStr);
      const c = Number(cStr);
      if (!Number.isInteger(r) || !Number.isInteger(c)) continue;

      const raw = cellData.raw;
      const trimmed = raw.trim();
      if (trimmed === "") continue;

      hasAnyCell = true;
      if (r > maxR) maxR = r;
      if (c > maxC) maxC = c;

      const addr = XLSX.utils.encode_cell({ r, c });
      const evalRes = evaluateCell(model, sheetName, r, c);

      let outCell: XLSX.CellObject;
      if (trimmed.startsWith("=") && trimmed.length > 1) {
        formulaCount += 1;
        const cached = evalRes.value;
        if (typeof cached === "number" && Number.isFinite(cached)) {
          outCell = { t: "n", v: cached, f: trimmed.slice(1) };
        } else if (typeof cached === "boolean") {
          outCell = { t: "b", v: cached, f: trimmed.slice(1) };
        } else {
          outCell = { t: "s", v: String(cached ?? ""), f: trimmed.slice(1) };
        }
      } else if (isPlainNumericValue(trimmed)) {
        outCell = { t: "n", v: Number(trimmed) };
      } else if (trimmed.toUpperCase() === "TRUE") {
        outCell = { t: "b", v: true };
      } else if (trimmed.toUpperCase() === "FALSE") {
        outCell = { t: "b", v: false };
      } else {
        outCell = { t: "s", v: raw };
      }

      if (cellData.numFmt) {
        outCell.z = cellData.numFmt;
      }
      if (cellData.style) {
        outCell.s = cellData.style;
      }

      ws[addr] = outCell;
    }

    ws["!ref"] = hasAnyCell
      ? XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } })
      : "A1:A1";

    if (!ws["!cols"]) {
      ws["!cols"] = Array.from({ length: Math.max(maxC + 1, 8) }, () => ({
        wch: 18,
      }));
    }

    XLSX.utils.book_append_sheet(outWb, ws, sheetName);
  }

  const binary = XLSX.write(outWb, {
    type: "array",
    bookType: "xlsx",
    cellStyles: true,
  }) as ArrayBuffer;

  return { binary, formulaCount };
}

// --- Safe In-Browser Excel Formula Evaluator ---

type EvalScalar = string | number | boolean;

function parseCellRefToken(
  token: string,
  defaultSheet: string
): { sheet: string; r: number; c: number } | null {
  const bangIdx = token.lastIndexOf("!");
  let sheet = defaultSheet;
  let refPart = token;
  if (bangIdx >= 0) {
    let rawSheet = token.slice(0, bangIdx).trim();
    if (rawSheet.startsWith("'") && rawSheet.endsWith("'")) {
      rawSheet = rawSheet.slice(1, -1).replace(/''/g, "'");
    }
    sheet = rawSheet;
    refPart = token.slice(bangIdx + 1).trim();
  }

  const cleaned = refPart.replace(/\$/g, "").toUpperCase();
  const match = /^([A-Z]{1,3})(\d{1,5})$/.exec(cleaned);
  if (!match) return null;

  const colLetters = match[1];
  const rowNum = Number(match[2]);
  if (rowNum < 1) return null;

  let col = 0;
  for (let i = 0; i < colLetters.length; i++) {
    col = col * 26 + (colLetters.charCodeAt(i) - 64);
  }
  return { sheet, r: rowNum - 1, c: col - 1 };
}

function resolveRangeValues(
  model: EditableWorkbookModel,
  rangeToken: string,
  defaultSheet: string,
  visiting: Set<string>
): EvalScalar[] {
  const colonIdx = rangeToken.indexOf(":");
  if (colonIdx < 0) {
    const ref = parseCellRefToken(rangeToken, defaultSheet);
    if (!ref) return [];
    return [evalCellRaw(model, ref.sheet, ref.r, ref.c, visiting)];
  }

  const leftStr = rangeToken.slice(0, colonIdx).trim();
  const rightStr = rangeToken.slice(colonIdx + 1).trim();
  const left = parseCellRefToken(leftStr, defaultSheet);
  if (!left) return [];
  const right = parseCellRefToken(rightStr, left.sheet);
  if (!right) return [];

  const r1 = Math.min(left.r, right.r);
  const r2 = Math.max(left.r, right.r);
  const c1 = Math.min(left.c, right.c);
  const c2 = Math.max(left.c, right.c);

  const values: EvalScalar[] = [];
  for (let r = r1; r <= r2; r++) {
    for (let c = c1; c <= c2; c++) {
      values.push(evalCellRaw(model, left.sheet, r, c, visiting));
    }
  }
  return values;
}

function splitTopLevelArgs(argStr: string): string[] {
  const args: string[] = [];
  let current = "";
  let depth = 0;
  let inQuotes = false;
  let inSheetQuotes = false;

  for (let i = 0; i < argStr.length; i++) {
    const ch = argStr[i];
    if (ch === '"' && !inSheetQuotes) {
      if (inQuotes && argStr[i + 1] === '"') {
        current += '""';
        i += 1;
        continue;
      }
      inQuotes = !inQuotes;
      current += ch;
      continue;
    }
    if (ch === "'" && !inQuotes) {
      inSheetQuotes = !inSheetQuotes;
      current += ch;
      continue;
    }
    if (!inQuotes && !inSheetQuotes) {
      if (ch === "(") depth += 1;
      else if (ch === ")") depth -= 1;
      else if (ch === "," && depth === 0) {
        args.push(current.trim());
        current = "";
        continue;
      }
    }
    current += ch;
  }
  if (current.trim() !== "" || args.length > 0) {
    args.push(current.trim());
  }
  return args;
}

function matchesCriteria(value: EvalScalar, criteria: EvalScalar): boolean {
  const critStr = String(criteria).trim();
  const opMatch = /^(<=|>=|<>|!=|<|>|=)(.*)$/.exec(critStr);
  if (opMatch) {
    const op = opMatch[1];
    const rhsRaw = opMatch[2].trim();
    const rhsNum = Number(rhsRaw);
    const valNum = typeof value === "number" ? value : Number(value);
    if (
      rhsRaw !== "" &&
      Number.isFinite(rhsNum) &&
      String(value).trim() !== "" &&
      Number.isFinite(valNum)
    ) {
      if (op === "<") return valNum < rhsNum;
      if (op === "<=") return valNum <= rhsNum;
      if (op === ">") return valNum > rhsNum;
      if (op === ">=") return valNum >= rhsNum;
      if (op === "<>" || op === "!=") return valNum !== rhsNum;
      return valNum === rhsNum;
    }
    const valStr = String(value).toLowerCase();
    const rhsLower = rhsRaw.toLowerCase();
    if (op === "<>" || op === "!=") return valStr !== rhsLower;
    if (op === "=") return valStr === rhsLower;
    return false;
  }

  if (critStr.includes("*") || critStr.includes("?")) {
    const regexStr =
      "^" +
      critStr
        .replace(/[.+^${}()|[\]\\]/g, "\\$&")
        .replace(/\*/g, ".*")
        .replace(/\?/g, ".") +
      "$";
    return new RegExp(regexStr, "i").test(String(value));
  }

  if (
    typeof value === "number" &&
    critStr !== "" &&
    Number.isFinite(Number(critStr))
  ) {
    return value === Number(critStr);
  }
  return String(value).toLowerCase() === critStr.toLowerCase();
}

function toNumeric(val: EvalScalar): number | null {
  if (typeof val === "number") return Number.isFinite(val) ? val : null;
  if (typeof val === "boolean") return val ? 1 : 0;
  const trimmed = String(val).trim();
  if (trimmed === "") return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function evalExpression(
  expr: string,
  model: EditableWorkbookModel,
  sheetName: string,
  visiting: Set<string>
): EvalScalar {
  const s = expr.trim();
  if (s === "") return "";

  // String literal
  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) {
    let valid = true;
    for (let i = 1; i < s.length - 1; i++) {
      if (s[i] === '"') {
        if (s[i + 1] === '"') i += 1;
        else {
          valid = false;
          break;
        }
      }
    }
    if (valid) {
      return s.slice(1, -1).replace(/""/g, '"');
    }
  }

  // Strip wrapping parentheses
  if (s.startsWith("(") && s.endsWith(")")) {
    let depth = 0;
    let inQ = false;
    let wrapsWhole = true;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === '"') inQ = !inQ;
      else if (!inQ) {
        if (ch === "(") depth += 1;
        else if (ch === ")") {
          depth -= 1;
          if (depth === 0 && i < s.length - 1) {
            wrapsWhole = false;
            break;
          }
        }
      }
    }
    if (wrapsWhole) {
      return evalExpression(s.slice(1, -1), model, sheetName, visiting);
    }
  }

  // Binary comparison operators at top level
  const compOps = ["<=", ">=", "<>", "!=", "=", "<", ">"];
  {
    let depth = 0;
    let inQ = false;
    let inSQ = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === '"' && !inSQ) inQ = !inQ;
      else if (ch === "'" && !inQ) inSQ = !inSQ;
      else if (!inQ && !inSQ) {
        if (ch === "(") depth += 1;
        else if (ch === ")") depth -= 1;
        else if (depth === 0) {
          const matchedOp = compOps.find((op) => s.startsWith(op, i));
          if (matchedOp) {
            const left = evalExpression(s.slice(0, i), model, sheetName, visiting);
            const right = evalExpression(
              s.slice(i + matchedOp.length),
              model,
              sheetName,
              visiting
            );
            const ln = toNumeric(left);
            const rn = toNumeric(right);
            if (ln !== null && rn !== null) {
              if (matchedOp === "<=") return ln <= rn;
              if (matchedOp === ">=") return ln >= rn;
              if (matchedOp === "<>" || matchedOp === "!=") return ln !== rn;
              if (matchedOp === "=") return ln === rn;
              if (matchedOp === "<") return ln < rn;
              if (matchedOp === ">") return ln > rn;
            }
            const ls = String(left).toLowerCase();
            const rs = String(right).toLowerCase();
            if (matchedOp === "=") return ls === rs;
            if (matchedOp === "<>" || matchedOp === "!=") return ls !== rs;
            if (matchedOp === "<") return ls < rs;
            if (matchedOp === "<=") return ls <= rs;
            if (matchedOp === ">") return ls > rs;
            if (matchedOp === ">=") return ls >= rs;
          }
        }
      }
    }
  }

  // String concatenation (&)
  {
    let depth = 0;
    let inQ = false;
    let inSQ = false;
    for (let i = s.length - 1; i >= 0; i--) {
      const ch = s[i];
      if (ch === '"' && !inSQ) inQ = !inQ;
      else if (ch === "'" && !inQ) inSQ = !inSQ;
      else if (!inQ && !inSQ) {
        if (ch === ")") depth += 1;
        else if (ch === "(") depth -= 1;
        else if (depth === 0 && ch === "&") {
          const left = evalExpression(s.slice(0, i), model, sheetName, visiting);
          const right = evalExpression(s.slice(i + 1), model, sheetName, visiting);
          return `${left}${right}`;
        }
      }
    }
  }

  // Addition & Subtraction (+ / -)
  {
    let depth = 0;
    let inQ = false;
    let inSQ = false;
    for (let i = s.length - 1; i > 0; i--) {
      const ch = s[i];
      if (ch === '"' && !inSQ) inQ = !inQ;
      else if (ch === "'" && !inQ) inSQ = !inSQ;
      else if (!inQ && !inSQ) {
        if (ch === ")") depth += 1;
        else if (ch === "(") depth -= 1;
        else if (depth === 0 && (ch === "+" || ch === "-")) {
          const prev = s.slice(0, i).trim();
          const prevChar = prev[prev.length - 1];
          if (
            prev !== "" &&
            !["+", "-", "*", "/", "^", "(", ",", "="].includes(prevChar)
          ) {
            const left = toNumeric(evalExpression(prev, model, sheetName, visiting)) ?? 0;
            const right =
              toNumeric(evalExpression(s.slice(i + 1), model, sheetName, visiting)) ?? 0;
            return ch === "+" ? left + right : left - right;
          }
        }
      }
    }
  }

  // Multiplication & Division (* / /)
  {
    let depth = 0;
    let inQ = false;
    let inSQ = false;
    for (let i = s.length - 1; i > 0; i--) {
      const ch = s[i];
      if (ch === '"' && !inSQ) inQ = !inQ;
      else if (ch === "'" && !inQ) inSQ = !inSQ;
      else if (!inQ && !inSQ) {
        if (ch === ")") depth += 1;
        else if (ch === "(") depth -= 1;
        else if (depth === 0 && (ch === "*" || ch === "/")) {
          const left =
            toNumeric(evalExpression(s.slice(0, i), model, sheetName, visiting)) ?? 0;
          const right =
            toNumeric(evalExpression(s.slice(i + 1), model, sheetName, visiting)) ?? 0;
          if (ch === "/") {
            if (right === 0) return "#DIV/0!";
            return left / right;
          }
          return left * right;
        }
      }
    }
  }

  // Exponentiation (^)
  {
    let depth = 0;
    let inQ = false;
    let inSQ = false;
    for (let i = s.length - 1; i > 0; i--) {
      const ch = s[i];
      if (ch === '"' && !inSQ) inQ = !inQ;
      else if (ch === "'" && !inQ) inSQ = !inSQ;
      else if (!inQ && !inSQ) {
        if (ch === ")") depth += 1;
        else if (ch === "(") depth -= 1;
        else if (depth === 0 && ch === "^") {
          const left =
            toNumeric(evalExpression(s.slice(0, i), model, sheetName, visiting)) ?? 0;
          const right =
            toNumeric(evalExpression(s.slice(i + 1), model, sheetName, visiting)) ?? 0;
          return Math.pow(left, right);
        }
      }
    }
  }

  // Unary minus
  if (s.startsWith("-")) {
    const val = toNumeric(evalExpression(s.slice(1), model, sheetName, visiting));
    return val === null ? "#VALUE!" : -val;
  }

  // Function call: NAME(args...)
  const fnMatch = /^([A-Za-z_][A-Za-z0-9_.]*)\(([\s\S]*)\)$/.exec(s);
  if (fnMatch) {
    const fnName = fnMatch[1].toUpperCase();
    const args = splitTopLevelArgs(fnMatch[2]);

    const collectArgValues = (): EvalScalar[] => {
      const out: EvalScalar[] = [];
      for (const arg of args) {
        if (arg.includes(":") && !arg.startsWith('"')) {
          out.push(...resolveRangeValues(model, arg, sheetName, visiting));
        } else {
          out.push(evalExpression(arg, model, sheetName, visiting));
        }
      }
      return out;
    };

    const collectNumbers = (): number[] =>
      collectArgValues()
        .map((v) => (typeof v === "number" ? v : toNumeric(v)))
        .filter((n): n is number => n !== null);

    switch (fnName) {
      case "SUM":
        return collectNumbers().reduce((acc, n) => acc + n, 0);
      case "AVERAGE":
      case "AVG": {
        const nums = collectNumbers();
        return nums.length === 0
          ? 0
          : nums.reduce((acc, n) => acc + n, 0) / nums.length;
      }
      case "COUNT":
        return collectArgValues().filter(
          (v) => typeof v === "number" || (typeof v === "string" && isPlainNumericValue(v))
        ).length;
      case "COUNTA":
        return collectArgValues().filter((v) => String(v).trim() !== "").length;
      case "MIN": {
        const nums = collectNumbers();
        return nums.length === 0 ? 0 : Math.min(...nums);
      }
      case "MAX": {
        const nums = collectNumbers();
        return nums.length === 0 ? 0 : Math.max(...nums);
      }
      case "ROUND": {
        const val =
          toNumeric(evalExpression(args[0] ?? "0", model, sheetName, visiting)) ?? 0;
        const digits =
          toNumeric(evalExpression(args[1] ?? "0", model, sheetName, visiting)) ?? 0;
        const factor = Math.pow(10, Math.round(digits));
        return Math.round(val * factor) / factor;
      }
      case "COUNTIF": {
        if (args.length < 2) return 0;
        const vals = resolveRangeValues(model, args[0], sheetName, visiting);
        const crit = evalExpression(args[1], model, sheetName, visiting);
        return vals.filter((v) => matchesCriteria(v, crit)).length;
      }
      case "SUMIF": {
        if (args.length < 2) return 0;
        const condVals = resolveRangeValues(model, args[0], sheetName, visiting);
        const crit = evalExpression(args[1], model, sheetName, visiting);
        const sumVals = args[2]
          ? resolveRangeValues(model, args[2], sheetName, visiting)
          : condVals;
        let total = 0;
        for (let i = 0; i < condVals.length; i++) {
          if (matchesCriteria(condVals[i], crit)) {
            const num = toNumeric(sumVals[i] ?? 0);
            if (num !== null) total += num;
          }
        }
        return total;
      }
      case "IF": {
        const cond = evalExpression(args[0] ?? "FALSE", model, sheetName, visiting);
        const truthy =
          typeof cond === "boolean"
            ? cond
            : typeof cond === "number"
              ? cond !== 0
              : String(cond).trim().toLowerCase() === "true";
        if (truthy) {
          return args[1] !== undefined
            ? evalExpression(args[1], model, sheetName, visiting)
            : true;
        }
        return args[2] !== undefined
          ? evalExpression(args[2], model, sheetName, visiting)
          : false;
      }
      case "AND":
        return collectArgValues().every((v) => Boolean(v) && v !== "FALSE");
      case "OR":
        return collectArgValues().some((v) => Boolean(v) && v !== "FALSE");
      case "CONCAT":
      case "CONCATENATE":
        return collectArgValues().map((v) => String(v)).join("");
      default:
        return `#NAME?`;
    }
  }

  // Booleans / numbers
  if (s.toUpperCase() === "TRUE") return true;
  if (s.toUpperCase() === "FALSE") return false;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);

  // Single cell reference (possibly cross-sheet)
  const cellRef = parseCellRefToken(s, sheetName);
  if (cellRef) {
    return evalCellRaw(model, cellRef.sheet, cellRef.r, cellRef.c, visiting);
  }

  return `#ERR!`;
}

function evalCellRaw(
  model: EditableWorkbookModel,
  sheetName: string,
  r: number,
  c: number,
  visiting: Set<string>
): EvalScalar {
  const visitKey = `${sheetName}!${r}:${c}`;
  if (visiting.has(visitKey)) return "#CYCLE!";

  const grid = model.sheets[sheetName];
  if (!grid) return "";
  const cell = grid.cells[cellKey(r, c)];
  if (!cell) return "";

  const trimmed = cell.raw.trim();
  if (trimmed === "") return "";

  if (trimmed.startsWith("=") && trimmed.length > 1) {
    visiting.add(visitKey);
    try {
      return evalExpression(trimmed.slice(1), model, sheetName, visiting);
    } finally {
      visiting.delete(visitKey);
    }
  }

  if (isPlainNumericValue(trimmed)) return Number(trimmed);
  return cell.raw;
}

export function evaluateCell(
  model: EditableWorkbookModel,
  sheetName: string,
  r: number,
  c: number
): EvaluatedCellResult {
  const grid = model.sheets[sheetName];
  const cell = grid?.cells[cellKey(r, c)];
  const raw = cell?.raw ?? "";
  const trimmed = raw.trim();
  const isFormula = trimmed.startsWith("=") && trimmed.length > 1;

  if (trimmed === "") {
    return { display: "", value: "", isFormula: false, isError: false };
  }

  const val = evalCellRaw(model, sheetName, r, c, new Set<string>());
  const strVal = String(val);
  const isError =
    isFormula &&
    (strVal.startsWith("#ERR") ||
      strVal.startsWith("#DIV/0") ||
      strVal.startsWith("#CYCLE") ||
      strVal.startsWith("#NAME") ||
      strVal.startsWith("#VALUE"));

  let display = strVal;
  if (typeof val === "number" && Number.isFinite(val)) {
    if (cell?.numFmt && cell.numFmt.includes("%")) {
      display = `${(val * 100).toFixed(1)}%`;
    } else if (cell?.numFmt && cell.numFmt.includes("0.00")) {
      display = val.toFixed(2);
    } else if (!Number.isInteger(val)) {
      display = Number(val.toFixed(2)).toString();
    } else {
      display = String(val);
    }
  }

  return { display, value: val, isFormula, isError };
}

export function createBlankAutoCalculatedWorkbook(lang: "te" | "en"): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  const headers =
    lang === "te"
      ? ["క్ర.సం.", "వివరాలు / పని పేరు", "విభాగం", "పరిమాణం", "రేటు (₹)", "మొత్తం (₹)", "స్థితి"]
      : ["S.No", "Item / Work Description", "Section", "Qty", "Rate", "Amount", "Status"];

  const rows: Array<Array<string | number>> = [
    [lang === "te" ? "ఆటో-లెక్కింపు షీట్ ఫార్మాట్" : "Auto-Calculated Sheet Format"],
    [],
    headers,
    [1, lang === "te" ? "నమూనా అంశం 1" : "Sample Item 1", "Section A", 10, 500, 5000, "Pending"],
    [2, lang === "te" ? "నమూనా అంశం 2" : "Sample Item 2", "Section B", 5, 1200, 6000, "Completed"],
    [3, "", "", 0, 0, 0, ""],
    [4, "", "", 0, 0, 0, ""],
    [5, "", "", 0, 0, 0, ""],
    [],
    [lang === "te" ? "మొత్తం" : "Grand Total", "", "", 15, "", 11000, ""],
  ];

  const ws = XLSX.utils.aoa_to_sheet(rows);
  // Inject live formulas in Amount column (F4:F8) and Grand Total row (row 10)
  for (let r = 4; r <= 8; r++) {
    ws[`F${r}`] = { t: "n", v: r === 4 ? 5000 : r === 5 ? 6000 : 0, f: `D${r}*E${r}` };
  }
  ws["D10"] = { t: "n", v: 15, f: "SUM(D4:D8)" };
  ws["F10"] = { t: "n", v: 11000, f: "SUM(F4:F8)" };
  ws["!cols"] = [
    { wch: 8 },
    { wch: 28 },
    { wch: 16 },
    { wch: 10 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
  ];

  XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
  return XLSX.write(wb, {
    type: "array",
    bookType: "xlsx",
    cellStyles: true,
  }) as ArrayBuffer;
}

export function createPmajayCollectorWorkbook(
  reports: FieldReport[] = [],
  options?: { pmajayOnly?: boolean }
): {
  binary: ArrayBuffer;
  cellRules: Record<string, Record<string, "locked" | "required">>;
  extractedRowCount: number;
} {
  const wb = XLSX.utils.book_new();
  const sheetName = "PMAJAY_Review";
  const ws: XLSX.WorkSheet = {};

  const extractedRows =
    reports.length > 0 ? extractPmajayRowsFromReports(reports, options) : [];
  const dataRowCount = Math.max(20, extractedRows.length);

  const titleStyle = {
    font: { bold: true, sz: 12, color: { rgb: "0F172A" } },
    alignment: { horizontal: "center", vertical: "center", wrapText: true },
    fill: { fgColor: { rgb: "E2E8F0" } },
  };
  const groupStyle = {
    font: { bold: true, sz: 10, color: { rgb: "1E293B" } },
    alignment: { horizontal: "center", vertical: "center", wrapText: true },
    fill: { fgColor: { rgb: "F1F5F9" } },
  };
  const headerStyle = {
    font: { bold: true, sz: 10, color: { rgb: "0F172A" } },
    alignment: { horizontal: "center", vertical: "center", wrapText: true },
    fill: { fgColor: { rgb: "F8FAFC" } },
  };
  const indexStyle = {
    font: { bold: true, sz: 9, color: { rgb: "334155" } },
    alignment: { horizontal: "center", vertical: "center" },
    fill: { fgColor: { rgb: "E2E8F0" } },
  };
  const totalStyle = {
    font: { bold: true, sz: 10, color: { rgb: "0F172A" } },
    alignment: { horizontal: "center", vertical: "center" },
    fill: { fgColor: { rgb: "E2E8F0" } },
  };

  const setStr = (r: number, c: number, val: string, style?: unknown) => {
    const addr = XLSX.utils.encode_cell({ r, c });
    ws[addr] = style ? { t: "s", v: val, s: style } : { t: "s", v: val };
  };
  const setNum = (r: number, c: number, val: number, numFmt?: string, style?: unknown) => {
    const addr = XLSX.utils.encode_cell({ r, c });
    const cell: XLSX.CellObject = { t: "n", v: val };
    if (numFmt) cell.z = numFmt;
    if (style) cell.s = style;
    ws[addr] = cell;
  };
  const setFormula = (
    r: number,
    c: number,
    formula: string,
    cached = 0,
    numFmt?: string,
    style?: unknown
  ) => {
    const addr = XLSX.utils.encode_cell({ r, c });
    const cell: XLSX.CellObject = { t: "n", v: cached, f: formula };
    if (numFmt) cell.z = numFmt;
    if (style) cell.s = style;
    ws[addr] = cell;
  };

  // Row 1 (r=0): Title banner
  setStr(
    0,
    0,
    "PMAJAY WORKS SANCTIONED DATED 24-07-2026 / CEO ZP , MTM — Review to Collector for EE (RWS&S Dept, Machilipatnam)",
    titleStyle
  );

  // Row 2 (r=1): Group headers
  setStr(
    1,
    2,
    "PMAJY works abstract for all works (less than 5 lakhs and greater than 5 lakhs tender process)",
    groupStyle
  );
  setStr(1, 8, "Process of entrustment", groupStyle);

  // Rows 3-4 (r=2, r=3): Column headers & sub-headers
  setStr(2, 0, "Sl. No", headerStyle);
  setStr(2, 1, "Sub division", headerStyle);
  setStr(2, 2, "Constituency", headerStyle);
  setStr(2, 3, "Mandal", headerStyle);
  setStr(2, 4, "Est. Cost\n(Lakhs)", headerStyle);
  setStr(2, 5, "No.of works Sanctioned", headerStyle);
  setStr(2, 6, "Not Required / Nomenclature change", headerStyle);
  setStr(2, 7, "No of works takenup\n(col 8 = col 6 - col 7)", headerStyle);
  setStr(2, 8, "Nomination to be received", headerStyle);
  setStr(2, 9, "Work Order to be issued", headerStyle);
  setStr(2, 10, "Tender process to be completed", headerStyle);
  setStr(2, 11, "Status of the work", headerStyle);
  setStr(3, 11, "Completed", headerStyle);
  setStr(3, 12, "Progress", headerStyle);
  setStr(3, 13, "Not Started/Not grounded", headerStyle);
  setStr(2, 14, "NIDHI Portal work completed yes/no", headerStyle);
  setStr(2, 15, "Bill process at division office", headerStyle);
  setStr(2, 16, "Amount to be paid", headerStyle);
  setStr(3, 16, "Bills submitted to PAO", headerStyle);
  setStr(3, 17, "VWD to be billed", headerStyle);
  setStr(
    2,
    18,
    "If Not Required, Specify Reason (Like already executed in other grant...)",
    headerStyle
  );

  // Row 5 (r=4): Column reference numbers 1..19
  const colNums = [
    1,
    2,
    3,
    4,
    5,
    6,
    7,
    8,
    9,
    10,
    11,
    12,
    13,
    "14=(9+10+11)",
    15,
    16,
    17,
    18,
    19,
  ];
  colNums.forEach((val, idx) => {
    if (typeof val === "number") {
      setNum(4, idx, val, undefined, indexStyle);
    } else {
      setStr(4, idx, val, indexStyle);
    }
  });

  // Rows 6..(5 + dataRowCount): extracted rows + pre-numbered blank capacity rows with live formulas
  const firstDataRow1 = 6;
  const lastDataRow1 = 5 + dataRowCount;

  let totalEstCost = 0;
  let totalSanctioned = 0;
  let totalNotRequired = 0;
  let totalTakenUp = 0;
  let totalNomination = 0;
  let totalWorkOrder = 0;
  let totalTender = 0;
  let totalCompleted = 0;
  let totalProgress = 0;
  let totalNotStarted = 0;
  let totalBillDiv = 0;
  let totalPao = 0;
  let totalVwd = 0;

  for (let i = 0; i < dataRowCount; i++) {
    const row1 = firstDataRow1 + i;
    const r = row1 - 1;
    const item = extractedRows[i];

    setNum(r, 0, i + 1);

    if (item) {
      const takenUp = Math.max(0, item.sanctionedCount - item.notRequiredCount);
      const notStarted =
        item.nominationToReceive + item.workOrderToIssue + item.tenderToComplete;

      setStr(r, 1, item.subDivision);
      setStr(r, 2, item.constituency);
      setStr(r, 3, item.mandal);
      setNum(r, 4, item.estCostLakhs, "0.00");
      setNum(r, 5, item.sanctionedCount);
      setNum(r, 6, item.notRequiredCount);
      setFormula(r, 7, `F${row1}-G${row1}`, takenUp);
      setNum(r, 8, item.nominationToReceive);
      setNum(r, 9, item.workOrderToIssue);
      setNum(r, 10, item.tenderToComplete);
      setNum(r, 11, item.completedCount);
      setNum(r, 12, item.inProgressCount);
      setFormula(r, 13, `I${row1}+J${row1}+K${row1}`, notStarted);
      if (item.nidhiCompleted) {
        setStr(r, 14, item.nidhiCompleted);
      }
      setNum(r, 15, item.billProcessDiv);
      setNum(r, 16, item.billsSubmittedPaoLakhs, "0.00");
      setNum(r, 17, item.vwdToBeBilledLakhs, "0.00");
      if (item.notRequiredReason) {
        setStr(r, 18, item.notRequiredReason);
      }

      totalEstCost += item.estCostLakhs;
      totalSanctioned += item.sanctionedCount;
      totalNotRequired += item.notRequiredCount;
      totalTakenUp += takenUp;
      totalNomination += item.nominationToReceive;
      totalWorkOrder += item.workOrderToIssue;
      totalTender += item.tenderToComplete;
      totalCompleted += item.completedCount;
      totalProgress += item.inProgressCount;
      totalNotStarted += notStarted;
      totalBillDiv += item.billProcessDiv;
      totalPao += item.billsSubmittedPaoLakhs;
      totalVwd += item.vwdToBeBilledLakhs;
    } else {
      setNum(r, 4, 0, "0.00");
      setFormula(r, 7, `F${row1}-G${row1}`, 0);
      setFormula(r, 13, `I${row1}+J${row1}+K${row1}`, 0);
      setNum(r, 16, 0, "0.00");
      setNum(r, 17, 0, "0.00");
    }
  }

  // TOTAL row right after data rows
  const totalRowIdx = 5 + dataRowCount;
  const totalRow1 = totalRowIdx + 1;
  setStr(totalRowIdx, 0, "TOTAL", totalStyle);

  const cachedTotals: Record<number, number> = {
    4: Math.round(totalEstCost * 100) / 100,
    5: totalSanctioned,
    6: totalNotRequired,
    7: totalTakenUp,
    8: totalNomination,
    9: totalWorkOrder,
    10: totalTender,
    11: totalCompleted,
    12: totalProgress,
    13: totalNotStarted,
    15: totalBillDiv,
    16: Math.round(totalPao * 100) / 100,
    17: Math.round(totalVwd * 100) / 100,
  };

  for (const [cStr, cachedVal] of Object.entries(cachedTotals)) {
    const c = Number(cStr);
    const colLetter = XLSX.utils.encode_col(c);
    const fmt = c === 4 || c === 16 || c === 17 ? "0.00" : undefined;
    setFormula(
      totalRowIdx,
      c,
      `SUM(${colLetter}${firstDataRow1}:${colLetter}${lastDataRow1})`,
      cachedVal,
      fmt,
      totalStyle
    );
  }

  ws["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 18 } },
    { s: { r: 1, c: 2 }, e: { r: 1, c: 7 } },
    { s: { r: 1, c: 8 }, e: { r: 1, c: 10 } },
    { s: { r: 2, c: 0 }, e: { r: 3, c: 0 } },
    { s: { r: 2, c: 1 }, e: { r: 3, c: 1 } },
    { s: { r: 2, c: 2 }, e: { r: 3, c: 2 } },
    { s: { r: 2, c: 3 }, e: { r: 3, c: 3 } },
    { s: { r: 2, c: 4 }, e: { r: 3, c: 4 } },
    { s: { r: 2, c: 5 }, e: { r: 3, c: 5 } },
    { s: { r: 2, c: 6 }, e: { r: 3, c: 6 } },
    { s: { r: 2, c: 7 }, e: { r: 3, c: 7 } },
    { s: { r: 2, c: 8 }, e: { r: 3, c: 8 } },
    { s: { r: 2, c: 9 }, e: { r: 3, c: 9 } },
    { s: { r: 2, c: 10 }, e: { r: 3, c: 10 } },
    { s: { r: 2, c: 11 }, e: { r: 2, c: 13 } },
    { s: { r: 2, c: 14 }, e: { r: 3, c: 14 } },
    { s: { r: 2, c: 15 }, e: { r: 3, c: 15 } },
    { s: { r: 2, c: 16 }, e: { r: 2, c: 17 } },
    { s: { r: 2, c: 18 }, e: { r: 3, c: 18 } },
    { s: { r: totalRowIdx, c: 0 }, e: { r: totalRowIdx, c: 3 } },
  ];

  ws["!ref"] = `A1:S${totalRow1}`;
  ws["!cols"] = [
    { wch: 7 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 18 },
    { wch: 18 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 12 },
    { wch: 12 },
    { wch: 20 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 30 },
  ];
  ws["!rows"] = [
    { hpt: 26 },
    { hpt: 24 },
    { hpt: 28 },
    { hpt: 28 },
    { hpt: 20 },
  ];

  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  const binary = XLSX.write(wb, {
    type: "array",
    bookType: "xlsx",
    cellStyles: true,
  }) as ArrayBuffer;

  const sheetRules: Record<string, "locked" | "required"> = {};
  // Lock header rows 1..5 (indices 0..4)
  for (let r = 0; r <= 4; r++) {
    for (let c = 0; c <= 18; c++) {
      sheetRules[`${r}:${c}`] = "locked";
    }
  }
  // Lock Total label + non-formula Total cells in bottom TOTAL row
  for (let c = 0; c <= 3; c++) {
    sheetRules[`${totalRowIdx}:${c}`] = "locked";
  }
  sheetRules[`${totalRowIdx}:14`] = "locked";
  sheetRules[`${totalRowIdx}:18`] = "locked";

  return {
    binary,
    cellRules: {
      [sheetName]: sheetRules,
    },
    extractedRowCount: extractedRows.length,
  };
}
