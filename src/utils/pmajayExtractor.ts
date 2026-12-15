import type { FieldReport } from "../types";

export interface PmajayExtractedRow {
  slNo: number;
  subDivision: string;
  constituency: string;
  mandal: string;
  estCostLakhs: number;
  sanctionedCount: number;
  notRequiredCount: number;
  nominationToReceive: number;
  workOrderToIssue: number;
  tenderToComplete: number;
  completedCount: number;
  inProgressCount: number;
  nidhiCompleted: string;
  billProcessDiv: number;
  billsSubmittedPaoLakhs: number;
  vwdToBeBilledLakhs: number;
  notRequiredReason: string;
}

interface MandalMeta {
  mandal: string;
  subDivision: string;
  constituency: string;
  asciiAliases: string[];
  teluguAliases: string[];
}

export const KRISHNA_MANDAL_DIRECTORY: MandalMeta[] = [
  // Avanigadda Sub-Division / Constituency
  {
    mandal: "Avanigadda",
    subDivision: "Avanigadda",
    constituency: "Avanigadda",
    asciiAliases: ["avanigadda"],
    teluguAliases: ["అవనిగడ్డ"],
  },
  {
    mandal: "Challapalli",
    subDivision: "Avanigadda",
    constituency: "Avanigadda",
    asciiAliases: ["challapalli", "challapalle"],
    teluguAliases: ["చల్లపల్లి"],
  },
  {
    mandal: "Koduru",
    subDivision: "Avanigadda",
    constituency: "Avanigadda",
    asciiAliases: ["koduru", "kodur"],
    teluguAliases: ["కోడూరు"],
  },
  {
    mandal: "Mopidevi",
    subDivision: "Avanigadda",
    constituency: "Avanigadda",
    asciiAliases: ["mopidevi"],
    teluguAliases: ["మోపిదేవి"],
  },
  {
    mandal: "Ghantasala",
    subDivision: "Avanigadda",
    constituency: "Avanigadda",
    asciiAliases: ["ghantasala", "gantasala"],
    teluguAliases: ["ఘంటసాల"],
  },
  {
    mandal: "Nagayalanka",
    subDivision: "Avanigadda",
    constituency: "Avanigadda",
    asciiAliases: ["nagayalanka"],
    teluguAliases: ["నగాయలంక", "నాగాయలంక"],
  },
  // Machilipatnam & Pedana Sub-Division
  {
    mandal: "Machilipatnam",
    subDivision: "Machilipatnam",
    constituency: "Machilipatnam",
    asciiAliases: ["machilipatnam", "mtm", "bandar"],
    teluguAliases: ["మచిలీపట్నం", "బందరు"],
  },
  {
    mandal: "Pedana",
    subDivision: "Machilipatnam",
    constituency: "Pedana",
    asciiAliases: ["pedana"],
    teluguAliases: ["పెడన"],
  },
  {
    mandal: "Guduru",
    subDivision: "Machilipatnam",
    constituency: "Pedana",
    asciiAliases: ["guduru", "gudur"],
    teluguAliases: ["గూడూరు"],
  },
  {
    mandal: "Bantumilli",
    subDivision: "Machilipatnam",
    constituency: "Pedana",
    asciiAliases: ["bantumilli"],
    teluguAliases: ["బంటుమిల్లి"],
  },
  {
    mandal: "Kruthivennu",
    subDivision: "Machilipatnam",
    constituency: "Pedana",
    asciiAliases: ["kruthivennu", "krithivennu"],
    teluguAliases: ["కృతివెన్ను"],
  },
  // Gudiwada Sub-Division (Pamarru & Gudiwada Constituencies)
  {
    mandal: "Movva",
    subDivision: "Gudiwada",
    constituency: "Pamarru",
    asciiAliases: ["movva"],
    teluguAliases: ["మొవ్వ"],
  },
  {
    mandal: "Pamarru",
    subDivision: "Gudiwada",
    constituency: "Pamarru",
    asciiAliases: ["pamarru"],
    teluguAliases: ["పామర్రు"],
  },
  {
    mandal: "Pamidimukkala",
    subDivision: "Gudiwada",
    constituency: "Pamarru",
    asciiAliases: ["pamidimukkala"],
    teluguAliases: ["పామిడిముక్కల"],
  },
  {
    mandal: "Thotlavalluru",
    subDivision: "Gudiwada",
    constituency: "Pamarru",
    asciiAliases: ["thotlavalluru", "totlavalluru"],
    teluguAliases: ["తోట్లవల్లూరు"],
  },
  {
    mandal: "Pedaparupudi",
    subDivision: "Gudiwada",
    constituency: "Pamarru",
    asciiAliases: ["pedaparupudi"],
    teluguAliases: ["పెదపారుపూడి"],
  },
  // Penamaluru Sub-Division / Constituency (under DEE Penamaluru)
  {
    mandal: "Uyyuru",
    subDivision: "Penamaluru",
    constituency: "Penamaluru",
    asciiAliases: ["uyyuru", "vuyyuru"],
    teluguAliases: ["ఉయ్యూరు"],
  },
  {
    mandal: "Kankipadu",
    subDivision: "Penamaluru",
    constituency: "Penamaluru",
    asciiAliases: ["kankipadu"],
    teluguAliases: ["కంకిపాడు"],
  },
  {
    mandal: "Penamaluru",
    subDivision: "Penamaluru",
    constituency: "Penamaluru",
    asciiAliases: ["penamaluru"],
    teluguAliases: ["పెనమలూరు"],
  },
  {
    mandal: "Gudiwada",
    subDivision: "Gudiwada",
    constituency: "Gudiwada",
    asciiAliases: ["gudiwada", "gudivada"],
    teluguAliases: ["గుడివాడ"],
  },
  {
    mandal: "Nandivada",
    subDivision: "Gudiwada",
    constituency: "Gudiwada",
    asciiAliases: ["nandivada"],
    teluguAliases: ["నందివాడ"],
  },
  {
    mandal: "Gudlavalleru",
    subDivision: "Gudiwada",
    constituency: "Gudiwada",
    asciiAliases: ["gudlavalleru"],
    teluguAliases: ["గుడ్లవల్లేరు"],
  },
  // Kaikaluru
  {
    mandal: "Kaikaluru",
    subDivision: "Kaikaluru",
    constituency: "Kaikaluru",
    asciiAliases: ["kaikaluru", "kaikalur"],
    teluguAliases: ["కైకలూరు"],
  },
  {
    mandal: "Kalidindi",
    subDivision: "Kaikaluru",
    constituency: "Kaikaluru",
    asciiAliases: ["kalidindi"],
    teluguAliases: ["కలిదిండి"],
  },
  {
    mandal: "Mandavalli",
    subDivision: "Kaikaluru",
    constituency: "Kaikaluru",
    asciiAliases: ["mandavalli"],
    teluguAliases: ["మండవల్లి"],
  },
  {
    mandal: "Mudinepalli",
    subDivision: "Kaikaluru",
    constituency: "Kaikaluru",
    asciiAliases: ["mudinepalli"],
    teluguAliases: ["ముదినేపల్లి"],
  },
  // Gannavaram
  {
    mandal: "Gannavaram",
    subDivision: "Gannavaram",
    constituency: "Gannavaram",
    asciiAliases: ["gannavaram"],
    teluguAliases: ["గన్నవరం"],
  },
  {
    mandal: "Unguturu",
    subDivision: "Gannavaram",
    constituency: "Gannavaram",
    asciiAliases: ["unguturu"],
    teluguAliases: ["ఉంగుటూరు"],
  },
  {
    mandal: "Bapulapadu",
    subDivision: "Gannavaram",
    constituency: "Gannavaram",
    asciiAliases: ["bapulapadu"],
    teluguAliases: ["బాపులపాడు"],
  },
];

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchMandalInText(text: string): MandalMeta | null {
  if (!text) return null;
  const lower = text.toLowerCase();
  for (const item of KRISHNA_MANDAL_DIRECTORY) {
    for (const alias of item.asciiAliases) {
      const re = new RegExp(`\\b${escapeRegex(alias)}\\b`, "i");
      if (re.test(lower)) return item;
    }
    for (const teAlias of item.teluguAliases) {
      if (text.includes(teAlias)) return item;
    }
  }
  return null;
}

