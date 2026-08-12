import React, { useState, useEffect, useRef } from "react";
import { motion } from "motion/react";
import {
  Project,
  Transaction,
  CompanySettings,
  Notification,
  ExpenseBook,
  MiscExpense,
  ChatMessage,
} from "./types";
import { NAVIGATION } from "./constants";
import Dashboard from "./components/Dashboard";
import ProjectGrid from "./components/ProjectGrid";
import ProjectPayments from "./components/ProjectPayments";
import TransactionGrid from "./components/TransactionGrid";
import Analysis from "./components/Analysis";
import OtherExpenses from "./components/OtherExpenses";
import SettingsView from "./components/SettingsView";
import { setGeminiApiKey } from "./services/geminiService";
import { getCachedAccessToken, googleSignInForDrive } from "./services/googleAuth";
import { syncProjectLedgerToFolder, syncProjectExcelSheetToFolder, uploadFileToFolder, getOrCreateProjectFolder, deleteAllBinaaDriveData, getValidProjectFolderId } from "./services/googleDriveService";
import {
  validateFirestoreConnection,
  fetchAllDataFromCloud,
  saveProjectToCloud,
  deleteProjectFromCloud,
  saveTransactionToCloud,
  deleteTransactionFromCloud,
  saveCompanySettingsToCloud,
  saveNotificationToCloud,
  saveExpenseBookToCloud,
  deleteExpenseBookFromCloud,
  saveMiscExpenseToCloud,
  deleteMiscExpenseFromCloud,
  saveChatMessageToCloud,
  signInWithGoogleFirebase,
  signOutFirebase,
  purgeFirestoreCollections,
  auth
} from "./services/firebaseService";
import {
  X,
  LogOut,
  Eye,
  EyeOff,
  Bell,
  PanelLeftClose,
  PanelLeftOpen,
  Mail,
  Lock,
  Building2,
  Settings,
  Menu,
  UserCircle,
} from "lucide-react";

const MASTER_ADMIN = {
  email: "demo@ais-app.com",
  password: "Password123!",
  name: "مدير النظام",
};

const INITIAL_PROJECTS: Project[] = [
  {
    id: "1",
    name: "عباس - اشبيلية القديم",
    code: "PRJ-001",
    contractValue: 45000,
    extraWorkValue: 2500,
    client: "عباس",
    status: "active",
  },
  {
    id: "2",
    name: "اسامة - اشبيلية الجديد",
    code: "PRJ-002",
    contractValue: 62000,
    extraWorkValue: 0,
    client: "اسامة",
    status: "active",
  },
  {
    id: "3",
    name: "محمد الفردان - دمستان",
    code: "PRJ-003",
    contractValue: 38000,
    extraWorkValue: 1200,
    client: "محمد الفردان",
    status: "active",
  },
  {
    id: "4",
    name: "مهيمن - صدد",
    code: "PRJ-004",
    contractValue: 55000,
    extraWorkValue: 4500,
    client: "مهيمن",
    status: "active",
  },
  {
    id: "5",
    name: "ابتسام - المنامة",
    code: "PRJ-005",
    contractValue: 29000,
    extraWorkValue: 0,
    client: "ابتسام",
    status: "active",
  },
  {
    id: "6",
    name: "حسين عباس - مدينة حمد",
    code: "PRJ-006",
    contractValue: 41000,
    extraWorkValue: 800,
    client: "حسين عباس",
    status: "active",
  },
  {
    id: "7",
    name: "المكتب",
    code: "OFF-001",
    contractValue: 15000,
    extraWorkValue: 0,
    client: "الإدارة",
    status: "active",
  },
  {
    id: "8",
    name: "البترول",
    code: "GAS-001",
    contractValue: 20000,
    extraWorkValue: 0,
    client: "الإدارة",
    status: "active",
  },
];

const INITIAL_SETTINGS: CompanySettings = {
  companyName: "شركة البناء المتطور للمقاولات العامة",
  crNumber: "123456-78",
  vatNumber: "300010002000301",
  address: "طريق 1234، مجمع 567، المنطقة الدبلوماسية، المنامة، مملكة البحرين",
  phone: "+973 1700 0000",
  email: "info@binaa-erp-demo.com",
  bankName: "البنك العربي التجاري",
  iban: "BH00ARAB00000000000000",
  adminEmail: "demo@ais-app.com",
  adminPassword: "Password123!",
  quickEmail: "1",
  quickPassword: "1",
  geminiApiKey: "",
  googleDriveRootFolderName: "ERP Binaa - نظام بناء للمقاولات",
};

