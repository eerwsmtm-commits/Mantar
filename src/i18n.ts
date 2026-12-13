import type { EntryType, Language, ReportStatus, WorkType } from "./types";

export interface OperatorOption {
  value: string;
  te: string;
  en: string;
}

export const OPERATORS: OperatorOption[] = [
  { value: "DB Section Table 1", te: "DB సెక్షన్ టేబుల్ 1", en: "DB Section Table 1" },
  { value: "DB Section Table 2", te: "DB సెక్షన్ టేబుల్ 2", en: "DB Section Table 2" },
  { value: "DB Section Table 3", te: "DB సెక్షన్ టేబుల్ 3", en: "DB Section Table 3" },
  { value: "DB Section Table 4", te: "DB సెక్షన్ టేబుల్ 4", en: "DB Section Table 4" },
  { value: "DB Section Table 5", te: "DB సెక్షన్ టేబుల్ 5", en: "DB Section Table 5" },
  { value: "DB Section Table 6", te: "DB సెక్షన్ టేబుల్ 6", en: "DB Section Table 6" },
  { value: "DB Section Table 7", te: "DB సెక్షన్ టేబుల్ 7", en: "DB Section Table 7" },
  { value: "DB Section Table 8", te: "DB సెక్షన్ టేబుల్ 8", en: "DB Section Table 8" },
  { value: "DB Section Table 9", te: "DB సెక్షన్ టేబుల్ 9", en: "DB Section Table 9" },
  { value: "AB Section Table 1", te: "AB సెక్షన్ టేబుల్ 1", en: "AB Section Table 1" },
  { value: "AB Section Table 2", te: "AB సెక్షన్ టేబుల్ 2", en: "AB Section Table 2" },
  { value: "AB Section Table 3", te: "AB సెక్షన్ టేబుల్ 3", en: "AB Section Table 3" },
  { value: "AB Section Table 4", te: "AB సెక్షన్ టేబుల్ 4", en: "AB Section Table 4" },
  { value: "AB Section Table 5", te: "AB సెక్షన్ టేబుల్ 5", en: "AB Section Table 5" },
  { value: "AB Section Table 6", te: "AB సెక్షన్ టేబుల్ 6", en: "AB Section Table 6" },
  { value: "AB Section Table 7", te: "AB సెక్షన్ టేబుల్ 7", en: "AB Section Table 7" },
  { value: "AB Section Table 8", te: "AB సెక్షన్ టేబుల్ 8", en: "AB Section Table 8" },
  { value: "AB Section Table 9", te: "AB సెక్షన్ టేబుల్ 9", en: "AB Section Table 9" },
  { value: "AE/AEE", te: "AE/AEE", en: "AE/AEE" },
  { value: "AE/AEE Avanigadda", te: "AE/AEE అవనిగడ్డ", en: "AE/AEE Avanigadda" },
  { value: "AE/AEE Challapalli", te: "AE/AEE చల్లపల్లి", en: "AE/AEE Challapalli" },
  { value: "AE/AEE Koduru", te: "AE/AEE కోడూరు", en: "AE/AEE Koduru" },
  { value: "AE/AEE Mopidevi", te: "AE/AEE మోపిదేవి", en: "AE/AEE Mopidevi" },
  { value: "AE/AEE Ghantasala", te: "AE/AEE ఘంటసాల", en: "AE/AEE Ghantasala" },
  { value: "AE/AEE Nagayalanka", te: "AE/AEE నాగాయలంక", en: "AE/AEE Nagayalanka" },
  { value: "DEE", te: "DEE", en: "DEE" },
  { value: "DEE Avanigadda", te: "DEE అవనిగడ్డ", en: "DEE Avanigadda" },
  { value: "DAO", te: "DAO", en: "DAO" },
  { value: "EE", te: "EE", en: "EE" },
  { value: "Water Testing Lab", te: "వాటర్ టెస్టింగ్ ల్యాబ్", en: "Water Testing Lab" },
  { value: "DWSM MIS", te: "DWSM MIS", en: "DWSM MIS" },
  { value: "DWSM CO", te: "DWSM CO", en: "DWSM CO" },
  { value: "DWSM FA 1", te: "DWSM FA 1", en: "DWSM FA 1" },
  { value: "DWSM FA 2", te: "DWSM FA 2", en: "DWSM FA 2" },
  { value: "DWSM FA 3", te: "DWSM FA 3", en: "DWSM FA 3" },
  { value: "D RWS&S E T1", te: "D RWS&S E T1", en: "D RWS&S E T1" },
  { value: "D RWS&S E T2", te: "D RWS&S E T2", en: "D RWS&S E T2" },
  { value: "D RWS&S E T3", te: "D RWS&S E T3", en: "D RWS&S E T3" },
  { value: "D RWS&S E A1", te: "D RWS&S E A1", en: "D RWS&S E A1" },
  { value: "D RWS&S E A2", te: "D RWS&S E A2", en: "D RWS&S E A2" },
];

export function getOperatorDisplayName(operatorValue: string, lang: Language): string {
  const found = OPERATORS.find((o) => o.value === operatorValue);
  if (!found) return operatorValue;
  return lang === "te" ? found.te : found.en;
}

export interface TranslationBundle {
  brandTitle: string;
  deptBanner: string;
  navOverview: string;
  navCategories: string;
  navEntries: string;
  navSummary: string;
  navAssistant: string;
  langToggle: string;
  roleOperator: string;
  roleSupervisor: string;
  operatorLabel: string;
  resetDemo: string;
  tabReports: string;
  tabFiles: string;
  tabMbs: string;
  tabEoat: string;
  tabLetters: string;
  tabEstimates: string;
  tabNominations: string;
  tabTenders: string;
  tabCourt: string;
  tabRti: string;
  tabGrievance: string;
  deleteLabel: Record<EntryType, string>;
  statTotal: Record<EntryType, string>;
  statPending: string;
  statInProgress: string;
  statCompleted: string;
  aiTitle: string;
  aiSubtitle: Record<EntryType, string>;
  aiAction: string;
  aiLoading: Record<EntryType, string>;
  aiEmptyToday: Record<EntryType, string>;
  aiErrorPrefix: string;
  aiRetry: string;
  aiResultHeading: string;
  formHeading: Record<EntryType, string>;
  formToggleShow: string;
  formToggleHide: string;
  lblFileNumber: string;
  phFileNumber: string;
  lblMbNumber: string;
  phMbNumber: string;
  lblEoatNumber: string;
  phEoatNumber: string;
  lblLetterNumber: string;
  phLetterNumber: string;
  lblEstimateNumber: string;
  phEstimateNumber: string;
  lblNominationNumber: string;
  phNominationNumber: string;
  lblTenderNumber: string;
  phTenderNumber: string;
  lblCourtNumber: string;
  phCourtNumber: string;
  lblRtiNumber: string;
  phRtiNumber: string;
  lblGrievanceNumber: string;
  phGrievanceNumber: string;
  lblLocation: string;
  phLocation: string;
  lblWorkType: string;
  lblDetails: Record<EntryType, string>;
  phDetails: Record<EntryType, string>;
  lblDateTime: string;
  lblDefaultStatus: string;
  lblMilestoneDatesSection: string;
  lblWorkRecordedDate: string;
  lblWorkCheckMeasuredDate: string;
  lblQaQcDate: string;
  editDatesBtn: string;
  saveDatesBtn: string;
  cancelBtn: string;
  dateNotSet: string;
  submitBtn: Record<EntryType, string>;
  listTitleOperator: Record<EntryType, string>;
  listTitleSupervisor: Record<EntryType, string>;
  searchPlaceholder: Record<EntryType, string>;
  filterLocationLabel: string;
  allLocations: string;
  filterStatusAll: string;
  status: Record<ReportStatus, string>;
  workType: Record<WorkType, string>;
  operatorPrefix: string;
  fileNoPrefix: string;
  mbNoPrefix: string;
  eoatNoPrefix: string;
  letterNoPrefix: string;
  estimateNoPrefix: string;
  nominationNoPrefix: string;
  tenderNoPrefix: string;
  courtNoPrefix: string;
  rtiNoPrefix: string;
  grievanceNoPrefix: string;
  updateStatusLabel: string;
  emptyItems: Record<EntryType, string>;
  emptyActionReset: string;
  toastAdded: Record<EntryType, string>;
  toastStatusUpdated: string;
  toastDatesUpdated: string;
  toastDeletedOne: Record<EntryType, string>;
  toastReset: string;
  todayCount: (entryType: EntryType, count: number) => string;
  authTitle: string;
  authSubtitle: string;
  authSectionLabel: string;
  authPhoneLabel: string;
  authPhonePlaceholder: string;
  authSendOtp: string;
  authSendingOtp: string;
  authOtpSentTo: string;
  authChangeNumber: string;
  authOtpLabel: string;
  authVerifyOtp: string;
  authVerifyingOtp: string;
  authMethodLabel: string;
  authTabPhone: string;
  authTabGoogle: string;
  authGoogleHint: string;
  authGoogleBtn: string;
  authAdminGoogleBtn: string;
  authInvalidPhone: string;
  authInvalidOtp: string;
  authOtpExpired: string;
  authTooManyRequests: string;
  authUnauthorizedDomain: string;
  authPhoneDisabledHelp: string;
  authPopupClosed: string;
  authBillingHelp: string;
  authGenericError: string;
  authRegistrationNote: string;
  authNotRegistered: (identifier: string) => string;
  signOutBtn: string;
  signedInAs: string;
  supervisorBadge: string;
  accessPanelTitle: string;
  accessPanelSubtitle: string;
  accessTypePhone: string;
  accessTypeEmail: string;
  accessEmailLabel: string;
  accessEmailPlaceholder: string;
  accessInvalidEmail: string;
  accessSupervisorToggle: string;
  accessSaveBtn: string;
  toastAccessSaved: string;
  toastAccessRevoked: string;
  toastSectionUpdated: string;
  assistantOpenBtn: string;
  assistantTitle: string;
  assistantSubtitle: string;
  assistantScopeTab: string;
  assistantScopeAll: string;
  assistantRecordsLabel: (count: number) => string;
  assistantClearBtn: string;
  assistantCloseBtn: string;
  assistantPlaceholder: string;
  assistantSendBtn: string;
  assistantStopBtn: string;
  assistantCopyBtn: string;
  assistantCopied: string;
  assistantErrorPrefix: string;
  assistantRetryBtn: string;
  assistantEmptyTitle: string;
  assistantEmptyDesc: string;
  assistantThinking: string;
  assistantUploadFileBtn: string;
  assistantGoogleSheetsBtn: string;
  assistantSheetUrlPlaceholder: string;
  assistantSheetTabPlaceholder: string;
  assistantSheetConnectBtn: string;
  assistantSheetImportBtn: string;
  assistantSheetImporting: string;
  assistantSheetConnected: string;
  assistantFileTooLarge: string;
  assistantUnsupportedFile: string;
  assistantSheetError: string;
  assistantAnalyzePromptDefault: string;
  assistantPrompts: Array<{ label: string; prompt: string }>;
  exportExcelBtn: string;
  exportWordBtn: string;
  printPdfBtn: string;
  printColSNo: string;
  printColRefNo: string;
  printColSection: string;
  printColDept: string;
  printColWorkType: string;
  printColDetails: string;
  printColStatus: string;
  printColLogged: string;
  printGeneratedOn: string;
  printSummaryLine: (
    total: number,
    pending: number,
    inProgress: number,
    completed: number
  ) => string;
  autoXlsTitle: string;
  autoXlsSubtitle: string;
  autoXlsDownloadNow: string;
  autoXlsToggleLabel: string;
  autoXlsTimeLabel: string;
  autoXlsLastRun: string;
  autoXlsNeverRun: string;
  autoXlsNextScheduled: string;
  autoXlsCompletedToday: string;
  toastAutoXlsDownloaded: string;
  assistantExportXlsBtn: string;
  assistantExportingXls: string;
  tplSectionTitle: string;
  tplSectionSubtitle: string;
  tplUploadBtn: string;
  tplEmptyHint: string;
  tplFillDownloadBtn: string;
  tplConfigureBtn: string;
  tplDoneBtn: string;
  tplDeleteLabel: string;
  tplFormulasBadge: (count: number) => string;
  tplSheetsBadge: (count: number) => string;
  tplSheetLabel: string;
  tplHeaderRowLabel: string;
  tplStartRowLabel: string;
  tplCategoryLabel: string;
  tplCategoryAll: string;
  tplAutoFormatLabel: string;
  tplDefaultWorkbook: string;
  tplMappingTitle: string;
  tplTipNote: string;
  tplFieldNone: string;
  tplFieldCategory: string;
  toastTemplateSaved: string;
  toastTemplateDeleted: string;
  toastTemplateDownloaded: (name: string, count: number) => string;
  tplErrorInvalid: string;
  tplEditCellsBtn: string;
  tplCreateFromWorkspaceBtn: string;
  tplCreateBlankBtn: string;
  editorSaveBtn: string;
  editorSaveDownloadBtn: string;
  editorAddRowBtn: string;
  editorAddColBtn: string;
  editorAddSheetBtn: string;
  editorFormulaHint: string;
  editorUnsavedNotice: string;
  editorSavedToast: string;
  editorNewSheetDefault: string;
  editorLockCellBtn: string;
  editorUnlockCellBtn: string;
  editorRequiredCellBtn: string;
  editorStrictLockLabel: string;
  editorUnlockFormulasBtn: string;
  editorLockedFormulaBadge: string;
  editorLockedCellBadge: string;
  editorRequiredBadge: string;
  editorLockedNotice: string;
  editorMissingRequiredWarn: (count: number) => string;
}