function extractTaggedField(text: string, labels: string[]): string {
  for (const label of labels) {
    const re = new RegExp(
      `(?:^|[\\n,;]|\\b)${escapeRegex(label)}\\s*[:\\-=]\\s*([^\\n,;]+)`,
      "i"
    );
    const match = re.exec(text);
    if (match?.[1]) {
      return match[1].trim().slice(0, 60);
    }
  }
  return "";
}

function resolveGeography(report: FieldReport): {
  subDivision: string;
  constituency: string;
  mandal: string;
} {
  const combined = `${report.location}\n${report.details}\n${report.fileNumber ?? ""}`;

  // 1. Resolve Mandal in priority order: location -> operator -> details/fileNumber
  const mandalMeta =
    matchMandalInText(report.location) ??
    matchMandalInText(report.operator) ??
    matchMandalInText(`${report.details} ${report.fileNumber ?? ""}`);

  const explicitSubDiv = extractTaggedField(combined, [
    "sub division",
    "sub-division",
    "subdivision",
    "సబ్ డివిజన్",
  ]);
  const explicitConstituency = extractTaggedField(combined, [
    "constituency",
    "నియోజకవర్గం",
  ]);
  const explicitMandal = extractTaggedField(combined, ["mandal", "మండలం"]);

  let subDivision = explicitSubDiv || mandalMeta?.subDivision || "";
  const constituency = explicitConstituency || mandalMeta?.constituency || "";
  let mandal = explicitMandal || mandalMeta?.mandal || "";

  if (!subDivision) {
    if (report.operator.includes("Avanigadda")) {
      subDivision = "Avanigadda";
    } else if (report.operator.includes("Machilipatnam")) {
      subDivision = "Machilipatnam";
    } else if (report.operator.includes("Gudiwada") || report.operator.includes("Gudivada")) {
      subDivision = "Gudiwada";
    } else if (report.operator.includes("Gannavaram")) {
      subDivision = "Gannavaram";
    } else if (
      report.operator.includes("Penamaluru") ||
      report.operator.includes("Uyyuru") ||
      report.operator.includes("Vuyyuru")
    ) {
      subDivision = "Penamaluru";
    } else if (/^(DB|AB|DAO|EE|D RWS&S E|DWSM|Water Testing Lab)/i.test(report.operator)) {
      subDivision = `Machilipatnam (${report.operator})`;
    } else {
      subDivision = report.operator || "Machilipatnam";
    }
  }

  if (!mandal) {
    const cleanedLoc = report.location.trim();
    mandal = cleanedLoc || report.operator || "General";
  }

  return {
    subDivision,
    constituency: constituency || "-",
    mandal,
  };
}

