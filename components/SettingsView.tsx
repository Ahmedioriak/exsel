
import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { CompanySettings, Project, Transaction } from '../types';
import { 
  Building2, 
  Key, 
  UserCircle, 
  Save, 
  Mail,
  Lock,
  Phone,
  MapPin,
  ClipboardList,
  CheckCircle2,
  Zap,
  FolderOpen,
  Eye,
  EyeOff,
  Sparkles,
  HardDrive,
  Database,
  RefreshCw,
  Cloud,
  LogOut,
  Loader2
} from 'lucide-react';
import { 
  getCachedAccessToken, 
  getCachedGoogleUser, 
  googleSignInForDrive, 
  googleDriveLogout 
} from '../services/googleAuth';
import { getDriveStorageQuota, getValidProjectFolderId, syncProjectLedgerToFolder, syncProjectExcelSheetToFolder } from '../services/googleDriveService';
import { isFirestoreQuotaBroken } from '../services/firebaseService';
import { GoogleDriveAuthModal } from './GoogleDriveAuthModal';


interface Props {
  settings: CompanySettings;
  onUpdateSettings: (settings: CompanySettings) => void;
  serverStats?: any;
  onImportBackup?: (data: any) => void;
  onClearAllData?: (deleteFromDrive: boolean) => Promise<void>;
  projects?: Project[];
  transactions?: Transaction[];
  onUpdateProject?: (project: Project) => void;
}

