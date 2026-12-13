import { useEffect, useMemo, useRef, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import type { User as FirebaseUser } from "firebase/auth";
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import {
  BookOpen,
  Bot,
  Calculator,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileSearch,
  FileText,
  FolderOpen,
  LogOut,
  Mail,
  Megaphone,
  MessageSquareWarning,
  RotateCcw,
  Scale,
  ShieldCheck,
  User,
  Wrench,
} from "lucide-react";
import { AiAssistantPanel } from "./components/AiAssistantPanel";
import { AuthGate } from "./components/AuthGate";
import { AutomatedXlsPanel } from "./components/AutomatedXlsPanel";
import { DailySummaryPanel } from "./components/DailySummaryPanel";
import { ReportForm } from "./components/ReportForm";
import { ReportList } from "./components/ReportList";
import { SectionAccessPanel } from "./components/SectionAccessPanel";
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
  setGoogleAccessToken,
} from "./firebase";
import { OPERATORS, TRANSLATIONS, getOperatorDisplayName } from "./i18n";
import type {
  EntryType,
  FieldReport,
  Language,
  ReportStatus,
  SectionAccessRecord,
  UserRole,
  WorkMilestoneDates,
  WorkType,
} from "./types";

function sanitizeDateInput(val: string | undefined): string {
  if (!val) return "";
  const trimmed = val.trim();
  return /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(trimmed) ? trimmed : "";
}

function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function toIsoTimestamp(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === "string") {
    return value;
  }
  return new Date().toISOString();
}

