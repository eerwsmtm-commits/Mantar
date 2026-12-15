import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";
import type { GenerateContentResponse, Part } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type EntryTypeValue =
  | "report"
  | "file"
  | "mb"
  | "eoat"
  | "letter"
  | "estimate"
  | "nomination"
  | "tender"
  | "court"
  | "rti"
  | "grievance";

interface ReportSummaryInput {
  entryType?: EntryTypeValue;
  fileNumber?: string;
  location: string;
  workType: string;
  details: string;
  status: string;
  operator: string;
  dateKey?: string;
  workRecordedDate?: string;
  workCheckMeasuredDate?: string;
  qaQcDate?: string;
  timestamp?: string;
}

interface AttachmentInput {
  kind?: "pdf" | "excel" | "google_sheet";
  name?: string;
  mimeType?: string;
  base64Data?: string;
  extractedText?: string;
}

interface AssistantChatMessage {
  role: "user" | "model";
  text: string;
  attachments?: AttachmentInput[];
}

function buildMessageParts(msg: AssistantChatMessage): Part[] {
  const parts: Part[] = [];
  const attachments = Array.isArray(msg.attachments) ? msg.attachments.slice(0, 5) : [];
  const spreadsheetSections: string[] = [];

  for (const att of attachments) {
    const safeName = String(att?.name || "document").slice(0, 140);
    if (att?.kind === "pdf" && typeof att.base64Data === "string" && att.base64Data.length > 0) {
      parts.push({
        inlineData: {
          mimeType: "application/pdf",
          data: att.base64Data,
        },
      });
      parts.push({
        text: `[Attached PDF Document: ${safeName}]`,
      });
    } else if (
      (att?.kind === "excel" || att?.kind === "google_sheet") &&
      typeof att.extractedText === "string" &&
      att.extractedText.trim().length > 0
    ) {
      const label = att.kind === "google_sheet" ? "Google Sheet" : "Excel / Spreadsheet";
      spreadsheetSections.push(
        `[Attached ${label}: ${safeName}]\n${att.extractedText.slice(0, 45000)}`
      );
    }
  }

  const combinedText = [msg.text, ...spreadsheetSections].filter(Boolean).join("\n\n");
  if (combinedText) {
    parts.push({ text: combinedText });
  }
  return parts;
}

function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) return urlMatch[1];
  if (/^[a-zA-Z0-9-_]{15,120}$/.test(trimmed)) return trimmed;
  return null;
}

