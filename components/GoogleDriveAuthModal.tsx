import React, { useState, useEffect } from "react";
import { 
  Cloud, 
  X, 
  Copy, 
  Check, 
  Key, 
  ExternalLink, 
  ShieldAlert, 
  Sparkles, 
  Loader2,
  Lock,
  Zap,
  HelpCircle
} from "lucide-react";
import { googleSignInForDrive, setManualAccessToken } from "../services/googleAuth";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const GoogleDriveAuthModal: React.FC<Props> = ({ isOpen, onClose, onSuccess }) => {
  const [activeTab, setActiveTab] = useState<"oauth" | "token" | "config">("oauth");
  const [isConnecting, setIsConnecting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [manualToken, setManualToken] = useState("");
  const [manualEmail, setManualEmail] = useState("");
  const [customClientId, setCustomClientId] = useState("");
  const [copiedUri, setCopiedUri] = useState(false);
  const [copiedClientId, setCopiedClientId] = useState(false);
  const [savedSettingsMsg, setSavedSettingsMsg] = useState("");

  const redirectUri = typeof window !== "undefined" 
    ? `${window.location.origin}/auth/google/callback` 
    : "";

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("binaa_settings");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.googleClientId) {
            setCustomClientId(parsed.googleClientId);
          }
        }
      } catch (_) {}
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleOAuthConnect = async () => {
    setIsConnecting(true);
    setErrorMessage("");
    try {
      const res = await googleSignInForDrive(customClientId || undefined);
      if (res) {
        onSuccess();
        onClose();
      }
    } catch (err: any) {
      console.error("OAuth error:", err);
      const msg = err.message || String(err);
      if (msg.includes("redirect_uri_mismatch") || msg.includes("غير صالح")) {
        setErrorMessage("خطأ 400 (redirect_uri_mismatch): الرابط الخارجي للمعاينة غير مسجل في Google Console. يمكنك نسخ رابط Callback أدناه أو إدخال Access Token مباشرة.");
        setActiveTab("config");
      } else if (msg.includes("إغلاق")) {
        setErrorMessage("تم إغلاق نافذة المصادقة قبل اكتمال التسجيل. يمكنك المحاولة مجدداً أو استخدام الرمز المباشر Access Token.");
      } else {
        setErrorMessage("فشلت المصادقة: " + msg);
      }
    } finally {
      setIsConnecting(false);
    }
  };

  const handleManualTokenSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualToken.trim()) {
      setErrorMessage("الرجاء إدخال رمز الوصول (Access Token).");
      return;
    }
    try {
      setManualAccessToken(manualToken.trim(), {
        name: manualEmail ? manualEmail.split("@")[0] : "مستخدم Google (مباشر)",
        email: manualEmail.trim() || "drive-user@google.com"
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMessage("فشل حفظ الرمز: " + err.message);
    }
  };

  const handleSaveClientId = () => {
    try {
      const existing = localStorage.getItem("binaa_settings");
      const parsed = existing ? JSON.parse(existing) : {};
      parsed.googleClientId = customClientId.trim();
      localStorage.setItem("binaa_settings", JSON.stringify(parsed));
      setSavedSettingsMsg("تم حفظ Client ID بنجاح!");
      setTimeout(() => setSavedSettingsMsg(""), 3000);
    } catch (e: any) {
      setErrorMessage("فشل حفظ الإعدادات: " + e.message);
    }
  };

  const copyToClipboard = (text: string, setCopied: (v: boolean) => void) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-[300] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 font-['Cairo'] animate-in fade-in">
      <div className="bg-white rounded-[2.5rem] shadow-2xl border border-slate-150 w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="p-6 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-blue-600/20 border border-blue-500/30 text-blue-400 rounded-2xl flex items-center justify-center">
              <Cloud size={24} />
            </div>
            <div>
              <h3 className="text-lg font-black text-white flex items-center gap-2">
                ربط حساب Google Drive
                <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full font-bold">
                  Binaa Sync Pro
                </span>
              </h3>
              <p className="text-xs text-slate-400 font-bold">
                اختر طريقة المصادقة المناسبة للربط السحابي واستعراض كشوفات الحساب
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="w-9 h-9 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-xl flex items-center justify-center transition-all"
          >
            <X size={18} />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-100 bg-slate-50/60 p-2 gap-2">
          <button
            onClick={() => { setActiveTab("oauth"); setErrorMessage(""); }}
            className={`flex-1 py-3 px-4 rounded-2xl font-black text-xs transition-all flex items-center justify-center gap-2 ${
              activeTab === "oauth" 
                ? "bg-white text-blue-600 shadow-md border border-slate-150" 
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            <Zap size={15} />
            <span>ربط تلقائي (OAuth)</span>
          </button>

          <button
            onClick={() => { setActiveTab("token"); setErrorMessage(""); }}
            className={`flex-1 py-3 px-4 rounded-2xl font-black text-xs transition-all flex items-center justify-center gap-2 ${
              activeTab === "token" 
                ? "bg-white text-indigo-600 shadow-md border border-slate-150" 
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            <Key size={15} />
            <span>رمز مباشر (Access Token)</span>
          </button>

          <button
            onClick={() => { setActiveTab("config"); setErrorMessage(""); }}
            className={`flex-1 py-3 px-4 rounded-2xl font-black text-xs transition-all flex items-center justify-center gap-2 ${
              activeTab === "config" 
                ? "bg-white text-slate-900 shadow-md border border-slate-150" 
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            <HelpCircle size={15} />
            <span>إعدادات Client ID</span>
          </button>
        </div>

        {/* Body content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">

          {errorMessage && (
            <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl text-xs font-bold flex items-start gap-3">
              <ShieldAlert size={18} className="text-rose-600 shrink-0 mt-0.5" />
              <div className="leading-relaxed">{errorMessage}</div>
            </div>
          )}

          {/* TAB 1: OAuth Automatic */}
          {activeTab === "oauth" && (
            <div className="space-y-6 text-center py-4">
              <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-3xl flex items-center justify-center mx-auto shadow-inner border border-blue-100">
                <Cloud size={32} className="animate-pulse" />
              </div>

              <div className="max-w-md mx-auto space-y-2">
                <h4 className="text-base font-black text-slate-800">الربط التلقائي عبر Google OAuth</h4>
                <p className="text-xs text-slate-500 font-bold leading-relaxed">
                  اضغط الزر أدناه لفتح نافذة تسجيل الدخول الرسمية لـ Google والموافقة على مزامنة الملفات وكشوفات الحساب السحابية.
                </p>
              </div>

              <button
                onClick={handleOAuthConnect}
                disabled={isConnecting}
                className="px-8 py-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-2xl font-black text-sm shadow-xl hover:shadow-blue-500/20 transition-all inline-flex items-center gap-3 cursor-pointer"
              >
                {isConnecting ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <Zap size={18} />
                )}
                <span>تسجيل الدخول والربط التلقائي بـ Google Drive</span>
              </button>

              <div className="pt-4 border-t border-slate-100 text-right">
                <p className="text-[11px] text-slate-400 font-bold flex items-center gap-1.5">
                  <Lock size={12} className="text-emerald-500" />
                  الاتصال آمن ومُشفر 100% ويُخزن الرموز محلياً في ذاكرة المتصفح.
                </p>
              </div>
            </div>
          )}

          {/* TAB 2: Direct Access Token Entry */}
          {activeTab === "token" && (
            <form onSubmit={handleManualTokenSubmit} className="space-y-4">
              <div className="bg-indigo-50/60 p-4 rounded-2xl border border-indigo-100 text-xs text-indigo-950 font-bold leading-relaxed">
                💡 تتيح هذه الطريقة إدخال رمز الوصول (Google Access Token) مباشرة لتجاوز القيود أو النوافذ المنبثقة والربط الفوري بالدرايف.
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-700">رمز الوصول (Bearer Access Token) *</label>
                <textarea
                  rows={3}
                  value={manualToken}
                  onChange={(e) => setManualToken(e.target.value)}
                  placeholder="ألصق الرمز هنا (e.g. ya29.a0ARW5m...)"
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs outline-none focus:ring-2 focus:ring-indigo-500 transition-all ltr"
                  dir="ltr"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-700">البريد الإلكتروني (اختياري)</label>
                <input
                  type="email"
                  value={manualEmail}
                  onChange={(e) => setManualEmail(e.target.value)}
                  placeholder="e.g. user@gmail.com"
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-xs outline-none focus:ring-2 focus:ring-indigo-500 transition-all ltr"
                  dir="ltr"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-black text-xs shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Check size={16} />
                <span>حفظ الرمز وتفعيل Google Drive فوراً</span>
              </button>
            </form>
          )}

          {/* TAB 3: Client ID & Callback Redirect URI Config */}
          {activeTab === "config" && (
            <div className="space-y-6 text-right">
              
              {/* Copy Callback URL Box */}
              <div className="space-y-2">
                <label className="text-xs font-black text-slate-700 flex items-center gap-1.5">
                  <Sparkles size={14} className="text-blue-600" />
                  رابط إعادة التوجيه المصرح به الخاص بك (Authorized Redirect URI)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={redirectUri}
                    className="flex-1 px-4 py-3 bg-slate-100 border border-slate-200 rounded-xl font-mono text-xs font-bold text-slate-700 outline-none ltr"
                    dir="ltr"
                  />
                  <button
                    type="button"
                    onClick={() => copyToClipboard(redirectUri, setCopiedUri)}
                    className="px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white font-black text-xs rounded-xl flex items-center gap-2 transition-all shrink-0 cursor-pointer"
                  >
                    {copiedUri ? <Check size={16} /> : <Copy size={16} />}
                    <span>{copiedUri ? "تم النسخ!" : "نسخ الرابط"}</span>
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 font-bold">
                  * هذا هو الرابط الذي يجب إضافته في Google Cloud Console تحت قسم Authorized Redirect URIs إذا أردت استخدام Client ID خاص بك.
                </p>
              </div>

              <hr className="border-slate-100" />

              {/* Custom Client ID Input */}
              <div className="space-y-2">
                <label className="text-xs font-black text-slate-700">تخصيص Google OAuth Client ID (اختياري)</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customClientId}
                    onChange={(e) => setCustomClientId(e.target.value)}
                    placeholder="e.g. 1234567-xxxxxx.apps.googleusercontent.com"
                    className="flex-1 px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs outline-none focus:ring-2 focus:ring-blue-500 transition-all ltr"
                    dir="ltr"
                  />
                  <button
                    type="button"
                    onClick={handleSaveClientId}
                    className="px-4 py-3 bg-slate-900 hover:bg-black text-white font-black text-xs rounded-xl flex items-center gap-2 transition-all shrink-0 cursor-pointer"
                  >
                    <span>حفظ</span>
                  </button>
                </div>
                {savedSettingsMsg && (
                  <p className="text-[11px] font-bold text-emerald-600 animate-pulse">{savedSettingsMsg}</p>
                )}
              </div>

              {/* Steps guide */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-2 text-xs font-bold text-slate-600">
                <h5 className="font-black text-slate-800">خطوات حل خطأ redirect_uri_mismatch:</h5>
                <ol className="list-decimal list-inside space-y-1.5 text-[11px] leading-relaxed">
                  <li>افتح <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noreferrer" className="text-blue-600 underline">Google Cloud Console</a>.</li>
                  <li>اختر تطبيق Web application المصادق عليه أو أنشئ Client ID جديد.</li>
                  <li>في حقل <strong>Authorized redirect URIs</strong>، ألصق الرابط المنسوخ أعلاه ثم اضغط Save.</li>
                  <li>ارجع لعلامة التبويب "ربط تلقائي" واضغط تسجيل الدخول مجدداً!</li>
                </ol>
              </div>

            </div>
          )}

        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end">
          <button
            onClick={onClose}
            className="px-6 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-black text-xs rounded-xl transition-all cursor-pointer"
          >
            إغلاق
          </button>
        </div>

      </div>
    </div>
  );
};
