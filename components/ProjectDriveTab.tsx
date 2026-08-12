import React, { useState, useEffect } from "react";
import { Project, Transaction } from "../types";
import { 
  googleSignInForDrive, 
  googleDriveLogout, 
  getCachedAccessToken, 
  getCachedGoogleUser 
} from "../services/googleAuth";
import { GoogleDriveAuthModal } from "./GoogleDriveAuthModal";
import { 
  getOrCreateProjectFolder, 
  syncProjectLedgerToFolder, 
  syncProjectExcelSheetToFolder,
  uploadFileToFolder,
  getValidProjectFolderId,
  clearProjectExcelSheetInFolder
} from "../services/googleDriveService";
import { 
  Cloud, 
  CloudRain, 
  FolderSync, 
  RefreshCw, 
  FolderOpen, 
  ExternalLink, 
  CheckCircle2, 
  AlertTriangle, 
  User, 
  Server, 
  History, 
  Upload, 
  FileText,
  Loader2,
  Lock,
  ArrowUpRight,
  Sparkles,
  Link,
  Trash2
} from "lucide-react";

interface Props {
  project: Project;
  transactions: Transaction[];
  onUpdateProject: (project: Project) => void;
  onDeleteTransaction?: (id: string) => void;
}

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  createdTime: string;
  webViewLink?: string;
}

/**
 * ProjectDriveTab - A premium full-featured workspace component linking Google Drive
 * folder specifically structured for the chosen project.
 */