export default function App() {
  const [lang, setLang] = useState<Language>("te");
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [selectedLoginSection, setSelectedLoginSection] = useState<string>(
    OPERATORS[0].value
  );
  const selectedLoginSectionRef = useRef<string>(selectedLoginSection);
  selectedLoginSectionRef.current = selectedLoginSection;
  const [userSection, setUserSection] = useState<string>(OPERATORS[0].value);
  const [isSectionLocked, setIsSectionLocked] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSupervisorAccess, setIsSupervisorAccess] = useState(false);
  const [role, setRole] = useState<UserRole>("operator");
  const [activeTab, setActiveTab] = useState<EntryType>("report");

  const [reports, setReports] = useState<FieldReport[]>([]);
  const [accessRecords, setAccessRecords] = useState<SectionAccessRecord[]>([]);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const t = TRANSLATIONS[lang];
  const langRef = useRef<Language>(lang);
  langRef.current = lang;

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 2600);
  };

  // Auth Readiness Gate & Profile Bootstrap
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setGoogleAccessToken(null);
        setUser(null);
        setIsAdmin(false);
        setIsSupervisorAccess(false);
        setIsSectionLocked(false);
        setReports([]);
        setAccessRecords([]);
        setRole("operator");
        setAuthReady(true);
        return;
      }

      try {
        const isBootstrappedAdmin =
          firebaseUser.email === "eerwsmtm@gmail.com" &&
          firebaseUser.emailVerified === true;

        let adminDocExists = false;
        try {
          const adminSnap = await getDoc(doc(db, "admins", firebaseUser.uid));
          adminDocExists = adminSnap.exists();
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `admins/${firebaseUser.uid}`);
        }

        const adminFlag = isBootstrappedAdmin || adminDocExists;

        let assignedSection: string | null = null;
        let officerSupervisor = false;

        const accessLookupId =
          firebaseUser.phoneNumber ||
          (firebaseUser.emailVerified && firebaseUser.email
            ? firebaseUser.email.trim().toLowerCase()
            : null);

        if (accessLookupId) {
          try {
            const accessSnap = await getDoc(
              doc(db, "section_access", accessLookupId)
            );
            if (accessSnap.exists()) {
              const data = accessSnap.data() as {
                section?: string;
                isSupervisor?: boolean;
              };
              if (data.section) {
                assignedSection = data.section;
              }
              officerSupervisor = Boolean(data.isSupervisor);
            }
          } catch (err) {
            handleFirestoreError(
              err,
              OperationType.GET,
              `section_access/${accessLookupId}`
            );
          }
        }

        if (!adminFlag && !assignedSection) {
          const identifier =
            firebaseUser.phoneNumber || firebaseUser.email || firebaseUser.uid;
          setGoogleAccessToken(null);
          setUser(null);
          setIsAdmin(false);
          setIsSupervisorAccess(false);
          setIsSectionLocked(false);
          setReports([]);
          setAccessRecords([]);
          setRole("operator");
          setAuthNotice(TRANSLATIONS[langRef.current].authNotRegistered(identifier));
          await signOut(auth);
          return;
        }

        setAuthNotice(null);
        const userDocRef = doc(db, "users", firebaseUser.uid);
        let resolvedSection = assignedSection || selectedLoginSectionRef.current;

        try {
          const userSnap = await getDoc(userDocRef);
          if (userSnap.exists()) {
            const existingProfile = userSnap.data() as { section?: string };
            if (assignedSection && existingProfile.section !== assignedSection) {
              await updateDoc(userDocRef, {
                section: assignedSection,
                updatedAt: serverTimestamp(),
              });
              resolvedSection = assignedSection;
            } else if (existingProfile.section) {
              resolvedSection =
                existingProfile.section === "DWSM"
                  ? "DWSM MIS"
                  : existingProfile.section === "D RWS&S E O/o"
                    ? "D RWS&S E T1"
                    : existingProfile.section;
            }
          } else {
            await setDoc(userDocRef, {
              uid: firebaseUser.uid,
              section: resolvedSection,
              role: "member",
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `users/${firebaseUser.uid}`);
        }

        // Write isolated PII document
        try {
          const privatePayload: Record<string, unknown> = {
            uid: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          };
          if (firebaseUser.phoneNumber) {
            privatePayload.phoneNumber = firebaseUser.phoneNumber;
          }
          if (firebaseUser.email) {
            privatePayload.email = firebaseUser.email;
          }
          await setDoc(
            doc(db, "users", firebaseUser.uid, "private", "info"),
            privatePayload,
            { merge: true }
          );
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.WRITE,
            `users/${firebaseUser.uid}/private/info`
          );
        }

        const supervisorFlag = adminFlag || officerSupervisor;
        setUser(firebaseUser);
        setIsAdmin(adminFlag);
        setIsSupervisorAccess(supervisorFlag);
        setIsSectionLocked(Boolean(assignedSection));
        setUserSection(resolvedSection);
        setRole(supervisorFlag ? "supervisor" : "operator");
      } finally {
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, []);

  // Live Firestore Reports & Files Sync (Auth-gated & scoped)
  useEffect(() => {
    if (!authReady || !user) return;

    const reportsRef = collection(db, "reports");
    const reportsQuery = isSupervisorAccess
      ? query(reportsRef, limit(100))
      : query(reportsRef, where("ownerId", "==", user.uid), limit(100));

    const unsubscribe = onSnapshot(
      reportsQuery,
      (snapshot) => {
        const loaded: FieldReport[] = snapshot.docs.map((d) => {
          const data = d.data() as {
            ownerId: string;
            entryType?: EntryType;
            fileNumber?: string;
            section: string;
            department: string;
            workType: WorkType;
            details: string;
            status: ReportStatus;
            dateKey: string;
            workRecordedDate?: string;
            workCheckMeasuredDate?: string;
            qaQcDate?: string;
            createdAt?: unknown;
          };
          return {
            id: d.id,
            ownerId: data.ownerId,
            entryType:
              data.entryType === "file" ||
              data.entryType === "mb" ||
              data.entryType === "eoat" ||
              data.entryType === "letter" ||
              data.entryType === "estimate" ||
              data.entryType === "nomination" ||
              data.entryType === "tender" ||
              data.entryType === "court" ||
              data.entryType === "rti" ||
              data.entryType === "grievance"
                ? data.entryType
                : "report",
            fileNumber: typeof data.fileNumber === "string" ? data.fileNumber : "",
            operator: data.section,
            location: data.department,
            workType: data.workType,
            details: data.details,
            status: data.status,
            dateKey: data.dateKey || getLocalDateKey(),
            workRecordedDate: sanitizeDateInput(data.workRecordedDate),
            workCheckMeasuredDate: sanitizeDateInput(data.workCheckMeasuredDate),
            qaQcDate: sanitizeDateInput(data.qaQcDate),
            timestamp: toIsoTimestamp(data.createdAt),
          };
        });

        loaded.sort(
          (a, b) =>
            new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        );
        setReports(loaded);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, "reports");
      }
    );

    return unsubscribe;
  }, [authReady, user, isSupervisorAccess]);

  // Live Section Access Records (Admin only)
  useEffect(() => {
    if (!authReady || !user || !isAdmin) return;

    const accessQuery = query(collection(db, "section_access"), limit(50));
    const unsubscribe = onSnapshot(
      accessQuery,
      (snapshot) => {
        const list: SectionAccessRecord[] = snapshot.docs.map((d) => {
          const data = d.data() as {
            phoneNumber?: string;
            email?: string;
            section: string;
            isSupervisor?: boolean;
            assignedBy: string;
          };
          return {
            id: d.id,
            phoneNumber: data.phoneNumber,
            email: data.email,
            section: data.section,
            isSupervisor: Boolean(data.isSupervisor),
            assignedBy: data.assignedBy,
          };
        });
        setAccessRecords(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, "section_access");
      }
    );

    return unsubscribe;
  }, [authReady, user, isAdmin]);

  const roleReports = useMemo(() => {
    if (role === "operator") {
      return reports.filter((r) => r.operator === userSection);
    }
    return reports;
  }, [reports, role, userSection]);

  const reportCount = useMemo(
    () => roleReports.filter((r) => r.entryType === "report").length,
    [roleReports]
  );

  const fileCount = useMemo(
    () => roleReports.filter((r) => r.entryType === "file").length,
    [roleReports]
  );

  const mbCount = useMemo(
    () => roleReports.filter((r) => r.entryType === "mb").length,
    [roleReports]
  );

  const eoatCount = useMemo(
    () => roleReports.filter((r) => r.entryType === "eoat").length,
    [roleReports]
  );

  const letterCount = useMemo(
    () => roleReports.filter((r) => r.entryType === "letter").length,
    [roleReports]
  );

  const estimateCount = useMemo(
    () => roleReports.filter((r) => r.entryType === "estimate").length,
    [roleReports]
  );

  const nominationCount = useMemo(
    () => roleReports.filter((r) => r.entryType === "nomination").length,
    [roleReports]
  );

  const tenderCount = useMemo(
    () => roleReports.filter((r) => r.entryType === "tender").length,
    [roleReports]
  );

  const courtCount = useMemo(
    () => roleReports.filter((r) => r.entryType === "court").length,
    [roleReports]
  );

  const rtiCount = useMemo(
    () => roleReports.filter((r) => r.entryType === "rti").length,
    [roleReports]
  );

  const grievanceCount = useMemo(
    () => roleReports.filter((r) => r.entryType === "grievance").length,
    [roleReports]
  );

  const activeItems = useMemo(() => {
    return roleReports.filter((r) => r.entryType === activeTab);
  }, [roleReports, activeTab]);

  const countsByType = useMemo<Record<EntryType, number>>(
    () => ({
      report: reportCount,
      file: fileCount,
      mb: mbCount,
      eoat: eoatCount,
      letter: letterCount,
      estimate: estimateCount,
      nomination: nominationCount,
      tender: tenderCount,
      court: courtCount,
      rti: rtiCount,
      grievance: grievanceCount,
    }),
    [
      reportCount,
      fileCount,
      mbCount,
      eoatCount,
      letterCount,
      estimateCount,
      nominationCount,
      tenderCount,
      courtCount,
      rtiCount,
      grievanceCount,
    ]
  );

  const stats = useMemo(() => {
    return {
      total: activeItems.length,
      pending: activeItems.filter((r) => r.status === "pending").length,
      inProgress: activeItems.filter((r) => r.status === "in_progress").length,
      completed: activeItems.filter((r) => r.status === "completed").length,
    };
  }, [activeItems]);

  const handleChangeSection = async (nextSection: string) => {
    if (!user || isSectionLocked) return;
    setUserSection(nextSection);
    try {
      await updateDoc(doc(db, "users", user.uid), {
        section: nextSection,
        updatedAt: serverTimestamp(),
      });
      showToast(t.toastSectionUpdated);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const handleAddReport = async (data: {
    entryType: EntryType;
    fileNumber: string;
    location: string;
    workType: WorkType;
    details: string;
    workRecordedDate: string;
    workCheckMeasuredDate: string;
    qaQcDate: string;
  }) => {
    if (!user) return;
    const newRef = doc(collection(db, "reports"));
    const department = data.location.trim().slice(0, 120);
    const details = data.details.trim().slice(0, 1000);
    const fileNumber =
      data.entryType === "report" ? "" : data.fileNumber.trim().slice(0, 60);
    if (!department || !details) return;

    try {
      await setDoc(newRef, {
        ownerId: user.uid,
        entryType: data.entryType,
        fileNumber,
        section: userSection,
        department,
        workType: data.workType,
        details,
        status: "pending",
        dateKey: getLocalDateKey(),
        workRecordedDate: sanitizeDateInput(data.workRecordedDate),
        workCheckMeasuredDate: sanitizeDateInput(data.workCheckMeasuredDate),
        qaQcDate: sanitizeDateInput(data.qaQcDate),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast(t.toastAdded[data.entryType]);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `reports/${newRef.id}`);
    }
  };

  const handleUpdateStatus = async (reportId: string, nextStatus: ReportStatus) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, "reports", reportId), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      showToast(t.toastStatusUpdated);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reports/${reportId}`);
    }
  };

  const handleUpdateDates = async (reportId: string, dates: WorkMilestoneDates) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, "reports", reportId), {
        workRecordedDate: sanitizeDateInput(dates.workRecordedDate),
        workCheckMeasuredDate: sanitizeDateInput(dates.workCheckMeasuredDate),
        qaQcDate: sanitizeDateInput(dates.qaQcDate),
        updatedAt: serverTimestamp(),
      });
      showToast(t.toastDatesUpdated);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reports/${reportId}`);
    }
  };

  const handleDeleteReport = async (reportId: string, itemType: EntryType) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, "reports", reportId));
      showToast(t.toastDeletedOne[itemType]);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `reports/${reportId}`);
    }
  };

  const handleSeedDemo = async () => {
    if (!user) return;
    const batch = writeBatch(db);
    const dateKey = getLocalDateKey();
    const samples: Array<{
      entryType: EntryType;
      fileNumber: string;
      section: string;
      department: string;
      workType: WorkType;
      details: string;
      workRecordedDate?: string;
      workCheckMeasuredDate?: string;
      qaQcDate?: string;
    }> = [
      {
        entryType: "report",
        fileNumber: "",
        section: userSection,
        department: "ఎగ్జిక్యూటివ్ డెస్క్",
        workType: "repair",
        details: "కాన్ఫరెన్స్ రూమ్ ప్రొజెక్టర్ మరియు నెట్‌వర్క్ కనెక్షన్ సమస్యను సరిచేయాల్సి ఉంది.",
      },
      {
        entryType: "file",
        fileNumber: "Rc.No. 142/Bill-2/2026",
        section: userSection,
        department: "అకౌంట్స్ విభాగం",
        workType: "inspection",
        details: "ఈ నెల కాంట్రాక్టర్ చెల్లింపు బిల్ ఫైల్ DAO ఆమోదం కోసం పంపబడింది.",
        workRecordedDate: dateKey,
        workCheckMeasuredDate: dateKey,
        qaQcDate: dateKey,
      },
      {
        entryType: "mb",
        fileNumber: "MB No. 118/2026-27",
        section: userSection,
        department: "రూరల్ వాటర్ సప్లై",
        workType: "inspection",
        details: "పైప్‌లైన్ పనుల కొలతలు నమోదు చేయబడి DAO చెక్ మెజర్‌మెంట్ కోసం సిద్ధంగా ఉంది.",
        workRecordedDate: dateKey,
        workCheckMeasuredDate: dateKey,
      },
      {
        entryType: "eoat",
        fileNumber: "Agmt No. 24/2026-27",
        section: userSection,
        department: "రూరల్ వాటర్ సప్లై",
        workType: "inspection",
        details: "వర్షాకాలం కారణంగా పైప్‌లైన్ పనుల గడువు పొడిగింపు (EOAT) ప్రతిపాదన EE ఆమోదం కోసం సిద్ధంగా ఉంది.",
      },
      {
        entryType: "letter",
        fileNumber: "Lr.No. 88/EE/2026",
        section: userSection,
        department: "అడ్మిన్ సెక్షన్",
        workType: "daily_update",
        details: "డివిజన్ కార్యాలయ నెలవారీ ప్రగతి నివేదికకు సంబంధించిన అధికారిక లెటర్ పంపబడింది.",
      },
      {
        entryType: "estimate",
        fileNumber: "Est.No. 45/TS/2026-27",
        section: userSection,
        department: "డ్రింకింగ్ వాటర్ ప్రాజెక్ట్",
        workType: "inspection",
        details: "రూ. 18.50 లక్షల పైప్‌లైన్ విస్తరణ పనుల అంచనా సాంకేతిక అనుమతి (TS) కోసం EE వద్ద ఉంది.",
      },
      {
        entryType: "nomination",
        fileNumber: "WO No. 32/EE/2026-27",
        section: userSection,
        department: "అత్యవసర మరమ్మతు పనులు",
        workType: "inspection",
        details: "పంపుహౌస్ మోటార్ మరమ్మతు నామినేషన్ ప్రతిపాదన మరియు వర్క్ ఆర్డర్ జారీ దశలో ఉంది.",
        workRecordedDate: dateKey,
      },
      {
        entryType: "nomination",
        fileNumber: "Nom-2026/DB-3/14",
        section: userSection,
        department: "రూరల్ వాటర్ సప్లై",
        workType: "daily_update",
        details: "గ్రామ పైప్‌లైన్ లీకేజీ నివారణ వర్క్ ఆర్డర్ ఏజెన్సీకి అప్పగించబడింది.",
        workRecordedDate: dateKey,
        workCheckMeasuredDate: dateKey,
        qaQcDate: dateKey,
      },
      {
        entryType: "tender",
        fileNumber: "Tender/LOA No. 19/2026-27",
        section: userSection,
        department: "ఓవర్‌హెడ్ ట్యాంక్ పనులు",
        workType: "inspection",
        details: "ఇ-టెండర్ ఫ్లోట్ ప్రక్రియ పూర్తయి L1 కాంట్రాక్టర్‌కు LOA జారీ చేయడానికి సిద్ధంగా ఉంది.",
      },
      {
        entryType: "tender",
        fileNumber: "NIT No. 07/EE/2026-27",
        section: userSection,
        department: "డ్రెయినేజీ పనులు",
        workType: "daily_update",
        details: "కొత్త టెండర్ నోటీసు ఫ్లోట్ చేయబడింది, బిడ్ సమర్పణ గడువు పరిశీలనలో ఉంది.",
      },
      {
        entryType: "court",
        fileNumber: "WP No. 14208/2026",
        section: userSection,
        department: "లీగల్ / కోర్ట్ సెక్షన్",
        workType: "inspection",
        details: "హైకోర్టు రిట్ పిటిషన్‌కు సంబంధించి కౌంటర్ అఫిడవిట్ దాఖలు చేయడానికి పత్రాలు సిద్ధంగా ఉన్నాయి.",
      },
      {
        entryType: "rti",
        fileNumber: "RTI/EE/2026/114",
        section: userSection,
        department: "PIO / RTI సెక్షన్",
        workType: "daily_update",
        details: "గ్రామ నీటి సరఫరా పనుల సమాచారం కోసం వచ్చిన RTI దరఖాస్తుకు గడువులోపు సమాధానం పంపబడింది.",
      },
      {
        entryType: "grievance",
        fileNumber: "PGRS/KRS/2026/0841",
        section: userSection,
        department: "గ్రీవెన్స్ / PGRS సెక్షన్",
        workType: "inspection",
        details: "గ్రామంలో తాగునీటి సరఫరా అంతరాయంపై వచ్చిన గ్రీవెన్స్ ఫిర్యాదు క్షేత్ర పరిశీలనలో ఉంది.",
      },
    ];

    for (const sample of samples) {
      const ref = doc(collection(db, "reports"));
      batch.set(ref, {
        ownerId: user.uid,
        entryType: sample.entryType,
        fileNumber: sample.fileNumber,
        section: sample.section,
        department: sample.department,
        workType: sample.workType,
        details: sample.details,
        status: "pending",
        dateKey,
        workRecordedDate: sample.workRecordedDate || "",
        workCheckMeasuredDate: sample.workCheckMeasuredDate || "",
        qaQcDate: sample.qaQcDate || "",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      showToast(t.toastReset);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "reports");
    }
  };

  const handleAssignAccess = async (payload: {
    phoneNumber?: string;
    email?: string;
    section: string;
    isSupervisor: boolean;
  }) => {
    if (!user || !isAdmin) return;
    const accessId = payload.phoneNumber || payload.email;
    if (!accessId) return;
    const accessRef = doc(db, "section_access", accessId);
    try {
      const existingSnap = await getDoc(accessRef);
      if (existingSnap.exists()) {
        await updateDoc(accessRef, {
          section: payload.section,
          isSupervisor: payload.isSupervisor,
          assignedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        const baseDoc: Record<string, unknown> = {
          section: payload.section,
          isSupervisor: payload.isSupervisor,
          assignedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (payload.phoneNumber) {
          baseDoc.phoneNumber = payload.phoneNumber;
        } else if (payload.email) {
          baseDoc.email = payload.email;
        }
        await setDoc(accessRef, baseDoc);
      }
      showToast(t.toastAccessSaved);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `section_access/${accessId}`
      );
    }
  };

  const handleRevokeAccess = async (accessId: string) => {
    if (!user || !isAdmin) return;
    try {
      await deleteDoc(doc(db, "section_access", accessId));
      showToast(t.toastAccessRevoked);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `section_access/${accessId}`
      );
    }
  };

  const handleSignOut = async () => {
    setAuthNotice(null);
    setGoogleAccessToken(null);
    await signOut(auth);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-8 h-8 rounded-full border-2 border-slate-300 border-t-indigo-700 animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        lang={lang}
        t={t}
        selectedSection={selectedLoginSection}
        onSelectSection={setSelectedLoginSection}
        onToggleLang={() => setLang((prev) => (prev === "te" ? "en" : "te"))}
        authNotice={authNotice}
        onClearNotice={() => setAuthNotice(null)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-16 print:bg-white print:pb-0">
      {/* Sticky Top Bar (3 zones, single row, <= 56px height) */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 print:hidden">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          <a
            href="#overview"
            className="flex flex-col justify-center min-w-0 shrink-0"
          >
            <span className="text-sm sm:text-base font-bold tracking-tight text-slate-900 whitespace-nowrap leading-tight">
              {t.brandTitle}
            </span>
            <span className="hidden sm:block text-[11px] font-medium text-indigo-800 whitespace-nowrap leading-tight">
              {t.deptBanner}
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#overview"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {t.navOverview}
            </a>
            <a
              href="#workspace-tabs"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {t.navCategories}
            </a>
            <a
              href={`#${
                activeTab === "file"
                  ? "bill-files"
                  : activeTab === "mb"
                    ? "mbs"
                    : activeTab === "eoat"
                      ? "eoat"
                      : activeTab === "letter"
                        ? "letters"
                        : activeTab === "estimate"
                          ? "estimates"
                          : activeTab === "nomination"
                            ? "nominations"
                            : activeTab === "tender"
                              ? "tenders"
                              : activeTab === "court"
                                ? "court-files"
                                : activeTab === "rti"
                                  ? "rti-files"
                                  : activeTab === "grievance"
                                    ? "grievance-files"
                                    : "reports"
              }`}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {t.navEntries}
            </a>
            <a
              href="#summary"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {t.navSummary}
            </a>
            <button
              type="button"
              onClick={() => setAssistantOpen(true)}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.navAssistant}
            </button>
          </nav>

          <button
            type="button"
            onClick={() => setLang((prev) => (prev === "te" ? "en" : "te"))}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 active:scale-[0.98] text-white text-xs font-semibold transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
          >
            {t.langToggle}
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 space-y-6 print:max-w-none print:px-0 print:pt-0 print:space-y-0">
        {/* Workspace Role, Section & Auth Toolbar */}
        <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 print:hidden">
          <div className="flex flex-wrap items-center gap-3">
            {isSupervisorAccess ? (
              <div
                role="group"
                aria-label="Role Switcher"
                className="inline-grid grid-cols-2 gap-1 p-1 bg-slate-200/70 rounded-xl w-full sm:w-auto"
              >
                <button
                  type="button"
                  onClick={() => setRole("operator")}
                  className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                    role === "operator"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <User className="w-4 h-4 shrink-0" />
                  <span>{t.roleOperator}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setRole("supervisor")}
                  className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                    role === "supervisor"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>{t.roleSupervisor}</span>
                </button>
              </div>
            ) : (
              <span className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5">
                <User className="w-4 h-4 text-indigo-700 shrink-0" />
                <span>{getOperatorDisplayName(userSection, lang)}</span>
              </span>
            )}

            {/* Active Section Selector (when not locked by admin assignment) */}
            {role === "operator" && !isSectionLocked && (
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <label
                  htmlFor="active-operator"
                  className="text-xs font-medium text-slate-600 whitespace-nowrap"
                >
                  {t.operatorLabel}:
                </label>
                <select
                  id="active-operator"
                  value={userSection}
                  onChange={(e) => void handleChangeSection(e.target.value)}
                  className="flex-1 sm:flex-none min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:border-indigo-600"
                >
                  {OPERATORS.map((op) => (
                    <option key={op.value} value={op.value}>
                      {lang === "te" ? op.te : op.en}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Signed-in identifier */}
            <div className="text-xs text-slate-500 flex items-center gap-2">
              <span>{t.signedInAs}</span>
              <span className="font-mono tabular-nums font-medium text-slate-800">
                {user.phoneNumber || user.email}
              </span>
              {isSupervisorAccess && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-indigo-700">
                    {t.supervisorBadge}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
            <button
              type="button"
              onClick={() => setAssistantOpen(true)}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
            >
              <Bot className="w-4 h-4 shrink-0" />
              <span>{t.assistantOpenBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleSeedDemo()}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>{t.resetDemo}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>{t.signOutBtn}</span>
            </button>
          </div>
        </section>

        {/* Separated Reports, Files, MBs, EOAT/Agreements & Letters/CLs/ELs Workspace Switcher */}
        <section
          id="workspace-tabs"
          aria-label="Work Categories Switcher"
          className="print:hidden"
        >
          <div
            role="tablist"
            className="flex flex-wrap gap-1.5 p-1.5 bg-slate-200/75 rounded-2xl w-fit max-w-full"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "report"}
              onClick={() => setActiveTab("report")}
              className={`min-h-[44px] px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                activeTab === "report"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span>{t.tabReports}</span>
              <span className="font-mono tabular-nums text-xs text-slate-500">
                ({reportCount})
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "file"}
              onClick={() => setActiveTab("file")}
              className={`min-h-[44px] px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                activeTab === "file"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <FolderOpen className="w-4 h-4 shrink-0" />
              <span>{t.tabFiles}</span>
              <span className="font-mono tabular-nums text-xs text-slate-500">
                ({fileCount})
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "mb"}
              onClick={() => setActiveTab("mb")}
              className={`min-h-[44px] px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                activeTab === "mb"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>{t.tabMbs}</span>
              <span className="font-mono tabular-nums text-xs text-slate-500">
                ({mbCount})
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "eoat"}
              onClick={() => setActiveTab("eoat")}
              className={`min-h-[44px] px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                activeTab === "eoat"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <CalendarClock className="w-4 h-4 shrink-0" />
              <span>{t.tabEoat}</span>
              <span className="font-mono tabular-nums text-xs text-slate-500">
                ({eoatCount})
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "letter"}
              onClick={() => setActiveTab("letter")}
              className={`min-h-[44px] px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                activeTab === "letter"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Mail className="w-4 h-4 shrink-0" />
              <span>{t.tabLetters}</span>
              <span className="font-mono tabular-nums text-xs text-slate-500">
                ({letterCount})
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "estimate"}
              onClick={() => setActiveTab("estimate")}
              className={`min-h-[44px] px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                activeTab === "estimate"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Calculator className="w-4 h-4 shrink-0" />
              <span>{t.tabEstimates}</span>
              <span className="font-mono tabular-nums text-xs text-slate-500">
                ({estimateCount})
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "nomination"}
              onClick={() => setActiveTab("nomination")}
              className={`min-h-[44px] px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                activeTab === "nomination"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <ClipboardCheck className="w-4 h-4 shrink-0" />
              <span>{t.tabNominations}</span>
              <span className="font-mono tabular-nums text-xs text-slate-500">
                ({nominationCount})
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "tender"}
              onClick={() => setActiveTab("tender")}
              className={`min-h-[44px] px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                activeTab === "tender"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Megaphone className="w-4 h-4 shrink-0" />
              <span>{t.tabTenders}</span>
              <span className="font-mono tabular-nums text-xs text-slate-500">
                ({tenderCount})
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "court"}
              onClick={() => setActiveTab("court")}
              className={`min-h-[44px] px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                activeTab === "court"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Scale className="w-4 h-4 shrink-0" />
              <span>{t.tabCourt}</span>
              <span className="font-mono tabular-nums text-xs text-slate-500">
                ({courtCount})
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "rti"}
              onClick={() => setActiveTab("rti")}
              className={`min-h-[44px] px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                activeTab === "rti"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <FileSearch className="w-4 h-4 shrink-0" />
              <span>{t.tabRti}</span>
              <span className="font-mono tabular-nums text-xs text-slate-500">
                ({rtiCount})
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "grievance"}
              onClick={() => setActiveTab("grievance")}
              className={`min-h-[44px] px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                activeTab === "grievance"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <MessageSquareWarning className="w-4 h-4 shrink-0" />
              <span>{t.tabGrievance}</span>
              <span className="font-mono tabular-nums text-xs text-slate-500">
                ({grievanceCount})
              </span>
            </button>
          </div>
        </section>

        {/* 4-Column KPI Strip */}
        <section
          id="overview"
          className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 print:hidden"
        >
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">{t.statTotal[activeTab]}</span>
              <ClipboardList className="w-4 h-4 shrink-0" />
            </div>
            <p className="text-2xl sm:text-3xl font-bold text-slate-900 mt-2 tabular-nums font-mono">
              {stats.total}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between text-amber-700">
              <span className="text-xs font-medium">{t.statPending}</span>
              <Clock className="w-4 h-4 shrink-0" />
            </div>
            <p className="text-2xl sm:text-3xl font-bold text-amber-700 mt-2 tabular-nums font-mono">
              {stats.pending}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between text-blue-700">
              <span className="text-xs font-medium">{t.statInProgress}</span>
              <Wrench className="w-4 h-4 shrink-0" />
            </div>
            <p className="text-2xl sm:text-3xl font-bold text-blue-700 mt-2 tabular-nums font-mono">
              {stats.inProgress}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between text-emerald-700">
              <span className="text-xs font-medium">{t.statCompleted}</span>
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            </div>
            <p className="text-2xl sm:text-3xl font-bold text-emerald-700 mt-2 tabular-nums font-mono">
              {stats.completed}
            </p>
          </div>
        </section>

        {/* Main Workspace Split Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start print:block">
          <div
            className={`space-y-6 print:hidden ${
              role === "operator" ? "lg:col-span-5" : "lg:col-span-4"
            }`}
          >
            {role === "operator" && (
              <ReportForm
                lang={lang}
                t={t}
                entryType={activeTab}
                onSubmitReport={(data) => void handleAddReport(data)}
              />
            )}

            <DailySummaryPanel
              lang={lang}
              t={t}
              entryType={activeTab}
              reports={reports}
            />

            <AutomatedXlsPanel
              lang={lang}
              t={t}
              userId={user.uid}
              userSection={userSection}
              role={role}
              reports={roleReports}
              onNotify={showToast}
            />

            {isAdmin && (
              <SectionAccessPanel
                lang={lang}
                t={t}
                records={accessRecords}
                onAssignAccess={handleAssignAccess}
                onRevokeAccess={handleRevokeAccess}
              />
            )}
          </div>

          <div
            className={`${role === "operator" ? "lg:col-span-7" : "lg:col-span-8"} print:w-full`}
          >
            <ReportList
              lang={lang}
              t={t}
              entryType={activeTab}
              role={role}
              operatorName={userSection}
              currentUserId={user.uid}
              isSupervisorAccess={isSupervisorAccess}
              reports={activeItems}
              onUpdateStatus={(id, status) => void handleUpdateStatus(id, status)}
              onUpdateDates={(id, dates) => void handleUpdateDates(id, dates)}
              onDeleteReport={(id, itemType) =>
                void handleDeleteReport(id, itemType)
              }
            />
          </div>
        </div>
      </main>

      <AiAssistantPanel
        open={assistantOpen}
        onClose={() => setAssistantOpen(false)}
        lang={lang}
        t={t}
        activeTab={activeTab}
        userSection={userSection}
        role={role}
        reports={roleReports}
        countsByType={countsByType}
      />

      {/* Subtle Toast Confirmation */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-lg whitespace-nowrap print:hidden"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
