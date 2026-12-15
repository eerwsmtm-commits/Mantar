import type { Language } from "../types";

export const SUB_DIVISION_SECTIONS: Record<string, readonly string[]> = {
  "DEE Machilipatnam": [
    "DEE Machilipatnam",
    "AEE Machilipatnam",
    "AEE Pedana",
    "AEE Bantumilli",
    "AEE Kruthivennu",
    "AEE Guduru",
  ],
  "DEE Avanigadda": [
    "DEE Avanigadda",
    "AE/AEE Avanigadda",
    "AE/AEE Nagayalanka",
    "AE/AEE Mopidevi",
    "AE/AEE Koduru",
    "AE/AEE Challapalli",
    "AE/AEE Ghantasala",
  ],
  "DEE Gudiwada": [
    "DEE Gudiwada",
    "AEE Gudiwada",
    "AEE Gudlavalleru",
    "AEE Nandivada",
    "AEE Pamarru",
    "AEE Movva",
    "AEE Pedaparupudi",
    "AEE Pamidimukkala",
    "AEE Thotlavalluru",
  ],
  "DEE Gannavaram": [
    "DEE Gannavaram",
    "AEE Gannavaram",
    "AEE Unguturu",
    "AEE Bapulapadu",
  ],
  "DEE Penamaluru": [
    "DEE Penamaluru",
    "AEE Uyyuru",
    "AEE Kankipadu",
    "AEE Penamaluru",
  ],
};

export const DIVISION_WIDE_SUPERVISOR_SECTIONS: readonly string[] = [
  "EE",
  "DAO",
  "Special DEE",
  "DEE QA&QC",
  "D RWS&S E T1",
  "D RWS&S E T2",
  "D RWS&S E T3",
  "D RWS&S E A1",
  "D RWS&S E A2",
];

export interface HierarchyNode {
  id: string;
  en: string;
  te: string;
  sections?: readonly string[];
  children?: HierarchyNode[];
}