function escapeCsvCell(value: unknown): string {
  const str = value == null ? "" : String(value);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function createGeminiClient(apiKey: string) {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "25mb" }));

  app.post("/api/daily-summary", async (req: Request, res: Response) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({
          error: "GEMINI_API_KEY is not configured in environment secrets.",
        });
        return;
      }

      const { reports, lang, entryType } = req.body as {
        reports?: ReportSummaryInput[];
        lang?: "te" | "en";
        entryType?: EntryTypeValue;
      };

      const targetType: EntryTypeValue =
        entryType === "file"
          ? "file"
          : entryType === "mb"
            ? "mb"
            : entryType === "eoat"
              ? "eoat"
              : entryType === "letter"
                ? "letter"
                : entryType === "estimate"
                  ? "estimate"
                  : entryType === "nomination"
                    ? "nomination"
                    : entryType === "tender"
                      ? "tender"
                      : entryType === "court"
                        ? "court"
                        : entryType === "rti"
                          ? "rti"
                          : entryType === "grievance"
                            ? "grievance"
                            : "report";

      if (!Array.isArray(reports) || reports.length === 0) {
        const emptyMessages: Record<typeof targetType, string> = {
          report: "At least one report from today is required to generate a summary.",
          file: "At least one Bill File entry from today is required to generate a summary.",
          mb: "At least one MB entry from today is required to generate a summary.",
          eoat: "At least one EOAT / Agreement entry from today is required to generate a summary.",
          letter: "At least one Letter / CL / EL entry from today is required to generate a summary.",
          estimate: "At least one Estimate for TS entry from today is required to generate a summary.",
          nomination: "At least one Nomination / Work Order entry from today is required to generate a summary.",
          tender: "At least one Tender Float / LOA entry from today is required to generate a summary.",
          court: "At least one Court File entry from today is required to generate a summary.",
          rti: "At least one RTI File entry from today is required to generate a summary.",
          grievance: "At least one Grievance File entry from today is required to generate a summary.",
        };
        res.status(400).json({ error: emptyMessages[targetType] });
        return;
      }

      const targetLang = lang === "en" ? "en" : "te";
      const compactReports = reports.slice(0, 50).map((r) => ({
        fileNumber: r.fileNumber ? String(r.fileNumber).slice(0, 60) : undefined,
        location: String(r.location || "").slice(0, 120),
        workType: String(r.workType || "").slice(0, 40),
        details: String(r.details || "").slice(0, 400),
        status: String(r.status || "").slice(0, 40),
        operator: String(r.operator || "").slice(0, 80),
        workRecordedDate: r.workRecordedDate
          ? String(r.workRecordedDate).slice(0, 10)
          : undefined,
        workCheckMeasuredDate: r.workCheckMeasuredDate
          ? String(r.workCheckMeasuredDate).slice(0, 10)
          : undefined,
        qaQcDate: r.qaQcDate ? String(r.qaQcDate).slice(0, 10) : undefined,
      }));

      const ai = createGeminiClient(apiKey);

      const systemInstructions: Record<"te" | "en", Record<typeof targetType, string>> = {
        te: {
          report:
            "మీరు ఒక ఆఫీస్ వర్క్ సూపర్‌వైజర్ అసిస్టెంట్. ఈ రోజు నమోదైన ఆఫీస్ రిపోర్ట్‌లను విశ్లేషించి, ఖచ్చితంగా 3 సంక్షిప్త, స్పష్టమైన మరియు కార్యాచరణకు ఉపయోగపడే ముఖ్య అంశాలను తెలుగులో అందించండి. ప్రతి అంశం గరిష్టంగా 1-2 వాక్యాలలో ఉండాలి.",
          file:
            "మీరు ఒక ఆఫీస్ వర్క్ సూపర్‌వైజర్ అసిస్టెంట్. ఈ రోజు నమోదైన బిల్ ఫైళ్లను విశ్లేషించి, ఖచ్చితంగా 3 సంక్షిప్త, స్పష్టమైన మరియు కార్యాచరణకు ఉపయోగపడే ముఖ్య అంశాలను తెలుగులో అందించండి. ప్రతి అంశం గరిష్టంగా 1-2 వాక్యాలలో ఉండాలి.",
          mb:
            "మీరు ఒక ఆఫీస్ వర్క్ సూపర్‌వైజర్ అసిస్టెంట్. ఈ రోజు నమోదైన కొలత పుస్తకాలు (MBs) వివరాలను విశ్లేషించి, ఖచ్చితంగా 3 సంక్షిప్త, స్పష్టమైన మరియు కార్యాచరణకు ఉపయోగపడే ముఖ్య అంశాలను తెలుగులో అందించండి. ప్రతి అంశం గరిష్టంగా 1-2 వాక్యాలలో ఉండాలి.",
          eoat:
            "మీరు ఒక ఆఫీస్ వర్క్ సూపర్‌వైజర్ అసిస్టెంట్. ఈ రోజు నమోదైన EOAT మరియు అగ్రిమెంట్ వివరాలను విశ్లేషించి, ఖచ్చితంగా 3 సంక్షిప్త, స్పష్టమైన మరియు కార్యాచరణకు ఉపయోగపడే ముఖ్య అంశాలను తెలుగులో అందించండి. ప్రతి అంశం గరిష్టంగా 1-2 వాక్యాలలో ఉండాలి.",
          letter:
            "మీరు ఒక ఆఫీస్ వర్క్ సూపర్‌వైజర్ అసిస్టెంట్. ఈ రోజు నమోదైన లెటర్లు, CLలు మరియు ELల వివరాలను విశ్లేషించి, ఖచ్చితంగా 3 సంక్షిప్త, స్పష్టమైన మరియు కార్యాచరణకు ఉపయోగపడే ముఖ్య అంశాలను తెలుగులో అందించండి. ప్రతి అంశం గరిష్టంగా 1-2 వాక్యాలలో ఉండాలి.",
          estimate:
            "మీరు ఒక ఆఫీస్ వర్క్ సూపర్‌వైజర్ అసిస్టెంట్. ఈ రోజు నమోదైన సాంకేతిక అనుమతి (TS) అంచనాల వివరాలను విశ్లేషించి, ఖచ్చితంగా 3 సంక్షిప్త, స్పష్టమైన మరియు కార్యాచరణకు ఉపయోగపడే ముఖ్య అంశాలను తెలుగులో అందించండి. ప్రతి అంశం గరిష్టంగా 1-2 వాక్యాలలో ఉండాలి.",
          nomination:
            "మీరు ఒక ఆఫీస్ వర్క్ సూపర్‌వైజర్ అసిస్టెంట్. ఈ రోజు నమోదైన నామినేషన్లు మరియు వర్క్ ఆర్డర్ల వివరాలను విశ్లేషించి, ఖచ్చితంగా 3 సంక్షిప్త, స్పష్టమైన మరియు కార్యాచరణకు ఉపయోగపడే ముఖ్య అంశాలను తెలుగులో అందించండి. ప్రతి అంశం గరిష్టంగా 1-2 వాక్యాలలో ఉండాలి.",
          tender:
            "మీరు ఒక ఆఫీస్ వర్క్ సూపర్‌వైజర్ అసిస్టెంట్. ఈ రోజు నమోదైన టెండర్ల ఫ్లోట్ మరియు LOA వివరాలను విశ్లేషించి, ఖచ్చితంగా 3 సంక్షిప్త, స్పష్టమైన మరియు కార్యాచరణకు ఉపయోగపడే ముఖ్య అంశాలను తెలుగులో అందించండి. ప్రతి అంశం గరిష్టంగా 1-2 వాక్యాలలో ఉండాలి.",
          court:
            "మీరు ఒక ఆఫీస్ వర్క్ సూపర్‌వైజర్ అసిస్టెంట్. ఈ రోజు నమోదైన కోర్ట్ ఫైళ్లు, WP కేసులు మరియు కౌంటర్ అఫిడవిట్ వివరాలను విశ్లేషించి, ఖచ్చితంగా 3 సంక్షిప్త, స్పష్టమైన మరియు కార్యాచరణకు ఉపయోగపడే ముఖ్య అంశాలను తెలుగులో అందించండి. ప్రతి అంశం గరిష్టంగా 1-2 వాక్యాలలో ఉండాలి.",
          rti:
            "మీరు ఒక ఆఫీస్ వర్క్ సూపర్‌వైజర్ అసిస్టెంట్. ఈ రోజు నమోదైన RTI ఫైళ్లు, దరఖాస్తులు మరియు సమాధాన గడువులను విశ్లేషించి, ఖచ్చితంగా 3 సంక్షిప్త, స్పష్టమైన మరియు కార్యాచరణకు ఉపయోగపడే ముఖ్య అంశాలను తెలుగులో అందించండి. ప్రతి అంశం గరిష్టంగా 1-2 వాక్యాలలో ఉండాలి.",
          grievance:
            "మీరు ఒక ఆఫీస్ వర్క్ సూపర్‌వైజర్ అసిస్టెంట్. ఈ రోజు నమోదైన గ్రీవెన్స్ / ప్రజా ఫిర్యాదుల ఫైళ్లను విశ్లేషించి, ఖచ్చితంగా 3 సంక్షిప్త, స్పష్టమైన మరియు కార్యాచరణకు ఉపయోగపడే ముఖ్య అంశాలను తెలుగులో అందించండి. ప్రతి అంశం గరిష్టంగా 1-2 వాక్యాలలో ఉండాలి.",
        },
        en: {
          report:
            "You are an office operations supervisor assistant. Analyze today's office work reports and produce exactly 3 concise, actionable key takeaways in English. Keep each point to 1-2 clear sentences covering overall volume/departments, urgent pending/support items, and completion progress.",
          file:
            "You are an office operations supervisor assistant. Analyze today's registered Bill Files and produce exactly 3 concise, actionable key takeaways in English. Keep each point to 1-2 clear sentences covering overall volume/departments, urgent pending bill files, and completion progress.",
          mb:
            "You are an office operations supervisor assistant. Analyze today's registered Measurement Books (MBs) and produce exactly 3 concise, actionable key takeaways in English. Keep each point to 1-2 clear sentences covering overall volume/departments, pending MB verifications, and completion progress.",
          eoat:
            "You are an office operations supervisor assistant. Analyze today's EOAT (Extension of Time) and Agreements entries and produce exactly 3 concise, actionable key takeaways in English. Keep each point to 1-2 clear sentences covering pending approvals, agreement progress, and completion status.",
          letter:
            "You are an office operations supervisor assistant. Analyze today's Letters, CLs (Casual Leaves), and ELs (Earned Leaves) entries and produce exactly 3 concise, actionable key takeaways in English. Keep each point to 1-2 clear sentences covering correspondence volume, pending leave/letter approvals, and completion status.",
          estimate:
            "You are an office operations supervisor assistant. Analyze today's Estimates for TS (Technical Sanction) and produce exactly 3 concise, actionable key takeaways in English. Keep each point to 1-2 clear sentences covering pending technical sanctions, departments involved, and approval progress.",
          nomination:
            "You are an office operations supervisor assistant. Analyze today's Nominations and Work Orders and produce exactly 3 concise, actionable key takeaways in English. Keep each point to 1-2 clear sentences covering pending work orders, assigned agencies/sections, and completion status.",
          tender:
            "You are an office operations supervisor assistant. Analyze today's Tenders Float and LOA (Letter of Acceptance) entries and produce exactly 3 concise, actionable key takeaways in English. Keep each point to 1-2 clear sentences covering floated tenders, pending LOA approvals, and completion status.",
          court:
            "You are an office operations supervisor assistant. Analyze today's Court Files (WP cases, counter-affidavits, hearing dates) and produce exactly 3 concise, actionable key takeaways in English. Keep each point to 1-2 clear sentences covering pending legal filings, urgent hearings, and completion status.",
          rti:
            "You are an office operations supervisor assistant. Analyze today's RTI (Right to Information) Files and produce exactly 3 concise, actionable key takeaways in English. Keep each point to 1-2 clear sentences covering pending PIO replies, statutory deadlines, and completion status.",
          grievance:
            "You are an office operations supervisor assistant. Analyze today's Grievance / PGRS Files and produce exactly 3 concise, actionable key takeaways in English. Keep each point to 1-2 clear sentences covering pending public petitions, field enquiry status, and redressal completion.",
        },
      };

      const labelByType: Record<"te" | "en", Record<typeof targetType, string>> = {
        te: {
          report: "రిపోర్ట్‌ల",
          file: "బిల్ ఫైళ్ల",
          mb: "MB ల",
          eoat: "EOAT / అగ్రిమెంట్ల",
          letter: "లెటర్లు / CLs / ELs",
          estimate: "TS అంచనాల",
          nomination: "నామినేషన్లు / వర్క్ ఆర్డర్ల",
          tender: "టెండర్లు ఫ్లోట్ / LOA",
          court: "కోర్ట్ ఫైళ్ల",
          rti: "RTI ఫైళ్ల",
          grievance: "గ్రీవెన్స్ ఫైళ్ల",
        },
        en: {
          report: "reports",
          file: "Bill Files",
          mb: "MBs (Measurement Books)",
          eoat: "EOAT / Agreements",
          letter: "Letters / CLs / ELs",
          estimate: "Estimates for TS",
          nomination: "Nominations / Work Orders",
          tender: "Tenders Float / LOA",
          court: "Court Files",
          rti: "RTI Files",
          grievance: "Grievance Files",
        },
      };

      const systemInstruction = systemInstructions[targetLang][targetType];

      const prompt =
        targetLang === "te"
          ? `ఈ రోజు నమోదైన ఆఫీస్ ${labelByType.te[targetType]} వివరాలు:\n${JSON.stringify(compactReports)}\n\nదయచేసి 3 ముఖ్య అంశాలను JSON రూపంలో ఇవ్వండి.`
          : `Today's office ${labelByType.en[targetType]}:\n${JSON.stringify(compactReports)}\n\nProvide 3 key summary takeaways as JSON.`;

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              points: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "Exactly 3 concise summary bullet points.",
              },
            },
            required: ["points"],
          },
        },
      });

      const rawText = (response.text ?? "{}").trim();
      const parsed = JSON.parse(rawText) as { points?: unknown };
      const points = Array.isArray(parsed.points)
        ? parsed.points.map((p) => String(p)).slice(0, 3)
        : [];

      if (points.length === 0) {
        res.status(502).json({
          error: "Unable to parse summary points from the AI response.",
        });
        return;
      }

      res.json({ points });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to generate daily summary.";
      console.error("Daily summary generation error:", err);
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/assistant", async (req: Request, res: Response) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({
          error: "GEMINI_API_KEY is not configured in environment secrets.",
        });
        return;
      }

      const body = req.body as {
        messages?: AssistantChatMessage[];
        lang?: "te" | "en";
        scope?: "tab" | "all";
        context?: {
          activeTab?: EntryTypeValue;
          userSection?: string;
          role?: "operator" | "supervisor";
          dateKey?: string;
          countsByType?: Record<string, number>;
          reports?: ReportSummaryInput[];
        };
      };

      const rawMessages = Array.isArray(body.messages) ? body.messages : [];
      const sanitizedMessages: AssistantChatMessage[] = rawMessages
        .slice(-20)
        .map((m) => ({
          role: m?.role === "model" ? ("model" as const) : ("user" as const),
          text: String(m?.text ?? "").trim().slice(0, 3000),
          attachments: Array.isArray(m?.attachments) ? m.attachments.slice(0, 5) : undefined,
        }))
        .filter((m) => m.text.length > 0 || (m.attachments && m.attachments.length > 0));

      // Ensure history starts with a user message and extract latest user prompt
      while (sanitizedMessages.length > 0 && sanitizedMessages[0].role !== "user") {
        sanitizedMessages.shift();
      }

      const lastMessage = sanitizedMessages[sanitizedMessages.length - 1];
      if (!lastMessage || lastMessage.role !== "user") {
        res.status(400).json({ error: "A user message or attachment is required." });
        return;
      }

      const priorMessages = sanitizedMessages.slice(0, -1);
      // Merge consecutive same-role messages in prior history to keep turn alternation valid
      const history: Array<{ role: "user" | "model"; parts: Part[] }> = [];
      for (const msg of priorMessages) {
        const msgParts = buildMessageParts(msg);
        if (msgParts.length === 0) continue;
        const lastHist = history[history.length - 1];
        if (lastHist && lastHist.role === msg.role) {
          lastHist.parts.push(...msgParts);
        } else {
          history.push({ role: msg.role, parts: msgParts });
        }
      }

      const targetLang = body.lang === "en" ? "en" : "te";
      const scope = body.scope === "all" ? "all" : "tab";
      const ctx = body.context ?? {};
      const compactRecords = Array.isArray(ctx.reports)
        ? ctx.reports.slice(0, 120).map((r) => ({
            entryType: r.entryType || "report",
            fileNumber: r.fileNumber ? String(r.fileNumber).slice(0, 60) : undefined,
            section: String(r.operator || "").slice(0, 80),
            department: String(r.location || "").slice(0, 120),
            workType: String(r.workType || "").slice(0, 40),
            details: String(r.details || "").slice(0, 300),
            status: String(r.status || "").slice(0, 40),
            dateKey: r.dateKey ? String(r.dateKey).slice(0, 10) : undefined,
            workRecordedDate: r.workRecordedDate
              ? String(r.workRecordedDate).slice(0, 10)
              : undefined,
            workCheckMeasuredDate: r.workCheckMeasuredDate
              ? String(r.workCheckMeasuredDate).slice(0, 10)
              : undefined,
            qaQcDate: r.qaQcDate ? String(r.qaQcDate).slice(0, 10) : undefined,
          }))
        : [];

      const workspaceSnapshot = {
        todayDate: ctx.dateKey || new Date().toISOString().slice(0, 10),
        userRole: ctx.role === "supervisor" ? "supervisor" : "section_operator",
        userSection: String(ctx.userSection || "").slice(0, 80),
        activeCategoryTab: ctx.activeTab || "report",
        scope,
        countsByType: ctx.countsByType || {},
        totalRecordsProvided: compactRecords.length,
        records: compactRecords,
      };

      const systemInstruction =
        targetLang === "te"
          ? `మీ పేరు DVR AI — RWS&S విభాగం, మచిలీపట్నం, కృష్ణా జిల్లా, ఆంధ్రప్రదేశ్ (ఆఫీస్ వర్క్ ట్రాకర్) కోసం పనిచేసే నిపుణులైన ఆఫీస్ అసిస్టెంట్.
మీరు 11 వర్క్ విభాగాలను ట్రాక్ చేయడంలో సహాయపడతారు: రిపోర్ట్‌లు (report), బిల్ ఫైళ్లు (file), MBలు / కొలత పుస్తకాలు (mb), EOAT / అగ్రిమెంట్లు (eoat), లెటర్లు / CLలు / ELలు (letter), TS అంచనాలు (estimate), నామినేషన్లు / వర్క్ ఆర్డర్లు (nomination), టెండర్లు ఫ్లోట్ / LOA (tender), కోర్ట్ ఫైళ్లు (court), RTI ఫైళ్లు (rti), మరియు గ్రీవెన్స్ ఫైళ్లు (grievance).
అలాగే యూజర్ అప్‌లోడ్ చేసిన PDF డాక్యుమెంట్లు, Excel (.xls/.xlsx/.csv) ఫైళ్లు మరియు Google Sheets డేటాను మీరు విశ్లేషించి సారాంశం, పట్టికలు మరియు నోట్‌లను సిద్ధం చేయగలరు.
ప్రతి ఎంట్రీలో status (pending / in_progress / completed) మరియు ఐచ్ఛిక తేదీలు (workRecordedDate, workCheckMeasuredDate, qaQcDate) ఉండవచ్చు.

కఠిన నియమాలు:
1. క్రింద ఇచ్చిన WORKSPACE_RECORDS JSON లేదా యూజర్ జత చేసిన PDF/Excel/Google Sheets ఫైళ్ల ఆధారంగా మాత్రమే వాస్తవ సంఖ్యలు, ఫైల్ నంబర్లు, సెక్షన్లు మరియు తేదీలను చెప్పండి. లేని వివరాలను అస్సలు ఊహించి రాయకండి.
2. సరైన రికార్డులు లేకపోతే, స్పష్టంగా తెలియజేయండి.
3. స్పష్టమైన తెలుగులో, సంక్షిప్త బుల్లెట్ పాయింట్లు లేదా హెడ్డింగ్‌లతో చదవడానికి సులభంగా సమాధానం ఇవ్వండి (యూజర్ ఇంగ్లీష్‌లో అడిగితే తప్ప). ముడి JSON చూపించకండి.

WORKSPACE_RECORDS:
${JSON.stringify(workspaceSnapshot)}`
          : `Your name is DVR AI — an expert Office Operations Assistant for RWS&S Dept, Machilipatnam, Krishna District, AP (Office Work Tracker).
You help staff and supervisors track 11 work categories: Reports (report), Bill Files (file), Measurement Books / MBs (mb), EOAT / Agreements (eoat), Letters / CLs / ELs (letter), Estimates for TS (estimate), Nominations / Work Orders (nomination), Tenders Float / LOA (tender), Court Files (court), RTI Files (rti), and Grievance Files (grievance).
You can also read and analyze PDF documents, Excel (.xls/.xlsx/.csv) spreadsheets, and Google Sheets imported by the user in this chat.
Entries may have status (pending, in_progress, completed) and milestone dates (workRecordedDate, workCheckMeasuredDate, qaQcDate).

Strict Rules:
1. Ground all counts, file numbers, amounts, sections, departments, and dates strictly in the WORKSPACE_RECORDS JSON below or in the PDF/Excel/Google Sheets files attached by the user. Never fabricate values that are not present.
2. If no matching records or rows exist, say so clearly instead of guessing.
3. Format answers clearly with concise bullet points and clean headings in English (unless the user writes in Telugu). Do not dump raw JSON.

WORKSPACE_RECORDS:
${JSON.stringify(workspaceSnapshot)}`;

      const ai = createGeminiClient(apiKey);
      const chat = ai.chats.create({
        model: "gemini-4-hydrogen",
        history,
        config: {
          systemInstruction,
        },
      });

      const lastParts = buildMessageParts(lastMessage);
      const streamResponse = await chat.sendMessageStream({
        message: lastParts,
      });

      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders?.();

      let closed = false;
      req.on("close", () => {
        closed = true;
      });

      for await (const chunk of streamResponse) {
        if (closed) break;
        const c = chunk as GenerateContentResponse;
        const text = c.text ?? "";
        if (text) {
          res.write(`data: ${JSON.stringify({ text })}\n\n`);
        }
      }

      if (!closed) {
        res.write("data: [DONE]\n\n");
        res.end();
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to get response from DVR AI.";
      console.error("DVR AI error:", err);
      if (!res.headersSent) {
        res.status(500).json({ error: message });
      } else {
        res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
        res.end();
      }
    }
  });

  app.post("/api/sheets/read", async (req: Request, res: Response) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        res.status(401).json({ error: "Google Sheets access permission is required." });
        return;
      }

      const { spreadsheetInput, sheetName } = req.body as {
        spreadsheetInput?: string;
        sheetName?: string;
      };

      const spreadsheetId = extractSpreadsheetId(String(spreadsheetInput ?? ""));
      if (!spreadsheetId) {
        res.status(400).json({
          error: "Please enter a valid Google Sheets URL or Spreadsheet ID.",
        });
        return;
      }

      // Fetch spreadsheet metadata first so actual sheet tab names are never assumed
      const metaRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
          spreadsheetId
        )}?fields=properties.title,sheets.properties.title`,
        {
          headers: { Authorization: authHeader },
        }
      );

      if (!metaRes.ok) {
        const errBody = (await metaRes.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        const status = metaRes.status === 401 || metaRes.status === 403 ? metaRes.status : 400;
        res.status(status).json({
          error:
            errBody.error?.message ||
            `Unable to open Google Sheet (HTTP ${metaRes.status}).`,
        });
        return;
      }

      const metaData = (await metaRes.json()) as {
        properties?: { title?: string };
        sheets?: Array<{ properties?: { title?: string } }>;
      };

      const title = metaData.properties?.title || "Google Sheet";
      const availableSheets = (metaData.sheets ?? [])
        .map((s) => s.properties?.title)
        .filter((name): name is string => Boolean(name));

      if (availableSheets.length === 0) {
        res.status(404).json({ error: "No sheet tabs were found in this Google Sheet." });
        return;
      }

      const requestedSheet = sheetName?.trim();
      const sheetsToRead =
        requestedSheet && availableSheets.includes(requestedSheet)
          ? [requestedSheet]
          : availableSheets.slice(0, 5);

      const rangeParams = sheetsToRead
        .map((tab) => `ranges=${encodeURIComponent(`'${tab.replace(/'/g, "''")}'`)}`)
        .join("&");

      const valuesRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
          spreadsheetId
        )}/values:batchGet?${rangeParams}`,
        {
          headers: { Authorization: authHeader },
        }
      );

      if (!valuesRes.ok) {
        const errBody = (await valuesRes.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        res.status(valuesRes.status).json({
          error:
            errBody.error?.message ||
            `Unable to read Google Sheet values (HTTP ${valuesRes.status}).`,
        });
        return;
      }

      const valuesData = (await valuesRes.json()) as {
        valueRanges?: Array<{ range?: string; values?: unknown[][] }>;
      };

      let totalRows = 0;
      const sections: string[] = [];

      (valuesData.valueRanges ?? []).forEach((vr, index) => {
        const tabName = sheetsToRead[index] || `Sheet ${index + 1}`;
        const rows = Array.isArray(vr.values) ? vr.values : [];
        totalRows += rows.length;
        const csvLines = rows
          .slice(0, 800)
          .map((row) => row.map((cell) => escapeCsvCell(cell)).join(","))
          .join("\n");
        sections.push(`--- Tab: ${tabName} (${rows.length} rows) ---\n${csvLines}`);
      });

      const extractedText = sections.join("\n\n").slice(0, 42000);

      res.json({
        spreadsheetId,
        title,
        availableSheets,
        loadedSheets: sheetsToRead,
        rowCount: totalRows,
        extractedText,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to read Google Sheet.";
      console.error("Google Sheets read error:", err);
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/assistant/export-xls", async (req: Request, res: Response) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({
          error: "GEMINI_API_KEY is not configured in environment secrets.",
        });
        return;
      }

      const body = req.body as {
        sourceText?: string;
        lang?: "te" | "en";
      };

      const sourceText = String(body.sourceText ?? "").trim().slice(0, 24000);
      if (!sourceText) {
        res.status(400).json({ error: "No content provided to convert to Excel." });
        return;
      }

      const targetLang = body.lang === "en" ? "en" : "te";
      const ai = createGeminiClient(apiKey);

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents:
          targetLang === "te"
            ? `ఈ క్రింది వివరాలను శుభ్రమైన Excel షీట్ పట్టిక(లు)గా మార్చండి:\n\n${sourceText}`
            : `Convert the following office report/analysis text into clean structured Excel worksheet table(s):\n\n${sourceText}`,
        config: {
          systemInstruction:
            targetLang === "te"
              ? "మీరు DVR AI Excel జనరేటర్. ఇచ్చిన టెక్స్ట్ లేదా పట్టిక వివరాల నుండి 1 లేదా అంతకంటే ఎక్కువ స్పష్టమైన Excel షీట్లు (sheetName, headers, rows) తయారు చేయండి. ప్రతి row లో headers సంఖ్యకు సమానమైన columns ఉండాలి. సంఖ్యలు ఉన్న మొత్తం/సారాంశం వరుసలకు సాదా టెక్స్ట్ బదులు నిజమైన Excel ఫార్ములాలు (=SUM(B2:B10), =COUNTIF(...), =AVERAGE(...), =IF(...)) వాడండి మరియు సంఖ్యలను స్వచ్ఛమైన నంబర్లుగా ఇవ్వండి."
              : "You are DVR AI's Excel spreadsheet generator. Convert the provided office analysis or tabular text into 1 or more clean Excel worksheets (sheetName, headers, rows). Every row must match the column count of headers. For totals, counts, averages, or calculated columns, emit live Excel formulas starting with '=' (such as =SUM(B2:B10), =COUNTIF(...), =IF(...)) and keep numeric cells as plain numbers without currency text.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              sheets: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    sheetName: { type: Type.STRING },
                    headers: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    rows: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                    },
                  },
                  required: ["sheetName", "headers", "rows"],
                },
              },
            },
            required: ["sheets"],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim()) as {
        sheets?: Array<{
          sheetName?: string;
          headers?: string[];
          rows?: string[][];
        }>;
      };

      const sheets = Array.isArray(parsed.sheets) ? parsed.sheets : [];
      if (sheets.length === 0) {
        res.status(502).json({ error: "Unable to extract spreadsheet rows from response." });
        return;
      }

      res.json({ sheets });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to generate Excel data.";
      console.error("DVR AI XLS export error:", err);
      res.status(500).json({ error: message });
    }
  });

  const VALID_SECTIONS = [
    "DB Section Table 1",
    "DB Section Table 2",
    "DB Section Table 3",
    "DB Section Table 4",
    "DB Section Table 5",
    "DB Section Table 6",
    "DB Section Table 7",
    "DB Section Table 8",
    "DB Section Table 9",
    "AB Section Table 1",
    "AB Section Table 2",
    "AB Section Table 3",
    "AB Section Table 4",
    "AB Section Table 5",
    "AB Section Table 6",
    "AB Section Table 7",
    "AB Section Table 8",
    "AB Section Table 9",
    "Special AEE",
    "AE/AEE Avanigadda",
    "AE/AEE Challapalli",
    "AE/AEE Koduru",
    "AE/AEE Mopidevi",
    "AE/AEE Ghantasala",
    "AE/AEE Nagayalanka",
    "AEE Machilipatnam",
    "AEE Pedana",
    "AEE Bantumilli",
    "AEE Kruthivennu",
    "AEE Guduru",
    "AEE Gudiwada",
    "AEE Gudlavalleru",
    "AEE Nandivada",
    "AEE Pamarru",
    "AEE Movva",
    "AEE Pedaparupudi",
    "AEE Pamidimukkala",
    "AEE Thotlavalluru",
    "AEE Gannavaram",
    "AEE Unguturu",
    "AEE Bapulapadu",
    "AEE Uyyuru",
    "AEE Kankipadu",
    "AEE Penamaluru",
    "Special DEE",
    "DEE QA&QC",
    "DEE Avanigadda",
    "DEE Machilipatnam",
    "DEE Gudiwada",
    "DEE Gannavaram",
    "DEE Penamaluru",
    "DAO",
    "EE",
    "Water Testing Lab",
    "DWSM MIS",
    "DWSM CO",
    "DWSM FA 1",
    "DWSM FA 2",
    "DWSM FA 3",
    "D RWS&S E T1",
    "D RWS&S E T2",
    "D RWS&S E T3",
    "D RWS&S E A1",
    "D RWS&S E A2",
  ] as const;

  const VALID_ENTRY_TYPES = new Set<EntryTypeValue>([
    "report",
    "file",
    "mb",
    "eoat",
    "letter",
    "estimate",
    "nomination",
    "tender",
    "court",
    "rti",
    "grievance",
  ]);

  const resolveSuggestedSection = (
    rawSection: string,
    mandal: string,
    department: string,
    details: string
  ): string => {
    const trimmed = rawSection.trim();
    const exact = VALID_SECTIONS.find((s) => s.toLowerCase() === trimmed.toLowerCase());
    if (exact) return exact;

    const hay = `${trimmed} ${mandal} ${department} ${details}`.toLowerCase();
    if (hay.includes("avanigadda") || hay.includes("అవనిగడ్డ")) {
      return hay.includes("dee") ? "DEE Avanigadda" : "AE/AEE Avanigadda";
    }
    if (hay.includes("challapalli") || hay.includes("challapalle") || hay.includes("చల్లపల్లి")) {
      return "AE/AEE Challapalli";
    }
    if (hay.includes("koduru") || hay.includes("kodur") || hay.includes("కోడూరు")) {
      return "AE/AEE Koduru";
    }
    if (hay.includes("mopidevi") || hay.includes("మోపిదేవి")) {
      return "AE/AEE Mopidevi";
    }
    if (hay.includes("ghantasala") || hay.includes("gantasala") || hay.includes("ఘంటసాల")) {
      return "AE/AEE Ghantasala";
    }
    if (hay.includes("nagayalanka") || hay.includes("నగాయలంక") || hay.includes("నాగాయలంక")) {
      return "AE/AEE Nagayalanka";
    }
    if (hay.includes("machilipatnam") || hay.includes("mtm") || hay.includes("bandar") || hay.includes("మచిలీపట్నం") || hay.includes("బందరు")) {
      return hay.includes("dee") ? "DEE Machilipatnam" : "AEE Machilipatnam";
    }
    if (hay.includes("pedana") || hay.includes("పెడన")) {
      return "AEE Pedana";
    }
    if (hay.includes("bantumilli") || hay.includes("బంటుమిల్లి")) {
      return "AEE Bantumilli";
    }
    if (hay.includes("kruthivennu") || hay.includes("krithivennu") || hay.includes("కృతివెన్ను")) {
      return "AEE Kruthivennu";
    }
    if (hay.includes("guduru") || hay.includes("gudur") || hay.includes("గూడూరు")) {
      return "AEE Guduru";
    }
    if (hay.includes("gudiwada") || hay.includes("gudivada") || hay.includes("గుడివాడ")) {
      return hay.includes("dee") ? "DEE Gudiwada" : "AEE Gudiwada";
    }
    if (hay.includes("gudlavalleru") || hay.includes("గుడ్లవల్లేరు")) {
      return "AEE Gudlavalleru";
    }
    if (hay.includes("nandivada") || hay.includes("నందివాడ")) {
      return "AEE Nandivada";
    }
    if (hay.includes("pamarru") || hay.includes("పామర్రు")) {
      return "AEE Pamarru";
    }
    if (hay.includes("movva") || hay.includes("మొవ్వ")) {
      return "AEE Movva";
    }
    if (hay.includes("pedaparupudi") || hay.includes("పెదపారుపూడి")) {
      return "AEE Pedaparupudi";
    }
    if (hay.includes("pamidimukkala") || hay.includes("పామిడిముక్కల")) {
      return "AEE Pamidimukkala";
    }
    if (hay.includes("thotlavalluru") || hay.includes("totlavalluru") || hay.includes("తోట్లవల్లూరు")) {
      return "AEE Thotlavalluru";
    }
    if (hay.includes("gannavaram") || hay.includes("గన్నవరం")) {
      return hay.includes("dee") ? "DEE Gannavaram" : "AEE Gannavaram";
    }
    if (hay.includes("unguturu") || hay.includes("ఉంగుటూరు")) {
      return "AEE Unguturu";
    }
    if (hay.includes("bapulapadu") || hay.includes("బాపులపాడు")) {
      return "AEE Bapulapadu";
    }
    if (hay.includes("uyyuru") || hay.includes("vuyyuru") || hay.includes("ఉయ్యూరు")) {
      return "AEE Uyyuru";
    }
    if (hay.includes("kankipadu") || hay.includes("కంకిపాడు")) {
      return "AEE Kankipadu";
    }
    if (hay.includes("penamaluru") || hay.includes("పెనమలూరు")) {
      return hay.includes("dee") ? "DEE Penamaluru" : "AEE Penamaluru";
    }
    if (hay.includes("qa&qc") || hay.includes("qa/qc") || hay.includes("qa qc") || hay.includes("quality control")) {
      return "DEE QA&QC";
    }
    if (hay.includes("special dee")) return "Special DEE";
    if (hay.includes("special aee") || hay.includes("special ae")) return "Special AEE";
    if (hay.includes("water testing") || hay.includes("lab") || hay.includes("ల్యాబ్")) {
      return "Water Testing Lab";
    }
    if (hay.includes("dwsm mis")) return "DWSM MIS";
    if (hay.includes("dwsm co")) return "DWSM CO";
    if (hay.includes("dwsm fa 1") || hay.includes("fa1")) return "DWSM FA 1";
    if (hay.includes("dwsm fa 2") || hay.includes("fa2")) return "DWSM FA 2";
    if (hay.includes("dwsm fa 3") || hay.includes("fa3")) return "DWSM FA 3";
    if (hay.includes("dwsm")) return "DWSM MIS";
    if (hay.includes("t1")) return "D RWS&S E T1";
    if (hay.includes("t2")) return "D RWS&S E T2";
    if (hay.includes("t3")) return "D RWS&S E T3";
    if (hay.includes("a1")) return "D RWS&S E A1";
    if (hay.includes("a2")) return "D RWS&S E A2";
    const dbMatch = hay.match(/db(?:\s+section)?(?:\s+table)?\s*([1-9])/);
    if (dbMatch?.[1]) return `DB Section Table ${dbMatch[1]}`;
    const abMatch = hay.match(/ab(?:\s+section)?(?:\s+table)?\s*([1-9])/);
    if (abMatch?.[1]) return `AB Section Table ${abMatch[1]}`;
    if (
      hay.includes("dao") ||
      hay.includes("divisional accounts") ||
      hay.includes("accounts officer") ||
      hay.includes("audit") ||
      hay.includes("accounts") ||
      hay.includes("manager")
    ) {
      return "DAO";
    }
    if (hay.includes("executive engineer")) return "EE";
    if (hay.includes("dee")) return "Special DEE";
    if (hay.includes("ae/aee") || hay.includes("aee") || /\bae\b/.test(hay)) return "Special AEE";
    return "EE";
  };

  app.post("/api/extract-works-for-assignment", async (req: Request, res: Response) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({
          error: "GEMINI_API_KEY is not configured in environment secrets.",
        });
        return;
      }

      const body = req.body as {
        sourceKind?: "pdf" | "excel" | "google_sheet";
        fileName?: string;
        mimeType?: string;
        base64Data?: string;
        extractedText?: string;
        lang?: "te" | "en";
      };

      const sourceKind =
        body.sourceKind === "pdf" || body.sourceKind === "google_sheet"
          ? body.sourceKind
          : "excel";
      const fileName = String(body.fileName || "document").slice(0, 140);
      const targetLang = body.lang === "en" ? "en" : "te";

      const parts: Part[] = [];
      if (sourceKind === "pdf") {
        const b64 = typeof body.base64Data === "string" ? body.base64Data.trim() : "";
        if (!b64) {
          res.status(400).json({ error: "PDF file content is required." });
          return;
        }
        parts.push({
          inlineData: {
            mimeType: "application/pdf",
            data: b64,
          },
        });
      } else {
        const text =
          typeof body.extractedText === "string" ? body.extractedText.trim() : "";
        if (!text) {
          res.status(400).json({ error: "Spreadsheet text content is required." });
          return;
        }
        parts.push({
          text: `[Source ${sourceKind === "google_sheet" ? "Google Sheet" : "Excel"}: ${fileName}]\n${text.slice(0, 45000)}`,
        });
      }

      parts.push({
        text:
          targetLang === "te"
            ? `పై ${fileName} డాక్యుమెంట్ నుండి కేటాయించాల్సిన అన్ని పనులు / ఫైళ్లు / అంశాలను (గరిష్టంగా 80) వరుసలుగా వెలికి తీయండి. ప్రతి పనికి సంబంధిత ఆఫీస్ సెక్షన్ పేరును సూచించండి.`
            : `Extract all actionable works, files, tenders, nominations, grievances, or estimates (up to 80 items) from "${fileName}" so they can be assigned to the concerned office section.`,
      });

      const systemInstruction = `You are a structured work-assignment extractor for RWS&S Dept, Machilipatnam, Krishna District, AP.
Extract each distinct work, bill file, estimate, nomination/work order, tender, letter, MB, EOAT, court case, RTI, or grievance item from the uploaded PDF, Excel spreadsheet, or Google Sheet.

Allowed entryType values:
"report", "file", "mb", "eoat", "letter", "estimate", "nomination", "tender", "court", "rti", "grievance"

Allowed workType values:
"inspection" (reviews, surveys, site/estimate checks, tenders, court/RTI), "repair" (maintenance, urgent repairs, water supply works), "daily_update" (routine bills, letters, status updates)

Allowed suggestedSection values (choose exact string from this list):
${VALID_SECTIONS.join(", ")}

Rules:
1. Extract only items genuinely present in the attached document/spreadsheet. Skip summary total rows or blank header rows.
2. For mandal/location clues: map Avanigadda -> "AE/AEE Avanigadda", Challapalli -> "AE/AEE Challapalli", Koduru -> "AE/AEE Koduru", Mopidevi -> "AE/AEE Mopidevi", Ghantasala/Gantasala -> "AE/AEE Ghantasala", Nagayalanka -> "AE/AEE Nagayalanka", Machilipatnam -> "AEE Machilipatnam" (or "DEE Machilipatnam" for DEE), Pedana -> "AEE Pedana", Bantumilli -> "AEE Bantumilli", Kruthivennu -> "AEE Kruthivennu", Guduru -> "AEE Guduru", Gudiwada/Gudivada -> "AEE Gudiwada" (or "DEE Gudiwada" for DEE), Gudlavalleru -> "AEE Gudlavalleru", Nandivada -> "AEE Nandivada", Pamarru -> "AEE Pamarru", Movva -> "AEE Movva", Pedaparupudi -> "AEE Pedaparupudi", Pamidimukkala -> "AEE Pamidimukkala", Thotlavalluru -> "AEE Thotlavalluru", Gannavaram -> "AEE Gannavaram" (or "DEE Gannavaram" for DEE), Unguturu -> "AEE Unguturu", Bapulapadu -> "AEE Bapulapadu", Uyyuru/Vuyyuru -> "AEE Uyyuru", Kankipadu -> "AEE Kankipadu", Penamaluru -> "AEE Penamaluru" (or "DEE Penamaluru" for DEE), QA&QC/Quality Control -> "DEE QA&QC", Special DEE -> "Special DEE", Special AEE -> "Special AEE", Water Testing/Lab -> "Water Testing Lab", Accounts/PAO/Bills/Divisional Accounts Officer (Manager) -> "DAO", Executive Engineer -> "EE", DWSM -> "DWSM MIS"/"DWSM CO"/"DWSM FA 1..3", DB Table 1..9 -> "DB Section Table 1..9", AB Table 1..9 -> "AB Section Table 1..9". If unclear, pick "EE" or "Special AEE".
3. Put the Mandal / Gram Panchayat / Department / Desk name in "department" (max 120 chars).
4. Put the Reference/File/Estimate/Work Order/NIT/WP/RTI/PGRS number in "fileNumber" (max 60 chars, or "" if none).
5. Put concise work scope, cost (if any), and action required in "details" (${targetLang === "te" ? "keep in clear Telugu or preserve original official names/numbers" : "clear English"}, max 900 chars).
6. Return JSON matching the schema.`;

      const ai = createGeminiClient(apiKey);
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: [{ role: "user", parts }],
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    entryType: { type: Type.STRING },
                    fileNumber: { type: Type.STRING },
                    mandal: { type: Type.STRING },
                    department: { type: Type.STRING },
                    workType: { type: Type.STRING },
                    details: { type: Type.STRING },
                    suggestedSection: { type: Type.STRING },
                  },
                  required: [
                    "entryType",
                    "department",
                    "workType",
                    "details",
                    "suggestedSection",
                  ],
                },
              },
            },
            required: ["items"],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim()) as {
        items?: Array<{
          entryType?: string;
          fileNumber?: string;
          mandal?: string;
          department?: string;
          workType?: string;
          details?: string;
          suggestedSection?: string;
        }>;
      };

      const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
      const sanitizedItems = rawItems
        .slice(0, 80)
        .map((item) => {
          const rawEntryType = String(item?.entryType || "report")
            .trim()
            .toLowerCase() as EntryTypeValue;
          const entryType: EntryTypeValue = VALID_ENTRY_TYPES.has(rawEntryType)
            ? rawEntryType
            : "report";
          const rawWorkType = String(item?.workType || "inspection")
            .trim()
            .toLowerCase();
          const workType =
            rawWorkType === "repair" || rawWorkType === "daily_update"
              ? rawWorkType
              : "inspection";
          const mandal = String(item?.mandal || "").trim().slice(0, 60);
          const rawDept = String(item?.department || mandal || "General")
            .trim()
            .slice(0, 120);
          const department = rawDept || "General";
          const fileNumber = String(item?.fileNumber || "").trim().slice(0, 60);
          const details = String(item?.details || department)
            .trim()
            .slice(0, 1000);
          const suggestedSection = resolveSuggestedSection(
            String(item?.suggestedSection || ""),
            mandal,
            department,
            details
          );
          return {
            entryType,
            fileNumber,
            department,
            workType: workType as "inspection" | "repair" | "daily_update",
            details,
            suggestedSection,
          };
        })
        .filter((item) => item.department.length > 0 && item.details.length > 0);

      res.json({ items: sanitizedItems });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to extract works for assignment.";
      console.error("Work assignment extraction error:", err);
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/assistant/prepare-presentation", async (req: Request, res: Response) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({
          error: "GEMINI_API_KEY is not configured in environment secrets.",
        });
        return;
      }

      const body = req.body as {
        sourceText?: string;
        attachments?: AttachmentInput[];
        reports?: ReportSummaryInput[];
        sectionLabel?: string;
        formTitle?: string;
        lang?: "te" | "en";
      };

      const targetLang = body.lang === "en" ? "en" : "te";
      const sourceText = String(body.sourceText ?? "").trim().slice(0, 24000);
      const sectionLabel = String(body.sectionLabel ?? "").trim().slice(0, 120);
      const formTitle = String(body.formTitle ?? "").trim().slice(0, 140);
      const attachments = Array.isArray(body.attachments)
        ? body.attachments.slice(0, 4)
        : [];
      const rawReports = Array.isArray(body.reports)
        ? body.reports.slice(0, 250)
        : [];

      if (!sourceText && attachments.length === 0 && rawReports.length === 0) {
        res.status(400).json({
          error: "Provide report records, AI analysis text, or an attached PDF/XLS/Google Sheet form.",
        });
        return;
      }

      const inputBlocks: Array<
        | { type: "text"; text: string }
        | { type: "document"; mime_type: string; data: string }
      > = [];

      for (const att of attachments) {
        const safeName = String(att?.name || "form").slice(0, 140);
        if (att?.kind === "pdf" && typeof att.base64Data === "string" && att.base64Data.length > 0) {
          inputBlocks.push({
            type: "document",
            mime_type: "application/pdf",
            data: att.base64Data,
          });
          inputBlocks.push({
            type: "text",
            text: `[Source Form PDF: ${safeName}]`,
          });
        } else if (
          (att?.kind === "excel" || att?.kind === "google_sheet") &&
          typeof att.extractedText === "string" &&
          att.extractedText.trim().length > 0
        ) {
          inputBlocks.push({
            type: "text",
            text: `[Source Form ${att.kind === "google_sheet" ? "Google Sheet" : "Excel"}: ${safeName}]\n${att.extractedText.slice(0, 42000)}`,
          });
        }
      }

      if (rawReports.length > 0) {
        const compactRows = rawReports.map((r, idx) => ({
          sNo: idx + 1,
          entryType: r.entryType || "report",
          fileNumber: String(r.fileNumber || "").slice(0, 50),
          section: String(r.operator || "").slice(0, 60),
          department: String(r.location || "").slice(0, 100),
          workType: String(r.workType || "").slice(0, 40),
          details: String(r.details || "").slice(0, 220),
          status: String(r.status || "").slice(0, 30),
          workRecordedDate: r.workRecordedDate || "",
          workCheckMeasuredDate: r.workCheckMeasuredDate || "",
          qaQcDate: r.qaQcDate || "",
          dateKey: r.dateKey || "",
        }));
        inputBlocks.push({
          type: "text",
          text: `[Workspace Reports (${compactRows.length} entries)${sectionLabel ? ` · Scope: ${sectionLabel}` : ""}]\n${JSON.stringify(compactRows)}`,
        });
      }

      if (sourceText) {
        inputBlocks.push({
          type: "text",
          text: `[DVR AI Analysis / Report Notes]\n${sourceText}`,
        });
      }

      const instructionPrompt =
        targetLang === "te"
          ? `${formTitle ? `ఫారం / అంశం: ${formTitle}\n` : ""}${sectionLabel ? `విభాగం / స్కోప్: ${sectionLabel}\n` : ""}పై రిపోర్ట్‌లు, జత చేసిన ఫారాలు మరియు DVR AI విశ్లేషణ ఆధారంగా పూర్తి స్థాయి తుది రిపోర్ట్ ప్యాక్ (Live Presentation స్లైడ్‌లు, PDF సారాంశం మరియు ఫార్ములాలతో కూడిన Google Sheet / Excel షీట్లు) రూపొందించండి.`
          : `${formTitle ? `Form / Topic: ${formTitle}\n` : ""}${sectionLabel ? `Office Scope: ${sectionLabel}\n` : ""}Analyze the provided reports, forms, and DVR AI notes above to produce a complete Final Report Deck suitable for Live Presentation (PPT), PDF report export, and a formula-enabled Google Sheet / Excel workbook.`;

      inputBlocks.push({ type: "text", text: instructionPrompt });

      const systemInstruction =
        targetLang === "te"
          ? `మీరు RWS&S విభాగం, మచిలీపట్నం, కృష్ణా జిల్లా, ఆంధ్రప్రదేశ్ కోసం తుది నివేదిక మరియు లైవ్ ప్రజెంటేషన్ ఆర్కిటెక్ట్.
ఇచ్చిన వర్క్‌స్పేస్ రిపోర్ట్‌లు, అప్‌లోడ్ చేసిన ఫారాలు (PDF/Excel/Google Sheet) మరియు DVR AI విశ్లేషణను సమగ్రంగా విశ్లేషించి ఖచ్చితమైన JSON రూపొందించండి.

నియమాలు:
1. ప్రతీ సంఖ్య, ఫైల్ నంబర్, సెక్షన్ మరియు స్థితి ఇచ్చిన డేటాకు 100% నిజమైనవిగా ఉండాలి. లేని డేటాను కల్పించకండి.
2. తెలుగులో స్పష్టమైన, అధికారికమైన హెడ్డింగ్‌లు, బుల్లెట్లు మరియు స్పీకర్ నోట్స్ రాయండి (అధికారిక ఫైల్ నంబర్లు, సెక్షన్ పేర్లు యథాతథంగా ఉంచండి).
3. "kpis" లో 4 ముఖ్య గణాంకాలు (ఉదా: మొత్తం, పెండింగ్, పనిలో ఉంది, పూర్తయింది/శాతం) ఇవ్వండి.
4. "slides" లో కనీసం 4–7 స్లైడ్‌లు ఇవ్వండి:
   - స్లైడ్ 1: "cover" (సారాంశం, ముఖ్య బుల్లెట్లు, KPIs)
   - స్లైడ్ 2: "table" (విభాగాలు / సెక్షన్లు / వర్గాల వారీగా పట్టిక: tableHeaders + tableRows)
   - స్లైడ్ 3: "insights" (AI కీలక పరిశీలనలు, జాప్యం/పెండింగ్ అంశాలు, తేదీల తనిఖీ)
   - స్లైడ్ 4: "table" (ప్రధాన ఫైళ్లు / పనుల వివరణాత్మక పట్టిక)
   - స్లైడ్ 5: "actions" (తక్షణ కార్యాచరణ ప్రణాళిక & అధికారుల బాధ్యతలు)
   ప్రతి స్లైడ్‌కు సంక్షిప్త "speakerNotes" ఇవ్వండి.
5. "sheets" లో Google Sheets & Excel కోసం 2–3 శుభ్రమైన షీట్లు ఇవ్వండి (ఉదా: Summary, Detailed_Register, Action_Plan). సారాంశ వరుసలకు "=SUM(B2:B10)", "=IF(...)" వంటి నిజమైన ఫార్ములాలు వాడండి.`
          : `You are the Final Report & Live Presentation Architect for RWS&S Dept, Machilipatnam, Krishna District, AP.
Analyze the provided workspace reports, uploaded form(s), and DVR AI analysis to generate a presentation-ready JSON deck and structured spreadsheet workbook.

Rules:
1. Ground all counts, file numbers, sections, dates, and observations strictly in the provided data. Never invent records or numbers.
2. Keep headings, executive summary, bullets, and speaker notes crisp, official, and decision-oriented in English.
3. Include exactly 4 KPI items in "kpis" with tone in {"neutral", "amber", "blue", "emerald"}.
4. Include 4 to 7 rich slides in "slides":
   - Slide 1 ("cover"): Executive title, concise executive overview bullets, and KPIs.
   - Slide 2 ("table"): Section-wise or Category-wise Breakdown table (tableHeaders + tableRows).
   - Slide 3 ("insights"): AI Key Findings, Bottlenecks, Missing Dates / QA-QC observations.
   - Slide 4 ("table"): Priority Works / Key Pending Files register table.
   - Slide 5 ("actions"): Immediate Action Plan & Officer Responsibilities.
   Include concise "speakerNotes" on every slide for Live Presentation mode.
5. Include 1 to 3 clean spreadsheet tabs in "sheets" (e.g. "Summary", "Detailed_Report", "Action_Items") where every row matches the header column length and total/summary rows use live formulas starting with "=" (e.g. "=SUM(B2:B8)", "=IF(B9>0,E9/B9,0)").`;

      const ai = createGeminiClient(apiKey);
      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: inputBlocks,
        system_instruction: systemInstruction,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              title: { type: "string" },
              subtitle: { type: "string" },
              executiveSummary: { type: "string" },
              kpis: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    label: { type: "string" },
                    value: { type: "string" },
                    tone: {
                      type: "string",
                      enum: ["neutral", "amber", "blue", "emerald"],
                    },
                  },
                  required: ["label", "value"],
                },
              },
              slides: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    slideType: {
                      type: "string",
                      enum: ["cover", "summary", "insights", "table", "actions"],
                    },
                    heading: { type: "string" },
                    subheading: { type: "string" },
                    bullets: {
                      type: "array",
                      items: { type: "string" },
                    },
                    tableHeaders: {
                      type: "array",
                      items: { type: "string" },
                    },
                    tableRows: {
                      type: "array",
                      items: {
                        type: "array",
                        items: { type: "string" },
                      },
                    },
                    speakerNotes: { type: "string" },
                  },
                  required: ["slideType", "heading"],
                },
              },
              sheets: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    sheetName: { type: "string" },
                    headers: {
                      type: "array",
                      items: { type: "string" },
                    },
                    rows: {
                      type: "array",
                      items: {
                        type: "array",
                        items: { type: "string" },
                      },
                    },
                  },
                  required: ["sheetName", "headers", "rows"],
                },
              },
            },
            required: ["title", "subtitle", "executiveSummary", "kpis", "slides", "sheets"],
          },
        },
      });

      const rawOutput = (interaction.output_text ?? "{}").trim();
      const parsed = JSON.parse(rawOutput) as {
        title?: string;
        subtitle?: string;
        executiveSummary?: string;
        kpis?: Array<{ label?: string; value?: string; tone?: string }>;
        slides?: Array<{
          slideType?: string;
          heading?: string;
          subheading?: string;
          bullets?: string[];
          tableHeaders?: string[];
          tableRows?: string[][];
          speakerNotes?: string;
        }>;
        sheets?: Array<{
          sheetName?: string;
          headers?: string[];
          rows?: string[][];
        }>;
      };

      const validTones = new Set(["neutral", "amber", "blue", "emerald"]);
      const validSlideTypes = new Set(["cover", "summary", "insights", "table", "actions"]);

      const kpis = (Array.isArray(parsed.kpis) ? parsed.kpis : [])
        .slice(0, 4)
        .map((k) => ({
          label: String(k?.label || "Metric").slice(0, 80),
          value: String(k?.value || "0").slice(0, 40),
          tone: (validTones.has(String(k?.tone || "")) ? k?.tone : "neutral") as
            | "neutral"
            | "amber"
            | "blue"
            | "emerald",
        }));

      const slides = (Array.isArray(parsed.slides) ? parsed.slides : [])
        .slice(0, 12)
        .map((s) => ({
          slideType: (validSlideTypes.has(String(s?.slideType || ""))
            ? s?.slideType
            : "summary") as "cover" | "summary" | "insights" | "table" | "actions",
          heading: String(s?.heading || "Slide").slice(0, 160),
          subheading: s?.subheading ? String(s.subheading).slice(0, 200) : undefined,
          bullets: Array.isArray(s?.bullets)
            ? s.bullets.map((b) => String(b ?? "").slice(0, 320)).filter(Boolean).slice(0, 10)
            : undefined,
          tableHeaders: Array.isArray(s?.tableHeaders)
            ? s.tableHeaders.map((h) => String(h ?? "").slice(0, 80)).slice(0, 10)
            : undefined,
          tableRows: Array.isArray(s?.tableRows)
            ? s.tableRows
                .slice(0, 25)
                .map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? "").slice(0, 180)) : []))
            : undefined,
          speakerNotes: s?.speakerNotes ? String(s.speakerNotes).slice(0, 800) : undefined,
        }));

      const sheets = (Array.isArray(parsed.sheets) ? parsed.sheets : [])
        .slice(0, 6)
        .map((sh, idx) => ({
          sheetName: String(sh?.sheetName || `Sheet_${idx + 1}`).slice(0, 31),
          headers: Array.isArray(sh?.headers)
            ? sh.headers.map((h) => String(h ?? "").slice(0, 80))
            : [],
          rows: Array.isArray(sh?.rows)
            ? sh.rows
                .slice(0, 300)
                .map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? "").slice(0, 500)) : []))
            : [],
        }))
        .filter((sh) => sh.headers.length > 0 || sh.rows.length > 0);

      if (slides.length === 0) {
        res.status(502).json({ error: "AI could not structure slides from the input." });
        return;
      }

      res.json({
        deck: {
          title: String(parsed.title || formTitle || "RWS&S Final Report").slice(0, 160),
          subtitle: String(
            parsed.subtitle ||
              sectionLabel ||
              "RWS&S Dept, Machilipatnam, Krishna District, AP"
          ).slice(0, 200),
          executiveSummary: String(parsed.executiveSummary || "").slice(0, 2000),
          generatedAt: new Date().toISOString(),
          sourceLabel: formTitle || sectionLabel || undefined,
          kpis,
          slides,
          sheets,
        },
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to prepare AI final presentation.";
      console.error("AI presentation deck error:", err);
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/sheets/create-report", async (req: Request, res: Response) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        res.status(401).json({
          error: "Google Sheets permission is required to create and link a final report sheet.",
        });
        return;
      }

      const body = req.body as {
        title?: string;
        executiveSummary?: string;
        sheets?: Array<{
          sheetName?: string;
          headers?: string[];
          rows?: string[][];
        }>;
        lang?: "te" | "en";
      };

      const targetLang = body.lang === "en" ? "en" : "te";
      const title = String(
        body.title ||
          (targetLang === "te"
            ? "RWS&S తుది నివేదిక"
            : "RWS&S Final AI Report")
      )
        .trim()
        .slice(0, 140);
      const executiveSummary = String(body.executiveSummary ?? "").trim().slice(0, 3000);
      const inputSheets = Array.isArray(body.sheets) ? body.sheets.slice(0, 8) : [];

      if (inputSheets.length === 0 && !executiveSummary) {
        res.status(400).json({
          error: "No report tables or summary were provided to write to Google Sheets.",
        });
        return;
      }

      const usedSheetTitles = new Set<string>();
      const makeUniqueTitle = (raw: string, fallback: string) => {
        let base = raw.replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 90) || fallback;
        let candidate = base;
        let n = 2;
        while (usedSheetTitles.has(candidate.toLowerCase())) {
          const suffix = ` (${n++})`;
          candidate = `${base.slice(0, 90 - suffix.length)}${suffix}`;
        }
        usedSheetTitles.add(candidate.toLowerCase());
        return candidate;
      };

      interface PreparedTab {
        tabTitle: string;
        values: Array<Array<string | number>>;
        frozenRows: number;
        headerRowIndex: number;
        colCount: number;
      }

      const preparedTabs: PreparedTab[] = [];

      if (executiveSummary) {
        const summaryTabTitle = makeUniqueTitle(
          targetLang === "te" ? "AI సారాంశం" : "AI Executive Summary",
          "Summary"
        );
        const summaryValues: Array<Array<string | number>> = [
          [title, ""],
          [
            targetLang === "te" ? "విభాగం" : "Department",
            "RWS&S Dept, Machilipatnam, Krishna District, AP",
          ],
          [
            targetLang === "te" ? "తయారు చేసిన సమయం" : "Generated On",
            new Date().toLocaleString(targetLang === "te" ? "te-IN" : "en-IN"),
          ],
          ["", ""],
          [targetLang === "te" ? "AI తుది విశ్లేషణ" : "AI Executive Summary", executiveSummary],
        ];
        preparedTabs.push({
          tabTitle: summaryTabTitle,
          values: summaryValues,
          frozenRows: 1,
          headerRowIndex: 0,
          colCount: 2,
        });
      }

      inputSheets.forEach((sh, idx) => {
        const tabTitle = makeUniqueTitle(
          String(sh?.sheetName || `Report_${idx + 1}`),
          `Report_${idx + 1}`
        );
        const headers = Array.isArray(sh?.headers)
          ? sh.headers.map((h) => String(h ?? ""))
          : [];
        const rows = Array.isArray(sh?.rows) ? sh.rows : [];
        const values: Array<Array<string | number>> = [];
        if (headers.length > 0) {
          values.push(headers);
        }
        for (const r of rows) {
          const arr = Array.isArray(r) ? r : [r];
          values.push(
            arr.map((cell) => {
              const s = String(cell ?? "").trim();
              if (/^-?\d+(\.\d+)?$/.test(s) && !/^-?0\d+$/.test(s)) {
                const num = Number(s);
                if (Number.isFinite(num)) return num;
              }
              return String(cell ?? "");
            })
          );
        }
        if (values.length === 0) {
          values.push(["No Data"]);
        }
        const colCount = Math.max(1, ...values.map((v) => v.length));
        preparedTabs.push({
          tabTitle,
          values,
          frozenRows: headers.length > 0 ? 1 : 0,
          headerRowIndex: 0,
          colCount,
        });
      });

      const createPayload = {
        properties: {
          title,
        },
        sheets: preparedTabs.map((tab) => ({
          properties: {
            title: tab.tabTitle,
            gridProperties: {
              frozenRowCount: tab.frozenRows,
            },
          },
        })),
      };

      const createRes = await fetch("https://sheets.googleapis.com/v4/spreadsheets", {
        method: "POST",
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(createPayload),
      });

      if (!createRes.ok) {
        const errBody = (await createRes.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        const status =
          createRes.status === 401 || createRes.status === 403 ? createRes.status : 400;
        res.status(status).json({
          error:
            errBody.error?.message ||
            `Unable to create Google Sheet (HTTP ${createRes.status}).`,
        });
        return;
      }

      const created = (await createRes.json()) as {
        spreadsheetId: string;
        spreadsheetUrl: string;
        properties?: { title?: string };
        sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
      };

      const spreadsheetId = created.spreadsheetId;
      const spreadsheetUrl =
        created.spreadsheetUrl ||
        `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

      const valueRanges = preparedTabs.map((tab) => ({
        range: `'${tab.tabTitle.replace(/'/g, "''")}'!A1`,
        majorDimension: "ROWS",
        values: tab.values,
      }));

      const writeRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
          spreadsheetId
        )}/values:batchUpdate`,
        {
          method: "POST",
          headers: {
            Authorization: authHeader,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            valueInputOption: "USER_ENTERED",
            data: valueRanges,
          }),
        }
      );

      if (!writeRes.ok) {
        const errBody = (await writeRes.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        res.status(writeRes.status).json({
          error:
            errBody.error?.message ||
            `Google Sheet was created, but writing data failed (HTTP ${writeRes.status}).`,
        });
        return;
      }

      // Best-effort styling for header rows & column auto-sizing
      const sheetMetaList = created.sheets ?? [];
      const formatRequests: unknown[] = [];
      sheetMetaList.forEach((meta, idx) => {
        const sheetId = meta.properties?.sheetId;
        const tab = preparedTabs[idx];
        if (sheetId == null || !tab) return;
        formatRequests.push({
          repeatCell: {
            range: {
              sheetId,
              startRowIndex: 0,
              endRowIndex: 1,
              startColumnIndex: 0,
              endColumnIndex: tab.colCount,
            },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.118, green: 0.106, blue: 0.294 },
                textFormat: {
                  foregroundColor: { red: 1, green: 1, blue: 1 },
                  bold: true,
                },
              },
            },
            fields: "userEnteredFormat(backgroundColor,textFormat)",
          },
        });
        formatRequests.push({
          autoResizeDimensions: {
            dimensions: {
              sheetId,
              dimension: "COLUMNS",
              startIndex: 0,
              endIndex: tab.colCount,
            },
          },
        });
      });

      if (formatRequests.length > 0) {
        await fetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
            spreadsheetId
          )}:batchUpdate`,
          {
            method: "POST",
            headers: {
              Authorization: authHeader,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ requests: formatRequests }),
          }
        ).catch(() => {
          // Non-fatal formatting failure
        });
      }

      res.json({
        spreadsheetId,
        spreadsheetUrl,
        title: created.properties?.title || title,
        sheetNames: preparedTabs.map((t) => t.tabTitle),
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to create Google Sheet.";
      console.error("Google Sheets create-report error:", err);
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("/{*path}", (_req: Request, res: Response) => {
      const indexPath = path.join(distDir, "index.html");
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send("Not found");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