function parseAmountInLakhsFromMatch(rawNum: string, unitHint: "lakhs" | "crores" | "rupees"): number {
  const cleaned = rawNum.replace(/,/g, "");
  const val = Number(cleaned);
  if (!Number.isFinite(val) || val <= 0) return 0;
  if (unitHint === "crores") return val * 100;
  if (unitHint === "rupees") {
    return val >= 1000 ? val / 100000 : val;
  }
  return val;
}

export function extractEstCostLakhs(text: string): number {
  if (!text) return 0;

  // Prefer explicit Cost/Estimate label with Lakhs/Lacs/L or Telugu లక్షలు
  const lakhMatches = [
    ...text.matchAll(
      /(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:lakhs?|lacs?|l\b|లక్షల|లక్షలు|లక్ష)/gi
    ),
  ];
  if (lakhMatches.length > 0) {
    // Ignore obvious PAO/VWD amounts when looking for primary Est. Cost if another match exists
    for (const m of lakhMatches) {
      const idx = m.index ?? 0;
      const prefix = text.slice(Math.max(0, idx - 24), idx).toLowerCase();
      if (!prefix.includes("pao") && !prefix.includes("vwd")) {
        const amt = parseAmountInLakhsFromMatch(m[1], "lakhs");
        if (amt > 0) return amt;
      }
    }
    return parseAmountInLakhsFromMatch(lakhMatches[0][1], "lakhs");
  }

  const croreMatch = /(\d+(?:,\d+)*(?:\.\d+)?)\s*(?:cr(?:ores?)?|కోట్ల|కోట్లు|కోటి)/i.exec(
    text
  );
  if (croreMatch?.[1]) {
    return parseAmountInLakhsFromMatch(croreMatch[1], "crores");
  }

  const labeledCostMatch =
    /(?:est\.?\s*cost|estimate\s*(?:cost|amt|amount)|sanction(?:ed)?\s*(?:cost|amt|amount)|అంచనా\s*వ్యయం)\s*[:=\-]?\s*(?:rs\.?|₹|రూ\.?)?\s*(\d+(?:,\d+)*(?:\.\d+)?)/i.exec(
      text
    );
  if (labeledCostMatch?.[1]) {
    return parseAmountInLakhsFromMatch(labeledCostMatch[1], "rupees");
  }

  const currencyMatch = /(?:rs\.?|₹|inr|రూ\.?)\s*(\d[\d,]*(?:\.\d+)?)/i.exec(text);
  if (currencyMatch?.[1]) {
    const rawVal = Number(currencyMatch[1].replace(/,/g, ""));
    if (Number.isFinite(rawVal) && rawVal >= 1000) {
      return rawVal / 100000;
    }
    if (Number.isFinite(rawVal) && rawVal > 0 && rawVal < 1000) {
      return rawVal;
    }
  }

  return 0;
}

