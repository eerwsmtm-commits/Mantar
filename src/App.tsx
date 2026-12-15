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
  Eye,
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
  Upload,
  User,
  Wrench,
  X,
} from "lucide-react";
import { AiAssistantPanel } from "./components/AiAssistantPanel";
import { AuthGate } from "./components/AuthGate";
import { AutomatedXlsPanel } from "./components/AutomatedXlsPanel";
import { DailySummaryPanel } from "./components/DailySummaryPanel";
import { LayerwiseExplorer } from "./components/LayerwiseExplorer";
import { LivePresentationModal } from "./components/LivePresentationModal";
import { OfficerPreviewBar } from "./components/OfficerPreviewBar";
import { ReportForm } from "./components/ReportForm";
import { ReportList } from "./components/ReportList";
import { SectionAccessPanel } from "./components/SectionAccessPanel";
import {
  WorkAssignmentImportModal,
  type AssignedWorkDraft,
} from "./components/WorkAssignmentImportModal";
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
  setGoogleAccessToken,
} from "./firebase";
import { OPERATORS, TRANSLATIONS, getOperatorDisplayName } from "./i18n";
import {
  getAllowedSectionsForLogin,
  isSectionWithinScope,
  isSupervisorEligibleSection,
  resolveSelectedLayerSections,
} from "./utils/sectionScope";
import type {
  AiFinalReportDeck,
  EntryType,
  FieldReport,
  Language,
  LinkedGoogleSheetInfo,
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

function isValidE164Phone(phone: string | null | undefined): phone is string {
  return typeof phone === "string" && /^\+[0-9]{7,15}$/.test(phone.trim());
}

function isValidGmailAddress(email: string | null | undefined): email is string {
  return (
    typeof email === "string" &&
    email.trim().length <= 254 &&
    /^[a-z0-9._%+\-]+@gmail\.com$/.test(email.trim().toLowerCase())
  );
}

export default function App() {
  const [lang, setLang] = useState<Language>("te");
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [selectedLoginSection, setSelectedLoginSection] = useState<string>("");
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
  const [previewOfficer, setPreviewOfficer] = useState<{
    section: string;
    isSupervisor: boolean;
    gmailAddress: string | null;
  } | null>(null);
  const [layerPath, setLayerPath] = useState<string[]>([]);
  const [layerLeafSection, setLayerLeafSection] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [liveDeckState, setLiveDeckState] = useState<{
    open: boolean;
    deck: AiFinalReportDeck | null;
    onLinked?: (info: LinkedGoogleSheetInfo) => void;
  }>({ open: false, deck: null });
  const [linkedGoogleSheet, setLinkedGoogleSheet] =
    useState<LinkedGoogleSheetInfo | null>(null);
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

  useEffect(() => {
    if (!previewOfficer || assistantOpen || assignModalOpen || liveDeckState.open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPreviewOfficer(null);
        setRole(isSupervisorAccess ? "supervisor" : "operator");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewOfficer, assistantOpen, assignModalOpen, liveDeckState.open, isSupervisorAccess]);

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
        setPreviewOfficer(null);
        setRole("operator");
        setAuthReady(true);
        return;
      }

      try {
        const normalizedPhone = isValidE164Phone(firebaseUser.phoneNumber)
          ? firebaseUser.phoneNumber.trim()
          : null;
        const rawEmail = firebaseUser.email?.trim().toLowerCase() ?? "";
        const normalizedGmail =
          firebaseUser.emailVerified === true && isValidGmailAddress(rawEmail)
            ? rawEmail
            : null;

        if (!normalizedPhone && !normalizedGmail) {
          const identifier =
            firebaseUser.email || firebaseUser.phoneNumber || firebaseUser.uid;
          setGoogleAccessToken(null);
          setUser(null);
          setIsAdmin(false);
          setIsSupervisorAccess(false);
          setIsSectionLocked(false);
          setReports([]);
          setAccessRecords([]);
          setRole("operator");
          setAuthNotice(
            TRANSLATIONS[langRef.current].authGmailOnlyError(identifier)
          );
          await signOut(auth);
          return;
        }

        const isBootstrappedAdmin = normalizedGmail === "eerwsmtm@gmail.com";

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

        const candidateAccessIds = [normalizedPhone, normalizedGmail].filter(
          (v): v is string => Boolean(v)
        );

        for (const accessLookupId of candidateAccessIds) {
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
              break;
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
            normalizedPhone || normalizedGmail || firebaseUser.uid;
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

        const chosenLoginSection = selectedLoginSectionRef.current;
        if (
          chosenLoginSection &&
          assignedSection &&
          chosenLoginSection !== assignedSection
        ) {
          const identifier =
            normalizedPhone || normalizedGmail || firebaseUser.uid;
          const curLang = langRef.current;
          const curT = TRANSLATIONS[curLang];
          setGoogleAccessToken(null);
          setUser(null);
          setIsAdmin(false);
          setIsSupervisorAccess(false);
          setIsSectionLocked(false);
          setReports([]);
          setAccessRecords([]);
          setRole("operator");
          setAuthNotice(
            curT.authSectionMismatch(
              identifier,
              getOperatorDisplayName(chosenLoginSection, curLang),
              getOperatorDisplayName(assignedSection, curLang)
            )
          );
          await signOut(auth);
          return;
        }

        setAuthNotice(null);
        const userDocRef = doc(db, "users", firebaseUser.uid);
        let resolvedSection = assignedSection || chosenLoginSection || "EE";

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
          if (normalizedPhone) {
            privatePayload.phoneNumber = normalizedPhone;
          }
          if (normalizedGmail) {
            privatePayload.email = normalizedGmail;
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

        const supervisorFlag =
          adminFlag ||
          (officerSupervisor && isSupervisorEligibleSection(resolvedSection));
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

  const firestoreAllowedSections = useMemo(
    () =>
      getAllowedSectionsForLogin({
        isAdmin,
        isSupervisorAccess,
        userSection,
      }),
    [isAdmin, isSupervisorAccess, userSection]
  );

  const activePreview = isAdmin ? previewOfficer : null;
  const effectiveIsAdmin = activePreview ? false : isAdmin;
  const effectiveIsSupervisorAccess = activePreview
    ? activePreview.isSupervisor
    : isSupervisorAccess;
  const effectiveUserSection = activePreview
    ? activePreview.section
    : userSection;
  const effectiveRole: UserRole = effectiveIsSupervisorAccess ? role : "operator";
  const effectiveAllowedSections = useMemo(
    () =>
      getAllowedSectionsForLogin({
        isAdmin: effectiveIsAdmin,
        isSupervisorAccess: effectiveIsSupervisorAccess,
        userSection: effectiveUserSection,
      }),
    [effectiveIsAdmin, effectiveIsSupervisorAccess, effectiveUserSection]
  );

  useEffect(() => {
    setLayerPath([]);
    setLayerLeafSection(null);
  }, [
    user?.uid,
    effectiveRole,
    effectiveUserSection,
    activePreview?.section,
    activePreview?.isSupervisor,
  ]);

  // Live Firestore Reports & Files Sync (Auth-gated & strictly scoped to concerned section(s))
  useEffect(() => {
    if (!authReady || !user) return;

    const reportsRef = collection(db, "reports");
    const mapSnapshotDocs = (
      docs: Array<{ id: string; data: () => unknown }>
    ): FieldReport[] =>
      docs.map((d) => {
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

    if (
      firestoreAllowedSections !== null &&
      firestoreAllowedSections.length === 0
    ) {
      setReports([]);
      return;
    }

    const scopedQuery =
      firestoreAllowedSections === null
        ? query(reportsRef, limit(250))
        : firestoreAllowedSections.length === 1
          ? query(
              reportsRef,
              where("section", "==", firestoreAllowedSections[0]),
              limit(250)
            )
          : query(
              reportsRef,
              where("section", "in", firestoreAllowedSections),
              limit(250)
            );

    const unsubscribe = onSnapshot(
      scopedQuery,
      (snapshot) => {
        const loaded = mapSnapshotDocs(snapshot.docs);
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
  }, [authReady, user, firestoreAllowedSections]);

  // Live Section Access Records (Admin only)
  useEffect(() => {
    if (!authReady || !user || !isAdmin) return;

    const accessQuery = query(collection(db, "section_access"), limit(200));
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

  const baseRoleReports = useMemo(() => {
    if (effectiveRole === "operator") {
      return reports.filter((r) => r.operator === effectiveUserSection);
    }
    if (effectiveAllowedSections !== null) {
      return reports.filter((r) =>
        effectiveAllowedSections.includes(r.operator)
      );
    }
    return reports;
  }, [reports, effectiveRole, effectiveUserSection, effectiveAllowedSections]);

  const canExploreLayers =
    effectiveRole === "supervisor" &&
    (effectiveAllowedSections === null || effectiveAllowedSections.length > 1);

  const activeLayerSections = useMemo(() => {
    if (!canExploreLayers) return null;
    return resolveSelectedLayerSections(
      effectiveAllowedSections,
      layerPath,
      layerLeafSection
    );
  }, [canExploreLayers, effectiveAllowedSections, layerPath, layerLeafSection]);

  const roleReports = useMemo(() => {
    if (!activeLayerSections) return baseRoleReports;
    const layerSet = new Set(activeLayerSections);
    return baseRoleReports.filter((r) => layerSet.has(r.operator));
  }, [baseRoleReports, activeLayerSections]);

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
    if (!user || isSectionLocked || activePreview) return;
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
    section?: string;
    location: string;
    workType: WorkType;
    details: string;
    workRecordedDate: string;
    workCheckMeasuredDate: string;
    qaQcDate: string;
  }) => {
    if (!user) return;
    if (activePreview) {
      showToast(t.previewReadOnlyToast);
      return;
    }
    const newRef = doc(collection(db, "reports"));
    const department = data.location.trim().slice(0, 120);
    const details = data.details.trim().slice(0, 1000);
    const fileNumber =
      data.entryType === "report" ? "" : data.fileNumber.trim().slice(0, 60);
    if (!department || !details) return;

    const assignedSection =
      isSupervisorAccess &&
      data.section &&
      OPERATORS.some((o) => o.value === data.section) &&
      isSectionWithinScope(data.section, firestoreAllowedSections)
        ? data.section
        : userSection;

    try {
      await setDoc(newRef, {
        ownerId: user.uid,
        entryType: data.entryType,
        fileNumber,
        section: assignedSection,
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

  const handleAssignReportSection = async (
    reportId: string,
    nextSection: string
  ) => {
    if (!user || !isSupervisorAccess) return;
    if (activePreview) {
      showToast(t.previewReadOnlyToast);
      return;
    }
    if (!OPERATORS.some((o) => o.value === nextSection)) return;
    if (!isSectionWithinScope(nextSection, firestoreAllowedSections)) return;
    try {
      await updateDoc(doc(db, "reports", reportId), {
        section: nextSection,
        updatedAt: serverTimestamp(),
      });
      showToast(t.toastSectionAssigned);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reports/${reportId}`);
    }
  };

  const handleUpdateStatus = async (reportId: string, nextStatus: ReportStatus) => {
    if (!user) return;
    if (activePreview) {
      showToast(t.previewReadOnlyToast);
      return;
    }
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
    if (activePreview) {
      showToast(t.previewReadOnlyToast);
      return;
    }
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
    if (activePreview) {
      showToast(t.previewReadOnlyToast);
      return;
    }
    try {
      await deleteDoc(doc(db, "reports", reportId));
      showToast(t.toastDeletedOne[itemType]);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `reports/${reportId}`);
    }
  };

  const handleSeedDemo = async () => {
    if (!user) return;
    if (activePreview) {
      showToast(t.previewReadOnlyToast);
      return;
    }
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

  const handleAssignWorksBatch = async (items: AssignedWorkDraft[]) => {
    if (!user || !isSupervisorAccess || items.length === 0) return;
    if (activePreview) {
      showToast(t.previewReadOnlyToast);
      return;
    }
    const dateKey = getLocalDateKey();
    const CHUNK_SIZE = 400;

    try {
      for (let i = 0; i < items.length; i += CHUNK_SIZE) {
        const chunk = items.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);
        for (const item of chunk) {
          const department = item.department.trim().slice(0, 120);
          const details = item.details.trim().slice(0, 1000);
          if (!department || !details) continue;
          const targetSection =
            OPERATORS.some((o) => o.value === item.section) &&
            isSectionWithinScope(item.section, firestoreAllowedSections)
              ? item.section
              : userSection;
          const ref = doc(collection(db, "reports"));
          batch.set(ref, {
            ownerId: user.uid,
            entryType: item.entryType,
            fileNumber: item.fileNumber.trim().slice(0, 60),
            section: targetSection,
            department,
            workType: item.workType,
            details,
            status: "pending",
            dateKey,
            workRecordedDate: "",
            workCheckMeasuredDate: "",
            qaQcDate: "",
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
      showToast(t.toastWorksAssigned(items.length));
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
    const targets: Array<{ accessId: string; kind: "phone" | "email" }> = [];
    if (payload.phoneNumber) {
      targets.push({ accessId: payload.phoneNumber, kind: "phone" });
    }
    if (payload.email) {
      targets.push({ accessId: payload.email.trim().toLowerCase(), kind: "email" });
    }
    if (targets.length === 0) return;

    for (const target of targets) {
      const accessRef = doc(db, "section_access", target.accessId);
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
          if (target.kind === "phone") {
            baseDoc.phoneNumber = target.accessId;
          } else {
            baseDoc.email = target.accessId;
          }
          await setDoc(accessRef, baseDoc);
        }
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.WRITE,
          `section_access/${target.accessId}`
        );
      }
    }
    showToast(t.toastAccessSaved);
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

  const handleOpenPreview = () => {
    if (!isAdmin) return;
    const firstGmailRecord = accessRecords.find((rec) =>
      Boolean(rec.email || rec.id.includes("@"))
    );
    if (firstGmailRecord) {
      const eligibleSup =
        firstGmailRecord.isSupervisor &&
        isSupervisorEligibleSection(firstGmailRecord.section);
      setPreviewOfficer({
        section: firstGmailRecord.section,
        isSupervisor: eligibleSup,
        gmailAddress: firstGmailRecord.email || firstGmailRecord.id,
      });
      setRole(eligibleSup ? "supervisor" : "operator");
      return;
    }
    setPreviewOfficer({
      section: "DEE Machilipatnam",
      isSupervisor: true,
      gmailAddress: null,
    });
    setRole("supervisor");
  };

  const handlePreviewFromRecord = (rec: SectionAccessRecord) => {
    if (!isAdmin) return;
    const gmail = rec.email || (rec.id.includes("@") ? rec.id : null);
    const eligibleSup =
      rec.isSupervisor && isSupervisorEligibleSection(rec.section);
    setPreviewOfficer({
      section: rec.section,
      isSupervisor: eligibleSup,
      gmailAddress: gmail,
    });
    setRole(eligibleSup ? "supervisor" : "operator");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleExitPreview = () => {
    setPreviewOfficer(null);
    setRole(isSupervisorAccess ? "supervisor" : "operator");
  };

  const handleSignOut = async () => {
    setPreviewOfficer(null);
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
      <header className="sticky top-0 z-30 min-h-14 py-1.5 bg-white/95 backdrop-blur-md border-b border-slate-200 print:hidden">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
          <a
            href="#overview"
            className="flex flex-col justify-center min-w-0"
          >
            <span className="text-xs sm:text-sm font-bold tracking-tight text-indigo-900 leading-tight truncate">
              {t.deptBanner}
            </span>
            <span className="text-sm sm:text-base font-bold tracking-tight text-slate-900 leading-tight truncate">
              {t.brandTitle}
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
        {activePreview && (
          <OfficerPreviewBar
            lang={lang}
            t={t}
            section={activePreview.section}
            isSupervisor={activePreview.isSupervisor}
            gmailAddress={activePreview.gmailAddress}
            accessRecords={accessRecords}
            allowedSections={effectiveAllowedSections}
            visibleReportCount={baseRoleReports.length}
            onChangeTarget={(nextSection, nextSupervisor, nextGmail) => {
              const allowedSup =
                nextSupervisor && isSupervisorEligibleSection(nextSection);
              setPreviewOfficer({
                section: nextSection,
                isSupervisor: allowedSup,
                gmailAddress: nextGmail,
              });
              setRole(allowedSup ? "supervisor" : "operator");
            }}
            onExit={handleExitPreview}
          />
        )}

        {/* Workspace Role, Section & Auth Toolbar */}
        <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 print:hidden">
          <div className="flex flex-wrap items-center gap-3">
            {effectiveIsSupervisorAccess ? (
              <div
                role="group"
                aria-label="Role Switcher"
                className="inline-grid grid-cols-2 gap-1 p-1 bg-white border border-slate-200 rounded-xl w-full sm:w-auto"
              >
                <button
                  type="button"
                  onClick={() => setRole("operator")}
                  className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${
                    effectiveRole === "operator"
                      ? "bg-sky-700 text-white shadow-xs"
                      : "text-slate-700 hover:bg-sky-50 hover:text-sky-900"
                  }`}
                >
                  <User className="w-4 h-4 shrink-0" />
                  <span>{t.roleOperator}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setRole("supervisor")}
                  className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                    effectiveRole === "supervisor"
                      ? "bg-indigo-700 text-white shadow-xs"
                      : "text-slate-700 hover:bg-indigo-50 hover:text-indigo-900"
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>{t.roleSupervisor}</span>
                </button>
              </div>
            ) : (
              <span className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5">
                <User className="w-4 h-4 text-indigo-700 shrink-0" />
                <span>{getOperatorDisplayName(effectiveUserSection, lang)}</span>
              </span>
            )}

            {/* Active Section Selector (when not locked by admin assignment) */}
            {effectiveRole === "operator" && !isSectionLocked && !activePreview && (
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
            <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
              <span>{t.signedInAs}</span>
              <span className="font-mono tabular-nums font-medium text-slate-800">
                {activePreview
                  ? activePreview.gmailAddress ||
                    getOperatorDisplayName(effectiveUserSection, lang)
                  : user.phoneNumber || user.email}
              </span>
              {effectiveIsSupervisorAccess && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-indigo-700">
                    {getOperatorDisplayName(effectiveUserSection, lang)} · {t.supervisorBadge}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
            {isAdmin && !activePreview && (
              <button
                type="button"
                onClick={handleOpenPreview}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-xs font-semibold text-indigo-900 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              >
                <Eye className="w-4 h-4 shrink-0" />
                <span>{t.previewOfficerBtn}</span>
              </button>
            )}

            {activePreview && (
              <button
                type="button"
                onClick={handleExitPreview}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600"
              >
                <X className="w-4 h-4 shrink-0" />
                <span>{t.previewExitBtn}</span>
              </button>
            )}

            {effectiveIsAdmin && (
              <button
                type="button"
                onClick={() => {
                  const panel = document.getElementById("section-access");
                  panel?.scrollIntoView({ behavior: "smooth", block: "start" });
                  const phoneInput = document.getElementById("access-phone");
                  if (phoneInput instanceof HTMLInputElement) {
                    phoneInput.focus({ preventScroll: true });
                  }
                }}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{t.accessToolbarBtn}</span>
              </button>
            )}

            {effectiveIsSupervisorAccess && (
              <button
                type="button"
                onClick={() => setAssignModalOpen(true)}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                <Upload className="w-4 h-4 shrink-0" />
                <span>{t.assignToolbarBtn}</span>
              </button>
            )}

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

        {canExploreLayers && (
          <LayerwiseExplorer
            lang={lang}
            t={t}
            allowedSections={effectiveAllowedSections}
            reports={baseRoleReports}
            selectedNodePath={layerPath}
            selectedSection={layerLeafSection}
            onChangeLayer={(nextPath, nextLeaf) => {
              setLayerPath(nextPath);
              setLayerLeafSection(nextLeaf);
            }}
            canPreviewOfficer={isAdmin && !activePreview}
            accessRecords={accessRecords}
            onPreviewSection={(sec, gmail, sup) => {
              if (!isAdmin) return;
              const allowedSup = sup && isSupervisorEligibleSection(sec);
              setPreviewOfficer({
                section: sec,
                isSupervisor: allowedSup,
                gmailAddress: gmail,
              });
              setRole(allowedSup ? "supervisor" : "operator");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        )}

        {/* Separated Reports, Files, MBs, EOAT/Agreements & Letters/CLs/ELs Workspace Switcher */}
        <section
          id="workspace-tabs"
          aria-label="Work Categories Switcher"
          className="print:hidden"
        >
          <div
            role="tablist"
            className="flex flex-wrap gap-2 p-2 bg-white border border-slate-200 rounded-2xl w-full"
          >
            {(
              [
                {
                  type: "report" as EntryType,
                  label: t.tabReports,
                  count: reportCount,
                  Icon: FileText,
                  activeClass:
                    "bg-indigo-700 text-white border-indigo-700 shadow-sm",
                  inactiveClass:
                    "bg-indigo-50/85 text-indigo-950 border-indigo-200 hover:bg-indigo-100",
                  iconInactiveClass: "text-indigo-700",
                  ringClass: "focus-visible:ring-indigo-600",
                },
                {
                  type: "file" as EntryType,
                  label: t.tabFiles,
                  count: fileCount,
                  Icon: FolderOpen,
                  activeClass:
                    "bg-blue-700 text-white border-blue-700 shadow-sm",
                  inactiveClass:
                    "bg-blue-50/85 text-blue-950 border-blue-200 hover:bg-blue-100",
                  iconInactiveClass: "text-blue-700",
                  ringClass: "focus-visible:ring-blue-600",
                },
                {
                  type: "mb" as EntryType,
                  label: t.tabMbs,
                  count: mbCount,
                  Icon: BookOpen,
                  activeClass:
                    "bg-emerald-700 text-white border-emerald-700 shadow-sm",
                  inactiveClass:
                    "bg-emerald-50/85 text-emerald-950 border-emerald-200 hover:bg-emerald-100",
                  iconInactiveClass: "text-emerald-700",
                  ringClass: "focus-visible:ring-emerald-600",
                },
                {
                  type: "eoat" as EntryType,
                  label: t.tabEoat,
                  count: eoatCount,
                  Icon: CalendarClock,
                  activeClass:
                    "bg-amber-700 text-white border-amber-700 shadow-sm",
                  inactiveClass:
                    "bg-amber-50/85 text-amber-950 border-amber-200 hover:bg-amber-100",
                  iconInactiveClass: "text-amber-700",
                  ringClass: "focus-visible:ring-amber-600",
                },
                {
                  type: "letter" as EntryType,
                  label: t.tabLetters,
                  count: letterCount,
                  Icon: Mail,
                  activeClass:
                    "bg-violet-700 text-white border-violet-700 shadow-sm",
                  inactiveClass:
                    "bg-violet-50/85 text-violet-950 border-violet-200 hover:bg-violet-100",
                  iconInactiveClass: "text-violet-700",
                  ringClass: "focus-visible:ring-violet-600",
                },
                {
                  type: "estimate" as EntryType,
                  label: t.tabEstimates,
                  count: estimateCount,
                  Icon: Calculator,
                  activeClass:
                    "bg-teal-700 text-white border-teal-700 shadow-sm",
                  inactiveClass:
                    "bg-teal-50/85 text-teal-950 border-teal-200 hover:bg-teal-100",
                  iconInactiveClass: "text-teal-700",
                  ringClass: "focus-visible:ring-teal-600",
                },
                {
                  type: "nomination" as EntryType,
                  label: t.tabNominations,
                  count: nominationCount,
                  Icon: ClipboardCheck,
                  activeClass:
                    "bg-cyan-700 text-white border-cyan-700 shadow-sm",
                  inactiveClass:
                    "bg-cyan-50/85 text-cyan-950 border-cyan-200 hover:bg-cyan-100",
                  iconInactiveClass: "text-cyan-700",
                  ringClass: "focus-visible:ring-cyan-600",
                },
                {
                  type: "tender" as EntryType,
                  label: t.tabTenders,
                  count: tenderCount,
                  Icon: Megaphone,
                  activeClass:
                    "bg-orange-700 text-white border-orange-700 shadow-sm",
                  inactiveClass:
                    "bg-orange-50/85 text-orange-950 border-orange-200 hover:bg-orange-100",
                  iconInactiveClass: "text-orange-700",
                  ringClass: "focus-visible:ring-orange-600",
                },
                {
                  type: "court" as EntryType,
                  label: t.tabCourt,
                  count: courtCount,
                  Icon: Scale,
                  activeClass:
                    "bg-rose-700 text-white border-rose-700 shadow-sm",
                  inactiveClass:
                    "bg-rose-50/85 text-rose-950 border-rose-200 hover:bg-rose-100",
                  iconInactiveClass: "text-rose-700",
                  ringClass: "focus-visible:ring-rose-600",
                },
                {
                  type: "rti" as EntryType,
                  label: t.tabRti,
                  count: rtiCount,
                  Icon: FileSearch,
                  activeClass:
                    "bg-purple-700 text-white border-purple-700 shadow-sm",
                  inactiveClass:
                    "bg-purple-50/85 text-purple-950 border-purple-200 hover:bg-purple-100",
                  iconInactiveClass: "text-purple-700",
                  ringClass: "focus-visible:ring-purple-600",
                },
                {
                  type: "grievance" as EntryType,
                  label: t.tabGrievance,
                  count: grievanceCount,
                  Icon: MessageSquareWarning,
                  activeClass:
                    "bg-red-700 text-white border-red-700 shadow-sm",
                  inactiveClass:
                    "bg-red-50/85 text-red-950 border-red-200 hover:bg-red-100",
                  iconInactiveClass: "text-red-700",
                  ringClass: "focus-visible:ring-red-600",
                },
              ] as const
            ).map(
              ({
                type,
                label,
                count,
                Icon,
                activeClass,
                inactiveClass,
                iconInactiveClass,
                ringClass,
              }) => {
                const isSelected = activeTab === type;
                return (
                  <button
                    key={type}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveTab(type)}
                    className={`min-h-[44px] px-3 sm:px-4 py-2 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 ${ringClass} ${
                      isSelected ? activeClass : inactiveClass
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isSelected ? "text-white" : iconInactiveClass
                      }`}
                    />
                    <span>{label}</span>
                    <span
                      className={`font-mono tabular-nums text-xs ${
                        isSelected ? "text-white/90" : "text-slate-600"
                      }`}
                    >
                      ({count})
                    </span>
                  </button>
                );
              }
            )}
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
              effectiveRole === "operator" || effectiveIsSupervisorAccess
                ? "lg:col-span-5"
                : "lg:col-span-4"
            }`}
          >
            {effectiveIsAdmin && (
              <SectionAccessPanel
                lang={lang}
                t={t}
                records={accessRecords}
                onAssignAccess={handleAssignAccess}
                onRevokeAccess={handleRevokeAccess}
                onPreviewRecord={handlePreviewFromRecord}
              />
            )}

            {(effectiveRole === "operator" || effectiveIsSupervisorAccess) && (
              <ReportForm
                lang={lang}
                t={t}
                entryType={activeTab}
                isSupervisorAccess={effectiveIsSupervisorAccess}
                defaultSection={
                  layerLeafSection ||
                  (activeLayerSections && activeLayerSections.length === 1
                    ? activeLayerSections[0]
                    : effectiveUserSection)
                }
                availableSections={effectiveAllowedSections}
                onSubmitReport={(data) => void handleAddReport(data)}
              />
            )}

            <DailySummaryPanel
              lang={lang}
              t={t}
              entryType={activeTab}
              reports={roleReports}
            />

            <AutomatedXlsPanel
              lang={lang}
              t={t}
              userId={user.uid}
              userSection={effectiveUserSection}
              role={effectiveRole}
              reports={roleReports}
              onNotify={showToast}
              onOpenLivePresentation={(deck) =>
                setLiveDeckState({ open: true, deck })
              }
              linkedGoogleSheet={linkedGoogleSheet}
              onLinkedSheetCreated={(info) => setLinkedGoogleSheet(info)}
            />
          </div>

          <div
            className={`${
              effectiveRole === "operator" || effectiveIsSupervisorAccess
                ? "lg:col-span-7"
                : "lg:col-span-8"
            } print:w-full`}
          >
            <ReportList
              lang={lang}
              t={t}
              entryType={activeTab}
              role={effectiveRole}
              operatorName={effectiveUserSection}
              currentUserId={user.uid}
              isSupervisorAccess={effectiveIsSupervisorAccess}
              availableSections={effectiveAllowedSections}
              reports={activeItems}
              onUpdateStatus={(id, status) => void handleUpdateStatus(id, status)}
              onUpdateDates={(id, dates) => void handleUpdateDates(id, dates)}
              onAssignSection={
                effectiveIsSupervisorAccess &&
                (effectiveAllowedSections === null ||
                  effectiveAllowedSections.length > 1)
                  ? (id, sec) => void handleAssignReportSection(id, sec)
                  : undefined
              }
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
        userSection={effectiveUserSection}
        role={effectiveRole}
        reports={roleReports}
        countsByType={countsByType}
        onOpenLivePresentation={(deck, onLinked) =>
          setLiveDeckState({ open: true, deck, onLinked })
        }
        onLinkedSheetCreated={(info) => setLinkedGoogleSheet(info)}
        onNotify={showToast}
      />

      <LivePresentationModal
        open={liveDeckState.open}
        deck={liveDeckState.deck}
        onClose={() => setLiveDeckState({ open: false, deck: null })}
        onLinkedSheetCreated={(info) => {
          setLinkedGoogleSheet(info);
          setLiveDeckState((prev) => ({
            ...prev,
            deck: prev.deck ? { ...prev.deck, linkedGoogleSheet: info } : null,
          }));
          liveDeckState.onLinked?.(info);
        }}
        lang={lang}
        t={t}
        onNotify={showToast}
      />

      {effectiveIsSupervisorAccess && (
        <WorkAssignmentImportModal
          open={assignModalOpen}
          onClose={() => setAssignModalOpen(false)}
          lang={lang}
          t={t}
          availableSections={effectiveAllowedSections}
          defaultSection={effectiveUserSection}
          onAssignBatch={handleAssignWorksBatch}
        />
      )}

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