export const DIVISION_HIERARCHY: HierarchyNode[] = [
  {
    id: "wing-subdivisions",
    en: "Sub-Divisions & Constituencies (DEE → AEE)",
    te: "సబ్-డివిజన్లు & నియోజకవర్గాలు (DEE → AEE)",
    children: [
      {
        id: "sd-machilipatnam",
        en: "DEE Machilipatnam Sub-Division",
        te: "DEE మచిలీపట్నం సబ్-డివిజన్",
        children: [
          {
            id: "sd-mtm-desk",
            en: "DEE Machilipatnam Office",
            te: "DEE మచిలీపట్నం కార్యాలయం",
            sections: ["DEE Machilipatnam"],
          },
          {
            id: "const-machilipatnam",
            en: "Machilipatnam Constituency",
            te: "మచిలీపట్నం నియోజకవర్గం",
            sections: ["AEE Machilipatnam"],
          },
          {
            id: "const-pedana",
            en: "Pedana Constituency",
            te: "పెడన నియోజకవర్గం",
            sections: [
              "AEE Pedana",
              "AEE Bantumilli",
              "AEE Kruthivennu",
              "AEE Guduru",
            ],
          },
        ],
      },
      {
        id: "sd-avanigadda",
        en: "DEE Avanigadda Sub-Division",
        te: "DEE అవనిగడ్డ సబ్-డివిజన్",
        children: [
          {
            id: "sd-avg-desk",
            en: "DEE Avanigadda Office",
            te: "DEE అవనిగడ్డ కార్యాలయం",
            sections: ["DEE Avanigadda"],
          },
          {
            id: "const-avanigadda",
            en: "Avanigadda Constituency",
            te: "అవనిగడ్డ నియోజకవర్గం",
            sections: [
              "AE/AEE Avanigadda",
              "AE/AEE Nagayalanka",
              "AE/AEE Mopidevi",
              "AE/AEE Koduru",
              "AE/AEE Challapalli",
              "AE/AEE Ghantasala",
            ],
          },
        ],
      },
      {
        id: "sd-gudiwada",
        en: "DEE Gudiwada Sub-Division",
        te: "DEE గుడివాడ సబ్-డివిజన్",
        children: [
          {
            id: "sd-gdw-desk",
            en: "DEE Gudiwada Office",
            te: "DEE గుడివాడ కార్యాలయం",
            sections: ["DEE Gudiwada"],
          },
          {
            id: "const-gudiwada",
            en: "Gudiwada Constituency",
            te: "గుడివాడ నియోజకవర్గం",
            sections: ["AEE Gudiwada", "AEE Gudlavalleru", "AEE Nandivada"],
          },
          {
            id: "const-pamarru",
            en: "Pamarru Constituency",
            te: "పామర్రు నియోజకవర్గం",
            sections: [
              "AEE Pamarru",
              "AEE Movva",
              "AEE Pedaparupudi",
              "AEE Pamidimukkala",
              "AEE Thotlavalluru",
            ],
          },
        ],
      },
      {
        id: "sd-gannavaram",
        en: "DEE Gannavaram Sub-Division",
        te: "DEE గన్నవరం సబ్-డివిజన్",
        children: [
          {
            id: "sd-gnv-desk",
            en: "DEE Gannavaram Office",
            te: "DEE గన్నవరం కార్యాలయం",
            sections: ["DEE Gannavaram"],
          },
          {
            id: "const-gannavaram",
            en: "Gannavaram Constituency",
            te: "గన్నవరం నియోజకవర్గం",
            sections: ["AEE Gannavaram", "AEE Unguturu", "AEE Bapulapadu"],
          },
        ],
      },
      {
        id: "sd-penamaluru",
        en: "DEE Penamaluru Sub-Division",
        te: "DEE పెనమలూరు సబ్-డివిజన్",
        children: [
          {
            id: "sd-pnm-desk",
            en: "DEE Penamaluru Office",
            te: "DEE పెనమలూరు కార్యాలయం",
            sections: ["DEE Penamaluru"],
          },
          {
            id: "const-penamaluru",
            en: "Penamaluru Constituency",
            te: "పెనమలూరు నియోజకవర్గం",
            sections: ["AEE Uyyuru", "AEE Kankipadu", "AEE Penamaluru"],
          },
        ],
      },
    ],
  },
  {
    id: "wing-officers",
    en: "Division Officers & Specialist Wing (EE / DAO / QA&QC / Lab)",
    te: "డివిజన్ అధికారులు & ప్రత్యేక విభాగాలు (EE / DAO / QA&QC / ల్యాబ్)",
    children: [
      {
        id: "grp-exec-accounts",
        en: "Executive & Accounts Leadership",
        te: "ఎగ్జిక్యూటివ్ & అకౌంట్స్ విభాగం",
        sections: ["EE", "DAO"],
      },
      {
        id: "grp-special-qc",
        en: "Special Wing, QA&QC & Lab",
        te: "స్పెషల్ విభాగం, QA&QC & ల్యాబ్",
        sections: ["Special DEE", "DEE QA&QC", "Special AEE", "Water Testing Lab"],
      },
      {
        id: "grp-drwsse",
        en: "D RWS&S E Desks (T1–T3, A1–A2)",
        te: "D RWS&S E డెస్క్‌లు (T1–T3, A1–A2)",
        sections: [
          "D RWS&S E T1",
          "D RWS&S E T2",
          "D RWS&S E T3",
          "D RWS&S E A1",
          "D RWS&S E A2",
        ],
      },
    ],
  },
  {
    id: "wing-office-tables",
    en: "Division Office Tables & DWSM (DB / AB / DWSM)",
    te: "డివిజన్ ఆఫీస్ టేబుళ్లు & DWSM (DB / AB / DWSM)",
    children: [
      {
        id: "grp-db-tables",
        en: "DB Section Tables (1–9)",
        te: "DB సెక్షన్ టేబుళ్లు (1–9)",
        sections: [
          "DB Section Table 1",
          "DB Section Table 2",
          "DB Section Table 3",
          "DB Section Table 4",
          "DB Section Table 5",
          "DB Section Table 6",
          "DB Section Table 7",
          "DB Section Table 8",
          "DB Section Table 9",
        ],
      },
      {
        id: "grp-ab-tables",
        en: "AB Section Tables (1–9)",
        te: "AB సెక్షన్ టేబుళ్లు (1–9)",
        sections: [
          "AB Section Table 1",
          "AB Section Table 2",
          "AB Section Table 3",
          "AB Section Table 4",
          "AB Section Table 5",
          "AB Section Table 6",
          "AB Section Table 7",
          "AB Section Table 8",
          "AB Section Table 9",
        ],
      },
      {
        id: "grp-dwsm",
        en: "DWSM Wing (MIS / CO / FA 1–3)",
        te: "DWSM విభాగం (MIS / CO / FA 1–3)",
        sections: [
          "DWSM MIS",
          "DWSM CO",
          "DWSM FA 1",
          "DWSM FA 2",
          "DWSM FA 3",
        ],
      },
    ],
  },
];