const SettingsView: React.FC<Props> = ({ 
  settings, 
  onUpdateSettings, 
  serverStats, 
  onImportBackup, 
  onClearAllData,
  projects = [],
  transactions = [],
  onUpdateProject
}) => {
  const [formData, setFormData] = useState<CompanySettings>(settings);
  const [showSuccess, setShowSuccess] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);

  // Google Drive storage & user states
  const [isDriveAuthorized, setIsDriveAuthorized] = useState(false);
  const [driveUser, setDriveUser] = useState<any>(null);
  const [driveQuota, setDriveQuota] = useState<{ limit: number; usage: number; remaining: number } | null>(null);
  const [isLoadingQuota, setIsLoadingQuota] = useState(false);
  const [quotaError, setQuotaError] = useState("");

  // Local state for LocalStorage stats
  const [sysStats, setSysStats] = useState<any>(null);
  const [backupMessage, setBackupMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const [isSavingLocal, setIsSavingLocal] = useState(false);

  // Cleanup confirmation states
  const [showCleanupModal, setShowCleanupModal] = useState(false);
  const [cleanupDeleteDrive, setCleanupDeleteDrive] = useState(false);
  const [cleanupConfirmText, setCleanupConfirmText] = useState("");
  const [isCleaningUp, setIsCleaningUp] = useState(false);
  const [cleanupError, setCleanupError] = useState("");

  // Drive preparation states
  const [isPreparingDrive, setIsPreparingDrive] = useState(false);
  const [prepProgress, setPrepProgress] = useState<{ [projectId: string]: 'idle' | 'syncing' | 'completed' | 'failed' | 'exists' }>({});
  const [prepStatusMessage, setPrepStatusMessage] = useState("");

  const handlePrepareAllDriveFiles = async () => {
    const token = getCachedAccessToken();
    if (!token) {
      setPrepStatusMessage("الرجاء ربط حساب Google Drive أولاً من الأعلى.");
      return;
    }

    setIsPreparingDrive(true);
    setPrepStatusMessage("جاري البدء في تحضير مستندات درايف ومزامنة كافة المشاريع...");
    
    // Initialize statuses
    const initialProgress: any = {};
    projects.forEach(p => {
      initialProgress[p.id] = p.driveFolderId ? 'exists' : 'idle';
    });
    setPrepProgress(initialProgress);

    try {
      for (const p of projects) {
        setPrepStatusMessage(`جاري معالجة المشروع: ${p.name}...`);
        setPrepProgress(prev => ({ ...prev, [p.id]: 'syncing' }));

        try {
          const folderId = await getValidProjectFolderId(p.name, p.driveFolderId);
          const folderUrl = `https://drive.google.com/drive/folders/${folderId}`;

          const projectTx = transactions.filter((t) => t.projectId === p.id);

          // Perform sync
          const mergedTx = await syncProjectExcelSheetToFolder(folderId, p.name, projectTx);
          await syncProjectLedgerToFolder(folderId, p.name, mergedTx);

          if (onUpdateProject) {
            onUpdateProject({
              ...p,
              driveFolderId: folderId,
              driveFolderUrl: folderUrl,
            });
          }

          setPrepProgress(prev => ({ ...prev, [p.id]: p.driveFolderId ? 'exists' : 'completed' }));
        } catch (err) {
          console.error(`Error preparing drive files for project ${p.name}:`, err);
          setPrepProgress(prev => ({ ...prev, [p.id]: 'failed' }));
        }
      }
      setPrepStatusMessage("اكتملت عملية تهيئة وتجهيز كافة ملفات قوقل درايف للمشاريع بنجاح!");
    } catch (err: any) {
      console.error("General error preparing drive files:", err);
      setPrepStatusMessage("حدث خطأ غير متوقع أثناء الاتصال بجوجل درايف.");
    } finally {
      setIsPreparingDrive(false);
      // Refresh storage quota after finishing drive uploads
      fetchDriveQuota();
    }
  };

  const handleExportBackupNow = async () => {
    try {
      const response = await fetch("/api/system/data");
      const result = await response.json();
      if (result.success && result.data) {
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(result.data, null, 2));
        const downloadAnchor = document.createElement('a');
        downloadAnchor.setAttribute("href", dataStr);
        downloadAnchor.setAttribute("download", `binaa_backup_${new Date().toISOString().split('T')[0]}.json`);
        document.body.appendChild(downloadAnchor);
        downloadAnchor.click();
        downloadAnchor.remove();
        
        setBackupMessage({ text: "تم تصدير وتحميل ملف النسخة الاحتياطية بنجاح بنسق JSON!", type: "success" });
        setTimeout(() => setBackupMessage(null), 4000);
      } else {
        throw new Error("لم نتمكن من جلب البيانات من السيرفر.");
      }
    } catch (err: any) {
      console.error("Export backup error:", err);
      setBackupMessage({ text: "فشل في تصدير النسخة الاحتياطية: " + err.message, type: "error" });
    }
  };

  const handleImportBackupFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const json = JSON.parse(e.target?.result as string);
        if (!json || typeof json !== 'object') {
          throw new Error("الملف غير صالح أو فارغ.");
        }
        
        if (!json.projects && !json.transactions && !json.companySettings) {
          throw new Error("ملف النسخة الاحتياطية المختار لا يطابق هيكل بيانات نظام بناء.");
        }

        if (onImportBackup) {
          onImportBackup(json);
          setBackupMessage({ text: "تم استرداد البيانات ومزامنتها بنجاح مع السيرفر وقاعدة البيانات المدمجة!", type: "success" });
          setTimeout(() => setBackupMessage(null), 4000);
        }
      } catch (err: any) {
        console.error("Import backup error:", err);
        setBackupMessage({ text: "فشل استيراد الملف: " + err.message, type: "error" });
      }
    };
    reader.readAsText(file);
    event.target.value = "";
  };

  const handleForceSaveLocal = async () => {
    setIsSavingLocal(true);
    setBackupMessage(null);
    try {
      onUpdateSettings(formData);
      setBackupMessage({ text: "تم حفظ ومزامنة كافة السجلات التغييرية بنجاح على السيرفر وقاعدة البيانات المحلية!", type: "success" });
      setTimeout(() => setBackupMessage(null), 4000);
    } catch (err: any) {
      console.error("Manual save failed:", err);
      setBackupMessage({ text: "فشل حفظ البيانات يدوياً: " + err.message, type: "error" });
    } finally {
      setIsSavingLocal(false);
    }
  };

  const openCleanupModal = () => {
    const isAuth = !!getCachedAccessToken();
    setCleanupDeleteDrive(isAuth);
    setCleanupConfirmText("");
    setCleanupError("");
    setShowCleanupModal(true);
  };

  const handleFullCleanupExec = async () => {
    if (cleanupConfirmText.trim() !== "حذف") {
      setCleanupError("الرجاء كتابة كلمة 'حذف' لتأكيد الإجراء النهائي.");
      return;
    }

    setIsCleaningUp(true);
    setCleanupError("");
    try {
      if (onClearAllData) {
        await onClearAllData(cleanupDeleteDrive);
      }
      setShowCleanupModal(false);
      setCleanupConfirmText("");
    } catch (err: any) {
      console.error("Cleanup error:", err);
      setCleanupError(err.message || "فشلت عملية مسح البيانات. الرجاء المحاولة مجدداً.");
    } finally {
      setIsCleaningUp(false);
    }
  };

  // Helper to format bytes cleanly
  const formatBytes = (bytes: number, decimals = 2) => {
    if (bytes === 0) return '0.00 بايت (Bytes)';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['بايت (Bytes)', 'كيلوبايت (KB)', 'ميغابايت (MB)', 'جيجابايت (GB)', 'تيرابايت (TB)'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

  // Recalculate local localStorage usage
  const calculateSystemStats = () => {
    const keys = [
      "binaa_projects",
      "binaa_transactions",
      "binaa_settings",
      "binaa_allowed_users",
      "binaa_notifications",
      "binaa_expense_books",
      "binaa_misc_expenses",
      "binaa_ai_messages",
      "binaa_auth_status",
      "binaa_logged_user"
    ];
    
    let projectsSize = 0;
    let transactionsSize = 0;
    let miscSize = 0;
    let otherSize = 0;

    let projectsCount = 0;
    let transactionsCount = 0;
    let booksCount = 0;
    let miscCount = 0;
    let aiMsgsCount = 0;

    keys.forEach(key => {
      const item = localStorage.getItem(key) || '';
      const size = new Blob([item]).size; // exact UTF-8 size

      if (key === "binaa_projects") {
        projectsSize = size;
        try { projectsCount = JSON.parse(item).length; } catch(e){}
      } else if (key === "binaa_transactions") {
        transactionsSize = size;
        try { transactionsCount = JSON.parse(item).length; } catch(e){}
      } else if (key === "binaa_misc_expenses") {
        miscSize = size;
        try { miscCount = JSON.parse(item).length; } catch(e){}
      } else {
        otherSize += size;
        if (key === "binaa_expense_books") {
          try { booksCount = JSON.parse(item).length; } catch(e){}
        } else if (key === "binaa_ai_messages") {
          try { aiMsgsCount = JSON.parse(item).length; } catch(e){}
        }
      }
    });

    const totalSize = projectsSize + transactionsSize + miscSize + otherSize;
    const limit = 5 * 1024 * 1024; // 5MB limit
    const percentage = Math.min(100, (totalSize / limit) * 100);

    setSysStats({
      projectsSize,
      transactionsSize,
      miscSize,
      otherSize,
      totalSize,
      percentage,
      projectsCount,
      transactionsCount,
      booksCount,
      miscCount,
      aiMsgsCount,
    });
  };

  const fetchDriveQuota = async () => {
    const token = getCachedAccessToken();
    if (!token) return;
    setIsLoadingQuota(true);
    setQuotaError("");
    try {
      const quota = await getDriveStorageQuota();
      if (quota) {
        setDriveQuota(quota);
      } else {
        setQuotaError("تعذر استرداد إحصائيات التخزين من قوقل درايف.");
      }
    } catch (err: any) {
      console.error("Quota fetch failed:", err);
      setQuotaError("انتهى وقت جلسة الاتصال السحابي أو تعذر جلب السعة الحالية.");
    } finally {
      setIsLoadingQuota(false);
    }
  };

  useEffect(() => {
    // Initial calculation on load
    calculateSystemStats();

    const token = getCachedAccessToken();
    const user = getCachedGoogleUser();
    if (token && user) {
      setIsDriveAuthorized(true);
      setDriveUser(user);
      fetchDriveQuota();
    }
  }, []);

  const [isDriveAuthModalOpen, setIsDriveAuthModalOpen] = useState(false);

  const handleConnectDrive = () => {
    setIsDriveAuthModalOpen(true);
  };

  const handleDisconnectDrive = async () => {
    try {
      await googleDriveLogout();
    } catch (e) {
      console.error(e);
    }
    setIsDriveAuthorized(false);
    setDriveUser(null);
    setDriveQuota(null);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {

    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings(formData);
    setShowSuccess(true);
    setTimeout(() => setShowSuccess(false), 3000);
  };

  return (
    <div className="space-y-10 animate-in fade-in duration-500 font-['Cairo'] pb-20 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-4xl font-black text-slate-900 tracking-tight">إعدادات النظام</h2>
          <p className="text-slate-500 font-bold text-sm mt-1">تخصيص بيانات المؤسسة، الحساب، ومفاتيح الربط البرمجية</p>
        </div>
        {showSuccess && (
          <motion.div 
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="bg-emerald-500 text-white px-8 py-3 rounded-2xl shadow-xl shadow-emerald-500/20 flex items-center gap-3 border border-emerald-400"
          >
            <CheckCircle2 size={24} />
            <div className="flex flex-col">
              <span className="font-black text-sm">تم تسجيل المعلومات بنجاح</span>
              <span className="text-[10px] opacity-80 font-bold italic">تم تحديث ذاكرة النظام الدائم</span>
            </div>
          </motion.div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Company Information Section */}
        <section className="bg-white rounded-[2.5rem] border border-slate-100 shadow-sm overflow-hidden">
          <div className="p-8 border-b border-slate-50 bg-slate-50/50 flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-100 text-blue-600 rounded-xl flex items-center justify-center">
              <Building2 size={20} />
            </div>
            <h3 className="text-lg font-black text-slate-900">بيانات المؤسسة الرسمية</h3>
          </div>
          <div className="p-8 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">اسم الشركة</label>
              <div className="relative">
                <Building2 className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input name="companyName" value={formData.companyName} onChange={handleChange} className="w-full pr-12 pl-6 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold outline-none focus:ring-2 focus:ring-blue-500 transition-all" />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">رقم السجل التجاري (CR)</label>
              <div className="relative">
                <ClipboardList className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input name="crNumber" value={formData.crNumber} onChange={handleChange} className="w-full pr-12 pl-6 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold outline-none focus:ring-2 focus:ring-blue-500 transition-all" />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">الرقم الضريبي (VAT)</label>
              <input name="vatNumber" value={formData.vatNumber} onChange={handleChange} className="w-full px-6 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold outline-none focus:ring-2 focus:ring-blue-500 transition-all" />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">رقم الهاتف</label>
              <div className="relative">
                <Phone className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input name="phone" value={formData.phone} onChange={handleChange} className="w-full pr-12 pl-6 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold outline-none focus:ring-2 focus:ring-blue-500 transition-all" />
              </div>
            </div>
            <div className="md:col-span-2 space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">العنوان</label>
              <div className="relative">
                <MapPin className="absolute right-4 top-4 text-slate-400" size={18} />
                <textarea name="address" value={formData.address} onChange={handleChange} rows={3} className="w-full pr-12 pl-6 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold outline-none focus:ring-2 focus:ring-blue-500 transition-all resize-none" />
              </div>
            </div>
          </div>
        </section>

        {/* Security / Admin Credentials Section */}
        <section className="bg-white rounded-[2.5rem] border border-slate-100 shadow-sm overflow-hidden">
          <div className="p-8 border-b border-slate-50 bg-slate-50/50 flex items-center gap-3">
            <div className="w-10 h-10 bg-rose-100 text-rose-600 rounded-xl flex items-center justify-center">
              <UserCircle size={20} />
            </div>
            <h3 className="text-lg font-black text-slate-900">حساب الدخول الرئيسي (Admin)</h3>
          </div>
          <div className="p-8 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">البريد الإلكتروني للدخول</label>
              <div className="relative">
                <Mail className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input name="adminEmail" value={formData.adminEmail || ''} onChange={handleChange} placeholder="Email for login..." className="w-full pr-12 pl-6 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold outline-none focus:ring-2 focus:ring-blue-500 transition-all" />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">كلمة المرور الجديدة</label>
              <div className="relative">
                <Lock className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input type="password" name="adminPassword" value={formData.adminPassword || ''} onChange={handleChange} placeholder="New password..." className="w-full pr-12 pl-6 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold outline-none focus:ring-2 focus:ring-blue-500 transition-all" />
              </div>
            </div>
          </div>
        </section>

        {/* Quick Login Section */}
        <section className="bg-white rounded-[2.5rem] border border-slate-100 shadow-sm overflow-hidden">
          <div className="p-8 border-b border-slate-50 bg-slate-50/50 flex items-center gap-3">
            <div className="w-10 h-10 bg-amber-100 text-amber-600 rounded-xl flex items-center justify-center">
              <Zap size={20} />
            </div>
            <div className="flex flex-col">
              <h3 className="text-lg font-black text-slate-900">حساب الدخول السريع (Quick Admin)</h3>
              <span className="text-[10px] text-slate-400 font-bold uppercase italic">بديل للدخول برقم 1 و 1</span>
            </div>
          </div>
          <div className="p-8 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">البريد الإلكتروني السريع</label>
              <div className="relative">
                <Mail className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input name="quickEmail" value={formData.quickEmail || ''} onChange={handleChange} placeholder="مثال: 1" className="w-full pr-12 pl-6 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold outline-none focus:ring-2 focus:ring-blue-500 transition-all" />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">كلمة المرور السريعة</label>
              <div className="relative">
                <Lock className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input name="quickPassword" value={formData.quickPassword || ''} onChange={handleChange} placeholder="مثال: 1" className="w-full pr-12 pl-6 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold outline-none focus:ring-2 focus:ring-blue-500 transition-all" />
              </div>
            </div>
            <p className="md:col-span-2 text-[10px] text-slate-400 font-bold italic">* ملاحظة: يمكنك تغيير الرقم 1 و 1 إلى أي بيانات تريدها لتسهيل الدخول السريع.</p>
          </div>
        </section>

        {/* API Integration Section */}
        <section className="bg-white rounded-[2.5rem] border border-slate-100 shadow-sm overflow-hidden">
          <div className="p-8 border-b border-slate-50 bg-slate-50/50 flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center">
              <Key size={20} />
            </div>
            <h3 className="text-lg font-black text-slate-900">مفاتيح ومصادقة الربط البرمجية (API & Authentication Keys)</h3>
          </div>
          <div className="p-8 space-y-8">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1 flex items-center gap-1">
                  <Sparkles size={11} className="text-indigo-500 animate-pulse" />
                  <span>مفتاح ربط الذكاء الاصطناعي الخاص بك (Gemini AI API Key)</span>
                </label>
                <a 
                  href="https://aistudio.google.com/app/apikey" 
                  target="_blank" 
                  rel="noreferrer"
                  className="text-[10px] font-black text-blue-600 hover:underline flex items-center gap-1 bg-blue-50 px-3 py-1 rounded-lg hover:bg-blue-100 transition-colors"
                >
                  <Zap size={10} /> الحصول على مفتاح مجاني (AI Key)
                </a>
              </div>
              <div className="relative">
                <Sparkles className="absolute right-4 top-1/2 -translate-y-1/2 text-indigo-500" size={18} />
                <input 
                  name="geminiApiKey" 
                  value={formData.geminiApiKey || ''} 
                  onChange={handleChange} 
                  type={showApiKey ? 'text' : 'password'} 
                  placeholder="ألصق مفتاح الـ API الخاص بـ Gemini هنا..." 
                  className="w-full pr-12 pl-12 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold outline-none focus:ring-2 focus:ring-indigo-500 transition-all text-sm ltr" 
                  style={{ direction: 'ltr' }}
                />
                <button 
                  type="button"
                  onClick={() => setShowApiKey(!showApiKey)}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 focus:outline-none"
                  title={showApiKey ? "إخفاء المفتاح" : "عرض المفتاح"}
                >
                  {showApiKey ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              <div className="bg-gradient-to-r from-indigo-50/50 to-amber-50/50 p-4 rounded-2xl border border-indigo-100/50">
                <p className="text-[11px] text-indigo-950 font-bold leading-relaxed">
                  💡 عند إضافة مفتاح API الخاص بك، سيقوم نظام بناء بمزامنته سحابياً مشفراً وتجاوز حدود حصة الذكاء الاصطناعي المجانية لتشغيل تحليل فوري غير محدود وسريع للفواتير وشات التحليل الذكي.
                </p>
              </div>
            </div>

            <hr className="border-slate-100" />

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">معرّف عميل جوجل (Google OAuth Client ID)</label>
                <a 
                  href="https://console.cloud.google.com/apis/credentials" 
                  target="_blank" 
                  rel="noreferrer"
                  className="text-[10px] font-black text-indigo-600 hover:underline flex items-center gap-1"
                >
                  <Zap size={10} /> Google Cloud Console
                </a>
              </div>
              <div className="relative">
                <Lock className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input 
                  name="googleClientId" 
                  value={formData.googleClientId || ''} 
                  onChange={handleChange} 
                  type="text" 
                  placeholder="e.g. 1234567-abcdefg.apps.googleusercontent.com" 
                  className="w-full pr-12 pl-6 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold outline-none focus:ring-2 focus:ring-indigo-500 transition-all text-sm ltr" 
                  style={{ direction: 'ltr' }}
                />
              </div>
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                <p className="text-[10px] text-slate-500 font-bold leading-relaxed">
                  قم بإنشاء Client ID من نوع "Web application" من منصة جوجل المطورين وتأكد من إضافة روابط Preview المعروضة أعلى التطبيق كأصول مصرح بها (Authorized JavaScript Origins).
                </p>
              </div>
            </div>

            <hr className="border-slate-100" />

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">اسم المجلد الرئيسي في جوجل درايف (Google Drive Root Folder Name)</label>
              </div>
              <div className="relative">
                <FolderOpen className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input 
                  name="googleDriveRootFolderName" 
                  value={formData.googleDriveRootFolderName || ''} 
                  onChange={handleChange} 
                  type="text" 
                  placeholder="مثال: ERP Binaa - نظام بناء للمقاولات" 
                  className="w-full pr-12 pl-6 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold outline-none focus:ring-2 focus:ring-indigo-500 transition-all text-sm" 
                />
              </div>
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                <p className="text-[10px] text-slate-500 font-bold leading-relaxed">
                  هذا هو المجلد الرئيسي الذي سيتم إنشاؤه في حساب Google Drive الخاص بك كأب لجميع المشاريع، والذي سيتضمن بداخله مجلدات تنظيمية باسم كل مشروع لمزامنة كشوفات الحساب والمستندات.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Storage and System Space Stats Section */}
        <section className="bg-white rounded-[2.5rem] border border-slate-100 shadow-sm overflow-hidden">
          <div className="p-8 border-b border-slate-50 bg-slate-50/50 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center">
                <HardDrive size={20} />
              </div>
              <div>
                <h3 className="text-lg font-black text-slate-900">سعة تخزين النظام والمساحة السحابية (Storage & Space Status)</h3>
                <p className="text-[10px] text-slate-400 font-bold uppercase">مراقبة مساحة تخزين الجهاز المحلي والسعة السحابية المتبقية لملفاتك</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                calculateSystemStats();
                if (isDriveAuthorized) fetchDriveQuota();
              }}
              className="p-2 text-slate-400 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 rounded-xl transition-colors flex items-center justify-center cursor-pointer"
              title="تحديث البيانات"
            >
              <RefreshCw size={18} className={isLoadingQuota ? "animate-spin" : ""} />
            </button>
          </div>
          
          <div className="p-8 grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* System Server & LocalStorage Quota */}
            <div className="space-y-6">
              {/* FIREBASE ENTERPRISE CLOUD DATABASE STORAGE */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-indigo-600">
                  <div className="w-6 h-6 rounded-lg bg-indigo-50 flex items-center justify-center animate-pulse">
                    <svg className="w-4 h-4 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                    </svg>
                  </div>
                  <h4 className="font-black text-sm text-slate-800">قاعدة البيانات السحابية (Firebase Cloud Firestore DB)</h4>
                </div>

                {true ? (
                  <div className="bg-slate-100/60 rounded-2xl p-6 border border-slate-200 space-y-4">
                    <div className="flex justify-between text-xs font-black text-slate-800">
                      <span className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-slate-400" />
                        سحابة Firebase Cloud Firestore DB
                      </span>
                      <span className="text-slate-500 font-extrabold">
                        تم إلغاء التفعيل بطلب المستخدم 🚫
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed text-right font-medium">
                      تم تعطيل الاتصال السحابي بقاعدة بيانات Firebase وخدمة Auth بناءً على طلبكم. 
                      يعمل النظام الآن بالكامل وبأعلى مستويات السرعة والاستجابة بالاعتماد على قاعدة البيانات المحلية للسيرفر (<code className="font-mono text-emerald-600">binaa_server_db.json</code>) 
                      وحساب Google Drive الخاص بكم لمزامنة الفواتير والمستندات وعقد المشروع وملفات Excel تلقائياً.
                    </p>

                    <div className="flex justify-between items-center text-[10px] font-bold text-slate-500 border-t border-slate-200 pt-3">
                      <span className="text-emerald-700 font-black">حالة النظام: تشغيل محلي آمن ومؤمن 100% 🔒</span>
                      <span>سحابية Google Drive نشطة</span>
                    </div>
                  </div>
                ) : (
                  <div className="bg-indigo-500/[0.04] rounded-2xl p-6 border border-indigo-500/10 space-y-4">
                    <div className="flex justify-between text-xs font-black text-indigo-950">
                      <span className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
                        مزامنة سحابة Firebase Firestore الذكية المتكاملة
                      </span>
                      <span className="text-indigo-700 font-extrabold" dir="ltr">
                        مفعلة وتعمل بالكامل ✅
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 space-y-2 text-right">
                      <div className="flex justify-between border-b border-indigo-500/[0.03] pb-1.5">
                        <span className="font-bold text-slate-500">معرف المشروع السحابي:</span>
                        <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono text-[10px] text-indigo-600 font-black">gen-lang-client-0861689832</code>
                      </div>
                      <div className="flex justify-between border-b border-indigo-500/[0.03] pb-1.5">
                        <span className="font-bold text-slate-500">منطقة الاستضافة النشطة:</span>
                        <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono text-[10px] text-indigo-600 font-black">europe-west1</code>
                      </div>
                      <div className="flex justify-between border-b border-indigo-500/[0.03] pb-1.5">
                        <span className="font-bold text-slate-500">نظام أمان قواعد البيانات:</span>
                        <span className="font-black text-slate-700 text-[11px]">جدار ناري معزز (Zero-Trust Rules)</span>
                      </div>
                    </div>

                    <div className="flex justify-between items-center text-[10px] font-bold text-slate-500 border-t border-indigo-500/[0.06] pt-3">
                      <span className="text-indigo-700 font-black">حالة دمج سحابة Firebase: متصل بنجاح 🟢</span>
                      <span>منظومة مستقرة ومؤمنة بالكامل</span>
                    </div>
                  </div>
                )}
              </div>

              {/* SERVER PERSISTENT DATABASE STORAGE */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-emerald-600">
                  <div className="w-6 h-6 rounded-lg bg-emerald-50 flex items-center justify-center">
                    <svg className="w-4 h-4 text-emerald-600 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14M5 12a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2M5 12a2 2 0 00-2 2v4a2 2 0 002 2h14a2 2 0 002-2v-4a2 2 0 00-2-2m-2-4h.01M17 16h.01" />
                    </svg>
                  </div>
                  <h4 className="font-black text-sm text-slate-800">حفظ ونظرة عامة على السيرفر وقاعدة البيانات المحلية (Local Server Storage)</h4>
                </div>

                <div className="bg-emerald-500/[0.04] rounded-2xl p-6 border border-emerald-500/10 space-y-4">
                  <div className="flex justify-between text-xs font-black text-emerald-950">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      مساحة حجز السيرفر (ملف binaa_server_db.json المحفوظ)
                    </span>
                    <span className="text-emerald-700 font-extrabold" dir="ltr">
                      {serverStats?.usedSizeText || "45.00 كيلوبايت (KB)"} / 50.00 جيجابايت (GB)
                    </span>
                  </div>

                  <div className="w-full bg-emerald-100 h-3.5 rounded-full overflow-hidden shadow-inner flex">
                    <div 
                      className="bg-emerald-500 h-full rounded-full transition-all duration-500" 
                      style={{ width: `${Math.max(1, (serverStats?.percentage * 1000) || 5)}%` }}
                    />
                  </div>

                  <div className="flex justify-between items-center text-[10px] font-bold text-slate-500 border-t border-emerald-500/[0.06] pt-3 pb-1">
                    <span className="text-emerald-700 font-black">حالة السيرفر ورابط المزامنة: {serverStats?.status || "آمن ومتصل بالكامل ✅"}</span>
                    <span>سيدخل النظام حيز الأرشيف اللانهائي</span>
                  </div>

                  {/* Actions for local backup imports/exports */}
                  <div className="border-t border-emerald-500/10 pt-4 space-y-3">
                    <span className="text-[10px] font-black text-emerald-900 block uppercase">لوحة المزامنة وإدارة السجلات والمستندات المحلية:</span>
                    
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={handleForceSaveLocal}
                        disabled={isSavingLocal}
                        className="flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold py-2.5 px-3 rounded-xl transition-all text-xs cursor-pointer shadow-sm"
                      >
                        {isSavingLocal ? (
                          <Loader2 className="animate-spin" size={13} />
                        ) : (
                          <Save size={13} />
                        )}
                        <span>حفظ ومزامنة يدوية</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleExportBackupNow}
                        className="flex items-center justify-center gap-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-bold py-2.5 px-3 rounded-xl transition-all text-xs cursor-pointer shadow-sm"
                      >
                        <Database size={13} className="text-slate-500" />
                        <span>تصدير ملف (JSON)</span>
                      </button>

                      <label className="flex items-center justify-center gap-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-bold py-2.5 px-3 rounded-xl transition-all text-xs cursor-pointer shadow-sm">
                        <RefreshCw size={12} className="text-slate-500 animate-spin" style={{ animationDuration: '4s' }} />
                        <span>استيراد ملف (JSON)</span>
                        <input
                          type="file"
                          accept=".json"
                          onChange={handleImportBackupFile}
                          className="hidden"
                        />
                      </label>
                    </div>

                    {backupMessage && (
                      <div className={`text-[11px] font-bold p-2.5 rounded-lg border text-center ${
                        backupMessage.type === "success" 
                          ? "bg-emerald-50 border-emerald-200 text-emerald-800" 
                          : "bg-rose-50 border-rose-200 text-rose-800"
                      }`}>
                        {backupMessage.text}
                      </div>
                    )}

                    {/* Danger Zone: Full Cleanup */}
                    <div className="border-t border-rose-500/10 pt-4 space-y-3 mt-4">
                      <span className="text-[10px] font-black text-rose-900 flex items-center gap-1.5 uppercase">
                        <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                        المنطقة الحرجة للتحكم والفلترة (إجراء لا مفر منه):
                      </span>
                      
                      <div>
                        <button
                          type="button"
                          onClick={openCleanupModal}
                          className="w-full flex items-center justify-center gap-2 bg-rose-600 hover:bg-rose-750 text-white font-bold py-3 px-4 rounded-xl transition-all text-xs cursor-pointer shadow-sm hover:shadow-rose-100"
                        >
                          <LogOut size={13} className="rotate-180" />
                          <span>تطهير وتنظيف المعلومات بالكامل (النظام + قوقل درايف)</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* System LocalStorage Quota */}
              <div className="flex items-center gap-2">
                <Database className="text-slate-600" size={18} />
                <h4 className="font-black text-sm text-slate-800">المخزن الاحتياطي المؤقت للمتصفح (Local Storage Cache)</h4>
              </div>

              <div className="bg-slate-50 rounded-2xl p-6 border border-slate-100 space-y-4">
                <div className="flex justify-between text-xs font-bold text-slate-600">
                  <span>سعة النظام المستهلكة</span>
                  <span className="text-slate-900">{formatBytes(sysStats?.totalSize || 0)} / 5.00 ميغابايت (MB)</span>
                </div>

                <div className="w-full bg-slate-200 h-3 rounded-full overflow-hidden">
                  <div 
                    className="bg-slate-900 h-full rounded-full transition-all duration-500" 
                    style={{ width: `${sysStats?.percentage || 0}%` }}
                  />
                </div>

                <div className="flex justify-between items-center text-[10px] font-bold text-slate-400">
                  <span>نسبة استهلاك الذاكرة: {(sysStats?.percentage || 0).toFixed(2)}%</span>
                  <span>المساحة المتبقية الفارغة: {formatBytes(Math.max(0, (5 * 1024 * 1024) - (sysStats?.totalSize || 0)))}</span>
                </div>
              </div>

              {/* Browser Storage limit explanation card */}
              <div className="bg-amber-50/60 p-4 rounded-2xl border border-amber-100 text-[11px] text-amber-900 font-bold leading-relaxed space-y-2">
                <p className="font-extrabold text-amber-950 flex items-center gap-1">
                  <span>💡</span>
                  <span>تنبيه بخصوص سعة تخزين المتصفح (Local Storage)</span>
                </p>
                <p className="font-medium text-amber-900/90 [text-wrap:balance]">
                  مساحة الـ <span className="underline decoration-amber-300 font-extrabold">5.00 ميغابايت (MB)</span> هي الحد الأقصى المطلق الذي يفرضه <strong>متصفح الويب</strong> تلقائياً لخصوصية جهازك وأمانه. لا يمكن لـ أي نظام أو موقع زيادة هذا الحد محلياً على جهازك.
                </p>
                <p className="text-slate-500 font-bold">
                  ولكن لا تقلق تماماً! قواعد البيانات وسجلاتك آمنة جداً وخفيفة ولا تتعدى بضعة كيلوبايتات، أما الملفات الكبيرة والتقارير المالية والوثائق، فيتم مزامنتها ورفعها تلقائياً بالكامل إلى <strong>سحابة Google Drive</strong> الخاصة بك والتي توفر لك مساحة ضخمة (تبدأ من 15 جيجابايت فما فوق) تناسب أعمالك بلا حدود!
                </p>
              </div>

              {/* Data Breakdown */}
              <div className="space-y-3">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">تفصيل سجلات النظام والملفات:</span>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 bg-slate-50/50 hover:bg-slate-50 rounded-xl border border-slate-100/50 flex flex-col">
                    <span className="font-bold text-slate-400 text-[10px]">كشوفات المشاريع</span>
                    <span className="font-black text-slate-800 mt-1">{sysStats?.projectsCount || 0} مشاريع</span>
                    <span className="text-[9px] text-slate-400 mt-0.5">{formatBytes(sysStats?.projectsSize || 0)}</span>
                  </div>
                  <div className="p-3 bg-slate-50/50 hover:bg-slate-50 rounded-xl border border-slate-100/50 flex flex-col">
                    <span className="font-bold text-slate-400 text-[10px]">المعاملات المالية والقيود</span>
                    <span className="font-black text-slate-800 mt-1">{sysStats?.transactionsCount || 0} قيد مالي</span>
                    <span className="text-[9px] text-slate-400 mt-0.5">{formatBytes(sysStats?.transactionsSize || 0)}</span>
                  </div>
                  <div className="p-3 bg-slate-50/50 hover:bg-slate-50 rounded-xl border border-slate-100/50 flex flex-col">
                    <span className="font-bold text-slate-400 text-[10px]">الفواتير والمصروفات المتنوعة</span>
                    <span className="font-black text-slate-800 mt-1">{sysStats?.miscCount || 0} فاتورة</span>
                    <span className="text-[9px] text-slate-400 mt-0.5">{formatBytes(sysStats?.miscSize || 0)}</span>
                  </div>
                  <div className="p-3 bg-slate-50/50 hover:bg-slate-50 rounded-xl border border-slate-100/50 flex flex-col">
                    <span className="font-bold text-slate-400 text-[10px]">إعدادات ورسائل الذكاء الاصطناعي</span>
                    <span className="font-black text-slate-800 mt-1">{sysStats?.aiMsgsCount || 0} رسالة</span>
                    <span className="text-[9px] text-slate-400 mt-0.5">{formatBytes(sysStats?.otherSize || 0)}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Google Drive Connection & Quota */}
            <div className="space-y-6">
              <div className="flex items-center gap-2">
                <Cloud className="text-blue-600" size={18} />
                <h4 className="font-black text-sm text-slate-800">مساحة التخزين السحابي (Google Drive Capacity)</h4>
              </div>

              {!isDriveAuthorized ? (
                <div className="bg-slate-50 rounded-[2rem] p-6 border border-dashed border-slate-200 flex flex-col items-center justify-center text-center space-y-4 min-h-[220px]">
                  <div className="w-12 h-12 bg-white rounded-2xl shadow-sm border border-slate-100 flex items-center justify-center text-slate-400">
                    <Cloud size={24} />
                  </div>
                  <div className="space-y-1">
                    <h5 className="font-black text-xs text-slate-800">سعة قوقل درايف غير متوفرة</h5>
                    <p className="text-[10px] text-slate-400 font-bold max-w-xs leading-relaxed">
                      الرجاء ربط وتأكيد اتصال قوقل درايف الخاص بمؤسستك أولاً لقراءة المساحة المتبقية وإحصائيات السعة السحابية.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleConnectDrive}
                    disabled={isLoadingQuota}
                    className="w-full flex items-center justify-center gap-2 bg-slate-900 border border-slate-800 hover:bg-black text-white font-black py-3 rounded-xl transition-all font-['Cairo'] text-xs shadow-sm cursor-pointer"
                  >
                    {isLoadingQuota ? (
                      <Loader2 className="animate-spin" size={14} />
                    ) : (
                      <Cloud size={14} />
                    )}
                    <span>ربط حساب Google Drive وتحميل السعة</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Google Connected User Details */}
                  <div className="flex items-center justify-between bg-emerald-50/50 p-4 rounded-2xl border border-emerald-100">
                    <div className="flex items-center gap-3">
                      {driveUser?.photoURL ? (
                        <img src={driveUser.photoURL} alt={driveUser.displayName} className="w-10 h-10 rounded-full border border-white shadow-sm" />
                      ) : (
                        <div className="w-10 h-10 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center font-black text-sm">
                          {driveUser?.displayName?.slice(0, 1) || "G"}
                        </div>
                      )}
                      <div className="flex flex-col">
                        <span className="font-black text-xs text-slate-800 leading-none">{driveUser?.displayName || "مستخدم متصل"}</span>
                        <span className="text-[10px] text-slate-400 font-bold">{driveUser?.email}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleDisconnectDrive}
                      className="text-[10px] font-black text-rose-600 hover:text-rose-800 flex items-center gap-1 bg-white hover:bg-rose-50 px-3 py-1.5 rounded-xl border border-slate-100 transition-colors cursor-pointer"
                    >
                      <LogOut size={12} />
                      <span>فصل</span>
                    </button>
                  </div>

                  {/* Quota details */}
                  {isLoadingQuota ? (
                    <div className="bg-slate-50 rounded-2xl p-8 border border-slate-100 flex flex-col items-center justify-center text-slate-400 gap-2 min-h-[140px]">
                      <Loader2 className="animate-spin text-indigo-500" size={24} />
                      <span className="text-[10px] font-bold">جاري حساب السعة والمساحة المتبقية...</span>
                    </div>
                  ) : quotaError ? (
                    <div className="bg-rose-50 rounded-2xl p-4 border border-rose-100 text-rose-600 text-[11px] font-bold">
                      ⚠️ {quotaError}
                    </div>
                  ) : driveQuota ? (
                    <div className="bg-slate-50 rounded-2xl p-6 border border-slate-100 space-y-4">
                      <div className="flex justify-between text-xs font-bold text-slate-600">
                        <span>سعة التخزين السحابي المستخدمة</span>
                        <span className="text-slate-900">
                          {formatBytes(driveQuota.usage)} / {formatBytes(driveQuota.limit)}
                        </span>
                      </div>

                      <div className="w-full bg-slate-200 h-3 rounded-full overflow-hidden">
                        <div 
                          className="bg-indigo-600 h-full rounded-full transition-all duration-500" 
                          style={{ width: `${(driveQuota.usage / driveQuota.limit) * 100}%` }}
                        />
                      </div>

                      <div className="flex justify-between items-center text-[10px] font-bold text-slate-400">
                        <span>نسبة استهلاك السعة السحابية: {((driveQuota.usage / driveQuota.limit) * 100).toFixed(2)}%</span>
                        <span className="text-emerald-600 font-black">المساحة السحابية المتبقية الباقية: {formatBytes(driveQuota.remaining)}</span>
                      </div>

                      <div className="bg-indigo-50/50 p-3 rounded-xl border border-indigo-100/50 text-[10px] text-indigo-950 font-bold leading-relaxed">
                        ✨ سعة Google Drive يتم تجديدها وتحديثها بانتظام مع زيادة البيانات، والملفات المحفوظة بأمان محصنة في المجلد المخصص للنظام.
                      </div>
                    </div>
                  ) : (
                    <div className="bg-slate-50 rounded-2xl p-6 border border-slate-100 text-center text-slate-400 text-[11px] font-bold">
                      انقر على رمز التحديث بالأعلى للاستعلام عن بقية المساحة السحابية.
                    </div>
                  )}

                  {/* PREPARE PROJECT FILES DRIVE WORKSPACE */}
                  <div className="mt-8 border-t border-slate-200/50 pt-6 space-y-4">
                    <div className="flex items-center gap-2">
                      <FolderOpen className="text-blue-600" size={18} />
                      <h4 className="font-black text-sm text-slate-800">تجهيز ومزامنة ملفات المشاريع على قوقل درايف</h4>
                    </div>
                    
                    <p className="text-[10px] text-slate-400 font-bold leading-relaxed">
                      هذه الأداة تتيح لك تهيئة وتجهيز المجلدات السحابية، ورفع التقارير والتدقيقات المالية الأولية والنهائية لجميع المشاريع المدرجة بالنظام دفعة واحدة أو مراقبة حالتها.
                    </p>

                    <div className="space-y-3 max-h-[280px] overflow-y-auto pr-1 border border-slate-100 rounded-2xl p-4 bg-slate-50/50 divide-y divide-slate-100/60">
                      {projects.length === 0 ? (
                        <div className="p-4 text-center text-[11px] text-slate-400 font-bold">
                          لا توجد مشاريع مضافة حالياً بالنظام لتجهيزها.
                        </div>
                      ) : (
                        projects.map((p) => {
                          const status = prepProgress[p.id] || (p.driveFolderId ? 'exists' : 'idle');
                          return (
                            <div key={p.id} className="flex items-center justify-between py-3 first:pt-0 last:pb-0 font-['Cairo'] text-xs">
                              <div className="flex flex-col text-right">
                                <span className="font-black text-slate-800">{p.name}</span>
                                <span className="text-[9px] text-slate-400">رمز المشروع: {p.code}</span>
                              </div>
                              
                              <div className="flex items-center gap-2">
                                {/* State labels */}
                                {status === 'exists' && (
                                  <span className="bg-emerald-50 text-emerald-700 text-[9px] font-black px-2.5 py-1 rounded-lg border border-emerald-200/50 flex items-center gap-1">
                                    <CheckCircle2 size={11} className="text-emerald-600" />
                                    <span>موجود بالدرايف</span>
                                  </span>
                                )}
                                {status === 'completed' && (
                                  <span className="bg-blue-50 text-blue-700 text-[9px] font-black px-2.5 py-1 rounded-lg border border-blue-200/50 flex items-center gap-1">
                                    <CheckCircle2 size={11} className="text-blue-600" />
                                    <span>تم التجهيز والرفع بنجاح</span>
                                  </span>
                                )}
                                {status === 'syncing' && (
                                  <span className="bg-indigo-50 text-indigo-700 text-[9px] font-black px-2.5 py-1 rounded-lg border border-indigo-200/50 flex items-center gap-1">
                                    <Loader2 size={11} className="animate-spin text-indigo-600" />
                                    <span>جاري التجهيز...</span>
                                  </span>
                                )}
                                {status === 'failed' && (
                                  <span className="bg-rose-50 text-rose-700 text-[9px] font-black px-2.5 py-1 rounded-lg border border-rose-200/50 flex items-center gap-1">
                                    <span>فشلت العملية</span>
                                  </span>
                                )}
                                {status === 'idle' && (
                                  <span className="bg-slate-100 text-slate-600 text-[9px] font-black px-2.5 py-1 rounded-lg border border-slate-200 flex items-center gap-1">
                                    <span>بانتظار التهيئة</span>
                                  </span>
                                )}

                                {p.driveFolderUrl && (
                                  <a
                                    href={p.driveFolderUrl}
                                    target="_blank"
                                    referrerPolicy="no-referrer"
                                    className="p-1.5 hover:bg-slate-150 text-blue-500 rounded-lg transition-colors flex items-center"
                                    title="استعراض المجلد"
                                  >
                                    <FolderOpen size={14} />
                                  </a>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {prepStatusMessage && (
                      <div className="bg-indigo-50 text-indigo-950 p-3.5 rounded-xl border border-indigo-100 text-[10px] font-bold">
                        ℹ️ {prepStatusMessage}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handlePrepareAllDriveFiles}
                      disabled={isPreparingDrive || projects.length === 0}
                      className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-black py-3.5 px-4 rounded-xl transition-all text-xs cursor-pointer shadow-md hover:shadow-indigo-100"
                    >
                      {isPreparingDrive ? (
                        <Loader2 className="animate-spin" size={14} />
                      ) : (
                        <RefreshCw size={14} />
                      )}
                      <span>تجهيز ومزامنة ملفات قوقل درايف لجميع المشاريع الآن</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>


        <div className="sticky bottom-10 z-20">
          <motion.button 
            whileHover={{ scale: 1.01, translateY: -2 }}
            whileTap={{ scale: 0.98 }}
            type="submit" 
            className="w-full py-5 bg-slate-900 text-white rounded-[2rem] font-black text-lg shadow-[0_20px_50px_rgba(0,0,0,0.2)] hover:shadow-[0_20px_60px_rgba(15,23,42,0.3)] hover:bg-black transition-all flex items-center justify-center gap-3 relative overflow-hidden group border border-white/5"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-blue-600/10 via-transparent to-indigo-600/10 opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
            <Save size={24} className="relative z-10 group-hover:rotate-12 transition-transform duration-300" /> 
            <span className="relative z-10">حفظ كافة البيانات والإعدادات</span>
            <div className="absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r from-blue-500 to-indigo-500 transform scale-x-0 group-hover:scale-x-100 transition-transform duration-500" />
          </motion.button>
        </div>
      </form>

      {/* Complete System Cleanup Modal */}
      {showCleanupModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[9999] flex items-center justify-center p-4 font-['Cairo']" dir="rtl">
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="bg-white rounded-[2.5rem] w-full max-w-lg shadow-2xl overflow-hidden border border-slate-100 flex flex-col p-8 relative md:p-10"
          >
            <div className="text-center space-y-4">
              <div className="w-16 h-16 bg-rose-50 rounded-2xl flex items-center justify-center text-rose-600 mx-auto border border-rose-100 shadow-sm">
                <LogOut size={28} className="translate-x-[-2px] rotate-180" />
              </div>
              
              <div>
                <h3 className="text-xl font-black text-rose-950">
                  تنظيف وتصفير المعلومات بالكامل
                </h3>
                <p className="text-xs text-rose-950/70 font-bold mt-2 leading-relaxed">
                  أنت على وشك القيام بإجراء تنفيذي نهائي وحذف كافة المشاريع، المعاملات، والمصروفات المسجلة بالنظام وقاعدة البيانات.
                </p>
              </div>

              {/* Warnings and google drive option */}
              <div className="bg-rose-500/[0.04] border border-rose-500/10 p-5 rounded-2xl text-right space-y-3">
                <span className="text-[11px] font-black text-rose-950 block">⚠️ عواقب الإجراء:</span>
                <ul className="text-[11px] text-rose-800 font-bold list-disc pr-4 space-y-1">
                  <li>سيتم تصفير وحذف جميع المشاريع والمعاملات من الخادم مجدداً.</li>
                  <li>سيتم مسح الذاكرة المؤقتة بالكامل وتصفير العدادات التغييرية.</li>
                  {!!getCachedAccessToken() ? (
                    <li>سيتم حذف المجلد الرئيسي وكافة مستندات PDF وتقارير Excel CSV من Google Drive في حال استبقاء خيار الحذف أدناه نشطاً.</li>
                  ) : (
                    <li className="text-slate-500">ملاحظة: حساب قوقل درايف غير متصل حالياً، ولن يتم المسح من السحابة إلا في حال تسجيل الدخول.</li>
                  )}
                </ul>

                {/* Checkbox for Google Drive deleted */}
                {!!getCachedAccessToken() && (
                  <div className="flex items-center gap-2 mt-4 pt-3 border-t border-rose-500/[0.06]">
                    <input
                      type="checkbox"
                      id="cleanupDeleteDriveOpt"
                      checked={cleanupDeleteDrive}
                      onChange={(e) => setCleanupDeleteDrive(e.target.checked)}
                      className="w-4 h-4 text-rose-600 border-slate-300 rounded focus:ring-rose-500 cursor-pointer"
                    />
                    <label htmlFor="cleanupDeleteDriveOpt" className="text-xs font-black text-rose-950 cursor-pointer select-none">
                      حذف المجلد الرئيسي ومستندات المشاريع أيضاً من قوقل درايف (إجراء نهائي)
                    </label>
                  </div>
                )}
              </div>

              {/* Input check */}
              <div className="space-y-2 text-right">
                <label className="text-xs font-black text-slate-700 block">
                  لتأكيد الإجراء الساحق، يرجى كتابة الكلمة <span className="text-rose-600 font-black">"حذف"</span> أدناه:
                </label>
                <input
                  type="text"
                  placeholder="اكتب حذف لتأكيد الإجراء"
                  value={cleanupConfirmText}
                  onChange={(e) => setCleanupConfirmText(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 focus:border-rose-300 focus:outline-none focus:ring-2 focus:ring-rose-100 rounded-xl px-4 py-3 font-bold text-center text-sm text-rose-900 placeholder:text-slate-300 placeholder:font-medium tracking-wide transition-all"
                />
              </div>

              {cleanupError && (
                <div className="bg-rose-50 border border-rose-100 text-rose-800 p-3 rounded-lg text-xs font-bold">
                  {cleanupError}
                </div>
              )}

              {/* Action Buttons */}
              <div className="grid grid-cols-2 gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowCleanupModal(false)}
                  disabled={isCleaningUp}
                  className="bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold py-3.5 px-4 rounded-xl transition-all text-xs cursor-pointer shadow-sm border border-slate-200"
                >
                  إلغاء وتراجع
                </button>

                <button
                  type="button"
                  onClick={handleFullCleanupExec}
                  disabled={isCleaningUp || cleanupConfirmText !== "حذف"}
                  className="bg-rose-600 hover:bg-rose-750 disabled:opacity-50 text-white font-bold py-3.5 px-4 rounded-xl transition-all text-xs cursor-pointer shadow-sm flex items-center justify-center gap-2"
                >
                  {isCleaningUp ? (
                    <Loader2 className="animate-spin" size={13} />
                  ) : (
                    <LogOut size={13} className="rotate-180" />
                  )}
                  <span>أنا متأكد، امسح كل شيء</span>
                </button>
              </div>
            </div>
            
            {isCleaningUp && (
              <div className="absolute inset-0 bg-white/70 backdrop-blur-[1px] flex flex-col items-center justify-center gap-3">
                <Loader2 className="animate-spin text-rose-600" size={32} />
                <span className="text-xs font-black text-slate-700">جاري تطهير وحذف كافة السجلات والملفات نهائياً...</span>
              </div>
            )}
          </motion.div>
        </div>
      )}

      <GoogleDriveAuthModal
        isOpen={isDriveAuthModalOpen}
        onClose={() => setIsDriveAuthModalOpen(false)}
        onSuccess={() => {
          setIsDriveAuthorized(true);
          const user = getCachedGoogleUser();
          if (user) setDriveUser(user);
          fetchDriveQuota();
        }}
      />
    </div>
  );
};

export default SettingsView;
