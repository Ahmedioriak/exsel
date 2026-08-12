import { initializeApp, getApp, getApps } from "firebase/app";
import { getAuth, signOut } from "firebase/auth";
import firebaseConfig from "../firebase-applet-config.json";

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
export const auth = getAuth(app);

let cachedAccessToken: string | null = null;
let cachedUser: { name: string; email: string; picture?: string } | null = null;

export const initGoogleAuth = (
  onAuthSuccess?: (user: any, token: string) => void,
  onAuthFailure?: () => void
) => {
  const unsubscribe = auth.onAuthStateChanged(async (user: any) => {
    if (user) {
      if (!cachedAccessToken && typeof window !== "undefined") {
        cachedAccessToken = localStorage.getItem("google_drive_access_token");
      }
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else {
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (typeof window !== "undefined") {
        localStorage.removeItem("google_drive_access_token");
      }
      if (onAuthFailure) onAuthFailure();
    }
  });
  return unsubscribe;
};

// OAuth via server-proxied popup (Google redirects to our callback with registered URI)
export const googleSignInForDrive = async (customClientId?: string): Promise<{ user: { name: string; email: string; picture?: string }; accessToken: string } | null> => {
  if (typeof window !== "undefined") {
    localStorage.removeItem("google_drive_auth_complete");
    localStorage.removeItem("google_drive_auth_error");
  }

  let clientIdToUse = customClientId;
  if (!clientIdToUse && typeof window !== "undefined") {
    try {
      const settingsStr = localStorage.getItem("binaa_settings");
      if (settingsStr) {
        const parsed = JSON.parse(settingsStr);
        if (parsed.googleClientId && parsed.googleClientId.trim()) {
          clientIdToUse = parsed.googleClientId.trim();
        }
      }
    } catch (_) {}
  }

  const startUrl = clientIdToUse 
    ? `/auth/google/start?client_id=${encodeURIComponent(clientIdToUse)}` 
    : `/auth/google/start`;

  return new Promise((resolve, reject) => {
    const popup = window.open(
      startUrl,
      "google-drive-auth",
      "width=600,height=700,left=200,top=100"
    );

    if (!popup) {
      reject(new Error("تم حظر النافذة المنبثقة. الرجاء السماح بالنوافذ المنبثقة للموقع."));
      return;
    }

    const appOrigin = window.location.origin;
    let resolved = false;
    let closedCount = 0;

    const onMessage = (event: MessageEvent) => {
      if (resolved) return;
      if (event.data?.type === 'GOOGLE_DRIVE_AUTH_SUCCESS') {
        const { token, user } = event.data;
        done(token, user || { name: "مستخدم Google", email: "" });
      } else if (event.data?.type === 'GOOGLE_DRIVE_AUTH_ERROR') {
        done(null, undefined, event.data.error || "فشلت المصادقة.");
      }
    };

    const onStorage = (event: StorageEvent) => {
      if (resolved) return;
      if (event.key === "google_drive_auth_complete" && event.newValue === "true") {
        const token = localStorage.getItem("google_drive_access_token");
        if (token) {
          const storedUser = localStorage.getItem("google_drive_user");
          const userData = storedUser ? JSON.parse(storedUser) : { name: "مستخدم Google", email: "" };
          done(token, userData);
        }
      }
    };

    if (typeof window !== "undefined") {
      window.addEventListener("message", onMessage);
      window.addEventListener("storage", onStorage);
    }

    function done(token: string | null, userData?: { name: string; email: string; picture?: string }, err?: string) {
      if (resolved) return;
      resolved = true;
      clearInterval(pollTimer);
      clearInterval(localCheck);
      if (typeof window !== "undefined") {
        window.removeEventListener("message", onMessage);
        window.removeEventListener("storage", onStorage);
      }
      try { if (popup && !popup.closed) popup.close(); } catch (_) {}
      if (token && userData) {
        cachedAccessToken = token;
        cachedUser = userData;
        localStorage.setItem("google_drive_access_token", token);
        localStorage.setItem("google_drive_user", JSON.stringify(userData));
        resolve({ user: userData, accessToken: token });
      } else {
        reject(new Error(err || "فشلت المصادقة."));
      }
    }

    // Check localStorage periodically (callback page writes there via opener access)
    const localCheck = setInterval(() => {
      if (resolved) { clearInterval(localCheck); return; }
      const complete = localStorage.getItem("google_drive_auth_complete");
      const error = localStorage.getItem("google_drive_auth_error");
      if (complete === "true") {
        localStorage.removeItem("google_drive_auth_complete");
        const token = localStorage.getItem("google_drive_access_token");
        if (token) {
          const storedUser = localStorage.getItem("google_drive_user");
          const userData = storedUser ? JSON.parse(storedUser) : { name: "مستخدم Google", email: "" };
          done(token, userData);
        }
      } else if (error) {
        localStorage.removeItem("google_drive_auth_error");
        done(null, undefined, error);
      }
    }, 300);

    // Also poll popup URL in case it navigates back to our origin
    const pollTimer = setInterval(() => {
      if (resolved) return;
      try {
        if (popup.closed) {
          closedCount++;
          const token = localStorage.getItem("google_drive_access_token");
          if (token) {
            const storedUser = localStorage.getItem("google_drive_user");
            const userData = storedUser ? JSON.parse(storedUser) : { name: "مستخدم Google", email: "" };
            done(token, userData);
            return;
          }
          if (closedCount >= 10) {
            done(null, undefined, "تم إغلاق نافذة المصادقة. يمكنك لصق الرمز المباشر (Access Token) يدوياً إذا حصلت عليه.");
          }
          return;
        }

        const popupUrl = popup.location.href;
        if (popupUrl && popupUrl.indexOf(appOrigin) === 0) {
          const hash = popupUrl.split("#")[1];
          if (hash) {
            const params = new URLSearchParams(hash);
            const accessToken = params.get("access_token");
            const error = params.get("error");
            if (accessToken) {
              done(accessToken, { name: "مستخدم Google", email: "" });
            } else if (error) {
              done(null, undefined, decodeURIComponent(error.replace(/\+/g, " ")));
            }
          }
        }
      } catch (_) {}
    }, 300);

    // Timeout after 3 minutes
    setTimeout(() => {
      if (!resolved) done(null, undefined, "انتهت مهلة المصادقة.");
    }, 180000);
  });
};

export const setManualAccessToken = (token: string, user?: { name: string; email: string }): { user: { name: string; email: string }; accessToken: string } => {
  const cleanToken = token.trim();
  cachedAccessToken = cleanToken;
  cachedUser = user || { name: "مستخدم Google (مباشر)", email: "custom@google.com" };
  if (typeof window !== "undefined") {
    localStorage.setItem("google_drive_access_token", cleanToken);
    localStorage.setItem("google_drive_user", JSON.stringify(cachedUser));
  }
  return { user: cachedUser, accessToken: cleanToken };
};

export const getCachedAccessToken = (): string | null => {
  if (!cachedAccessToken && typeof window !== "undefined") {
    cachedAccessToken = localStorage.getItem("google_drive_access_token");
  }
  return cachedAccessToken;
};

export const clearCachedAccessToken = () => {
  cachedAccessToken = null;
  if (typeof window !== "undefined") {
    localStorage.removeItem("google_drive_access_token");
  }
};

export const getCachedGoogleUser = (): { name: string; email: string; picture?: string } | null => {
  if (!cachedUser && typeof window !== "undefined") {
    const stored = localStorage.getItem("google_drive_user");
    if (stored) {
      try { cachedUser = JSON.parse(stored); } catch (_) {}
    }
  }
  return cachedUser;
};

export const googleDriveLogout = async () => {
  try { await signOut(auth); } catch (_) {}
  cachedAccessToken = null;
  cachedUser = null;
  if (typeof window !== "undefined") {
    localStorage.removeItem("google_drive_access_token");
    localStorage.removeItem("google_drive_user");
  }
};