const App: React.FC = () => {
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loginError, setLoginError] = useState("");
  const [loggedInUser, setLoggedInUser] = useState<{
    name: string;
    email: string;
    picture?: string;
  } | null>(null);

  const [showGoogleMock, setShowGoogleMock] = useState(false);
  const [customGoogleEmail, setCustomGoogleEmail] = useState("");
  const [customGoogleName, setCustomGoogleName] = useState("");
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [useCustomAccount, setUseCustomAccount] = useState(false);

  const [allowedUsers, setAllowedUsers] = useState<any[]>([]);

  const [showDriveAuthPrompt, setShowDriveAuthPrompt] = useState(false);
  const [isConnectingDrivePrompt, setIsConnectingDrivePrompt] = useState(false);
  const [drivePromptError, setDrivePromptError] = useState("");

  const [activeTab, setActiveTab ] = useState("dashboard");
  const [projects, setProjects] = useState<Project[]>(INITIAL_PROJECTS);
  const projectsRef = useRef<Project[]>([]);
  useEffect(() => {
    projectsRef.current = projects;
  }, [projects]);

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const transactionsRef = useRef<Transaction[]>([]);
  useEffect(() => {
    transactionsRef.current = transactions;
  }, [transactions]);

  const driveSyncingRef = useRef<Record<string, boolean>>({});

  const autoSyncAllMissingFolders = async () => {
    try {
      const token = getCachedAccessToken();
      if (!token) return;

      const missingProjects = projectsRef.current.filter(
        (p) => !p.driveFolderId && !driveSyncingRef.current[p.id]
      );

      if (missingProjects.length === 0) return;

      for (const p of missingProjects) {
        if (!getCachedAccessToken()) {
          break;
        }
        driveSyncingRef.current[p.id] = true;
        try {
          pushNotification(
            "المزامنة السحابية الذكية",
            `جاري إنشاء مجلد تلقائي للمشروع السحابي: ${p.name}...`,
            "info"
          );

          const folderId = await getOrCreateProjectFolder(p.name);
          const folderUrl = `https://drive.google.com/drive/folders/${folderId}`;

          const projectTx = transactionsRef.current.filter((item) => item.projectId === p.id);
          const mergedTx = await syncProjectExcelSheetToFolder(folderId, p.name, projectTx);
          await syncProjectLedgerToFolder(folderId, p.name, mergedTx);

          const updatedProject = { ...p, driveFolderId: folderId, driveFolderUrl: folderUrl };
          setProjects((prev) =>
            prev.map((item) => (item.id === p.id ? updatedProject : item))
          );
          await saveProjectToCloud(updatedProject);

          pushNotification(
            "اتصال سحابي تلقائي",
            `تمت بنجاح تهيئة وربط مجلد Google Drive للمشروع: ${p.name}`,
            "success"
          );
        } catch (err: any) {
          console.error(`Failed to auto-create folder for project ${p.name}:`, err);
          if (!getCachedAccessToken()) {
            pushNotification(
              "انتهت صلاحية الجلسة",
              "انتهت صلاحية جلسة Google Drive. يرجى تسجيل الدخول مجدداً من صفحة الإعدادات لتفعيل المزامنة التلقائية.",
              "warning"
            );
            break;
          }
        } finally {
          delete driveSyncingRef.current[p.id];
        }
      }
    } catch (error) {
      console.error("autoSyncAllMissingFolders error:", error);
    }
  };

  useEffect(() => {
    const interval = setInterval(() => {
      autoSyncAllMissingFolders();
    }, 4500);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    autoSyncAllMissingFolders();
  }, [projects]);

  const activeTimersRef = useRef<Record<string, boolean>>({});
  const [expenseBooks, setExpenseBooks] = useState<ExpenseBook[]>([]);
  const [miscExpenses, setMiscExpenses] = useState<MiscExpense[]>([]);
  const [aiMessages, setAiMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'model',
      text: `أهلاً بك في **المساعد المالي الذكي لنظام بناء (Binaa ERP)**! 🚀

أنا هنا لأكون مستشارك المحاسبي والمالي المباشر، ومساعدك في الإشراف على كافة تدفقاتك المالية للمشاريع والعمليات المحاسبية.

### 🌟 مميزات وفوائد نظام بناء (Binaa ERP):
1. **التحليل المالي بالذكاء الاصطناعي**:
   - يمكنك كتابة أي قيد باللغة الطبيعية (مثل: *"دفعنا لبلدية المنامة 250 دينار رسوم رخصة بناء لفيلا سار"*) وسيقوم النظام بتصنيفها واختيار المشروع المناسب وتدوين القيد فوراً!
   - قراءة وتحليل ذكي للفواتير والمستندات الورقية المُرفقة تلقائياً واستخراج المبالغ والضرائب والتواريخ أوتوماتيكياً.
2. **المزامنة السحابية الذكية والشاملة مع Google Drive**:
   - **ربط أوتوماتيكي للعملاء**: بمجرد إدخال أي عميل أو مشروع (جديد أو قديم)، ينشئ النظام فوراً وبطريقة تلقائية مجلداً سحابياً مخصصاً له في حسابك بقوقل درايف.
   - **كشف الحساب الاوتوماتيكي اللحظي**: يتم تحديث تقرير كشف الحساب المالي للمشروع ورفعه كمستند نصي منسق لمجلد المشروع السحابي فور إضافة أي رصيد أو تعديل مالي دون الحاجة لرفرش يدوي.
   - **الأرشفة والمسح التلقائي السريع لمرفقات الفواتير (خلال ثانية واحدة!)**: عند رفع صورة إيصال أو فاتورة، يقوم النظام بنقلها فورياً إلى قوقل درايف وحذفها الآمن من النظام والذاكرة المحلية لتخفيف الأعباء والحفاظ التام على أقصى درجات الخصوصية والسرعة الفائقة.

---

### 📂 أقسام وكيفية استخدام النظام:
* **لوحة التحكم (Dashboard)**: تمنحك تحليلاً بيانياً فورياً للسيولة النقدية، والأرباح، وإحصاءات المقبوضات والمصروفات الإجمالية للشركة.
* **المشاريع (Projects)**: لإدارة عقود المشاريع، تتبع الميزانيات، وتصفح مجلدات قوقل درايف المستقلة الموائمة لكل عميل.
* **الدفعات والمستخلصات (Payments)**: لتسجيل ودراسة دفعات العملاء المرتبطة بنسب إنجاز والالتزام ببنود عقود التشييد والإنشاء.
* **القيود والمعاملات (Transactions)**: لتسجيل الفواتير، الاستيراد الذكي للفواتير عبر السحب والإفلات، وإنجاز القيود اليومية الذكية.
* **سجل المصاريف العامة (Other Expenses)**: لمتابعة رواتب الإدارة ومصاريف المكاتب والإيجارات العامة التي لا تتبع لعمل هندسي مخصص.
* **قسم الذكاء الاصطناعي (AI Analysis)**: هذه النافذة! اطرح علي أي سؤال يتعلق بحساباتك وسوف أقوم بتحليل البيانات وإفادتك بالتحليل والتقارير المالية والتدقيق فوراً.

*اضغط على أي قسم في الشريط الجانبي للبدء، أو اطرح علي أسئلتك مباشرة حول حساباتك اليوم!* 🤖`,
      timestamp: new Date()
    }
  ]);
  const [companySettings, setCompanySettings] =
    useState<CompanySettings>(INITIAL_SETTINGS);

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

  const [fsLoaded, setFsLoaded] = useState(false);
  const [serverStats, setServerStats] = useState<any>(null);

  // 1. Mount loader - Fetch from Server Storage, fall back to LocalStorage if empty or offline
  useEffect(() => {
    const initData = async () => {
      // One-time auto-purge trigger requested by the user to delete saved information except the project names
      const alreadyPurged = localStorage.getItem("binaa_db_purged_v1") === "true";
      if (!alreadyPurged) {
        // Wipe local storage keys for financial logs/assets
        localStorage.removeItem("binaa_transactions");
        localStorage.removeItem("binaa_expense_books");
        localStorage.removeItem("binaa_misc_expenses");
        localStorage.removeItem("binaa_notifications");
        localStorage.removeItem("binaa_ai_messages");
        
        localStorage.setItem("binaa_db_purged_v1", "true");
        console.log("LocalStorage cleared of transactions and historic files.");
      }

      const loadedFromCloud = false;

      let loadedFromServer = false;
      if (!loadedFromCloud) {
        try {
          const res = await fetch("/api/system/data");
          const result = await res.json();
          if (result.success && result.data) {
            const sdb = result.data;
            if (sdb.projects) setProjects(sdb.projects);
            if (sdb.transactions) {
              const cleanedTxs = sdb.transactions.filter((t: any) => t.referenceCode !== "AI-LOCAL-BACKUP" && t.supplier !== "مورد محلي احتياطي");
              setTransactions(cleanedTxs);
            }
            if (sdb.expenseBooks) setExpenseBooks(sdb.expenseBooks);
            if (sdb.miscExpenses) setMiscExpenses(sdb.miscExpenses);
            if (sdb.allowedUsers) setAllowedUsers(sdb.allowedUsers);
            if (sdb.notifications) setNotifications(sdb.notifications);
            if (sdb.aiMessages) setAiMessages(sdb.aiMessages);
            if (sdb.companySettings) {
              setCompanySettings(sdb.companySettings);
              if (sdb.companySettings.geminiApiKey) {
                setGeminiApiKey(sdb.companySettings.geminiApiKey);
              }
            }
            if (result.stats) {
              setServerStats(result.stats);
            }
            loadedFromServer = true;
            console.log("Loaded all enterprise ERP database successfully from Server SSD Storage!", result.stats);
          }
        } catch (err) {
          console.warn("Could not load from Server memory (offline/booting). Accessing local fallback...", err);
        }
      }

      // LocalStorage Fallback if server storage is fresh or server unreachable
      if (!loadedFromCloud && !loadedFromServer) {
        const savedProjects = localStorage.getItem("binaa_projects");
        const savedTransactions = localStorage.getItem("binaa_transactions");
        const savedSettings = localStorage.getItem("binaa_settings");
        const savedAllowedUsers = localStorage.getItem("binaa_allowed_users");
        const savedNotifs = localStorage.getItem("binaa_notifications");
        const savedBooks = localStorage.getItem("binaa_expense_books");
        const savedMiscEx = localStorage.getItem("binaa_misc_expenses");
        const savedAiMsgs = localStorage.getItem("binaa_ai_messages");

        if (savedProjects) setProjects(JSON.parse(savedProjects));
        if (savedTransactions) {
          const parsedTxs = JSON.parse(savedTransactions);
          const cleanedTxs = parsedTxs.filter((t: any) => t.referenceCode !== "AI-LOCAL-BACKUP" && t.supplier !== "مورد محلي احتياطي");
          setTransactions(cleanedTxs);
        }
        if (savedBooks) setExpenseBooks(JSON.parse(savedBooks));
        if (savedMiscEx) setMiscExpenses(JSON.parse(savedMiscEx));
        if (savedAiMsgs) setAiMessages(JSON.parse(savedAiMsgs));
        if (savedSettings) {
          const parsedSettings = JSON.parse(savedSettings);
          setCompanySettings(parsedSettings);
          if (parsedSettings.geminiApiKey) {
            setGeminiApiKey(parsedSettings.geminiApiKey);
          }
        }
        if (savedAllowedUsers) setAllowedUsers(JSON.parse(savedAllowedUsers));
        if (savedNotifs) setNotifications(JSON.parse(savedNotifs));
      }

      // Handle user login session recovery
      const authStatus = localStorage.getItem("binaa_auth_status");
      const savedUserData = localStorage.getItem("binaa_logged_user");
      if (authStatus === "true" && savedUserData) {
        setIsLoggedIn(true);
        setLoggedInUser(JSON.parse(savedUserData));
      }

      setFsLoaded(true);
    };

    initData();
  }, []);

  // 2. State persistence - Save to BOTH Server SSD Storage and LocalStorage
  useEffect(() => {
    if (!fsLoaded) return;

    // A. LocalStorage Mirroring for redundancy
    localStorage.setItem("binaa_projects", JSON.stringify(projects));
    localStorage.setItem("binaa_transactions", JSON.stringify(transactions));
    localStorage.setItem("binaa_settings", JSON.stringify(companySettings));
    localStorage.setItem("binaa_allowed_users", JSON.stringify(allowedUsers));
    localStorage.setItem("binaa_notifications", JSON.stringify(notifications));
    localStorage.setItem("binaa_expense_books", JSON.stringify(expenseBooks));
    localStorage.setItem("binaa_misc_expenses", JSON.stringify(miscExpenses));
    localStorage.setItem("binaa_ai_messages", JSON.stringify(aiMessages));

    if (companySettings.geminiApiKey) {
      setGeminiApiKey(companySettings.geminiApiKey);
    }

    // B. Save to the express Node server database and FireStore replication
    const saveToServerAndCloud = async () => {
      try {
        const payload = {
          projects,
          transactions,
          companySettings,
          allowedUsers,
          notifications,
          expenseBooks,
          miscExpenses,
          aiMessages
        };
        const res = await fetch("/api/system/data", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(payload)
        });
        const result = await res.json();
        if (result.success && result.stats) {
          setServerStats(result.stats);
        }
      } catch (err) {
        console.error("Autosave to Server SSD Storage failed:", err);
      }
    };

    // Use a small timeout to batch consecutive calls (debounce)
    const timeout = setTimeout(saveToServerAndCloud, 400);
    return () => clearTimeout(timeout);
  }, [
    projects,
    transactions,
    companySettings,
    allowedUsers,
    notifications,
    expenseBooks,
    miscExpenses,
    aiMessages,
    fsLoaded
  ]);

  useEffect(() => {
    if (!isLoggedIn && companySettings.googleClientId && (window as any).google) {
      try {
        (window as any).google.accounts.id.initialize({
          client_id: companySettings.googleClientId,
          callback: (response: any) => {
            const payload = JSON.parse(atob(response.credential.split('.')[1]));
            const userData = {
              name: payload.name,
              email: payload.email,
              picture: payload.picture
            };
            setIsLoggedIn(true);
            setLoggedInUser(userData);
            localStorage.setItem("binaa_auth_status", "true");
            localStorage.setItem("binaa_logged_user", JSON.stringify(userData));
            pushNotification(
              "دخول حساب جوجل",
              `تم تسجيل دخول المستخدم: ${userData.name}`,
              "success"
            );
          }
        });
        
        setTimeout(() => {
          const btnContainer = document.getElementById("google-signin-real-btn");
          if (btnContainer) {
            (window as any).google.accounts.id.renderButton(
              btnContainer,
              { theme: "outline", size: "large", width: "100%", text: "continue_with" }
            );
          }
        }, 300);
      } catch (err) {
        console.warn("Failed to initialize Google Sign In widget:", err);
      }
    }
  }, [isLoggedIn, companySettings.googleClientId]);

  const pushNotification = (
    title: string,
    message: string,
    type: "success" | "warning" | "info",
  ) => {
    const newNotif: Notification = {
      id: Math.random().toString(36).substr(2, 9),
      title,
      message,
      type,
      date: new Date(),
      isRead: false,
    };
    setNotifications((prev) => [newNotif, ...prev].slice(0, 50));
  };

  const handleConnectDriveFromPrompt = async () => {
    setIsConnectingDrivePrompt(true);
    setDrivePromptError("");
    try {
      const result = await googleSignInForDrive();
      if (result) {
        setShowDriveAuthPrompt(false);
        setActiveTab("transactions");
        pushNotification(
          "تم ربط السحابة بنجاح",
          "تم ربط حسابك في Google Drive وتفعيل صلاحية الجدول المطور.",
          "success"
        );
      } else {
        setDrivePromptError("تعذر تفعيل الاتصال مع قوقل درايف.");
      }
    } catch (err: any) {
      console.error("Connection failed from tab transition prompt:", err);
      setDrivePromptError("فشل ربط حساب قوقل درايف، يرجى تكرار المحاولة.");
    } finally {
      setIsConnectingDrivePrompt(false);
    }
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    let userData: { name: string; email: string } | null = null;

    // Check custom settings first, then default master admin
    const currentAdminEmail = companySettings.adminEmail || MASTER_ADMIN.email;
    const currentAdminPassword =
      companySettings.adminPassword || MASTER_ADMIN.password;
    
    // Quick login credentials from settings
    const qEmail = companySettings.quickEmail || "1";
    const qPassword = companySettings.quickPassword || "1";

    if (loginEmail === qEmail && loginPassword === qPassword) {
      userData = { name: "الدخول السريع", email: qEmail };
    } else if (
      loginEmail === currentAdminEmail &&
      loginPassword === currentAdminPassword
    ) {
      userData = { name: MASTER_ADMIN.name, email: currentAdminEmail };
    } else {
      const foundUser = allowedUsers.find(
        (u) => u.email === loginEmail && u.password === loginPassword,
      );
      if (foundUser)
        userData = {
          name: foundUser.name || "موظف مصرح له",
          email: foundUser.email,
        };
    }

    if (userData) {
      setIsLoggedIn(true);
      setLoggedInUser(userData);
      if (rememberMe) {
        localStorage.setItem("binaa_auth_status", "true");
        localStorage.setItem("binaa_logged_user", JSON.stringify(userData));
      }
      pushNotification(
        "دخول النظام",
        `تم تسجيل دخول المستخدم: ${userData.name}`,
        "info",
      );
      return;
    }
    setLoginError("بيانات الدخول غير صحيحة");
  };

  const handleGoogleSignInClick = async () => {
    setIsGoogleLoading(true);
    // Directly launch local Google account selector fallback since Firebase Auth is disabled
    setShowGoogleMock(true);
    setIsGoogleLoading(false);
  };

  const handleGoogleLoginMock = (name: string, email: string) => {
    setIsGoogleLoading(true);
    setTimeout(() => {
      const userData = {
        name: name || "أحمد أحمد",
        email: email || "ahmedkangooni18@gmail.com",
        picture: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name || 'أحمد أحمد')}&backgroundType=gradientLinear&fontSize=42`
      };
      setIsLoggedIn(true);
      setLoggedInUser(userData);
      localStorage.setItem("binaa_auth_status", "true");
      localStorage.setItem("binaa_logged_user", JSON.stringify(userData));
      pushNotification(
        "دخول حساب جوجل",
        `تم تسجيل دخول المستخدم عبر جوجل: ${userData.name}`,
        "success"
      );
      setIsGoogleLoading(false);
      setShowGoogleMock(false);
    }, 1200);
  };

  const handleLogout = () => {
    setIsLoggedIn(false);
    setLoggedInUser(null);
    localStorage.removeItem("binaa_auth_status");
    localStorage.removeItem("binaa_logged_user");
    signOutFirebase().catch((err) => console.warn("Failed to sign out of Firebase Auth:", err));
  };

  const addProject = async (p: Project) => {
    setProjects((prev) => [p, ...prev]);
    pushNotification("مشروع جديد", `تمت إضافة المشروع: ${p.name}`, "success");
    
    // Save to cloud immediately
    try {
      await saveProjectToCloud(p);
    } catch (e) {
      console.warn("Failed to save new project to cloud:", e);
    }

    // Try creating Google Drive folder & initial Excel immediately if logged in
    try {
      const token = getCachedAccessToken();
      if (token) {
        driveSyncingRef.current[p.id] = true;
        pushNotification(
          "المزامنة السحابية",
          `جاري إنشاء مجلد وقرص إكسل للمشروع الجديد في Google Drive...`,
          "info"
        );

        const folderId = await getOrCreateProjectFolder(p.name);
        const folderUrl = `https://drive.google.com/drive/folders/${folderId}`;

        // Create empty/initial Excel file immediately
        const mergedTx = await syncProjectExcelSheetToFolder(folderId, p.name, []);
        await syncProjectLedgerToFolder(folderId, p.name, mergedTx);

        const updatedProject = { ...p, driveFolderId: folderId, driveFolderUrl: folderUrl };
        setProjects((prev) =>
          prev.map((item) => (item.id === p.id ? updatedProject : item))
        );
        await saveProjectToCloud(updatedProject);

        pushNotification(
          "اتصال سحابي",
          `تم إنشاء مجلد وقرص إكسل بنجاح للمشروع: ${p.name}`,
          "success"
        );
      }
    } catch (driveErr) {
      console.error("Failed to auto-create Drive folder/Excel on addProject:", driveErr);
    } finally {
      delete driveSyncingRef.current[p.id];
    }
  };

  const updateProject = (updated: Project) => {
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    pushNotification(
      "تحديث مشروع",
      `تم تعديل بيانات المشروع: ${updated.name}`,
      "info",
    );
  };

  const deleteProject = (id: string) => {
    const p = projects.find((item) => item.id === id);
    setProjects((prev) => prev.filter((item) => item.id !== id));
    // Clean up orphaned transactions
    setTransactions((prev) => prev.filter((t) => t.projectId !== id));
    pushNotification(
      "حذف مشروع",
      `تم حذف المشروع: ${p?.name || id} وكافة البيانات المرتبطة به`,
      "warning",
    );
  };

  const triggerDriveAutoSync = async (t: Transaction, allTransactions: Transaction[]) => {
    try {
      const token = getCachedAccessToken();
      if (!token || !t.projectId) return;

      const project = projects.find(item => item.id === t.projectId);
      if (!project) return;

      // Validate driveFolderId and automatically heal if missing/deleted from Google Drive
      const folderId = await getValidProjectFolderId(project.name, project.driveFolderId);
      const folderUrl = `https://drive.google.com/drive/folders/${folderId}`;

      if (folderId !== project.driveFolderId) {
        setProjects((prev) =>
          prev.map((item) =>
            item.id === project.id
              ? { ...item, driveFolderId: folderId, driveFolderUrl: folderUrl }
              : item
          )
        );
        saveProjectToCloud({ ...project, driveFolderId: folderId, driveFolderUrl: folderUrl });
      }

      const projectTx = allTransactions.filter(item => item.projectId === project.id);

      // Sync Excel sheet first (which merges past and current transactions)
      const mergedTx = await syncProjectExcelSheetToFolder(folderId, project.name, projectTx);
      // Sync Ledger text report with the merged list
      await syncProjectLedgerToFolder(folderId, project.name, mergedTx);

      // Check for transactions deleted directly in Google Drive Excel
      try {
        const pendingLocalDeletes = JSON.parse(localStorage.getItem("binaa_pending_local_deletes") || "[]");
        if (pendingLocalDeletes.length > 0) {
          setTransactions((prev) => {
            const filtered = prev.filter(item => !pendingLocalDeletes.includes(item.id));
            // Save to server database immediately
            fetch("/api/system/data", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ transactions: filtered })
            }).catch(err => console.error("Failed to sync local deletes to server", err));
            return filtered;
          });
          localStorage.removeItem("binaa_pending_local_deletes");
          pushNotification("مزامنة حذف سحابي", "تم رصد وحذف بعض القيود المحذوفة مباشرة من قوقل درايف", "warning");
        }
      } catch (e) {
        console.error("Failed to handle pending local deletes", e);
      }

      // 2. If transaction has a temporary local attachment (starts with "data:"), schedule delayed upload (1.2 seconds)
      if (t.attachment && t.attachment.startsWith("data:")) {
        if (activeTimersRef.current[t.id]) return;
        activeTimersRef.current[t.id] = true;

        pushNotification(
          "المزامنة السحابية", 
          "سيتم نقل رصيد إيصال المعاملة إلى Google Drive وحذفه من النظام محلياً خلال ثانية واحدة تلقائياً...", 
          "info"
        );

        setTimeout(async () => {
          try {
            const freshToken = getCachedAccessToken();
            if (!freshToken) {
              delete activeTimersRef.current[t.id];
              return;
            }

            // Retrieve the absolute updated version of this transaction from system state reference
            const currentTx = transactionsRef.current.find((item) => item.id === t.id);

            if (!currentTx || !currentTx.projectId || !currentTx.attachment || !currentTx.attachment.startsWith("data:")) {
              delete activeTimersRef.current[t.id];
              return;
            }

            const freshProject = projectsRef.current.find(item => item.id === currentTx.projectId);
            if (!freshProject) {
              delete activeTimersRef.current[t.id];
              return;
            }

            const freshFolderId = await getValidProjectFolderId(freshProject.name, freshProject.driveFolderId);
            const freshFolderUrl = `https://drive.google.com/drive/folders/${freshFolderId}`;

            if (freshFolderId !== freshProject.driveFolderId) {
              setProjects((prev) =>
                prev.map((item) =>
                  item.id === freshProject.id
                    ? { ...item, driveFolderId: freshFolderId, driveFolderUrl: freshFolderUrl }
                    : item
                )
              );
              saveProjectToCloud({ ...freshProject, driveFolderId: freshFolderId, driveFolderUrl: freshFolderUrl });
            }

            const fileExt = currentTx.attachment.split(";")[0].split("/")[1]?.split(";")[0] || "png";
            const cleanExt = (fileExt === "jpeg" || fileExt === "png" || fileExt === "pdf") ? fileExt : "png";

            // Determine the stable sequential number for this attachment in the project
            const projectTxs = transactionsRef.current.filter((item) => item.projectId === currentTx.projectId);
            const sortedProjectTxs = [...projectTxs].sort((a, b) => {
              const dateCompare = (a.date || '').localeCompare(b.date || '');
              if (dateCompare !== 0) return dateCompare;
              return a.id.localeCompare(b.id);
            });
            const txsWithAttachments = sortedProjectTxs.filter(t => t.attachment);
            const attachmentIndex = txsWithAttachments.findIndex(t => t.id === currentTx.id);
            const imgNumber = attachmentIndex !== -1 ? attachmentIndex + 1 : 1;

            const fileName = `${imgNumber}.${cleanExt === "jpeg" ? "jpg" : cleanExt}`;

            // Upload the base64 contents to Google Drive folder
            const uploadResult = await uploadFileToFolder(freshFolderId, fileName, `image/${cleanExt}`, currentTx.attachment);

            if (uploadResult && uploadResult.id) {
              const driveValue = `drive:${uploadResult.id}`;

              // Update state: replace large base64 data url reference with clean Google Drive ID reference
              setTransactions((prev) => {
                const updatedList = prev.map((item) => {
                  if (item.id === t.id) {
                    return { ...item, attachment: driveValue };
                  }
                  return item;
                });

                // Re-sync final files containing the new Google Drive link
                const projectTxList = updatedList.filter(item => item.projectId === freshProject.id);
                syncProjectExcelSheetToFolder(
                  freshFolderId, 
                  freshProject.name, 
                  projectTxList
                ).then((mergedTx) => {
                  syncProjectLedgerToFolder(
                    freshFolderId, 
                    freshProject.name, 
                    mergedTx
                  );
                });

                return updatedList;
              });

              pushNotification(
                "أرشفة وإخلاء ذاكرة", 
                "تم حفظ إيصال المعاملة على Google Drive بأمان وتفريغه من الذاكرة المحلية بنجاح!", 
                "success"
              );
            }
          } catch (uploadError) {
            console.error("Auto backup execution failure:", uploadError);
            pushNotification("Google Drive", "فشل نقل الملف تلقائياً إلى قوقل درايف", "warning");
          } finally {
            delete activeTimersRef.current[t.id];
          }
        }, 1200);
      }
    } catch (error) {
      console.error("Auto Drive sync background error:", error);
    }
  };

  const addTransaction = (t: Transaction) => {
    setTransactions((prev) => {
      const updated = [t, ...prev];
      triggerDriveAutoSync(t, updated);
      return updated;
    });
    pushNotification("عملية مالية", "تم تسجيل قيد مالي جديد", "success");
  };

  const updateTransaction = (updated: Transaction) => {
    setTransactions((prev) => {
      const updatedList = prev.map((t) => (t.id === updated.id ? updated : t));
      triggerDriveAutoSync(updated, updatedList);
      return updatedList;
    });
  };

  const deleteTransaction = (id: string) => {
    setTransactions((prev) => {
      const itemToDelete = prev.find((t) => t.id === id);
      const filtered = prev.filter((t) => t.id !== id);
      if (itemToDelete) {
        try {
          const deletedIds = JSON.parse(localStorage.getItem("binaa_deleted_transaction_ids") || "[]");
          if (!deletedIds.includes(id)) {
            deletedIds.push(id);
            localStorage.setItem("binaa_deleted_transaction_ids", JSON.stringify(deletedIds));
          }
        } catch (e) {
          console.error("Failed to update deleted IDs", e);
        }
        triggerDriveAutoSync({ ...itemToDelete, attachment: undefined }, filtered);
      }
      return filtered;
    });
    pushNotification("حذف معاملة", "تم حذف القيد المالي", "warning");
  };

  const addBook = (b: ExpenseBook) => {
    setExpenseBooks((prev) => [b, ...prev]);
    pushNotification("سجل جديد", `تم إنشاء سجل مالي: ${b.name}`, "success");
  };

  const deleteBook = (id: string) => {
    setExpenseBooks((prev) => prev.filter((b) => b.id !== id));
    setMiscExpenses((prev) => prev.filter((i) => i.bookId !== id));
    pushNotification("حذف سجل", "تم حذف السجل بجميع بياناته", "warning");
  };

  const updateBook = (updated: ExpenseBook) => {
    setExpenseBooks((prev) =>
      prev.map((b) => (b.id === updated.id ? updated : b)),
    );
    pushNotification("تحديث سجل", `تم تعديل سجل: ${updated.name}`, "info");
  };

  const addMiscExpense = (e: MiscExpense) => {
    setMiscExpenses((prev) => [e, ...prev]);
  };

  const updateMiscExpense = (updated: MiscExpense) => {
    setMiscExpenses((prev) =>
      prev.map((e) => (e.id === updated.id ? updated : e)),
    );
  };

  const deleteMiscExpense = (id: string) => {
    setMiscExpenses((prev) => prev.filter((e) => e.id !== id));
  };

  const handleImportBackup = (backup: any) => {
    if (backup.projects) setProjects(backup.projects);
    if (backup.transactions) setTransactions(backup.transactions);
    if (backup.expenseBooks) setExpenseBooks(backup.expenseBooks);
    if (backup.miscExpenses) setMiscExpenses(backup.miscExpenses);
    if (backup.allowedUsers) setAllowedUsers(backup.allowedUsers);
    if (backup.notifications) setNotifications(backup.notifications);
    if (backup.aiMessages) setAiMessages(backup.aiMessages);
    if (backup.companySettings) setCompanySettings(backup.companySettings);
    
    pushNotification(
      "استعادة النسخة الاحتياطية",
      "تم استعادة وتحديث البيانات والملفات بالكامل من ملف النسخة الاحتياطية بنجاح في السيرفر المحلي والذاكرة.",
      "success"
    );
  };

  const handleClearAllDataWithDrive = async (deleteFromDrive: boolean) => {
    setProjects([]);
    setTransactions([]);
    setExpenseBooks([]);
    setMiscExpenses([]);
    setNotifications([]);
    setAiMessages([{
      id: 'welcome',
      role: 'model',
      text: 'أهلاً بك. أنا مساعدك المالي. اسألني عن أي مشروع أو مصروف.',
      timestamp: new Date()
    }]);

    // Force persistence to clear localStorage values immediately
    localStorage.removeItem("binaa_projects");
    localStorage.removeItem("binaa_transactions");
    localStorage.removeItem("binaa_expense_books");
    localStorage.removeItem("binaa_misc_expenses");
    localStorage.removeItem("binaa_ai_messages");

    pushNotification(
      "تنظيف وتصفير النظام",
      "تم حذف كافة السجلات والمشاريع المحلية وتفريغ الخادم بنجاح.",
      "warning"
    );

    if (deleteFromDrive) {
      try {
        const deleted = await deleteAllBinaaDriveData();
        if (deleted) {
          pushNotification(
            "تطهير قوقل درايف",
            "تم مسح وحذف المجلد الرئيسي وكافة مستندات ومجلدات المشاريع من حساب Google Drive الخاص بك بنجاح.",
            "success"
          );
        } else {
          pushNotification(
            "تنبيه درايف",
            "لم يتم العثور على أي مجلد رئيسي فعال في Google Drive لحذفه.",
            "info"
          );
        }
      } catch (err: any) {
        console.error("Google Drive complete cleanup failed:", err);
        pushNotification(
          "تنبيه قوقل درايف",
          `تعذر مسح درايف: ${err.message || err}`,
          "warning"
        );
      }
    }
  };

  if (!isLoggedIn) {
    return (
      <div
        className="min-h-screen bg-[#f8fafc] flex flex-col md:flex-row font-['Cairo']"
        dir="rtl"
      >
        <div className="hidden md:flex md:w-1/2 bg-slate-900 p-20 flex-col justify-between relative overflow-hidden">
          <div className="absolute top-0 right-0 w-full h-full opacity-20">
            <div className="absolute top-[-10%] right-[-10%] w-96 h-96 bg-blue-600 rounded-full blur-[120px]"></div>
            <div className="absolute bottom-[-10%] left-[-10%] w-96 h-96 bg-emerald-600 rounded-full blur-[120px]"></div>
          </div>
          <div className="relative z-10">
            <div className="flex items-center gap-4 mb-12">
              <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center text-slate-900 shadow-2xl shadow-blue-500/20">
                <Building2 size={32} />
              </div>
              <h1 className="text-3xl font-black text-white tracking-tight">
                Binaa ERP
              </h1>
            </div>
            <h2 className="text-5xl font-black text-white leading-tight mb-8">
              نظام إدارة المؤسسة الذكي - Binaa ERP
            </h2>
            <p className="text-slate-400 text-xl font-bold max-w-lg leading-relaxed">
              أتمتة العمليات المالية، الموارد البشرية، والتدقيق الآلي في منصة
              واحدة موحدة.
            </p>
          </div>
        </div>

        <div className="flex-1 p-10 md:p-24 flex flex-col justify-center bg-white">
          <div className="max-w-md mx-auto w-full">
            <div className="mb-12 text-right">
              <h3 className="text-3xl font-black text-slate-900 mb-2">
                مرحباً بك مجدداً
              </h3>
              <p className="text-slate-500 font-bold">
                الرجاء إدخال بيانات الاعتماد للوصول إلى لوحة التحكم
              </p>
            </div>

            <form onSubmit={handleLogin} className="space-y-6 text-right">
              {loginError && (
                <div className="p-4 bg-rose-50 border border-rose-100 rounded-2xl flex items-center gap-3 text-rose-600 font-bold text-sm">
                  <X size={18} /> {loginError}
                </div>
              )}
              <div className="space-y-2">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest px-1">
                  البريد الإلكتروني
                </label>
                <div className="relative">
                  <Mail
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400"
                    size={20}
                  />
                  <input
                    type="text"
                    required
                    placeholder="name@company.com"
                    className="w-full pr-12 pl-6 py-4 bg-slate-50 border border-slate-200 rounded-2xl font-bold outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all text-right"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-black text-slate-400 uppercase tracking-widest px-1">
                  كلمة المرور
                </label>
                <div className="relative">
                  <Lock
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400"
                    size={20}
                  />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    placeholder="••••••••"
                    className="w-full pr-12 pl-14 py-4 bg-slate-50 border border-slate-200 rounded-2xl font-bold outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all text-right"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                  </button>
                </div>
              </div>

              {/* Remember Login Checkbox */}
              <div className="flex items-center justify-between px-1 py-1">
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4.5 h-4.5 border-slate-300 rounded focus:ring-slate-500/20 bg-slate-50 cursor-pointer accent-slate-900"
                  />
                  <span className="text-xs font-black text-slate-500 hover:text-slate-800 transition-colors">
                    حفظ تسجيل الدخول ومزامنة النوافذ تلقائياً (تذكرني)
                  </span>
                </label>
              </div>

              <button
                type="submit"
                className="w-full py-5 bg-slate-900 text-white rounded-[1.5rem] font-black text-lg shadow-2xl hover:bg-black transition-all transform active:scale-95"
              >
                تسجيل الدخول
              </button>
            </form>
          </div>
        </div>

        {/* Realistic Google Sign-In Selector Popup */}
        {showGoogleMock && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[9999] flex items-center justify-center p-4 font-['Cairo']" dir="rtl">
            <motion.div 
              style={{ scale: 1 }}
              className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden border border-slate-150 flex flex-col p-10 relative"
            >
              {/* Close Button */}
              <button 
                onClick={() => {
                  setShowGoogleMock(false);
                  setUseCustomAccount(false);
                  setCustomGoogleEmail("");
                  setCustomGoogleName("");
                }} 
                className="absolute top-6 left-6 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>

              {/* Google G Logo SVG */}
              <div className="flex justify-center mb-4">
                <svg className="w-8 h-8" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l3.66-2.85z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.85c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
              </div>

              <div className="text-center mb-8">
                <h4 className="text-2xl font-bold text-slate-800 tracking-tight font-[Cairo]">Google</h4>
                <p className="text-lg font-extrabold text-slate-900 mt-2">تسجيل الدخول</p>
                <p className="text-xs font-semibold text-slate-500 mt-1">للمتابعة إلى Binaa ERP</p>
              </div>

              {isGoogleLoading ? (
                <div className="flex flex-col items-center justify-center py-12 space-y-4">
                  <div className="w-12 h-12 border-4 border-slate-100 border-t-[#4285F4] border-r-[#34A853] border-b-[#FBBC05] border-l-[#EA4335] rounded-full animate-spin"></div>
                  <div className="flex flex-col items-center space-y-1">
                    <p className="text-slate-700 font-bold text-sm">جاري المصادقة والتحقق ومزامنة حسابك...</p>
                    <p className="text-[10px] text-slate-400 font-bold font-mono">Connecting securely to accounts.google.com</p>
                  </div>
                </div>
              ) : useCustomAccount ? (
                <div className="space-y-4">
                  <div className="space-y-2 text-right">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">الاسم الكامل</label>
                    <input 
                      type="text" 
                      placeholder="أحمد علي" 
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold outline-none focus:ring-2 focus:ring-blue-500 text-sm placeholder-slate-400 text-right"
                      value={customGoogleName}
                      onChange={(e) => setCustomGoogleName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2 text-right">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">عنوان البريد الإلكتروني (Gmail)</label>
                    <input 
                      type="email" 
                      placeholder="custom@gmail.com" 
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold outline-none focus:ring-2 focus:ring-blue-500 text-sm placeholder-slate-400 ltr"
                      style={{ direction: 'ltr' }}
                      value={customGoogleEmail}
                      onChange={(e) => setCustomGoogleEmail(e.target.value)}
                    />
                  </div>
                  <div className="flex gap-3 pt-2">
                    <button 
                      type="button" 
                      onClick={() => handleGoogleLoginMock(customGoogleName, customGoogleEmail)}
                      disabled={!customGoogleEmail || !customGoogleName}
                      className="flex-1 py-3 bg-[#1a73e8] text-white rounded-xl font-bold text-sm hover:bg-[#1557b0] transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      متابعة
                    </button>
                    <button 
                      type="button" 
                      onClick={() => setUseCustomAccount(false)}
                      className="px-5 py-3 bg-slate-100 text-slate-750 font-bold text-sm rounded-xl hover:bg-slate-200 transition-colors cursor-pointer"
                    >
                      رجوع
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-slate-400 font-bold text-[10px] uppercase mb-1 text-right">اختر حساباً للمتابعة</p>
                  
                  {/* Account Options */}
                  <button 
                    type="button"
                    onClick={() => handleGoogleLoginMock("أحمد أحمد", "ahmedkangooni18@gmail.com")}
                    className="w-full p-3 border border-slate-100 hover:border-slate-200 hover:bg-slate-50 rounded-xl text-right flex items-center gap-3 transition-all cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 font-bold flex items-center justify-center text-sm">
                      أ
                    </div>
                    <div className="flex-1 min-w-0 text-right">
                      <p className="font-bold text-sm text-slate-800 leading-none">أحمد أحمد</p>
                      <p className="text-xs text-slate-500 font-mono mt-1.5 leading-none">ahmedkangooni18@gmail.com</p>
                    </div>
                    <span className="text-[10px] bg-emerald-50 text-emerald-700 px-2 py-1 rounded-md font-bold font-[Cairo]">حسابك الرئيسي</span>
                  </button>

                  <button 
                    type="button"
                    onClick={() => handleGoogleLoginMock("مدير النظام", "admin@binaa-erp.com")}
                    className="w-full p-3 border border-slate-100 hover:border-slate-200 hover:bg-slate-50 rounded-xl text-right flex items-center gap-3 transition-all cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-full bg-indigo-50 text-indigo-600 font-bold flex items-center justify-center text-sm">
                      ب
                    </div>
                    <div className="flex-1 min-w-0 text-right">
                      <p className="font-bold text-sm text-slate-800 leading-none">مدير بناء للمقاولات</p>
                      <p className="text-xs text-slate-500 font-mono mt-1.5 leading-none">admin@binaa-erp.com</p>
                    </div>
                  </button>

                  <button 
                    type="button"
                    onClick={() => setUseCustomAccount(true)}
                    className="w-full p-4 border border-dashed border-slate-200 hover:bg-slate-50 rounded-xl text-slate-600 font-bold text-xs flex items-center justify-center gap-2 transition-all mt-4 cursor-pointer"
                  >
                    <UserCircle size={16} />
                    <span>تسجيل الدخول بحساب Google آخر</span>
                  </button>
                  
                  <div className="text-center text-[10px] text-slate-400 font-bold mt-6 leading-relaxed">
                    بالاستمرار، يوافق Google على مشاركة اسمك وبريدك الإلكتروني وصورة ملفك الشخصي مع Binaa ERP.
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-[#f8fafc] font-['Cairo'] flex relative"
      dir="rtl"
    >
      {/* Mobile Backdrop */}
      {!isSidebarCollapsed && isMobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60] lg:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      <aside
        className={`
        ${isSidebarCollapsed ? "w-0 opacity-0 -translate-x-full" : "w-72 opacity-100 translate-x-0"} 
        ${isMobileMenuOpen ? "fixed inset-y-0 right-0 z-[70] translate-x-0" : "fixed lg:relative -translate-x-full lg:translate-x-0"}
        bg-slate-900 text-white flex flex-col transition-all duration-300 overflow-hidden
      `}
      >
        <div className="p-8 flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-slate-900 shrink-0">
              <Building2 size={24} />
            </div>
            {!isSidebarCollapsed && (
              <span className="text-xl font-black tracking-tighter">
                Binaa ERP
              </span>
            )}
          </div>
          {/* Close Button */}
          <button
            onClick={() => {
              if (window.innerWidth < 1024) {
                setIsMobileMenuOpen(false);
              } else {
                setIsSidebarCollapsed(true);
              }
            }}
            className="p-2 hover:bg-white/10 rounded-xl transition-all"
            title="إغلاق القائمة"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="flex-1 px-4 space-y-2">
          {NAVIGATION.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                if (item.id === "transactions" && !getCachedAccessToken()) {
                  setDrivePromptError("");
                  setShowDriveAuthPrompt(true);
                  return;
                }
                setActiveTab(item.id);
                if (window.innerWidth < 1024) setIsMobileMenuOpen(false);
              }}
              className={`w-full flex items-center ${isSidebarCollapsed ? "justify-center" : "gap-4 px-6"} py-4 rounded-2xl transition-all font-black text-sm ${
                activeTab === item.id
                  ? "bg-blue-600 text-white shadow-xl shadow-blue-500/20"
                  : "text-slate-400 hover:bg-white/5 hover:text-white"
              }`}
            >
              {item.icon}
              {!isSidebarCollapsed && <span>{item.label}</span>}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-white/5 space-y-2">
          <button
            onClick={handleLogout}
            className={`w-full flex items-center ${isSidebarCollapsed ? "justify-center" : "gap-4 px-6"} py-4 rounded-2xl text-rose-400 hover:bg-rose-500/10 transition-all font-black text-sm`}
          >
            <LogOut size={20} />
            {!isSidebarCollapsed && <span>تسجيل الخروج</span>}
          </button>
        </div>
      </aside>

      <main className="flex-1 flex flex-col h-screen overflow-hidden">
        <header className="h-20 bg-white border-b border-slate-100 flex items-center justify-between px-6 lg:px-10 shrink-0">
          <div className="flex items-center gap-4">
            <button
              onClick={() => {
                if (window.innerWidth < 1024) {
                  setIsMobileMenuOpen(!isMobileMenuOpen);
                  setIsSidebarCollapsed(false);
                } else {
                  setIsSidebarCollapsed(!isSidebarCollapsed);
                }
              }}
              className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-50 rounded-xl transition-all"
              title={isSidebarCollapsed ? "توسيع القائمة" : "إخفاء القائمة"}
            >
              {isSidebarCollapsed ? (
                <Menu size={22} />
              ) : (
                <PanelLeftClose size={22} />
              )}
            </button>
            <h2 className="text-lg font-black text-slate-900">
              {NAVIGATION.find((n) => n.id === activeTab)?.label ||
                "لوحة القيادة"}
            </h2>
          </div>
          <div className="flex items-center gap-6 relative">
            <div className="relative">
              <button 
                onClick={() => setIsNotificationsOpen(!isNotificationsOpen)}
                className={`relative p-2 rounded-xl transition-all ${isNotificationsOpen ? 'bg-slate-900 text-white shadow-lg' : 'text-slate-400 hover:text-slate-900 hover:bg-slate-50'}`}
              >
                <Bell size={20} />
                {notifications.some((n) => !n.isRead) && (
                  <span className="absolute top-2 right-2 w-2 h-2 bg-rose-500 rounded-full border-2 border-white"></span>
                )}
              </button>

              {isNotificationsOpen && (
                <div className="absolute left-0 mt-4 w-[22rem] bg-white rounded-[2rem] shadow-[0_20px_50px_rgba(0,0,0,0.1)] border border-slate-100 z-50 overflow-hidden animate-in fade-in slide-in-from-top-4 duration-300">
                  <div className="p-6 border-b border-slate-50 bg-slate-50/50 flex items-center justify-between">
                    <h3 className="text-sm font-black text-slate-900 uppercase tracking-widest">تنبيهات النظام</h3>
                    <button 
                      onClick={() => {
                        setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
                      }}
                      className="text-[10px] font-black text-blue-600 hover:text-blue-700 bg-blue-50 px-3 py-1 rounded-full transition-colors"
                    >
                      تحديد الكل كمقروء
                    </button>
                  </div>
                  <div className="max-h-96 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <div className="p-10 text-center">
                        <div className="w-12 h-12 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-300 mx-auto mb-4">
                          <Bell size={24} />
                        </div>
                        <p className="text-xs font-bold text-slate-400">لا توجد تنبيهات جديدة حالياً</p>
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-50">
                        {notifications.map(n => (
                          <div key={n.id} className={`p-5 hover:bg-slate-50 transition-colors ${!n.isRead ? 'bg-blue-50/30' : ''}`}>
                            <div className="flex items-start gap-3">
                              <div className={`mt-1 w-2 h-2 rounded-full shrink-0 ${
                                n.type === 'success' ? 'bg-emerald-500' : 
                                n.type === 'warning' ? 'bg-rose-500' : 'bg-blue-500'
                              }`} />
                              <div className="flex-1">
                                <p className="text-xs font-black text-slate-900 mb-1">{n.title}</p>
                                <p className="text-[11px] font-bold text-slate-500 leading-relaxed mb-2">{n.message}</p>
                                <p className="text-[9px] font-black text-slate-300 uppercase letter-spacing-1">
                                  {new Date(n.date).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                                </p>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="p-4 bg-slate-50 text-center border-t border-slate-100">
                    <button 
                      onClick={() => setIsNotificationsOpen(false)}
                      className="text-[10px] font-black text-slate-400 hover:text-slate-900 transition-colors"
                    >
                      إغلاق القائمة
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="h-8 w-px bg-slate-100"></div>
            
            <button 
              onClick={() => setActiveTab('settings')}
              className="flex items-center gap-3 group text-right focus:outline-none"
            >
              <div className="hidden sm:block">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1 group-hover:text-blue-500 transition-colors">
                  المستخدم الحالي
                </p>
                <p className="text-xs font-black text-slate-900 leading-none group-hover:text-blue-600 transition-colors">
                  {loggedInUser?.name}
                </p>
              </div>
              <div className="w-10 h-10 bg-slate-100 group-hover:bg-blue-50 rounded-xl flex items-center justify-center text-slate-400 group-hover:text-blue-600 transition-all shadow-sm group-hover:shadow-blue-100 group-hover:scale-105">
                <Settings size={20} className="group-hover:rotate-45 transition-transform duration-500" />
              </div>
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-10 bg-[#f8fafc]">
          {activeTab === "dashboard" && (
            <Dashboard
              projects={projects}
              transactions={transactions}
              miscExpenses={miscExpenses}
            />
          )}
          {activeTab === "projects" && (
            <ProjectGrid
              projects={projects}
              transactions={transactions}
              onAddProject={addProject}
              onUpdateProject={updateProject}
              onDeleteProject={deleteProject}
              onAddTransaction={addTransaction}
              onDeleteTransaction={deleteTransaction}
              onUpdateTransaction={updateTransaction}
              settings={companySettings}
            />
          )}
          {activeTab === "payments" && (
            <ProjectPayments
              projects={projects}
              transactions={transactions}
              onAddTransaction={addTransaction}
              onDeleteTransaction={deleteTransaction}
              onUpdateTransaction={updateTransaction}
              onUpdateProject={updateProject}
            />
          )}
          {activeTab === "transactions" && (
            <TransactionGrid
              transactions={transactions}
              projects={projects}
              onAddTransaction={addTransaction}
              onDeleteTransaction={deleteTransaction}
              onUpdateTransaction={updateTransaction}
              settings={companySettings}
              onClearTransactions={() => setTransactions([])}
            />
          )}
          {activeTab === "analysis" && (
            <Analysis 
              projects={projects} 
              transactions={transactions} 
              messages={aiMessages}
              setMessages={setAiMessages}
            />
          )}
          {activeTab === "misc_expenses" && (
            <OtherExpenses
              books={expenseBooks}
              items={miscExpenses}
              onAddBook={addBook}
              onUpdateBook={updateBook}
              onDeleteBook={deleteBook}
              onAddItem={addMiscExpense}
              onUpdateItem={updateMiscExpense}
              onDeleteItem={deleteMiscExpense}
            />
          )}
          {activeTab === "settings" && (
            <SettingsView
              settings={companySettings}
              onUpdateSettings={setCompanySettings}
              serverStats={serverStats}
              onImportBackup={handleImportBackup}
              onClearAllData={handleClearAllDataWithDrive}
              projects={projects}
              transactions={transactions}
              onUpdateProject={updateProject}
            />
          )}
        </div>
      </main>

      {/* Drive authorization modal prompt for Accessing Advanced Excel */}
      {showDriveAuthPrompt && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[9999] flex items-center justify-center p-4 font-['Cairo']" dir="rtl">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="bg-white rounded-[2.5rem] w-full max-w-lg shadow-2xl overflow-hidden border border-slate-100 flex flex-col p-8 relative md:p-10"
          >
            <button
              type="button"
              onClick={() => setShowDriveAuthPrompt(false)}
              className="absolute top-6 left-6 text-slate-400 hover:text-slate-600 bg-slate-50 hover:bg-slate-100 p-2 rounded-xl transition-all cursor-pointer"
            >
              <X size={20} />
            </button>

            <div className="flex flex-col items-center text-center space-y-6 mt-4">
              {/* Cloud icon wrapper */}
              <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-3xl flex items-center justify-center shadow-inner">
                <svg className="w-8 h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 10v4" />
                  <path d="m9 13 3 3 3-3" />
                  <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
                </svg>
              </div>

              <div className="space-y-2">
                <h3 className="text-xl font-black text-slate-900">ربط وتفعيل سحابة Google Drive</h3>
                <p className="text-xs text-slate-400 font-bold uppercase tracking-wide">الوصول إلى الأكسل المطور يتطلب حساب سحابي نشط</p>
              </div>

              <p className="text-sm font-bold text-slate-600 leading-relaxed max-w-md">
                لكي تتمكن من مزامنة ومعاينة كشوفات الحسابات الحية وتعديل جداول المعاملات المالية الضريبية فورياً بصيغة <span className="text-emerald-600 font-extrabold">Excel CSV</span> على السحابة، يرجى ربط حساب قوقل درايف للمؤسسة أولاً.
              </p>

              {drivePromptError && (
                <div className="w-full bg-rose-50 text-rose-600 text-xs font-bold py-3 px-4 rounded-xl border border-rose-100">
                  ⚠️ {drivePromptError}
                </div>
              )}

              <div className="w-full pt-4 space-y-3">
                <button
                  type="button"
                  onClick={handleConnectDriveFromPrompt}
                  disabled={isConnectingDrivePrompt}
                  className="w-full flex items-center justify-center gap-3 bg-slate-900 border border-slate-800 hover:bg-black text-white font-black py-4 rounded-2xl transition-all text-sm font-['Cairo'] shadow-md hover:shadow-lg disabled:opacity-50 cursor-pointer"
                >
                  {isConnectingDrivePrompt ? (
                    <div className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                  ) : (
                    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l3.66-2.85z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.85c.87-2.6 3.3-4.53 6.16-4.53z" />
                    </svg>
                  )}
                  <span>تسجيل الدخول وربط حساب Google</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowDriveAuthPrompt(false)}
                  disabled={isConnectingDrivePrompt}
                  className="w-full py-4 text-slate-500 hover:text-slate-800 bg-slate-50 hover:bg-slate-100 rounded-2xl transition-all text-xs font-bold border border-slate-150 cursor-pointer"
                >
                  متابعة كـ زائر (إلغاء الأمر)
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
};

export default App;
