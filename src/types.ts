export type Language = "te" | "en";

export type UserRole = "operator" | "supervisor";

export type EntryType =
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

export type WorkType = "inspection" | "repair" | "daily_update";

export type ReportStatus = "pending" | "in_progress" | "completed";

export interface WorkMilestoneDates {
  workRecordedDate: string;
  workCheckMeasuredDate: string;
  qaQcDate: string;
}

export interface FieldReport {
  id: string;
  ownerId: string;
  entryType: EntryType;
  fileNumber?: string;
  operator: string; // section name
  location: string; // department / desk
  workType: WorkType;
  details: string;
  timestamp: string;
  dateKey: string;
  workRecordedDate?: string;
  workCheckMeasuredDate?: string;
  qaQcDate?: string;
  status: ReportStatus;
}

export interface SectionAccessRecord {
  id: string;
  phoneNumber?: string;
  email?: string;
  section: string;
  isSupervisor: boolean;
  assignedBy: string;
}

export type AttachmentKind = "pdf" | "excel" | "google_sheet";

export interface AssistantAttachment {
  id: string;
  kind: AttachmentKind;
  name: string;
  sizeLabel?: string;
  mimeType?: string;
  base64Data?: string;
  extractedText?: string;
  metaSummary?: string;
}

export interface AssistantMessage {
  id: string;
  role: "user" | "model";
  text: string;
  attachments?: AssistantAttachment[];
  createdAt: string;
  error?: boolean;
  deck?: AiFinalReportDeck;
}

export type AiSlideType = "cover" | "summary" | "insights" | "table" | "actions";

export interface AiSlideKpi {
  label: string;
  value: string;
  tone?: "neutral" | "amber" | "blue" | "emerald";
}

export interface AiPresentationSlide {
  slideType: AiSlideType;
  heading: string;
  subheading?: string;
  bullets?: string[];
  kpis?: AiSlideKpi[];
  tableHeaders?: string[];
  tableRows?: string[][];
  speakerNotes?: string;
}

export interface AiStructuredWorksheet {
  sheetName: string;
  headers: string[];
  rows: string[][];
}

export interface LinkedGoogleSheetInfo {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  sheetNames: string[];
  createdAt: string;
}

export interface AiFinalReportDeck {
  title: string;
  subtitle: string;
  executiveSummary: string;
  generatedAt: string;
  sourceLabel?: string;
  kpis: AiSlideKpi[];
  slides: AiPresentationSlide[];
  sheets: AiStructuredWorksheet[];
  linkedGoogleSheet?: LinkedGoogleSheetInfo;
}