export const ProjectDriveTab: React.FC<Props> = ({ project, transactions, onUpdateProject, onDeleteTransaction }) => {
  const [isAuthorized, setIsAuthorized] = useState<boolean>(false);
  const [googleUser, setGoogleUser] = useState<any>(null);
  const [isConnecting, setIsConnecting] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [isLoadingFiles, setIsLoadingFiles] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [successMessage, setSuccessMessage] = useState<string>("");

  // Get current transactions for this project only
  const projectTransactions = transactions.filter((t) => t.projectId === project.id);

  // Check auth on load
  useEffect(() => {
    const token = getCachedAccessToken();
    const user = getCachedGoogleUser();
    if (token && user) {
      setIsAuthorized(true);
      setGoogleUser(user);
    }
  }, []);

  // Fetch files in the folder when folder is linked and authorized
  useEffect(() => {
    if (isAuthorized && project.driveFolderId) {
      fetchFolderFiles();
    }
  }, [isAuthorized, project.driveFolderId]);

  const fetchFolderFiles = async () => {
    if (!project.driveFolderId) return;
    setIsLoadingFiles(true);
    setErrorMessage("");

    try {
      const token = getCachedAccessToken();
      const folderId = await getValidProjectFolderId(project.name, project.driveFolderId);
      const folderUrl = `https://drive.google.com/drive/folders/${folderId}`;

      if (folderId !== project.driveFolderId) {
        onUpdateProject({
          ...project,
          driveFolderId: folderId,
          driveFolderUrl: folderUrl,
        });
        return;
      }

      const query = `'${folderId}' in parents and trashed = false`;
      const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
        query
      )}&fields=files(id,name,mimeType,createdTime,webViewLink)&orderBy=createdTime desc`;

      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error("فشل استدعاء ملفات جوجل درايف. ربما انتهت صلاحية الجلسة.");
      }

      const data = await response.json();
      setFiles(data.files || []);
    } catch (err: any) {
      console.error("Error loading files from Drive:", err);
      // If unauthorized status or failed auth, disconnect
      if (err?.message?.includes("Bearer") || err?.message?.includes("401")) {
        handleDisconnect();
      }
    } finally {
      setIsLoadingFiles(false);
    }
  };

  const [isDriveAuthModalOpen, setIsDriveAuthModalOpen] = useState<boolean>(false);

  const handleConnect = () => {
    setIsDriveAuthModalOpen(true);
  };

  const handleDisconnect = async () => {
    try {
      await googleDriveLogout();
    } catch (e) {
      console.error(e);
    }
    setIsAuthorized(false);
    setGoogleUser(null);
    setFiles([]);
  };

  /**
   * Automatically creates a dedicated Google Drive folder structure for the project and synces ledger data.
   */
  const handleLinkProjectFolder = async () => {
    setIsSyncing(true);
    setErrorMessage("");
    try {
      // 1. Find or create/validate Drive Folder for project
      const folderId = await getValidProjectFolderId(project.name, project.driveFolderId);
      const folderUrl = `https://drive.google.com/drive/folders/${folderId}`;

      // 2. Perform initial ledger export
      const mergedTx = await syncProjectExcelSheetToFolder(folderId, project.name, projectTransactions);
      await syncProjectLedgerToFolder(folderId, project.name, mergedTx);

      // 3. Update parent state
      onUpdateProject({
        ...project,
        driveFolderId: folderId,
        driveFolderUrl: folderUrl,
      });

      setSuccessMessage(`تم إنشاء ومزامنة مجلد خاص للمشروع باسم [بناء - ${project.name}] وكشف الميزانية بنجاح!`);
      setTimeout(() => setSuccessMessage(""), 5000);
    } catch (err: any) {
      console.error("Failed to link drive folder:", err);
      setErrorMessage("تعذر إنشاء مجلد المشروع في جوجل درايف: " + (err.message || err));
    } finally {
      setIsSyncing(false);
    }
  };

  /**
   * Syncs the project financial ledger transactions report to Google Drive folder
   */
  const handleSyncLedgerNow = async () => {
    setIsSyncing(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const folderId = await getValidProjectFolderId(project.name, project.driveFolderId);
      const folderUrl = `https://drive.google.com/drive/folders/${folderId}`;

      const mergedTx = await syncProjectExcelSheetToFolder(folderId, project.name, projectTransactions);
      await syncProjectLedgerToFolder(folderId, project.name, mergedTx);

      onUpdateProject({
        ...project,
        driveFolderId: folderId,
        driveFolderUrl: folderUrl,
      });

      setSuccessMessage("تم تحديث كشف الميزانية والحالة المالية للمشروع بصيغة النص وExcel في Google Drive بنجاح.");
      setTimeout(() => setSuccessMessage(""), 4500);
      await fetchFolderFiles();
    } catch (err: any) {
      console.error("Ledger sync fail:", err);
      setErrorMessage("تعذر تحديث كشف الحساب في الدرايف: " + (err.message || err));
    } finally {
      setIsSyncing(false);
    }
  };

  const [isClearingExcel, setIsClearingExcel] = useState<boolean>(false);
  const [showConfirmClear, setShowConfirmClear] = useState<boolean>(false);

  /**
   * Clears the Excel transactions data inside Google Drive folder for this project.
   */
  const handleClearProjectExcel = async () => {
    if (!project.driveFolderId) return;
    setIsClearingExcel(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const folderId = await getValidProjectFolderId(project.name, project.driveFolderId);
      await clearProjectExcelSheetInFolder(folderId, project.name);

      if (onDeleteTransaction && projectTransactions.length > 0) {
        projectTransactions.forEach((t) => {
          onDeleteTransaction(t.id);
        });
      }

      setSuccessMessage("تم حذف كافة البيانات والتحليلات من جدول الإكسل السحابي والمحلي لهذا المشروع بنجاح.");
      setTimeout(() => setSuccessMessage(""), 5000);
      setShowConfirmClear(false);
      await fetchFolderFiles();
    } catch (err: any) {
      console.error("Clear Excel error:", err);
      setErrorMessage("تعذر مسح بيانات الإكسل السحابية: " + (err.message || err));
    } finally {
      setIsClearingExcel(false);
    }
  };

  /**
   * Direct manual attachment uploading to project folder
   */
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    setIsSyncing(true);
    setErrorMessage("");
    try {
      const folderId = await getValidProjectFolderId(project.name, project.driveFolderId);
      const folderUrl = `https://drive.google.com/drive/folders/${folderId}`;

      const reader = new FileReader();
      reader.onload = async (event) => {
        const base64 = event.target?.result as string;
        try {
          await uploadFileToFolder(
            folderId,
            `مستند_${Date.now()}_${file.name}`,
            file.type || "application/octet-stream",
            base64
          );

          onUpdateProject({
            ...project,
            driveFolderId: folderId,
            driveFolderUrl: folderUrl,
          });

          setSuccessMessage(`تم رفع الملف [${file.name}] إلى قوقل درايف وحفظه بأمان.`);
          setTimeout(() => setSuccessMessage(""), 4500);
          fetchFolderFiles();
        } catch (uploadErr: any) {
          setErrorMessage("فشل رفع الملف لغوغل درايف: " + uploadErr.message);
        } finally {
          setIsSyncing(false);
        }
      };
      reader.readAsDataURL(file);
    } catch (err: any) {
      setErrorMessage("تعذر قراءة الملحق وتحويله.");
      setIsSyncing(false);
    }
  };

  return (
    <div className="bg-white rounded-[2.5rem] border border-slate-150 p-8 shadow-sm space-y-8 font-['Cairo'] animate-in fade-in duration-300">
      
      {/* Tab Banner */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-100 pb-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center shadow-inner">
            <Cloud size={28} className={isAuthorized ? "animate-pulse" : ""} />
          </div>
          <div>
            <h3 className="text-xl font-black text-slate-900 flex items-center gap-2">
              الأرشفة والمزامنة مع Google Drive
              <span className="text-[10px] uppercase font-bold text-blue-500 tracking-wider bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-100 flex items-center gap-1">
                <Sparkles size={10} className="text-yellow-600 fill-yellow-500" /> ميزة سحابية ذكية
              </span>
            </h3>
            <p className="text-xs text-slate-400 font-bold mt-1">
              ربط القيود، الإيرادات والملفات بشكل منظم وتلقائي داخل سحابة قوقل درايف الخاصة بمشروعك
            </p>
          </div>
        </div>

        {/* Global Connection Trigger */}
        <div className="flex items-center gap-3">
          {isAuthorized ? (
            <div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-2.5 px-4 flex items-center gap-3 shadow-xs">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              </span>
              <div className="text-right">
                <p className="text-[9px] font-black text-slate-400 leading-none mb-1">متصل سحابياً</p>
                <p className="text-[10px] font-bold text-emerald-800 leading-none font-mono">
                  {googleUser?.email || "Google Connected"}
                </p>
              </div>
              <button 
                onClick={handleDisconnect}
                className="text-[10px] font-black bg-rose-50 hover:bg-rose-100 text-rose-600 px-3 py-1.5 rounded-xl transition-all mr-2 cursor-pointer"
              >
                قطع الاتصال
              </button>
            </div>
          ) : (
            <button 
              onClick={handleConnect}
              disabled={isConnecting}
              className="px-6 py-3.5 bg-slate-900 hover:bg-black text-white rounded-2xl font-black text-xs flex items-center gap-2 shadow-lg transition-transform hover:scale-102 cursor-pointer active:scale-98 disabled:opacity-50"
            >
              {isConnecting ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Cloud size={16} />
              )}
              <span>ربط حساب Google Drive للمؤسسة</span>
            </button>
          )}
        </div>
      </div>

      {/* Message Notifications */}
      {errorMessage && (
        <div className="p-4 bg-rose-50 border border-rose-100 text-sm text-rose-700 font-bold rounded-2xl flex items-center gap-3 shadow-xs">
          <AlertTriangle size={18} className="text-rose-600 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {successMessage && (
        <div className="p-4 bg-emerald-50 border border-emerald-100 text-sm text-emerald-700 font-bold rounded-2xl flex items-center gap-3 shadow-xs">
          <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Main Body content depending on authorization and linkage */}
      {!isAuthorized ? (
        <div className="p-10 border border-dashed border-slate-200 rounded-[2rem] bg-slate-50/50 text-center space-y-6">
          <div className="w-16 h-16 bg-slate-100 text-slate-400 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
            <Lock size={28} />
          </div>
          <div className="max-w-md mx-auto space-y-2">
            <h4 className="text-lg font-black text-slate-800">الاتصال بالنظام السحابي مقفل</h4>
            <p className="text-xs text-slate-500 font-bold leading-relaxed">
              لتتمكن من ربط ومزامنة القيود المالية والمستندات السحابية لكل مشروع، يرجى تفعيل الصلاحية والموافقة الآمنة مع جوجل أولاً عبر النقر على زر ربط الحساب بالأعلى.
            </p>
          </div>
          <button 
            onClick={handleConnect}
            className="px-8 py-4 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-black text-sm shadow-xl hover:shadow-blue-200 transition-all cursor-pointer inline-flex items-center gap-2"
          >
            <Cloud size={18} />
            <span>تسجيل المتابعة والربط السحابي الآن</span>
          </button>
        </div>
      ) : !project.driveFolderId ? (
        // Authorized but project folder not created/linked
        <div className="p-10 border border-dashed border-slate-200 rounded-[2rem] bg-slate-50/50 text-center space-y-6">
          <div className="w-16 h-16 bg-blue-50 text-blue-500 rounded-3xl flex items-center justify-center mx-auto shadow-inner border border-blue-100">
            <FolderSync size={28} className="animate-bounce" />
          </div>
          <div className="max-w-lg mx-auto space-y-2">
            <h4 className="text-lg font-black text-slate-800">مجلد سحابة المشروع غير نشط حالياً</h4>
            <p className="text-xs text-slate-500 font-bold leading-relaxed">
              يمكنك الآن إنشاء مجلد مركزي مخصص لهذا المشروع في جوجل درايف بضغطة زر. 
              سيقوم النظام بإنشاء بنية تنظيمية ومجلد يحتوي على كشوفات حساب المشروع والملفات المرفوعة.
            </p>
          </div>
          <div className="flex justify-center">
            <button 
              onClick={handleLinkProjectFolder}
              disabled={isSyncing}
              className="px-8 py-5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-2xl font-black text-sm shadow-2xl hover:shadow-blue-500/20 transition-all flex items-center gap-3 cursor-pointer"
            >
              {isSyncing ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <Link size={18} />
              )}
              <span>🔗 إنشاء مجلد [بناء - {project.name}] في Google Drive</span>
            </button>
          </div>
        </div>
      ) : (
        // Authorized and linked successfully
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Linked Folder and Actions Detail Card */}
          <div className="lg:col-span-1 space-y-6">
            <div className="p-6 bg-slate-900 text-white rounded-3xl relative overflow-hidden shadow-xl">
              <div className="absolute -top-10 -left-10 w-32 h-32 bg-indigo-600/30 blur-[40px] rounded-full"></div>
              
              <div className="relative z-10 space-y-4">
                <span className="text-[8px] tracking-widest uppercase font-black px-2.5 py-0.5 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-full inline-block">
                  مجلد المشروع نشط
                </span>
                
                <div>
                  <h4 className="text-base font-bold text-slate-300">اسم المجلد السحابي:</h4>
                  <p className="text-lg font-black text-white mt-1 break-words">{project.name}</p>
                </div>

                <div className="space-y-2.5 pt-4 border-t border-white/5">
                  <a 
                    href={project.driveFolderUrl} 
                    target="_blank" 
                    referrerPolicy="no-referrer"
                    className="w-full py-4 px-4 bg-white/5 hover:bg-white/10 border border-white/10 rounded-2xl font-bold text-xs flex items-center justify-center gap-2 transition-all group"
                  >
                    <FolderOpen size={16} className="text-blue-400 group-hover:scale-110 transition-transform" />
                    <span>فتح المجلد في Google Drive</span>
                    <ExternalLink size={12} className="opacity-60" />
                  </a>

                  <button 
                    onClick={handleSyncLedgerNow}
                    disabled={isSyncing}
                    className="w-full py-4 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 border border-blue-500/20 rounded-2xl font-black text-xs flex items-center justify-center gap-2 transition-all text-white shadow-lg"
                  >
                    {isSyncing ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <RefreshCw size={14} />
                    )}
                    <span>♻️ تحديث كشف الحساب والبيانات السحابية</span>
                  </button>

                  {showConfirmClear ? (
                    <div className="bg-rose-950/40 border border-rose-500/30 rounded-2xl p-4 space-y-3 mt-2">
                      <p className="text-[10px] font-bold text-rose-200 leading-relaxed text-right">
                        ⚠️ تأكيد مسح تحليلات الإكسل؟ سيتم إزالة كافة معاملات هذا المشروع من ملف الإكسل السحابي (جوجل درايف) ومحلياً نهائياً.
                      </p>
                      <div className="flex gap-2">
                        <button
                          onClick={handleClearProjectExcel}
                          disabled={isClearingExcel}
                          className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-black text-[10px] flex items-center justify-center gap-1 transition-all disabled:opacity-50"
                        >
                          {isClearingExcel ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            <Trash2 size={12} />
                          )}
                          <span>نعم، حذف نهائي</span>
                        </button>
                        <button
                          onClick={() => setShowConfirmClear(false)}
                          disabled={isClearingExcel}
                          className="flex-1 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl font-bold text-[10px] transition-all"
                        >
                          إلغاء
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button 
                      onClick={() => setShowConfirmClear(true)}
                      className="w-full py-4 px-4 bg-rose-600/10 hover:bg-rose-600/20 border border-rose-500/20 hover:border-rose-500/40 rounded-2xl font-black text-xs flex items-center justify-center gap-2 transition-all text-rose-300"
                      title="حذف ومسح تحليل كشف الحساب من جدول الإكسل السحابي"
                    >
                      <Trash2 size={14} className="text-rose-400" />
                      <span>حذف تحليل الموجود في الاكسل الخاص بهذا المشروع</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Quick Upload directly to Project Google Drive folder */}
            <div className="p-6 border border-slate-150 rounded-3xl space-y-4 bg-slate-50/50">
              <h5 className="text-sm font-black text-slate-800">رفع مستند سريع للدرايف</h5>
              <p className="text-[10px] text-slate-400 font-bold leading-relaxed">
                اسحب وحمل فواتير أو إيصالات ورقية يدوياً لتخزينها على الفور وبشكل آمن في مجلد هذا المشروع.
              </p>
              
              <div className="relative border-2 border-dashed border-slate-200 rounded-2xl hover:border-blue-500/40 hover:bg-blue-50/10 p-4 transition-all text-center">
                <input 
                  type="file" 
                  accept="image/*,application/pdf"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" 
                  onChange={handleFileUpload}
                  disabled={isSyncing}
                />
                <div className="space-y-2 text-slate-500">
                  <Upload size={24} className="mx-auto text-slate-400" />
                  <p className="text-[10px] font-black">اختر ملفاً (صورة / PDF)</p>
                  <p className="text-[8px] text-slate-400">الحد الأقصى للمستند 4MB</p>
                </div>
              </div>
            </div>

          </div>

          {/* Drive Files List in spreadsheet / view format */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <h5 className="text-sm font-black text-slate-800 flex items-center gap-2">
                <History size={16} className="text-slate-500" />
                المستندات وكشوفات الحساب المؤرشفة بالدرايف ({files.length})
              </h5>
              <button 
                onClick={fetchFolderFiles} 
                disabled={isLoadingFiles}
                className="p-2 hover:bg-slate-50 text-slate-400 hover:text-slate-900 rounded-lg transition-all"
                title="تحديث المستندات"
              >
                <RefreshCw size={14} className={isLoadingFiles ? "animate-spin text-blue-500" : ""} />
              </button>
            </div>

            <div className="border border-slate-150 rounded-3xl overflow-hidden bg-white">
              {isLoadingFiles ? (
                <div className="p-16 text-center space-y-3">
                  <Loader2 size={32} className="animate-spin text-blue-600 mx-auto" />
                  <p className="text-xs font-bold text-slate-400">جاري قراءة مستندات Google Drive وتحديث القائمة...</p>
                </div>
              ) : files.length === 0 ? (
                <div className="p-16 text-center space-y-3 bg-slate-50/30">
                  <div className="w-12 h-12 bg-slate-100 text-slate-350 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
                    <FileText size={24} />
                  </div>
                  <p className="text-xs font-black text-slate-500">لا توجد ملفات أو فواتير مؤرشفة بعد</p>
                  <p className="text-[10px] text-slate-400">اضغط "تحديث كشف الحساب والبيانات السحابية" بالأعلى لمزامنة ميزانية المشروع المكتوبة وتوليد الملف المالي وتخزينه تلقائياً.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-100 text-slate-400">
                        <th className="p-4 font-black">اسم الملف</th>
                        <th className="p-4 font-black">تاريخ الرفع والإنشاء</th>
                        <th className="p-4 font-black">نوع المستند</th>
                        <th className="p-4 font-black">رابط استعراض</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-bold">
                      {files.map((file) => (
                        <tr key={file.id} className="hover:bg-slate-50/50 transition-all font-bold">
                          <td className="p-4 font-bold text-slate-800 break-all max-w-[12rem] flex items-center gap-2">
                            <FileText size={14} className="text-blue-500 shrink-0" />
                            {file.name}
                          </td>
                          <td className="p-4 text-slate-500 text-[10px] font-mono">
                            {new Date(file.createdTime).toLocaleDateString("ar-BH", {
                              year: "numeric",
                              month: "2-digit",
                              day: "2-digit",
                              hour: "2-digit",
                              minute: "2-digit"
                            })}
                          </td>
                          <td className="p-4">
                            <span className="bg-slate-50 px-2 py-0.5 border border-slate-200 rounded-md text-[10px] font-bold">
                              {file.mimeType.includes("text") ? "كشف حساب مالي" : "مستند/صورة"}
                            </span>
                          </td>
                          <td className="p-4">
                            {file.webViewLink && (
                              <a 
                                href={file.webViewLink} 
                                target="_blank" 
                                referrerPolicy="no-referrer"
                                className="text-blue-600 hover:text-blue-700 font-black text-[10px] inline-flex items-center gap-1 hover:underline"
                              >
                                معاينة بالدرايف
                                <ArrowUpRight size={12} />
                              </a>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="bg-blue-50/40 p-5 rounded-2xl border border-blue-50 flex items-start gap-3">
              <CheckCircle2 size={16} className="text-blue-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-[10px] font-black text-blue-900">ميزة الأرشفة التلقائية للفواتير الماليّة الذكيه</p>
                <p className="text-[9px] text-blue-700/80 leading-relaxed mt-1">
                  أهلاً بك! عند قيامك بسحب وإدراج أي رصيد/فاتورة مستلمة في صفحة "المعاملات والتسجيل" وربطها بهذا المشروع، سيقوم محرك Binaa ERP السحابي تلقائياً برفع صورة الإيصال المرجعي، ومزامنة السجل المالي بدقة ليطابق كشوفات الحساب فورياً ودون أي مجهود إضافي.
                </p>
              </div>
            </div>

          </div>

        </div>
      )}

      <GoogleDriveAuthModal
        isOpen={isDriveAuthModalOpen}
        onClose={() => setIsDriveAuthModalOpen(false)}
        onSuccess={() => {
          setIsAuthorized(true);
          const user = getCachedGoogleUser();
          if (user) setGoogleUser(user);
          setSuccessMessage("تم الاتصال بحساب Google ومزامنة الصلاحيات السحابية بنجاح.");
          setTimeout(() => setSuccessMessage(""), 4000);
        }}
      />
    </div>
  );
};
