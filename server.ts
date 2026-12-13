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