export function collectNodeSections(node: HierarchyNode): string[] {
  const result: string[] = [];
  if (node.sections) {
    result.push(...node.sections);
  }
  if (node.children) {
    for (const child of node.children) {
      result.push(...collectNodeSections(child));
    }
  }
  return Array.from(new Set(result));
}

export function getScopedHierarchy(
  allowedSections: string[] | null
): HierarchyNode[] {
  if (allowedSections === null) {
    return DIVISION_HIERARCHY;
  }
  const allowedSet = new Set(allowedSections);

  const pruneNode = (node: HierarchyNode): HierarchyNode | null => {
    const filteredSections = node.sections?.filter((s) => allowedSet.has(s));
    const filteredChildren = node.children
      ?.map(pruneNode)
      .filter((c): c is HierarchyNode => c !== null);

    const hasSections = Boolean(filteredSections && filteredSections.length > 0);
    const hasChildren = Boolean(filteredChildren && filteredChildren.length > 0);
    if (!hasSections && !hasChildren) {
      return null;
    }

    return {
      ...node,
      sections: hasSections ? filteredSections : undefined,
      children: hasChildren ? filteredChildren : undefined,
    };
  };

  return DIVISION_HIERARCHY.map(pruneNode).filter(
    (n): n is HierarchyNode => n !== null
  );
}

export function getNodeLabel(node: HierarchyNode, lang: Language): string {
  return lang === "te" ? node.te : node.en;
}

export function resolveScopedRootNodes(allowedSections: string[] | null): {
  rootNodes: HierarchyNode[];
  anchorNode: HierarchyNode | null;
} {
  const scopedRoots = getScopedHierarchy(allowedSections);
  if (
    scopedRoots.length === 1 &&
    scopedRoots[0].children &&
    scopedRoots[0].children.length === 1 &&
    scopedRoots[0].children[0].children
  ) {
    const singleSubDiv = scopedRoots[0].children[0];
    return {
      rootNodes: singleSubDiv.children ?? [],
      anchorNode: singleSubDiv,
    };
  }
  if (
    scopedRoots.length === 1 &&
    scopedRoots[0].children &&
    scopedRoots[0].children.length > 0
  ) {
    return {
      rootNodes: scopedRoots[0].children,
      anchorNode: scopedRoots[0],
    };
  }
  return {
    rootNodes: scopedRoots,
    anchorNode: null,
  };
}

export function resolveSelectedLayerSections(
  allowedSections: string[] | null,
  nodePath: string[],
  leafSection: string | null
): string[] | null {
  if (leafSection) {
    return isSectionWithinScope(leafSection, allowedSections)
      ? [leafSection]
      : null;
  }
  if (nodePath.length === 0) {
    return null;
  }
  const { rootNodes } = resolveScopedRootNodes(allowedSections);
  let pool = rootNodes;
  let current: HierarchyNode | null = null;
  for (const id of nodePath) {
    const match = pool.find((n) => n.id === id);
    if (!match) break;
    current = match;
    if (match.children && match.children.length > 0) {
      pool = match.children;
    } else {
      break;
    }
  }
  return current ? collectNodeSections(current) : null;
}

export function isDivisionWideSupervisorSection(section: string): boolean {
  return DIVISION_WIDE_SUPERVISOR_SECTIONS.includes(section);
}

export function isSupervisorEligibleSection(section: string): boolean {
  return (
    isDivisionWideSupervisorSection(section) ||
    Boolean(SUB_DIVISION_SECTIONS[section])
  );
}

/**
 * Returns `null` when the login has division-wide oversight (all sections).
 * Otherwise returns the exact list of concerned section IDs accessible to this login.
 */
export function getAllowedSectionsForLogin(params: {
  isAdmin: boolean;
  isSupervisorAccess: boolean;
  userSection: string;
}): string[] | null {
  const { isAdmin, isSupervisorAccess, userSection } = params;
  if (isAdmin) {
    return null;
  }
  if (isSupervisorAccess) {
    if (isDivisionWideSupervisorSection(userSection)) {
      return null;
    }
    const subDivisionSections = SUB_DIVISION_SECTIONS[userSection];
    if (subDivisionSections) {
      return [...subDivisionSections];
    }
  }
  return userSection ? [userSection] : [];
}

export function isSectionWithinScope(
  section: string,
  allowedSections: string[] | null
): boolean {
  if (!section) return false;
  if (allowedSections === null) return true;
  return allowedSections.includes(section);
}
