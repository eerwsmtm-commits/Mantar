import {
  getGoogleAccessToken,
  requestGoogleSheetsAccessToken,
  setGoogleAccessToken,
} from "../firebase";
import type {
  AiFinalReportDeck,
  AssistantAttachment,
  FieldReport,
  Language,
  LinkedGoogleSheetInfo,
} from "../types";

export interface PreparePresentationRequest {
  sourceText?: string;
  attachments?: AssistantAttachment[];
  reports?: FieldReport[];
  sectionLabel?: string;
  formTitle?: string;
  lang: Language;
}

export async function generateAiFinalReportDeck(
  payload: PreparePresentationRequest
): Promise<AiFinalReportDeck> {
  const compactReports = payload.reports
    ? payload.reports.slice(0, 250).map((r) => ({
        entryType: r.entryType,
        fileNumber: r.fileNumber,
        location: r.location,
        workType: r.workType,
        details: r.details,
        status: r.status,
        operator: r.operator,
        dateKey: r.dateKey,
        workRecordedDate: r.workRecordedDate,
        workCheckMeasuredDate: r.workCheckMeasuredDate,
        qaQcDate: r.qaQcDate,
      }))
    : undefined;

  const compactAttachments = payload.attachments
    ? payload.attachments.slice(0, 4).map((a) => ({
        kind: a.kind,
        name: a.name,
        mimeType: a.mimeType,
        base64Data: a.base64Data,
        extractedText: a.extractedText,
      }))
    : undefined;

  const response = await fetch("/api/assistant/prepare-presentation", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sourceText: payload.sourceText,
      attachments: compactAttachments,
      reports: compactReports,
      sectionLabel: payload.sectionLabel,
      formTitle: payload.formTitle,
      lang: payload.lang,
    }),
  });

  const data = (await response.json().catch(() => ({}))) as {
    deck?: AiFinalReportDeck;
    error?: string;
  };

  if (!response.ok || !data.deck) {
    throw new Error(
      data.error || `Failed to prepare AI final report (${response.status}).`
    );
  }

  return data.deck;
}

export async function createLinkedGoogleSheetFromDeck(
  deck: AiFinalReportDeck,
  lang: Language
): Promise<LinkedGoogleSheetInfo> {
  let token = getGoogleAccessToken();
  if (!token) {
    token = await requestGoogleSheetsAccessToken(true);
  }

  const callCreate = async (bearerToken: string) =>
    fetch("/api/sheets/create-report", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${bearerToken}`,
      },
      body: JSON.stringify({
        title: deck.title,
        executiveSummary: deck.executiveSummary,
        sheets: deck.sheets,
        lang,
      }),
    });

  let response = await callCreate(token);
  if (response.status === 401 || response.status === 403) {
    setGoogleAccessToken(null);
    token = await requestGoogleSheetsAccessToken(true);
    response = await callCreate(token);
  }

  const data = (await response.json().catch(() => ({}))) as {
    spreadsheetId?: string;
    spreadsheetUrl?: string;
    title?: string;
    sheetNames?: string[];
    error?: string;
  };

  if (!response.ok || !data.spreadsheetId || !data.spreadsheetUrl) {
    throw new Error(
      data.error || `Unable to create Google Sheet (${response.status}).`
    );
  }

  return {
    spreadsheetId: data.spreadsheetId,
    spreadsheetUrl: data.spreadsheetUrl,
    title: data.title || deck.title,
    sheetNames: Array.isArray(data.sheetNames) ? data.sheetNames : [],
    createdAt: new Date().toISOString(),
  };
}