function extractLabeledLakhs(text: string, labelPattern: RegExp): number | null {
  const m = labelPattern.exec(text);
  if (!m?.[1]) return null;
  const rawUnit = (m[2] ?? "").toLowerCase();
  const unitHint: "lakhs" | "crores" | "rupees" =
    rawUnit.includes("cr") || rawUnit.includes("కోట")
      ? "crores"
      : rawUnit.includes("l") || rawUnit.includes("లక్ష")
        ? "lakhs"
        : "rupees";
  const val = parseAmountInLakhsFromMatch(m[1], unitHint);
  return val > 0 ? val : null;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function isWorkRelevantReport(report: FieldReport, pmajayOnly: boolean): boolean {
  const text = `${report.fileNumber ?? ""} ${report.location} ${report.details}`.toLowerCase();
  const mentionsPmajay =
    /pmajay|pmajy|pm-ajay|ప్రధానమంత్రి ఆదర్శ|పీఎంఏజేవై/i.test(text);
  if (pmajayOnly) {
    return mentionsPmajay;
  }

  if (
    report.entryType === "estimate" ||
    report.entryType === "nomination" ||
    report.entryType === "tender" ||
    report.entryType === "mb" ||
    report.entryType === "file" ||
    report.entryType === "eoat" ||
    report.entryType === "report"
  ) {
    return true;
  }

  // Include letter/court/rti/grievance entries if they describe actual works/sanctions
  return (
    mentionsPmajay ||
    /work|sanction|mandal|bill|tender|nomination|estimate|nomenclature|nidhi|pao|పని|అంచనా|టెండర్|బిల్/i.test(
      text
    )
  );
}

export function extractPmajayRowsFromReports(
  reports: FieldReport[],
  options?: { pmajayOnly?: boolean }
): PmajayExtractedRow[] {
  const pmajayOnly = Boolean(options?.pmajayOnly);
  const relevant = reports.filter((r) => isWorkRelevantReport(r, pmajayOnly));
  if (relevant.length === 0) return [];

  interface GroupAccumulator {
    subDivision: string;
    constituency: string;
    mandal: string;
    estCostLakhs: number;
    sanctionedCount: number;
    notRequiredCount: number;
    nominationToReceive: number;
    workOrderToIssue: number;
    tenderToComplete: number;
    completedCount: number;
    inProgressCount: number;
    nidhiYesCount: number;
    nidhiNoCount: number;
    takenUpCount: number;
    billProcessDiv: number;
    billsSubmittedPaoLakhs: number;
    vwdToBeBilledLakhs: number;
    notRequiredReasons: string[];
  }

  const groups = new Map<string, GroupAccumulator>();

  for (const report of relevant) {
    const geo = resolveGeography(report);
    const groupKey = `${geo.subDivision.toLowerCase()}||${geo.constituency.toLowerCase()}||${geo.mandal.toLowerCase()}`;

    let acc = groups.get(groupKey);
    if (!acc) {
      acc = {
        subDivision: geo.subDivision,
        constituency: geo.constituency,
        mandal: geo.mandal,
        estCostLakhs: 0,
        sanctionedCount: 0,
        notRequiredCount: 0,
        nominationToReceive: 0,
        workOrderToIssue: 0,
        tenderToComplete: 0,
        completedCount: 0,
        inProgressCount: 0,
        nidhiYesCount: 0,
        nidhiNoCount: 0,
        takenUpCount: 0,
        billProcessDiv: 0,
        billsSubmittedPaoLakhs: 0,
        vwdToBeBilledLakhs: 0,
        notRequiredReasons: [],
      };
      groups.set(groupKey, acc);
    }

    const fullText = `${report.fileNumber ?? ""} ${report.location} ${report.details}`;
    const lowerText = fullText.toLowerCase();
    const costLakhs = extractEstCostLakhs(fullText);

    acc.sanctionedCount += 1;
    acc.estCostLakhs += costLakhs;

    const isNotRequired =
      /not\s*required|nomenclature\s*change|already\s*executed|other\s*grant|cancelled|dropped|అవసరం\s*లేదు|రద్దు/i.test(
        fullText
      );

    if (isNotRequired) {
      acc.notRequiredCount += 1;
      const prefix = report.fileNumber ? `${report.fileNumber}: ` : "";
      const note = `${prefix}${report.details.trim()}`.slice(0, 110);
      if (note && acc.notRequiredReasons.length < 4) {
        acc.notRequiredReasons.push(note);
      }
      continue;
    }

    acc.takenUpCount += 1;

    // Status of work: Completed / Progress / Not Started (Nomination + Work Order + Tender)
    const hasFieldProgressDates = Boolean(
      report.workRecordedDate || report.workCheckMeasuredDate || report.qaQcDate
    );

    if (report.status === "completed") {
      acc.completedCount += 1;
    } else if (report.status === "in_progress" || hasFieldProgressDates) {
      acc.inProgressCount += 1;
    } else {
      // Not Started / Not grounded -> classify into Col 9 (Nomination), Col 10 (WO), or Col 11 (Tender)
      const mentionsTender =
        report.entryType === "tender" ||
        /\btender\b|\bnit\b|\bloa\b|bid\s*opening|e-?procurement|టెండర్/i.test(
          fullText
        );
      const mentionsNominationPending =
        /\bnomination\b|నామినేషన్/i.test(fullText) &&
        !/work\s*order\s*to\s*be\s*issued|wo\s*to\s*be\s*issued|వర్క్\s*ఆర్డర్/i.test(
          fullText
        );

      if (mentionsTender) {
        acc.tenderToComplete += 1;
      } else if (mentionsNominationPending || report.entryType === "nomination") {
        // If it's a nomination entry already mentioning WO issued/pending WO, route to WO; else Nomination
        if (/\bwo\b|work\s*order|వర్క్\s*ఆర్డర్/i.test(fullText)) {
          acc.workOrderToIssue += 1;
        } else {
          acc.nominationToReceive += 1;
        }
      } else {
        acc.workOrderToIssue += 1;
      }
    }

    // NIDHI Portal check
    if (/nidhi.*(?:yes|completed|uploaded|done)|నిధి.*పూర్త/i.test(fullText)) {
      acc.nidhiYesCount += 1;
    } else if (/nidhi.*(?:no|pending)|నిధి.*పెండింగ్/i.test(fullText)) {
      acc.nidhiNoCount += 1;
    } else if (report.status === "completed") {
      acc.nidhiYesCount += 1;
    }

    // Division office bill process & PAO / VWD amounts
    const isBillOrMbEntry =
      report.entryType === "file" ||
      report.entryType === "mb" ||
      /\bbill\b|\bdao\b|\bmb\b|చెల్లింపు|బిల్/i.test(fullText);

    if (isBillOrMbEntry && report.status !== "completed") {
      acc.billProcessDiv += 1;
    }

    const explicitPao = extractLabeledLakhs(
      fullText,
      /(?:pao|submitted\s*to\s*pao)\s*[:=\-]?\s*(?:rs\.?|₹|రూ\.?)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(lakhs?|lacs?|cr(?:ores?)?|లక్షల|లక్షలు|లక్ష|కోట్ల|కోట్లు)?/i
    );
    const explicitVwd = extractLabeledLakhs(
      fullText,
      /(?:vwd|to\s*be\s*billed)\s*[:=\-]?\s*(?:rs\.?|₹|రూ\.?)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(lakhs?|lacs?|cr(?:ores?)?|లక్షల|లక్షలు|లక్ష|కోట్ల|కోట్లు)?/i
    );

    if (explicitPao !== null) {
      acc.billsSubmittedPaoLakhs += explicitPao;
    } else if (
      /\bpao\b/i.test(lowerText) ||
      (isBillOrMbEntry && report.status === "completed")
    ) {
      acc.billsSubmittedPaoLakhs += costLakhs;
    }

    if (explicitVwd !== null) {
      acc.vwdToBeBilledLakhs += explicitVwd;
    } else if (
      (isBillOrMbEntry && report.status !== "completed") ||
      (hasFieldProgressDates && report.status !== "completed")
    ) {
      acc.vwdToBeBilledLakhs += costLakhs;
    }
  }

  const sorted = Array.from(groups.values()).sort((a, b) => {
    const subCmp = a.subDivision.localeCompare(b.subDivision);
    if (subCmp !== 0) return subCmp;
    return a.mandal.localeCompare(b.mandal);
  });

  return sorted.map((acc, idx) => {
    let nidhiCompleted = "";
    if (acc.takenUpCount > 0) {
      if (acc.nidhiYesCount >= acc.takenUpCount && acc.nidhiNoCount === 0) {
        nidhiCompleted = "Yes";
      } else if (acc.nidhiYesCount > 0 && acc.completedCount === acc.takenUpCount) {
        nidhiCompleted = "Yes";
      } else {
        nidhiCompleted = "No";
      }
    }

    return {
      slNo: idx + 1,
      subDivision: acc.subDivision,
      constituency: acc.constituency,
      mandal: acc.mandal,
      estCostLakhs: round2(acc.estCostLakhs),
      sanctionedCount: acc.sanctionedCount,
      notRequiredCount: acc.notRequiredCount,
      nominationToReceive: acc.nominationToReceive,
      workOrderToIssue: acc.workOrderToIssue,
      tenderToComplete: acc.tenderToComplete,
      completedCount: acc.completedCount,
      inProgressCount: acc.inProgressCount,
      nidhiCompleted,
      billProcessDiv: acc.billProcessDiv,
      billsSubmittedPaoLakhs: round2(acc.billsSubmittedPaoLakhs),
      vwdToBeBilledLakhs: round2(acc.vwdToBeBilledLakhs),
      notRequiredReason: acc.notRequiredReasons.join("; "),
    };
  });
}
