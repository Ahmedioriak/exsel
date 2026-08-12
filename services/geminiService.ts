import { Project, Transaction } from "../types";

let currentKey: string | null = null;

const getEffectiveApiKey = (): string | undefined => {
  if (currentKey && currentKey.trim()) {
    return currentKey.trim();
  }
  try {
    const saved = localStorage.getItem("binaa_settings");
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && parsed.geminiApiKey && parsed.geminiApiKey.trim()) {
        return parsed.geminiApiKey.trim();
      }
    }
  } catch (e) {
    console.error("Error reading api key from localStorage", e);
  }
  return undefined;
};

export const setGeminiApiKey = (key: string) => {
  if (key) {
    currentKey = key;
  } else {
    currentKey = null;
  }
};

export const analyzeFinanceDocument = async (base64Data: string, mimeType: string, projects: Project[]) => {
  try {
    const apiKey = getEffectiveApiKey();
    const response = await fetch("/api/gemini/analyze-document", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        base64Data,
        mimeType,
        projects,
        customApiKey: apiKey
      })
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error || `Server returned error status ${response.status}`);
    }

    const result = await response.json();
    if (!result.success) {
      throw new Error(result.error || "Failed to analyze document.");
    }
    return result.data;
  } catch (error: any) {
    console.error("Document Analysis API Bridge Error:", error);
    if (error?.message && (error.message.includes("تجاوز") || error.message.includes("مفتاح API") || error.message.includes("إنفاق") || error.message.includes("Spend") || error.message.includes("مخصص"))) {
      throw error;
    }
    const apiKeyUsed = getEffectiveApiKey();
    if (error?.message?.includes("429") || error?.message?.includes("RESOURCE_EXHAUSTED") || error?.message?.includes("انتهت")) {
      if (apiKeyUsed) {
        throw new Error("تنبيه: تم استخدام مفتاح API المخصص الخاص بك، ولكنه تجاوز الحد الأقصى للمصاريف المخصصة له في Google AI Studio (Monthly Spend Cap). يرجى التأكد من تمكين الفوترة وتحديث ميزانية المفتاح في منصة Google AI Studio.");
      } else {
        throw new Error("حصتك المجانية في الذكاء الاصطناعي انتهت لهذا اليوم. يرجى إدخال مفتاح API مخصص غني بالفواتير في صفحة الإعدادات لتتبع فواتير تفاعلية لا نهائية وبلا انقطاع.");
      }
    }
    throw error;
  }
};

export const analyzeAndParseSmartTransaction = async (
  prompt: string,
  projects: Project[]
): Promise<{
  amount: number;
  description: string;
  category: "salary" | "materials" | "fuel" | "admin_expenses" | "other";
  projectId: string;
  type: "in" | "out";
  supplier?: string;
  referenceCode?: string;
  taxAmount?: number;
} | null> => {
  try {
    const apiKey = getEffectiveApiKey();
    const response = await fetch("/api/gemini/smart-transaction", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prompt,
        projects,
        customApiKey: apiKey
      })
    });

    if (!response.ok) {
      return null;
    }

    const result = await response.json();
    return result.success ? result.data : null;
  } catch (error) {
    console.error("Smart Parse API Bridge Error:", error);
    return null;
  }
};

export const getAIChatResponse = async (
  userMessage: string, 
  projects: Project[], 
  transactions: Transaction[], 
  chatHistory: { role: 'user' | 'model', parts: { text: string }[] }[]
) => {
  try {
    const apiKey = getEffectiveApiKey();
    const response = await fetch("/api/gemini/chat-response", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        userMessage,
        projects,
        transactions,
        chatHistory,
        customApiKey: apiKey
      })
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      return errData.error || "عذراً، حدث خطأ غير متوقع في الخادم.";
    }

    const result = await response.json();
    return result.success ? result.text : (result.error || "عذراً، لم تنجح معالجة الاستفسار بالذكاء الاصطناعي.");
  } catch (error) {
    console.error("Chat API Bridge Error:", error);
    return "عذراً، حدث خطأ أثناء الاتصال بالذكاء الاصطناعي.";
  }
};