export const TRANSLATIONS: Record<Language, TranslationBundle> = {
  te: {
    brandTitle: "ఆఫీస్ వర్క్ ట్రాకర్",
    navOverview: "సారాంశం",
    navCategories: "విభాగాలు",
    navEntries: "ఎంట్రీలు",
    navSummary: "రోజువారీ ఏజెంట్",
    navAssistant: "DVR AI",
    langToggle: "English",
    roleOperator: "సెక్షన్",
    roleSupervisor: "సూపర్‌వైజర్",
    operatorLabel: "సెక్షన్",
    resetDemo: "డెమో డేటా రీసెట్",
    tabReports: "రిపోర్ట్‌లు",
    tabFiles: "బిల్ ఫైళ్లు",
    tabMbs: "MB లు",
    tabEoat: "EOAT / అగ్రిమెంట్లు",
    tabLetters: "లెటర్లు / CLs / ELs",
    tabEstimates: "TS అంచనాలు",
    tabNominations: "నామినేషన్లు / వర్క్ ఆర్డర్లు",
    tabTenders: "టెండర్లు ఫ్లోట్ / LOA",
    tabCourt: "కోర్ట్ ఫైళ్లు",
    tabRti: "RTI ఫైళ్లు",
    tabGrievance: "గ్రీవెన్స్ ఫైళ్లు",
    deleteLabel: {
      report: "రిపోర్ట్ తొలగించు",
      file: "బిల్ ఫైల్ తొలగించు",
      mb: "MB తొలగించు",
      eoat: "EOAT / అగ్రిమెంట్ తొలగించు",
      letter: "లెటర్ / సెలవు తొలగించు",
      estimate: "TS అంచనా తొలగించు",
      nomination: "నామినేషన్ / వర్క్ ఆర్డర్ తొలగించు",
      tender: "టెండర్ ఫ్లోట్ / LOA తొలగించు",
      court: "కోర్ట్ ఫైల్ తొలగించు",
      rti: "RTI ఫైల్ తొలగించు",
      grievance: "గ్రీవెన్స్ ఫైల్ తొలగించు",
    },
    statTotal: {
      report: "మొత్తం రిపోర్ట్‌లు",
      file: "మొత్తం బిల్ ఫైళ్లు",
      mb: "మొత్తం MB లు",
      eoat: "మొత్తం EOAT / అగ్రిమెంట్లు",
      letter: "మొత్తం లెటర్లు / CLs / ELs",
      estimate: "మొత్తం TS అంచనాలు",
      nomination: "మొత్తం నామినేషన్లు / వర్క్ ఆర్డర్లు",
      tender: "మొత్తం టెండర్లు ఫ్లోట్ / LOA",
      court: "మొత్తం కోర్ట్ ఫైళ్లు",
      rti: "మొత్తం RTI ఫైళ్లు",
      grievance: "మొత్తం గ్రీవెన్స్ ఫైళ్లు",
    },
    statPending: "పెండింగ్",
    statInProgress: "పనిలో ఉంది",
    statCompleted: "పూర్తయింది",
    aiTitle: "DVR AI రోజువారీ సారాంశం",
    aiSubtitle: {
      report: "ఈ రోజు నమోదైన అన్ని ఆఫీస్ రిపోర్ట్‌లను 3 ముఖ్య అంశాలుగా విశ్లేషించండి",
      file: "ఈ రోజు నమోదైన అన్ని బిల్ ఫైళ్లను 3 ముఖ్య అంశాలుగా విశ్లేషించండి",
      mb: "ఈ రోజు నమోదైన అన్ని MB లను (కొలత పుస్తకాలు) 3 ముఖ్య అంశాలుగా విశ్లేషించండి",
      eoat: "ఈ రోజు నమోదైన EOAT / అగ్రిమెంట్ల స్థితిని 3 ముఖ్య అంశాలుగా విశ్లేషించండి",
      letter: "ఈ రోజు నమోదైన లెటర్లు, CLలు మరియు ELలను 3 ముఖ్య అంశాలుగా విశ్లేషించండి",
      estimate: "ఈ రోజు నమోదైన TS అంచనాలను 3 ముఖ్య అంశాలుగా విశ్లేషించండి",
      nomination: "ఈ రోజు నమోదైన నామినేషన్లు మరియు వర్క్ ఆర్డర్లను 3 ముఖ్య అంశాలుగా విశ్లేషించండి",
      tender: "ఈ రోజు నమోదైన టెండర్ల ఫ్లోట్ మరియు LOA వివరాలను 3 ముఖ్య అంశాలుగా విశ్లేషించండి",
      court: "ఈ రోజు నమోదైన కోర్ట్ కేసు ఫైళ్లు మరియు కౌంటర్ అఫిడవిట్ స్థితిని 3 ముఖ్య అంశాలుగా విశ్లేషించండి",
      rti: "ఈ రోజు నమోదైన RTI దరఖాస్తులు మరియు సమాధానాల గడువును 3 ముఖ్య అంశాలుగా విశ్లేషించండి",
      grievance: "ఈ రోజు నమోదైన ప్రజా ఫిర్యాదులు (గ్రీవెన్స్ / PGRS) మరియు పరిష్కార స్థితిని 3 ముఖ్య అంశాలుగా విశ్లేషించండి",
    },
    aiAction: "సారాంశం చూడు",
    aiLoading: {
      report: "ఈ రోజు రిపోర్ట్‌లను విశ్లేషిస్తోంది...",
      file: "ఈ రోజు బిల్ ఫైళ్లను విశ్లేషిస్తోంది...",
      mb: "ఈ రోజు MB లను విశ్లేషిస్తోంది...",
      eoat: "ఈ రోజు EOAT / అగ్రిమెంట్లను విశ్లేషిస్తోంది...",
      letter: "ఈ రోజు లెటర్లు / CLs / ELs విశ్లేషిస్తోంది...",
      estimate: "ఈ రోజు TS అంచనాలను విశ్లేషిస్తోంది...",
      nomination: "ఈ రోజు నామినేషన్లు / వర్క్ ఆర్డర్లను విశ్లేషిస్తోంది...",
      tender: "ఈ రోజు టెండర్లు ఫ్లోట్ / LOA విశ్లేషిస్తోంది...",
      court: "ఈ రోజు కోర్ట్ ఫైళ్లను విశ్లేషిస్తోంది...",
      rti: "ఈ రోజు RTI ఫైళ్లను విశ్లేషిస్తోంది...",
      grievance: "ఈ రోజు గ్రీవెన్స్ ఫైళ్లను విశ్లేషిస్తోంది...",
    },
    aiEmptyToday: {
      report: "ఈ రోజు ఇంకా ఎటువంటి ఆఫీస్ రిపోర్ట్‌లు నమోదు కాలేదు. కొత్త రిపోర్ట్ పంపిన తర్వాత సారాంశం రూపొందించండి.",
      file: "ఈ రోజు ఇంకా ఎటువంటి బిల్ ఫైళ్లు నమోదు కాలేదు. కొత్త బిల్ ఫైల్ నమోదు చేసిన తర్వాత సారాంశం రూపొందించండి.",
      mb: "ఈ రోజు ఇంకా ఎటువంటి MB లు నమోదు కాలేదు. కొత్త MB నమోదు చేసిన తర్వాత సారాంశం రూపొందించండి.",
      eoat: "ఈ రోజు ఇంకా ఎటువంటి EOAT / అగ్రిమెంట్లు నమోదు కాలేదు. కొత్త ఎంట్రీ నమోదు చేసిన తర్వాత సారాంశం రూపొందించండి.",
      letter: "ఈ రోజు ఇంకా ఎటువంటి లెటర్లు, CLలు లేదా ELలు నమోదు కాలేదు. కొత్త ఎంట్రీ నమోదు చేసిన తర్వాత సారాంశం రూపొందించండి.",
      estimate: "ఈ రోజు ఇంకా ఎటువంటి TS అంచనాలు నమోదు కాలేదు. కొత్త అంచనా నమోదు చేసిన తర్వాత సారాంశం రూపొందించండి.",
      nomination: "ఈ రోజు ఇంకా ఎటువంటి నామినేషన్లు / వర్క్ ఆర్డర్లు నమోదు కాలేదు. కొత్త ఎంట్రీ నమోదు చేసిన తర్వాత సారాంశం రూపొందించండి.",
      tender: "ఈ రోజు ఇంకా ఎటువంటి టెండర్లు ఫ్లోట్ / LOA నమోదు కాలేదు. కొత్త ఎంట్రీ నమోదు చేసిన తర్వాత సారాంశం రూపొందించండి.",
      court: "ఈ రోజు ఇంకా ఎటువంటి కోర్ట్ ఫైళ్లు నమోదు కాలేదు. కొత్త కోర్ట్ ఫైల్ నమోదు చేసిన తర్వాత సారాంశం రూపొందించండి.",
      rti: "ఈ రోజు ఇంకా ఎటువంటి RTI ఫైళ్లు నమోదు కాలేదు. కొత్త RTI ఫైల్ నమోదు చేసిన తర్వాత సారాంశం రూపొందించండి.",
      grievance: "ఈ రోజు ఇంకా ఎటువంటి గ్రీవెన్స్ ఫైళ్లు నమోదు కాలేదు. కొత్త గ్రీవెన్స్ ఫైల్ నమోదు చేసిన తర్వాత సారాంశం రూపొందించండి.",
    },
    aiErrorPrefix: "సారాంశం పొందడంలో లోపం:",
    aiRetry: "మళ్ళీ ప్రయత్నించండి",
    aiResultHeading: "ఈ రోజు ముఖ్య అంశాలు",
    formHeading: {
      report: "కొత్త ఆఫీస్ రిపోర్ట్",
      file: "కొత్త బిల్ ఫైల్ నమోదు",
      mb: "కొత్త MB నమోదు",
      eoat: "కొత్త EOAT / అగ్రిమెంట్ నమోదు",
      letter: "కొత్త లెటర్ / CL / EL నమోదు",
      estimate: "కొత్త TS అంచనా నమోదు",
      nomination: "కొత్త నామినేషన్ / వర్క్ ఆర్డర్ నమోదు",
      tender: "కొత్త టెండర్ ఫ్లోట్ / LOA నమోదు",
      court: "కొత్త కోర్ట్ ఫైల్ నమోదు",
      rti: "కొత్త RTI ఫైల్ నమోదు",
      grievance: "కొత్త గ్రీవెన్స్ ఫైల్ నమోదు",
    },
    formToggleShow: "ఫారమ్ తెరువు",
    formToggleHide: "మూసివేయి",
    lblFileNumber: "బిల్ ఫైల్ నంబర్ / Rc.No.",
    phFileNumber: "ఉదా: Rc.No. 142/Bill-2/2026",
    lblMbNumber: "MB నంబర్ / పుస్తకం నం.",
    phMbNumber: "ఉదా: MB No. 118/2026-27",
    lblEoatNumber: "EOAT / అగ్రిమెంట్ నంబర్",
    phEoatNumber: "ఉదా: Agmt No. 24/2026-27",
    lblLetterNumber: "లెటర్ / సెలవు రిఫరెన్స్ నంబర్",
    phLetterNumber: "ఉదా: Lr.No. 88/EE/2026",
    lblEstimateNumber: "TS / అంచనా నంబర్",
    phEstimateNumber: "ఉదా: Est.No. 45/TS/2026-27",
    lblNominationNumber: "నామినేషన్ / వర్క్ ఆర్డర్ నం.",
    phNominationNumber: "ఉదా: WO No. 32/EE/2026-27",
    lblTenderNumber: "టెండర్ / LOA నంబర్",
    phTenderNumber: "ఉదా: Tender/LOA No. 19/2026-27",
    lblCourtNumber: "కోర్ట్ కేసు / WP నంబర్",
    phCourtNumber: "ఉదా: WP No. 14208/2026",
    lblRtiNumber: "RTI రిజిస్ట్రేషన్ / ఫైల్ నంబర్",
    phRtiNumber: "ఉదా: RTI/EE/2026/114",
    lblGrievanceNumber: "గ్రీవెన్స్ / PGRS రిఫరెన్స్ నం.",
    phGrievanceNumber: "ఉదా: PGRS/KRS/2026/0841",
    lblLocation: "విభాగం / డెస్క్ పేరు",
    phLocation: "ఉదా: HR, అకౌంట్స్, ఎగ్జిక్యూటివ్ డెస్క్...",
    lblWorkType: "పని రకం",
    lblDetails: {
      report: "రిపోర్ట్ వివరాలు (చిన్న నోట్)",
      file: "బిల్ ఫైల్ విషయం / వివరాలు",
      mb: "MB పని పేరు / వివరాలు",
      eoat: "EOAT / అగ్రిమెంట్ వివరాలు",
      letter: "లెటర్ / CL / EL వివరాలు",
      estimate: "TS అంచనా పని పేరు / వివరాలు",
      nomination: "నామినేషన్ / వర్క్ ఆర్డర్ వివరాలు",
      tender: "టెండర్ ఫ్లోట్ / LOA వివరాలు",
      court: "కోర్ట్ ఫైల్ / కేసు వివరాలు",
      rti: "RTI దరఖాస్తు / సమాధానం వివరాలు",
      grievance: "గ్రీవెన్స్ / ఫిర్యాదు వివరాలు",
    },
    phDetails: {
      report: "ఆఫీస్ రిపోర్ట్ గురించి సంక్షిప్త వివరాలు రాయండి...",
      file: "బిల్ ఫైల్ కదలిక లేదా బిల్లు వివరాలు రాయండి...",
      mb: "MB కొలతలు, చెక్ మెజర్‌మెంట్ లేదా బిల్లు వివరాలు రాయండి...",
      eoat: "గడువు పొడిగింపు (EOAT) కారణం లేదా అగ్రిమెంట్ పని వివరాలు రాయండి...",
      letter: "అధికారిక లెటర్ విషయం, CL లేదా EL సెలవు తేదీలు మరియు కారణం రాయండి...",
      estimate: "అంచనా మొత్తం, పని పేరు లేదా సాంకేతిక అనుమతి (TS) వివరాలు రాయండి...",
      nomination: "ఏజెన్సీ పేరు, నామినేషన్ లేదా వర్క్ ఆర్డర్ పని వివరాలు రాయండి...",
      tender: "టెండర్ నోటీసు, బిడ్ తెరిచే తేదీ లేదా LOA ఆమోద వివరాలు రాయండి...",
      court: "కోర్ట్ పేరు, కౌంటర్ అఫిడవిట్ స్థితి, విచారణ తేదీ లేదా చట్టపరమైన వివరాలు రాయండి...",
      rti: "దరఖాస్తుదారుడి పేరు, అడిగిన సమాచారం, PIO/అప్పీల్ గడువు వివరాలు రాయండి...",
      grievance: "ఫిర్యాదుదారుడి పేరు, గ్రామం/మండలం, సమస్య వివరాలు మరియు విచారణ/పరిష్కార చర్యలు రాయండి...",
    },
    lblDateTime: "తేదీ మరియు సమయం",
    lblDefaultStatus: "ప్రారంభ స్థితి",
    lblMilestoneDatesSection: "పని & నాణ్యత తేదీలు (ఐచ్ఛికం)",
    lblWorkRecordedDate: "పని నమోదు తేదీ",
    lblWorkCheckMeasuredDate: "చెక్ మెజర్‌మెంట్ తేదీ",
    lblQaQcDate: "QA/QC తేదీ",
    editDatesBtn: "తేదీలు మార్చు",
    saveDatesBtn: "తేదీలు సేవ్ చేయి",
    cancelBtn: "రద్దు",
    dateNotSet: "నమోదు కాలేదు",
    submitBtn: {
      report: "రిపోర్ట్ పంపండి",
      file: "బిల్ ఫైల్ నమోదు చేయండి",
      mb: "MB నమోదు చేయండి",
      eoat: "EOAT / అగ్రిమెంట్ నమోదు చేయండి",
      letter: "లెటర్ / సెలవు నమోదు చేయండి",
      estimate: "TS అంచనా నమోదు చేయండి",
      nomination: "నామినేషన్ / వర్క్ ఆర్డర్ నమోదు చేయండి",
      tender: "టెండర్ ఫ్లోట్ / LOA నమోదు చేయండి",
      court: "కోర్ట్ ఫైల్ నమోదు చేయండి",
      rti: "RTI ఫైల్ నమోదు చేయండి",
      grievance: "గ్రీవెన్స్ ఫైల్ నమోదు చేయండి",
    },
    listTitleOperator: {
      report: "నా రిపోర్ట్‌లు",
      file: "నా బిల్ ఫైళ్లు",
      mb: "నా MB లు",
      eoat: "నా EOAT / అగ్రిమెంట్లు",
      letter: "నా లెటర్లు / CLs / ELs",
      estimate: "నా TS అంచనాలు",
      nomination: "నా నామినేషన్లు / వర్క్ ఆర్డర్లు",
      tender: "నా టెండర్లు ఫ్లోట్ / LOA",
      court: "నా కోర్ట్ ఫైళ్లు",
      rti: "నా RTI ఫైళ్లు",
      grievance: "నా గ్రీవెన్స్ ఫైళ్లు",
    },
    listTitleSupervisor: {
      report: "అన్ని ఆఫీస్ రిపోర్ట్‌లు",
      file: "అన్ని ఆఫీస్ బిల్ ఫైళ్లు",
      mb: "అన్ని ఆఫీస్ MB లు",
      eoat: "అన్ని EOAT / అగ్రిమెంట్లు",
      letter: "అన్ని లెటర్లు / CLs / ELs",
      estimate: "అన్ని TS అంచనాలు",
      nomination: "అన్ని నామినేషన్లు / వర్క్ ఆర్డర్లు",
      tender: "అన్ని టెండర్లు ఫ్లోట్ / LOA",
      court: "అన్ని కోర్ట్ ఫైళ్లు",
      rti: "అన్ని RTI ఫైళ్లు",
      grievance: "అన్ని గ్రీవెన్స్ ఫైళ్లు",
    },
    searchPlaceholder: {
      report: "విభాగం లేదా రిపోర్ట్ వివరాలతో వెతకండి...",
      file: "బిల్ ఫైల్ నం., విభాగం లేదా వివరాలతో వెతకండి...",
      mb: "MB నంబర్, విభాగం లేదా వివరాలతో వెతకండి...",
      eoat: "అగ్రిమెంట్/EOAT నం., విభాగం లేదా వివరాలతో వెతకండి...",
      letter: "లెటర్ నంబర్, సిబ్బంది విభాగం లేదా సెలవు వివరాలతో వెతకండి...",
      estimate: "అంచనా నం., విభాగం లేదా TS వివరాలతో వెతకండి...",
      nomination: "వర్క్ ఆర్డర్ నం., విభాగం లేదా నామినేషన్ వివరాలతో వెతకండి...",
      tender: "టెండర్/LOA నం., విభాగం లేదా టెండర్ వివరాలతో వెతకండి...",
      court: "WP/కేసు నం., విభాగం లేదా కోర్ట్ ఫైల్ వివరాలతో వెతకండి...",
      rti: "RTI నం., విభాగం లేదా దరఖాస్తు వివరాలతో వెతకండి...",
      grievance: "గ్రీవెన్స్/PGRS నం., విభాగం లేదా ఫిర్యాదు వివరాలతో వెతకండి...",
    },
    filterLocationLabel: "విభాగం",
    allLocations: "అన్ని విభాగాలు",
    filterStatusAll: "అన్నీ",
    status: {
      pending: "పెండింగ్",
      in_progress: "పనిలో ఉంది",
      completed: "పూర్తయింది",
    },
    workType: {
      inspection: "సమీక్ష",
      repair: "ఎగ్జిక్యూటివ్ డెస్క్ / మరమ్మతు",
      daily_update: "రోజువారీ అప్‌డేట్",
    },
    operatorPrefix: "సెక్షన్",
    fileNoPrefix: "బిల్ ఫైల్ నం.",
    mbNoPrefix: "MB నం.",
    eoatNoPrefix: "అగ్రిమెంట్ / EOAT నం.",
    letterNoPrefix: "లెటర్ / రిఫ్ నం.",
    estimateNoPrefix: "TS / అంచనా నం.",
    nominationNoPrefix: "నామినేషన్ / WO నం.",
    tenderNoPrefix: "టెండర్ / LOA నం.",
    courtNoPrefix: "కోర్ట్ కేసు / WP నం.",
    rtiNoPrefix: "RTI ఫైల్ నం.",
    grievanceNoPrefix: "గ్రీవెన్స్ / PGRS నం.",
    updateStatusLabel: "స్థితి మార్చండి",
    emptyItems: {
      report: "ఎంచుకున్న ఫిల్టర్‌లకు సరిపోయే రిపోర్ట్‌లు లేవు.",
      file: "ఎంచుకున్న ఫిల్టర్‌లకు సరిపోయే బిల్ ఫైళ్లు లేవు.",
      mb: "ఎంచుకున్న ఫిల్టర్‌లకు సరిపోయే MB లు లేవు.",
      eoat: "ఎంచుకున్న ఫిల్టర్‌లకు సరిపోయే EOAT / అగ్రిమెంట్లు లేవు.",
      letter: "ఎంచుకున్న ఫిల్టర్‌లకు సరిపోయే లెటర్లు / CLs / ELs లేవు.",
      estimate: "ఎంచుకున్న ఫిల్టర్‌లకు సరిపోయే TS అంచనాలు లేవు.",
      nomination: "ఎంచుకున్న ఫిల్టర్‌లకు సరిపోయే నామినేషన్లు / వర్క్ ఆర్డర్లు లేవు.",
      tender: "ఎంచుకున్న ఫిల్టర్‌లకు సరిపోయే టెండర్లు ఫ్లోట్ / LOA లేవు.",
      court: "ఎంచుకున్న ఫిల్టర్‌లకు సరిపోయే కోర్ట్ ఫైళ్లు లేవు.",
      rti: "ఎంచుకున్న ఫిల్టర్‌లకు సరిపోయే RTI ఫైళ్లు లేవు.",
      grievance: "ఎంచుకున్న ఫిల్టర్‌లకు సరిపోయే గ్రీవెన్స్ ఫైళ్లు లేవు.",
    },
    emptyActionReset: "ఫిల్టర్‌లు తొలగించు",
    toastAdded: {
      report: "కొత్త ఆఫీస్ రిపోర్ట్ నమోదైంది.",
      file: "కొత్త బిల్ ఫైల్ నమోదైంది.",
      mb: "కొత్త MB నమోదైంది.",
      eoat: "కొత్త EOAT / అగ్రిమెంట్ నమోదైంది.",
      letter: "కొత్త లెటర్ / CL / EL నమోదైంది.",
      estimate: "కొత్త TS అంచనా నమోదైంది.",
      nomination: "కొత్త నామినేషన్ / వర్క్ ఆర్డర్ నమోదైంది.",
      tender: "కొత్త టెండర్ ఫ్లోట్ / LOA నమోదైంది.",
      court: "కొత్త కోర్ట్ ఫైల్ నమోదైంది.",
      rti: "కొత్త RTI ఫైల్ నమోదైంది.",
      grievance: "కొత్త గ్రీవెన్స్ ఫైల్ నమోదైంది.",
    },
    toastStatusUpdated: "స్థితి అప్‌డేట్ చేయబడింది.",
    toastDatesUpdated: "పని తేదీలు అప్‌డేట్ చేయబడ్డాయి.",
    toastDeletedOne: {
      report: "రిపోర్ట్ తొలగించబడింది.",
      file: "బిల్ ఫైల్ తొలగించబడింది.",
      mb: "MB తొలగించబడింది.",
      eoat: "EOAT / అగ్రిమెంట్ తొలగించబడింది.",
      letter: "లెటర్ / సెలవు తొలగించబడింది.",
      estimate: "TS అంచనా తొలగించబడింది.",
      nomination: "నామినేషన్ / వర్క్ ఆర్డర్ తొలగించబడింది.",
      tender: "టెండర్ ఫ్లోట్ / LOA తొలగించబడింది.",
      court: "కోర్ట్ ఫైల్ తొలగించబడింది.",
      rti: "RTI ఫైల్ తొలగించబడింది.",
      grievance: "గ్రీవెన్స్ ఫైల్ తొలగించబడింది.",
    },
    toastReset: "అన్ని విభాగాల నమూనా డేటా చేర్చబడింది.",
    todayCount: (entryType: EntryType, count: number) => {
      switch (entryType) {
        case "file":
          return `ఈ రోజు ${count} బిల్ ఫైళ్లు`;
        case "mb":
          return `ఈ రోజు ${count} MB లు`;
        case "eoat":
          return `ఈ రోజు ${count} EOAT / అగ్రిమెంట్లు`;
        case "letter":
          return `ఈ రోజు ${count} లెటర్లు / CLs / ELs`;
        case "estimate":
          return `ఈ రోజు ${count} TS అంచనాలు`;
        case "nomination":
          return `ఈ రోజు ${count} నామినేషన్లు / వర్క్ ఆర్డర్లు`;
        case "tender":
          return `ఈ రోజు ${count} టెండర్లు ఫ్లోట్ / LOA`;
        case "court":
          return `ఈ రోజు ${count} కోర్ట్ ఫైళ్లు`;
        case "rti":
          return `ఈ రోజు ${count} RTI ఫైళ్లు`;
        case "grievance":
          return `ఈ రోజు ${count} గ్రీవెన్స్ ఫైళ్లు`;
        default:
          return `ఈ రోజు ${count} రిపోర్ట్‌లు`;
      }
    },
    authTitle: "ఆఫీస్ వర్క్ ట్రాకర్ లాగిన్",
    authSubtitle: "మీ సెక్షన్‌కు రిజిస్టర్ అయిన ఫోన్ OTP లేదా Google ఇమెయిల్‌తో సైన్ ఇన్ అవ్వండి.",
    authSectionLabel: "సెక్షన్ / ఆఫీస్ ఎంచుకోండి",
    authPhoneLabel: "మొబైల్ నంబర్",
    authPhonePlaceholder: "9876543210",
    authSendOtp: "OTP పంపండి",
    authSendingOtp: "OTP పంపుతోంది...",
    authOtpSentTo: "OTP పంపబడింది:",
    authChangeNumber: "నంబర్ మార్చు",
    authOtpLabel: "6-అంకెల OTP నమోదు చేయండి",
    authVerifyOtp: "నిర్ధారించి లాగిన్ అవ్వండి",
    authVerifyingOtp: "తనిఖీ చేస్తోంది...",
    authMethodLabel: "సైన్ ఇన్ విధానం ఎంచుకోండి",
    authTabPhone: "ఫోన్ OTP",
    authTabGoogle: "Google సైన్ ఇన్",
    authGoogleHint: "మీ సెక్షన్‌కు రిజిస్టర్ అయిన Google ఇమెయిల్ లేదా సూపర్‌వైజర్ ఖాతాతో సైన్ ఇన్ అవ్వండి.",
    authGoogleBtn: "Google తో సైన్ ఇన్ అవ్వండి",
    authAdminGoogleBtn: "Google తో సైన్ ఇన్ (సెక్షన్ / సూపర్‌వైజర్)",
    authInvalidPhone: "దయచేసి సరైన 10-అంకెల ఫోన్ నంబర్ ఇవ్వండి.",
    authInvalidOtp: "దయచేసి 6-అంకెల OTP నమోదు చేయండి.",
    authOtpExpired: "OTP గడువు ముగిసింది. దయచేసి మళ్ళీ పంపండి.",
    authTooManyRequests: "చాలా ప్రయత్నాలు జరిగాయి. కొద్దిసేపటి తర్వాత మళ్ళీ ప్రయత్నించండి.",
    authUnauthorizedDomain: "ఈ డొమైన్ Firebase Authentication లో అనుమతించబడలేదు.",
    authPhoneDisabledHelp: "Firebase Console లో Authentication -> Sign-in method -> Phone ను Enable చేయండి లేదా Google సైన్ ఇన్ ఉపయోగించండి.",
    authPopupClosed: "Google సైన్ ఇన్ విండో మూసివేయబడింది. దయచేసి మళ్ళీ ప్రయత్నించండి.",
    authBillingHelp: "ఫోన్ SMS OTP కోసం Firebase Blaze ప్లాన్ లేదా టెస్ట్ ఫోన్ నంబర్లు అవసరం. తక్షణ లాగిన్ కోసం Google సైన్ ఇన్ ఉపయోగించండి.",
    authGenericError: "లాగిన్ విఫలమైంది. దయచేసి మళ్ళీ ప్రయత్నించండి.",
    authRegistrationNote: "సెక్షన్ రిజిస్ట్రేషన్ తప్పనిసరి: సైన్ ఇన్ చేయడానికి మీ ఫోన్ నంబర్ లేదా Google ఇమెయిల్ అడ్మిన్ ద్వారా సెక్షన్‌కు రిజిస్టర్ అయి ఉండాలి.",
    authNotRegistered: (identifier: string) =>
      `${identifier} ఇంకా ఏ సెక్షన్‌కు రిజిస్టర్ కాలేదు. సైన్ ఇన్ చేయడానికి ముందుగా అడ్మిన్ ద్వారా మీ సెక్షన్‌ను రిజిస్టర్ చేయించండి.`,
    signOutBtn: "లాగ్ అవుట్",
    signedInAs: "లాగిన్:",
    supervisorBadge: "సూపర్‌వైజర్ యాక్సెస్",
    accessPanelTitle: "సెక్షన్ రిజిస్ట్రేషన్",
    accessPanelSubtitle: "సెక్షన్లు / ఆఫీసులు సైన్ ఇన్ చేయడానికి ఫోన్ నంబర్లు లేదా Google ఇమెయిల్‌లను రిజిస్టర్ చేయండి.",
    accessTypePhone: "ఫోన్ నంబర్",
    accessTypeEmail: "Google ఇమెయిల్",
    accessEmailLabel: "Google ఇమెయిల్ చిరునామా",
    accessEmailPlaceholder: "officer@gmail.com",
    accessInvalidEmail: "దయచేసి సరైన ఇమెయిల్ చిరునామాను నమోదు చేయండి.",
    accessSupervisorToggle: "సూపర్‌వైజర్ యాక్సెస్ (DEE / DAO / EE / D RWS&S E)",
    accessSaveBtn: "సెక్షన్ రిజిస్టర్ చేయి",
    toastAccessSaved: "సెక్షన్ రిజిస్ట్రేషన్ సేవ్ అయింది.",
    toastAccessRevoked: "సెక్షన్ రిజిస్ట్రేషన్ తొలగించబడింది.",
    toastSectionUpdated: "మీ సెక్షన్ అప్‌డేట్ చేయబడింది.",
    assistantOpenBtn: "DVR AI",
    assistantTitle: "DVR AI",
    assistantSubtitle: "బిల్ ఫైళ్లు, MBలు, అంచనాలు మరియు PDF / XLS / Google Sheets వివరాలపై అడగండి.",
    assistantScopeTab: "ప్రస్తుత విభాగం",
    assistantScopeAll: "అన్ని వర్గాలు",
    assistantRecordsLabel: (count: number) => `${count} రికార్డులు`,
    assistantClearBtn: "క్లియర్",
    assistantCloseBtn: "మూసివేయి",
    assistantPlaceholder: "ఫైల్ నం., పెండింగ్ పనులు, లేదా జత చేసిన PDF/Excel/Google Sheet పై అడగండి...",
    assistantSendBtn: "పంపు",
    assistantStopBtn: "ఆపు",
    assistantCopyBtn: "కాపీ",
    assistantCopied: "కాపీ అయింది",
    assistantErrorPrefix: "లోపం:",
    assistantRetryBtn: "మళ్ళీ ప్రయత్నించండి",
    assistantEmptyTitle: "DVR AI ఆఫీస్ అసిస్టెంట్",
    assistantEmptyDesc:
      "నమోదైన రికార్డులు లేదా మీరు అప్‌లోడ్ చేసిన PDF, Excel (.xls/.xlsx), Google Sheets ఆధారంగా సారాంశాలు, తేదీల తనిఖీ మరియు అధికారిక నోట్‌లను పొందండి.",
    assistantThinking: "DVR AI పరిశీలిస్తోంది...",
    assistantUploadFileBtn: "PDF / XLS అప్‌లోడ్",
    assistantGoogleSheetsBtn: "Google Sheets",
    assistantSheetUrlPlaceholder: "Google Sheet లింక్ లేదా Spreadsheet ID పేస్ట్ చేయండి...",
    assistantSheetTabPlaceholder: "షీట్ పేరు (ఐచ్ఛికం)",
    assistantSheetConnectBtn: "Google Sheets కనెక్ట్ చేయండి",
    assistantSheetImportBtn: "షీట్ దిగుమతి",
    assistantSheetImporting: "దిగుమతి చేస్తోంది...",
    assistantSheetConnected: "Google Sheets కనెక్ట్ అయింది",
    assistantFileTooLarge: "ఫైల్ పరిమాణం 10 MB కంటే తక్కువగా ఉండాలి.",
    assistantUnsupportedFile: "దయచేసి PDF, XLS, XLSX, ODS లేదా CSV ఫైల్‌లను మాత్రమే ఎంచుకోండి.",
    assistantSheetError: "Google Sheet చదవడంలో లోపం జరిగింది.",
    assistantAnalyzePromptDefault: "జత చేసిన ఫైళ్లను విశ్లేషించి ముఖ్య అంశాలను సారాంశం చేయండి.",
    assistantPrompts: [
      {
        label: "పెండింగ్ & ప్రాధాన్యత పనులు",
        prompt:
          "ప్రస్తుతం పెండింగ్ మరియు పనిలో ఉన్న ముఖ్య ఎంట్రీలను విభాగాలు మరియు ఫైల్ నంబర్ల వారీగా సారాంశం ఇవ్వండి.",
      },
      {
        label: "చెక్ మెజర్‌మెంట్ / QA-QC తేదీలు లేనివి",
        prompt:
          "వర్క్ రికార్డ్ తేదీ ఉండి చెక్ మెజర్‌మెంట్ తేదీ లేదా QA/QC తేదీ నమోదు కాని ఎంట్రీలను చూపించండి.",
      },
      {
        label: "సూపర్‌వైజర్ ప్రగతి నోట్",
        prompt:
          "ప్రస్తుత రికార్డుల ఆధారంగా సూపర్‌వైజర్ (DEE / DAO / EE) కోసం సంక్షిప్త అధికారిక ప్రగతి నోట్ తయారు చేయండి.",
      },
    ],
    exportExcelBtn: "Excel (.xlsx)",
    exportWordBtn: "Word (.doc)",
    printPdfBtn: "ప్రింట్ / PDF",
    printColSNo: "క్ర.సం.",
    printColRefNo: "రిఫరెన్స్ నం.",
    printColSection: "సెక్షన్",
    printColDept: "విభాగం / డెస్క్",
    printColWorkType: "పని రకం",
    printColDetails: "వివరాలు",
    printColStatus: "స్థితి",
    printColLogged: "నమోదు సమయం",
    printGeneratedOn: "తేదీ",
    printSummaryLine: (total, pending, inProgress, completed) =>
      `మొత్తం: ${total} · పెండింగ్: ${pending} · పనిలో ఉంది: ${inProgress} · పూర్తయింది: ${completed}`,
    autoXlsTitle: "ఆటోమేటెడ్ XLS ఫైళ్లు",
    autoXlsSubtitle:
      "అన్ని 11 విభాగాల లైవ్ ఫార్ములాలు (=SUM, =COUNTIF, పూర్తి %) తో కూడిన బహుళ-షీట్ Excel (.xlsx) రిజిస్టర్‌ను డౌన్‌లోడ్ చేయండి లేదా మీ స్వంత XLS ఫార్మాట్ టెంప్లేట్‌లను సేవ్ చేయండి.",
    autoXlsDownloadNow: "పూర్తి XLS డౌన్‌లోడ్",
    autoXlsToggleLabel: "రోజువారీ ఆటో XLS షెడ్యూల్",
    autoXlsTimeLabel: "రోజువారీ సమయం",
    autoXlsLastRun: "చివరి ఫైల్",
    autoXlsNeverRun: "ఇంకా లేదు",
    autoXlsNextScheduled: "తదుపరి షెడ్యూల్",
    autoXlsCompletedToday: "ఈ రోజు ఆటో XLS పూర్తయింది",
    toastAutoXlsDownloaded: "రోజువారీ ఆటోమేటెడ్ XLS ఫైల్ డౌన్‌లోడ్ అయింది.",
    assistantExportXlsBtn: "XLS గా మార్చు",
    assistantExportingXls: "XLS తయారు చేస్తోంది...",
    tplSectionTitle: "సేవ్ చేసిన XLS ఫార్మాట్లు / టెంప్లేట్లు",
    tplSectionSubtitle:
      "మీ స్వంత .xlsx ఫార్మాట్‌ను (ఫార్ములాలు మరియు షీట్‌లతో సహా) అప్‌లోడ్ చేసి సేవ్ చేసుకోండి — అవసరమైనప్పుడు తాజా డేటాతో నింపి డౌన్‌లోడ్ చేయండి.",
    tplUploadBtn: "XLS ఫార్మాట్ అప్‌లోడ్",
    tplEmptyHint:
      "ఇంకా సేవ్ చేసిన టెంప్లేట్లు లేవు. పై నుండి 'పూర్తి XLS డౌన్‌లోడ్' చేసి Excel లో మీ ఫార్ములాలు మార్చుకొని ఇక్కడ అప్‌లోడ్ చేయవచ్చు.",
    tplFillDownloadBtn: "డేటా నింపి డౌన్‌లోడ్",
    tplConfigureBtn: "సెట్టింగ్స్",
    tplDoneBtn: "పూర్తి",
    tplDeleteLabel: "టెంప్లేట్ తొలగించు",
    tplFormulasBadge: (count: number) => `${count} ఫార్ములాలు భద్రం`,
    tplSheetsBadge: (count: number) => `${count} షీట్లు`,
    tplSheetLabel: "డేటా నింపే షీట్",
    tplHeaderRowLabel: "హెడర్ వరుస నం.",
    tplStartRowLabel: "డేటా ప్రారంభ వరుస",
    tplCategoryLabel: "వర్గం ఫిల్టర్",
    tplCategoryAll: "అన్ని వర్గాలు",
    tplAutoFormatLabel: "రోజువారీ ఆటో ఫార్మాట్",
    tplDefaultWorkbook: "డిఫాల్ట్ లైవ్-ఫార్ములా రిజిస్టర్ (11 వర్గాలు)",
    tplMappingTitle: "కాలమ్ మ్యాపింగ్ (ఫార్ములా సెల్స్ చెక్కుచెదరవు)",
    tplTipNote:
      "సూచన: మీ టోటల్/సారాంశం ఫార్ములాలను వేరే Summary షీట్‌లో లేదా టేబుల్ పైభాగంలో ఉంచితే ఎన్ని వరుసలైనా సులభంగా విస్తరిస్తాయి.",
    tplFieldNone: "— వదిలేయండి —",
    tplFieldCategory: "వర్గం",
    toastTemplateSaved: "XLS ఫార్మాట్ టెంప్లేట్ సేవ్ చేయబడింది.",
    toastTemplateDeleted: "XLS టెంప్లేట్ తొలగించబడింది.",
    toastTemplateDownloaded: (name: string, count: number) =>
      `${name} టెంప్లేట్‌లో ${count} ఎంట్రీలు నింపి డౌన్‌లోడ్ చేయబడింది.`,
    tplErrorInvalid: "దయచేసి సరైన .xlsx, .xls లేదా .ods ఫైల్ ఎంచుకోండి.",
    tplEditCellsBtn: "సెల్స్ ఎడిట్ చేయి",
    tplCreateFromWorkspaceBtn: "వర్క్‌స్పేస్ ఫార్మాట్ తయారు",
    tplCreateBlankBtn: "కొత్త ఆటో షీట్",
    editorSaveBtn: "ఫార్మాట్ సేవ్ చేయి",
    editorSaveDownloadBtn: "సేవ్ & .xlsx డౌన్‌లోడ్",
    editorAddRowBtn: "+ వరుస",
    editorAddColBtn: "+ కాలమ్",
    editorAddSheetBtn: "+ షీట్",
    editorFormulaHint: "ఏ సెల్‌పైనైనా క్లిక్ చేసి ఎడిట్ చేయండి (ఉదా: =SUM(B5:B15), =COUNTIF(...), =B4*C4)",
    editorUnsavedNotice: "మార్పులు సేవ్ చేయబడలేదు",
    editorSavedToast: "ఎడిట్ చేసిన XLS ఫార్మాట్ సేవ్ చేయబడింది.",
    editorNewSheetDefault: "Sheet",
    editorLockCellBtn: "సెల్ లాక్",
    editorUnlockCellBtn: "సెల్ అన్‌లాక్",
    editorRequiredCellBtn: "తప్పనిసరి *",
    editorStrictLockLabel: "తప్పనిసరి సెల్స్ మాత్రమే ఎడిట్ (మిగతావి లాక్)",
    editorUnlockFormulasBtn: "ఫార్ములా ఎడిట్",
    editorLockedFormulaBadge: "లాక్ (ఫార్ములా)",
    editorLockedCellBadge: "లాక్ చేసిన సెల్",
    editorRequiredBadge: "తప్పనిసరి *",
    editorLockedNotice: "ఫార్ములా లేదా లాక్ చేసిన సెల్‌ను మార్చలేరు.",
    editorMissingRequiredWarn: (count: number) =>
      `${count} తప్పనిసరి సెల్స్ ఖాళీగా ఉన్నాయి`,
    deptBanner: "RWS&S విభాగం, మచిలీపట్నం, కృష్ణా జిల్లా, ఆంధ్రప్రదేశ్",
  },
  en: {
    brandTitle: "Office Work Tracker",
    navOverview: "Overview",
    navCategories: "Categories",
    navEntries: "Entries",
    navSummary: "Daily Summary",
    navAssistant: "DVR AI",
    langToggle: "తెలుగు",
    roleOperator: "Section",
    roleSupervisor: "Supervisor",
    operatorLabel: "Section",
    resetDemo: "Reset Demo Data",
    tabReports: "Reports",
    tabFiles: "Bill Files",
    tabMbs: "MBs",
    tabEoat: "EOAT / Agreements",
    tabLetters: "Letters / CLs / ELs",
    tabEstimates: "Estimates for TS",
    tabNominations: "Nominations / Work Orders",
    tabTenders: "Tenders Float / LOA",
    tabCourt: "Court Files",
    tabRti: "RTI Files",
    tabGrievance: "Grievance Files",
    deleteLabel: {
      report: "Delete report",
      file: "Delete bill file",
      mb: "Delete MB",
      eoat: "Delete EOAT / Agreement",
      letter: "Delete Letter / CL / EL",
      estimate: "Delete Estimate for TS",
      nomination: "Delete Nomination / Work Order",
      tender: "Delete Tender Float / LOA",
      court: "Delete Court File",
      rti: "Delete RTI File",
      grievance: "Delete Grievance File",
    },
    statTotal: {
      report: "Total Reports",
      file: "Total Bill Files",
      mb: "Total MBs",
      eoat: "Total EOAT / Agreements",
      letter: "Total Letters / CLs / ELs",
      estimate: "Total Estimates for TS",
      nomination: "Total Nominations / Work Orders",
      tender: "Total Tenders Float / LOA",
      court: "Total Court Files",
      rti: "Total RTI Files",
      grievance: "Total Grievance Files",
    },
    statPending: "Pending",
    statInProgress: "In Progress",
    statCompleted: "Completed",
    aiTitle: "DVR AI Daily Summary",
    aiSubtitle: {
      report: "Distill today's office reports into 3 actionable operational takeaways",
      file: "Distill today's Bill Files into 3 actionable operational takeaways",
      mb: "Distill today's Measurement Books (MBs) into 3 actionable operational takeaways",
      eoat: "Distill today's EOAT extensions and agreements into 3 actionable takeaways",
      letter: "Distill today's official letters, CLs, and ELs into 3 actionable takeaways",
      estimate: "Distill today's Technical Sanction (TS) estimates into 3 actionable takeaways",
      nomination: "Distill today's Nominations and Work Orders into 3 actionable takeaways",
      tender: "Distill today's Tenders Float and LOA entries into 3 actionable takeaways",
      court: "Distill today's Court Files, counter-affidavits, and hearing updates into 3 actionable takeaways",
      rti: "Distill today's RTI applications, reply deadlines, and appeals into 3 actionable takeaways",
      grievance: "Distill today's Grievance / PGRS petitions, field inspections, and redressal actions into 3 actionable takeaways",
    },
    aiAction: "Daily Summary",
    aiLoading: {
      report: "Analyzing today's office reports...",
      file: "Analyzing today's Bill Files...",
      mb: "Analyzing today's MBs...",
      eoat: "Analyzing today's EOAT / Agreements...",
      letter: "Analyzing today's Letters / CLs / ELs...",
      estimate: "Analyzing today's Estimates for TS...",
      nomination: "Analyzing today's Nominations / Work Orders...",
      tender: "Analyzing today's Tenders Float / LOA...",
      court: "Analyzing today's Court Files...",
      rti: "Analyzing today's RTI Files...",
      grievance: "Analyzing today's Grievance Files...",
    },
    aiEmptyToday: {
      report: "No office reports have been logged today yet. Submit one to generate a daily briefing.",
      file: "No Bill Files have been registered today yet. Register one to generate a daily briefing.",
      mb: "No MBs have been registered today yet. Register one to generate a daily briefing.",
      eoat: "No EOAT or Agreement entries have been logged today yet. Register one to generate a daily briefing.",
      letter: "No Letters, CLs, or ELs have been logged today yet. Register one to generate a daily briefing.",
      estimate: "No Estimates for TS have been registered today yet. Register one to generate a daily briefing.",
      nomination: "No Nominations or Work Orders have been logged today yet. Register one to generate a daily briefing.",
      tender: "No Tenders Float or LOA entries have been logged today yet. Register one to generate a daily briefing.",
      court: "No Court Files have been logged today yet. Register one to generate a daily briefing.",
      rti: "No RTI Files have been logged today yet. Register one to generate a daily briefing.",
      grievance: "No Grievance Files have been logged today yet. Register one to generate a daily briefing.",
    },
    aiErrorPrefix: "Unable to generate summary:",
    aiRetry: "Try Again",
    aiResultHeading: "Today's Key Takeaways",
    formHeading: {
      report: "Submit New Report",
      file: "Register New Bill File",
      mb: "Register New MB",
      eoat: "Register EOAT / Agreement",
      letter: "Register Letter / CL / EL",
      estimate: "Register Estimate for TS",
      nomination: "Register Nomination / Work Order",
      tender: "Register Tender Float / LOA",
      court: "Register Court File",
      rti: "Register RTI File",
      grievance: "Register Grievance File",
    },
    formToggleShow: "Expand Form",
    formToggleHide: "Collapse",
    lblFileNumber: "Bill File No. / Rc.No.",
    phFileNumber: "e.g., Rc.No. 142/Bill-2/2026",
    lblMbNumber: "MB Number / Book No.",
    phMbNumber: "e.g., MB No. 118/2026-27",
    lblEoatNumber: "Agreement / EOAT No.",
    phEoatNumber: "e.g., Agmt No. 24/2026-27",
    lblLetterNumber: "Letter / Leave Ref. No.",
    phLetterNumber: "e.g., Lr.No. 88/EE/2026",
    lblEstimateNumber: "Estimate / TS Ref. No.",
    phEstimateNumber: "e.g., Est.No. 45/TS/2026-27",
    lblNominationNumber: "Nomination / Work Order No.",
    phNominationNumber: "e.g., WO No. 32/EE/2026-27",
    lblTenderNumber: "Tender / LOA No.",
    phTenderNumber: "e.g., Tender/LOA No. 19/2026-27",
    lblCourtNumber: "Court Case / WP No.",
    phCourtNumber: "e.g., WP No. 14208/2026",
    lblRtiNumber: "RTI Reg. / File No.",
    phRtiNumber: "e.g., RTI/EE/2026/114",
    lblGrievanceNumber: "Grievance / PGRS Ref. No.",
    phGrievanceNumber: "e.g., PGRS/KRS/2026/0841",
    lblLocation: "Department / Desk",
    phLocation: "e.g., HR, Accounts, Executive Desk...",
    lblWorkType: "Work Type",
    lblDetails: {
      report: "Report Details (Short Note)",
      file: "Bill File Subject / Details",
      mb: "MB Work Name / Details",
      eoat: "EOAT / Agreement Details",
      letter: "Letter / CL / EL Details",
      estimate: "Estimate Work Name / TS Details",
      nomination: "Nomination / Work Order Details",
      tender: "Tender Float / LOA Details",
      court: "Court File / Case Details",
      rti: "RTI Request / Reply Details",
      grievance: "Grievance / Complaint Details",
    },
    phDetails: {
      report: "Enter brief details about the office report...",
      file: "Enter bill file movement or bill subject details...",
      mb: "Enter MB measurement, check-measurement, or bill details...",
      eoat: "Enter extension of time reason or agreement work details...",
      letter: "Enter official letter subject, CL/EL dates, or leave details...",
      estimate: "Enter estimate amount, work name, or Technical Sanction (TS) details...",
      nomination: "Enter agency name, nomination, or work order scope details...",
      tender: "Enter tender notice, bid opening date, or LOA approval details...",
      court: "Enter court name, counter-affidavit status, hearing date, or legal case details...",
      rti: "Enter applicant name, information requested, and PIO/appeal reply deadline...",
      grievance: "Enter petitioner name, village/mandal, grievance issue, and redressal action taken...",
    },
    lblDateTime: "Date & Time",
    lblDefaultStatus: "Initial Status",
    lblMilestoneDatesSection: "Work & Quality Dates (Optional)",
    lblWorkRecordedDate: "Work Recorded Date",
    lblWorkCheckMeasuredDate: "Work Check Measured Date",
    lblQaQcDate: "QA/QC Date",
    editDatesBtn: "Edit Dates",
    saveDatesBtn: "Save Dates",
    cancelBtn: "Cancel",
    dateNotSet: "Not set",
    submitBtn: {
      report: "Submit Report",
      file: "Register Bill File",
      mb: "Register MB",
      eoat: "Register EOAT / Agreement",
      letter: "Register Letter / Leave",
      estimate: "Register Estimate for TS",
      nomination: "Register Nomination / Work Order",
      tender: "Register Tender Float / LOA",
      court: "Register Court File",
      rti: "Register RTI File",
      grievance: "Register Grievance File",
    },
    listTitleOperator: {
      report: "My Reports",
      file: "My Bill Files",
      mb: "My MBs",
      eoat: "My EOAT / Agreements",
      letter: "My Letters / CLs / ELs",
      estimate: "My Estimates for TS",
      nomination: "My Nominations / Work Orders",
      tender: "My Tenders Float / LOA",
      court: "My Court Files",
      rti: "My RTI Files",
      grievance: "My Grievance Files",
    },
    listTitleSupervisor: {
      report: "All Office Reports",
      file: "All Office Bill Files",
      mb: "All Office MBs",
      eoat: "All EOAT / Agreements",
      letter: "All Letters / CLs / ELs",
      estimate: "All Estimates for TS",
      nomination: "All Nominations / Work Orders",
      tender: "All Tenders Float / LOA",
      court: "All Court Files",
      rti: "All RTI Files",
      grievance: "All Grievance Files",
    },
    searchPlaceholder: {
      report: "Search by department or report details...",
      file: "Search by bill file number, department, or details...",
      mb: "Search by MB number, department, or details...",
      eoat: "Search by Agreement/EOAT No., department, or details...",
      letter: "Search by Letter/Ref No., department, or leave details...",
      estimate: "Search by Estimate/TS No., department, or details...",
      nomination: "Search by Work Order No., department, or nomination details...",
      tender: "Search by Tender/LOA No., department, or tender details...",
      court: "Search by WP/Case No., department, or court file details...",
      rti: "Search by RTI Reg. No., department, or RTI details...",
      grievance: "Search by Grievance/PGRS No., department, or complaint details...",
    },
    filterLocationLabel: "Department",
    allLocations: "All Departments",
    filterStatusAll: "All",
    status: {
      pending: "Pending",
      in_progress: "In Progress",
      completed: "Completed",
    },
    workType: {
      inspection: "Review",
      repair: "Executive Desk / Maintenance",
      daily_update: "Daily Update",
    },
    operatorPrefix: "Section",
    fileNoPrefix: "Bill File No.",
    mbNoPrefix: "MB No.",
    eoatNoPrefix: "Agmt / EOAT No.",
    letterNoPrefix: "Letter / Ref No.",
    estimateNoPrefix: "Estimate / TS No.",
    nominationNoPrefix: "Nomination / WO No.",
    tenderNoPrefix: "Tender / LOA No.",
    courtNoPrefix: "Court Case / WP No.",
    rtiNoPrefix: "RTI File No.",
    grievanceNoPrefix: "Grievance / PGRS No.",
    updateStatusLabel: "Update Status",
    emptyItems: {
      report: "No reports match the current filters.",
      file: "No Bill Files match the current filters.",
      mb: "No MBs match the current filters.",
      eoat: "No EOAT or Agreement entries match the current filters.",
      letter: "No Letters, CLs, or ELs match the current filters.",
      estimate: "No Estimates for TS match the current filters.",
      nomination: "No Nominations or Work Orders match the current filters.",
      tender: "No Tenders Float or LOA entries match the current filters.",
      court: "No Court Files match the current filters.",
      rti: "No RTI Files match the current filters.",
      grievance: "No Grievance Files match the current filters.",
    },
    emptyActionReset: "Clear Filters",
    toastAdded: {
      report: "New office report submitted.",
      file: "New Bill File registered.",
      mb: "New MB registered.",
      eoat: "New EOAT / Agreement registered.",
      letter: "New Letter / CL / EL registered.",
      estimate: "New Estimate for TS registered.",
      nomination: "New Nomination / Work Order registered.",
      tender: "New Tender Float / LOA registered.",
      court: "New Court File registered.",
      rti: "New RTI File registered.",
      grievance: "New Grievance File registered.",
    },
    toastStatusUpdated: "Status updated.",
    toastDatesUpdated: "Work dates updated.",
    toastDeletedOne: {
      report: "Report deleted.",
      file: "Bill File deleted.",
      mb: "MB deleted.",
      eoat: "EOAT / Agreement deleted.",
      letter: "Letter / Leave entry deleted.",
      estimate: "Estimate for TS deleted.",
      nomination: "Nomination / Work Order deleted.",
      tender: "Tender Float / LOA deleted.",
      court: "Court File deleted.",
      rti: "RTI File deleted.",
      grievance: "Grievance File deleted.",
    },
    toastReset: "Sample data added across all categories.",
    todayCount: (entryType: EntryType, count: number) => {
      switch (entryType) {
        case "file":
          return `${count} Bill Files today`;
        case "mb":
          return `${count} MBs today`;
        case "eoat":
          return `${count} EOAT / Agreements today`;
        case "letter":
          return `${count} Letters / CLs / ELs today`;
        case "estimate":
          return `${count} Estimates for TS today`;
        case "nomination":
          return `${count} Nominations / Work Orders today`;
        case "tender":
          return `${count} Tenders Float / LOA today`;
        case "court":
          return `${count} Court Files today`;
        case "rti":
          return `${count} RTI Files today`;
        case "grievance":
          return `${count} Grievance Files today`;
        default:
          return `${count} reports today`;
      }
    },
    authTitle: "Office Work Tracker Sign In",
    authSubtitle: "Sign in using a Phone Number or Google Email registered to your office section.",
    authSectionLabel: "Select Section / Office",
    authPhoneLabel: "Phone Number",
    authPhonePlaceholder: "9876543210",
    authSendOtp: "Send OTP",
    authSendingOtp: "Sending OTP...",
    authOtpSentTo: "OTP sent to",
    authChangeNumber: "Change number",
    authOtpLabel: "Enter 6-digit OTP",
    authVerifyOtp: "Verify & Sign In",
    authVerifyingOtp: "Verifying...",
    authMethodLabel: "Choose Sign-In Option",
    authTabPhone: "Phone OTP",
    authTabGoogle: "Google Sign-In",
    authGoogleHint: "Sign in with a Google email registered to your section, or your Supervisor / Admin account.",
    authGoogleBtn: "Sign in with Google",
    authAdminGoogleBtn: "Sign in with Google (Section / Supervisor)",
    authInvalidPhone: "Please enter a valid phone number (e.g. 9876543210).",
    authInvalidOtp: "Please enter a valid 6-digit OTP.",
    authOtpExpired: "OTP expired. Please request a new code.",
    authTooManyRequests: "Too many attempts. Please wait a moment and try again.",
    authUnauthorizedDomain: "This domain is not authorized in Firebase Authentication.",
    authPhoneDisabledHelp: "Enable Phone sign-in in Firebase Console (Authentication -> Sign-in method -> Phone), or use Google Sign-In.",
    authPopupClosed: "Sign-in popup was closed. Please try again.",
    authBillingHelp: "Phone SMS OTP requires Firebase Blaze billing or test phone numbers. Use Google Sign-In for immediate login.",
    authGenericError: "Sign-in failed. Please try again.",
    authRegistrationNote: "Section registration required: your phone number or Google email must be registered to a section by the Admin to sign in.",
    authNotRegistered: (identifier: string) =>
      `${identifier} is not registered to any office section yet. Please ask your Admin to register your section before signing in.`,
    signOutBtn: "Sign Out",
    signedInAs: "Signed in:",
    supervisorBadge: "Supervisor Access",
    accessPanelTitle: "Section Registration",
    accessPanelSubtitle: "Register phone numbers or Google emails so sections and offices can sign in.",
    accessTypePhone: "Phone Number",
    accessTypeEmail: "Google Email",
    accessEmailLabel: "Google Email Address",
    accessEmailPlaceholder: "officer@gmail.com",
    accessInvalidEmail: "Please enter a valid email address.",
    accessSupervisorToggle: "Supervisor Access (DEE / DAO / EE / D RWS&S E)",
    accessSaveBtn: "Register Section",
    toastAccessSaved: "Section registration saved.",
    toastAccessRevoked: "Section registration removed.",
    toastSectionUpdated: "Section updated.",
    assistantOpenBtn: "DVR AI",
    assistantTitle: "DVR AI",
    assistantSubtitle: "Ask about Bill Files, MBs, TS estimates, or upload PDF, XLS & Google Sheets.",
    assistantScopeTab: "Current Tab",
    assistantScopeAll: "All Categories",
    assistantRecordsLabel: (count: number) => `${count} records`,
    assistantClearBtn: "Clear",
    assistantCloseBtn: "Close",
    assistantPlaceholder: "Ask about pending files, dates, or attached PDF / XLS / Google Sheet...",
    assistantSendBtn: "Send",
    assistantStopBtn: "Stop",
    assistantCopyBtn: "Copy",
    assistantCopied: "Copied",
    assistantErrorPrefix: "DVR AI error:",
    assistantRetryBtn: "Retry",
    assistantEmptyTitle: "DVR AI Office Assistant",
    assistantEmptyDesc:
      "Ask questions grounded in your office records, or upload PDF, Excel (.xls/.xlsx), and Google Sheets files for instant analysis and drafting.",
    assistantThinking: "DVR AI is reviewing...",
    assistantUploadFileBtn: "Upload PDF / XLS",
    assistantGoogleSheetsBtn: "Google Sheets",
    assistantSheetUrlPlaceholder: "Paste Google Sheet URL or Spreadsheet ID...",
    assistantSheetTabPlaceholder: "Tab name (optional)",
    assistantSheetConnectBtn: "Connect Google Sheets",
    assistantSheetImportBtn: "Import Sheet",
    assistantSheetImporting: "Importing...",
    assistantSheetConnected: "Google Sheets connected",
    assistantFileTooLarge: "Each uploaded file must be under 10 MB.",
    assistantUnsupportedFile: "Please upload PDF, XLS, XLSX, ODS, or CSV files.",
    assistantSheetError: "Unable to read Google Sheet.",
    assistantAnalyzePromptDefault: "Please analyze the attached file(s) and summarize the key details.",
    assistantPrompts: [
      {
        label: "Pending & priority items",
        prompt:
          "Summarize all pending and in-progress items grouped by category, section, and reference number.",
      },
      {
        label: "Missing Check-Measure / QA-QC dates",
        prompt:
          "List entries that are pending or have a Work Recorded Date without a Work Check Measured Date or QA/QC Date.",
      },
      {
        label: "Draft supervisor status note",
        prompt:
          "Draft a concise official status note for the Supervisor (DEE / DAO / EE) based on these records.",
      },
    ],
    exportExcelBtn: "Excel (.xlsx)",
    exportWordBtn: "Word (.doc)",
    printPdfBtn: "Print / PDF",
    printColSNo: "S.No",
    printColRefNo: "Ref / File No.",
    printColSection: "Section",
    printColDept: "Department / Desk",
    printColWorkType: "Work Type",
    printColDetails: "Details",
    printColStatus: "Status",
    printColLogged: "Logged",
    printGeneratedOn: "Generated",
    printSummaryLine: (total, pending, inProgress, completed) =>
      `Total: ${total} · Pending: ${pending} · In Progress: ${inProgress} · Completed: ${completed}`,
    autoXlsTitle: "Automated XLS Registers",
    autoXlsSubtitle:
      "Download a multi-sheet Excel (.xlsx) register with live formulas (=SUM, =COUNTIF, Completion %) across all 11 categories, or save your own reusable XLS formats.",
    autoXlsDownloadNow: "Full XLS Now",
    autoXlsToggleLabel: "Daily Auto-XLS Schedule",
    autoXlsTimeLabel: "Daily Time",
    autoXlsLastRun: "Last file",
    autoXlsNeverRun: "Not yet",
    autoXlsNextScheduled: "Next run",
    autoXlsCompletedToday: "Today's auto XLS completed",
    toastAutoXlsDownloaded: "Automated daily XLS file downloaded.",
    assistantExportXlsBtn: "Export XLS",
    assistantExportingXls: "Building XLS...",
    tplSectionTitle: "Saved XLS Formats / Templates",
    tplSectionSubtitle:
      "Upload and keep your own formatted .xlsx registers (formulas and extra tabs stay intact) and download them auto-filled anytime.",
    tplUploadBtn: "Upload XLS Format",
    tplEmptyHint:
      "No saved templates yet. You can download 'Full XLS Now' above, customize its formulas in Excel, and upload it here as a reusable format.",
    tplFillDownloadBtn: "Fill & Download",
    tplConfigureBtn: "Configure",
    tplDoneBtn: "Done",
    tplDeleteLabel: "Delete template",
    tplFormulasBadge: (count: number) => `${count} formulas kept`,
    tplSheetsBadge: (count: number) => `${count} sheets`,
    tplSheetLabel: "Target Data Sheet",
    tplHeaderRowLabel: "Header Row #",
    tplStartRowLabel: "Data Start Row #",
    tplCategoryLabel: "Category Filter",
    tplCategoryAll: "All Categories",
    tplAutoFormatLabel: "Daily Auto Format",
    tplDefaultWorkbook: "Default Live-Formula Register (11 Categories)",
    tplMappingTitle: "Column Mapping (Existing formula cells are preserved)",
    tplTipNote:
      "Tip: Keep totals/summary formulas on a separate Summary sheet or above the table header so dynamic rows expand cleanly.",
    tplFieldNone: "— Skip —",
    tplFieldCategory: "Category",
    toastTemplateSaved: "XLS format template saved.",
    toastTemplateDeleted: "XLS template deleted.",
    toastTemplateDownloaded: (name: string, count: number) =>
      `Filled ${count} records into "${name}" and downloaded.`,
    tplErrorInvalid: "Please select a valid .xlsx, .xls, or .ods spreadsheet file.",
    tplEditCellsBtn: "Edit Cells",
    tplCreateFromWorkspaceBtn: "Create Editable Register",
    tplCreateBlankBtn: "New Blank Sheet",
    editorSaveBtn: "Save Format",
    editorSaveDownloadBtn: "Save & Download .xlsx",
    editorAddRowBtn: "+ Row",
    editorAddColBtn: "+ Column",
    editorAddSheetBtn: "+ Sheet",
    editorFormulaHint: "Click any cell to edit text, numbers, or formulas (e.g. =SUM(B5:B15), =COUNTIF(...), =D4*E4)",
    editorUnsavedNotice: "Unsaved edits",
    editorSavedToast: "Edited XLS format saved.",
    editorNewSheetDefault: "Sheet",
    editorLockCellBtn: "Lock Cell",
    editorUnlockCellBtn: "Unlock Cell",
    editorRequiredCellBtn: "Required *",
    editorStrictLockLabel: "Required Cells Only (Lock Others)",
    editorUnlockFormulasBtn: "Edit Formulas",
    editorLockedFormulaBadge: "Locked (Formula)",
    editorLockedCellBadge: "Locked Cell",
    editorRequiredBadge: "Required *",
    editorLockedNotice: "Formula and locked cells cannot be edited.",
    editorMissingRequiredWarn: (count: number) =>
      `${count} required cell(s) empty`,
    deptBanner: "RWS&S Dept, Machilipatnam, Krishna District, AP",
  },
};
