import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";

async function startServer() {
  const app = express();
  app.set("trust proxy", true);
  const PORT = 3000;

  // Google Drive OAuth endpoints (must be before Vite middleware)
  const GOOGLE_CLIENT_ID = "706610041675-ueh2hihvcia2l9hgu8o42136f5c2qp5h.apps.googleusercontent.com";
  const SCOPES = "openid https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/drive.file";

  app.get("/auth/google/start", (req, res) => {
    const state = Array.from(crypto.getRandomValues(new Uint8Array(16)))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    const host = req.headers.host;
    const isLocal = host?.includes("localhost") || host?.includes("127.0.0.1");
    const protocol = isLocal ? "http" : "https";
    const callbackUrl = `${protocol}://${host}/auth/google/callback`;
    const oauthUrl =
      "https://accounts.google.com/o/oauth2/v2/auth?" +
      "client_id=" + encodeURIComponent(GOOGLE_CLIENT_ID) +
      "&redirect_uri=" + encodeURIComponent(callbackUrl) +
      "&response_type=token" +
      "&scope=" + encodeURIComponent(SCOPES) +
      "&state=" + encodeURIComponent(state);
    res.redirect(302, oauthUrl);
  });

  app.get("/auth/google/callback", (req, res) => {
    res.type("text/html").send(`
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"/><title>Binaa Auth</title></head>
      <body style="margin:0;background:#f8fafc;display:flex;align-items:center;justify-content:center;height:100vh;font-family:Cairo,sans-serif;text-align:center;direction:rtl">
        <div id="status-container">
          <div style="width:48px;height:48px;border:4px solid #e2e8f0;border-top-color:#1e293b;border-radius:50%;animation:spin 1s linear infinite;margin:0 auto 20px"></div>
          <p style="color:#334155;font-weight:bold;font-size:18px">جاري إكمال المصادقة...</p>
        </div>
        <style>@keyframes spin{to{transform:rotate(360deg)}}</style>
        <script>
          (function() {
            var hash = window.location.hash ? window.location.hash.substring(1) : '';
            var params = new URLSearchParams(hash);
            var token = params.get('access_token');
            var error = params.get('error');
            var userData = { name: 'مستخدم Google', email: '' };
            
            var idt = params.get('id_token');
            if (idt) {
              try {
                var base64Url = idt.split('.')[1];
                var base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
                var jsonPayload = decodeURIComponent(atob(base64).split('').map(function(c) {
                    return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
                }).join(''));
                var pl = JSON.parse(jsonPayload);
                userData = { name: pl.name || 'مستخدم Google', email: pl.email || '', picture: pl.picture || '' };
              } catch(_) {}
            }

            if (token) {
              var payload = { type: 'GOOGLE_DRIVE_AUTH_SUCCESS', token: token, user: userData };
              
              // Broadcast to opener, parent, top
              if (window.opener) {
                try { window.opener.postMessage(payload, '*'); } catch(_) {}
                try {
                  window.opener.localStorage.setItem('google_drive_access_token', token);
                  window.opener.localStorage.setItem('google_drive_user', JSON.stringify(userData));
                  window.opener.localStorage.setItem('google_drive_auth_complete', 'true');
                } catch(_) {}
              }
              if (window.parent && window.parent !== window) {
                try { window.parent.postMessage(payload, '*'); } catch(_) {}
              }
              
              try {
                localStorage.setItem('google_drive_access_token', token);
                localStorage.setItem('google_drive_user', JSON.stringify(userData));
                localStorage.setItem('google_drive_auth_complete', 'true');
              } catch(_) {}

              // Display fallback token UI in case popup opener is blocked by browser cross-origin policy
              var container = document.getElementById('status-container');
              if (container) {
                container.innerHTML = '
                  <div style="background:#fff;padding:24px;border-radius:20px;box-shadow:0 10px 25px rgba(0,0,0,0.1);max-width:480px;margin:0 auto;border:1px solid #e2e8f0;text-align:right">
                    <div style="width:48px;height:48px;background:#dcfce7;color:#166534;border-radius:16px;display:flex;align-items:center;justify-content:center;margin:0 0 16px auto;font-weight:bold;font-size:24px">✓</div>
                    <h3 style="margin:0 0 8px;color:#0f172a;font-size:18px">تمت المصادقة بنجاح!</h3>
                    <p style="margin:0 0 16px;color:#64748b;font-size:13px">جاري إغلاق هذه النافذة ومزامنة كشف الحساب والقيود...</p>
                    <div style="margin-bottom:16px">
                      <label style="display:block;font-size:11px;font-weight:bold;color:#475569;margin-bottom:4px">رمز الوصول (Access Token):</label>
                      <input id="token-input" type="text" readonly value="' + token + '" style="width:100%;padding:10px;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:8px;font-family:monospace;font-size:11px;direction:ltr" />
                    </div>
                    <button id="copy-btn" style="width:100%;padding:12px;background:#2563eb;color:#fff;border:none;border-radius:12px;font-weight:bold;font-size:13px;cursor:pointer">نسخ الرمز وإغلاق النافذة</button>
                  </div>
                ';
                
                var copyBtn = document.getElementById('copy-btn');
                if (copyBtn) {
                  copyBtn.onclick = function() {
                    try {
                      navigator.clipboard.writeText(token);
                      alert('تم نسخ رمز الوصول بنجاح! يمكنك لصقه في النظام.');
                    } catch(_) {}
                    try { window.close(); } catch(_) {}
                  };
                }
              }

              setTimeout(function() {
                try { window.close(); } catch(_) {}
              }, 2500);

            } else if (error) {
              var errText = decodeURIComponent(error.replace(/\\+/g, ' '));
              var errPayload = { type: 'GOOGLE_DRIVE_AUTH_ERROR', error: errText };
              if (window.opener) {
                try { window.opener.postMessage(errPayload, '*'); } catch(_) {}
                try { window.opener.localStorage.setItem('google_drive_auth_error', errText); } catch(_) {}
              }
              try { localStorage.setItem('google_drive_auth_error', errText); } catch(_) {}
              
              var container = document.getElementById('status-container');
              if (container) {
                container.innerHTML = '<div style="color:#ef4444;font-weight:bold">خطأ في المصادقة: ' + errText + '</div>';
              }
            }
          })();
        </script>
      </body>
      </html>
    `);
  });

  // Use raw body parser ONLY for Google Drive proxy, and mount it BEFORE any other parser
  app.use("/api/drive-proxy", express.raw({ type: "*/*", limit: "150mb" }));

  // Use increased limit to allow large Base64 receipt images/PDFs
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  // Helper to initialize custom SDK per-request
  const getAI = (customKey?: string) => {
    const apiKey = (customKey && customKey.trim()) || process.env.GEMINI_API_KEY || process.env.API_KEY || "";
    if (!apiKey) {
      throw new Error("Gemini API Key is missing. Please configure it in your Settings.");
    }
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        }
      }
    });
  };

  const cleanAIResponse = (text: string | undefined): string => {
    if (!text) return "No response.";
    return text
      .replace(/<thought>[\s\S]*?<\/thought>/gi, "")
      .replace(/Thought:[\s\S]*?\n/gi, "")
      .trim();
  };

  const normalizeNumbers = (text: string): string => {
    const arabicDigits = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
    return text.split("").map(c => {
      const index = arabicDigits.indexOf(c);
      return index !== -1 ? index.toString() : c;
    }).join("");
  };

  // 1. Analyze Document Endpoint
  app.post("/api/gemini/analyze-document", async (req, res) => {
    try {
      const { base64Data, mimeType, projects, customApiKey } = req.body;
      const ai = getAI(customApiKey);
      const model = "gemini-3.5-flash";
      const projectsList = (projects || []).map((p: any) => ({ id: p.id, name: p.name }));

      const prompt = `
        Objective: 100% Accurate Financial Data Extraction from Invoice/Receipt or PDF Document.
        Categories to map to: ['salary', 'materials', 'fuel', 'admin_expenses', 'other'].
        Available projects inside the system to map via projectId are:
        ${JSON.stringify(projectsList)}

        CRITICAL - DATE EXTRACTION ACCURACY:
        - Pay extreme, rigorous attention to the transaction/invoice date ('date' field).
        - The current active year is 2026. If the document specifies only day and month (e.g. 15-05) or lacks a clear year, or the year is ambiguous, assume/default to the current year 2026.
        - DO NOT assume or fall back to old/past years (such as 2020, 2021, 2022) unless explicitly and clearly written in full text on the document.
        - Standardize the date output to 'YYYY-MM-DD' format.

        CRITICAL - REFERENCE CODE (رقم الرصيد / رقم الفاتورة):
        - Extract the receipt/invoice/transaction number ('reference_code', representing 'رقم الرصيد' or 'رقم الفاتورة') with maximum verification and precision.
        - Verify and validate this number carefully against the document text to ensure there are no missing digits or misread characters.

        CRITICAL - FORMATTING & NUMBERS:
        - ALL numbers in ALL fields (including description, supplier, reference_code, amount, and dates) MUST be in Western/English numeric format (0123456789).
        - Strictly forbidden to use Eastern Arabic numerals (٠١٢٣٤٥٦٧٨٩).
        - If you see "١٥٠", you must return 150.
        - If you see "٢٠٢٤/٠١/٠١" you must return "2024-01-01".
        
        Choose the best matching projectId based on the text found on the receipt/invoice or project name. If no specific project matches or is mentioned, return an empty string "" for projectId. Do NOT default to any project if not explicitly mentioned.
        RETURN FORMAT: JSON ARRAY ONLY.
      `;

      const response = await ai.models.generateContent({
        model,
        contents: [
          { parts: [{ text: prompt }, { inlineData: { data: base64Data, mimeType: mimeType } }] }
        ],
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                amount: { type: Type.NUMBER },
                tax_amount: { type: Type.NUMBER },
                date: { type: Type.STRING },
                description: { type: Type.STRING },
                category: { type: Type.STRING },
                supplier: { type: Type.STRING },
                reference_code: { type: Type.STRING },
                projectId: { type: Type.STRING },
              },
              required: ["amount", "tax_amount", "date", "description", "category", "supplier", "reference_code", "projectId"],
            },
          },
        },
      });

      const parsedText = response.text || "[]";
      const data = JSON.parse(parsedText);
      const normalized = data.map((item: any) => ({
        ...item,
        date: normalizeNumbers(item.date || ""),
        description: normalizeNumbers(item.description || ""),
        supplier: normalizeNumbers(item.supplier || ""),
        reference_code: normalizeNumbers(item.reference_code || ""),
        projectId: normalizeNumbers(item.projectId || ""),
      }));

      res.json({ success: true, data: normalized });
    } catch (error: any) {
      console.error("Server Document Analysis Error:", error);
      let status = 500;
      let message = error?.message || "حدث خطأ غير متوقع أثناء المعالجة";
      const hasCustomKey = !!(req.body.customApiKey && req.body.customApiKey.trim());

      const errStr = (String(error) + " " + (error?.message || "") + " " + JSON.stringify(error || {})).toLowerCase();
      const isQuotaError = errStr.includes("429") || 
                           errStr.includes("resource_exhausted") || 
                           errStr.includes("spending cap") || 
                           errStr.includes("spend cap") ||
                           errStr.includes("quota") ||
                           error?.status === 429;

      if (isQuotaError) {
        status = 429;
        if (hasCustomKey) {
          message = "مفتاح API المخصص المضاف في إعداداتك متصل، ولكنه تجاوز الحد الأقصى للمصاريف الشهرية الصادر من حسابك (Monthly Spend Cap) على Google AI Studio. يرجى زيارة حسابك لتعديل أو إلغاء سقف الإنفاق من الرابط: https://ai.studio/spend لتفعيل الاستخدام الفوري.";
        } else {
          message = "حصتك المجانية في الذكاء الاصطناعي انتهت لهذا اليوم. يرجى إدخال مفتاح API مخصص غني بالفواتير في صفحة الإعدادات لتتبع فواتير تفاعلية لا نهائية وبلا انقطاع.";
        }
      }
      res.status(status).json({ success: false, error: message });
    }
  });

  // 2. Smart Transaction Parse Endpoint
  app.post("/api/gemini/smart-transaction", async (req, res) => {
    try {
      const { prompt, projects, customApiKey } = req.body;
      const ai = getAI(customApiKey);
      const model = "gemini-3.5-flash";
      const projectsList = (projects || []).map((p: any) => ({ id: p.id, name: p.name }));

      const aiPrompt = `قم بتحليل وتنسيق الجملة التالية إلى قيد مالي محاسبي بتنسيق JSON: "${prompt}".
      المشاريع المتاحة في النظام للربط عبر projectId هي:
      ${JSON.stringify(projectsList)}
      
      قواعد التصنيف (category):
      - 'salary': رواتب وأجور ومستحقات موظفين أو عمال.
      - 'materials': مواد بناء، حديد، أسمنت، أغراض، أدوات، شاحنات زاوية، شاحنات رمل، إلخ.
      - 'fuel': وقود ومحروقات، ديزل، بترول، بنزين، كروت بترول.
      - 'admin_expenses': مصاريف مكتبية، إيجار، ورق، إنترنت، كهرباء، ماء، رسوم حكومية.
      - 'other': أي مصاريف أو إيرادات أخرى لا تنطبق على ما سبق.
      
      قواعد نوع المعاملة (type):
      - إذا كان هذا استلام مبلغ أو إيراد أو سلف مستلمة أو دفعة من زبون/عميل، فالـ type هو 'in'.
      - أما إذا كان مصروف أو صرف أو دفع لمورد فـ type هو 'out'.
      
      اختر projectId الأنسب بناءً على اسم المشروع المذكور في الجملة. إذا لم تكن هناك أي دلالة لمشروع معين أو لم يُذكر اسم مشروع، قم بإرجاع قيمة فارغة "" للـ projectId. لا تختر أي مشروع عشوائياً أو كخيار أول افتراضي.`;

      const response = await ai.models.generateContent({
        model,
        contents: aiPrompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              amount: { type: Type.NUMBER, description: "قيمة المبلغ في القيد الرقمية" },
              description: { type: Type.STRING, description: "البيان أو الوصف للمعاملة باللغة العربية" },
              category: { 
                type: Type.STRING, 
                enum: ["salary", "materials", "fuel", "admin_expenses", "other"],
                description: "تصنيف المنصرف أو الإيراد" 
              },
              projectId: { type: Type.STRING, description: "ID المشروع الأنسب المطابق للمشاريع المتاحة" },
              type: { 
                type: Type.STRING, 
                enum: ["in", "out"], 
                description: "نوع المعاملة: out للمصاريف، in للتحصيلات والإيرادات" 
              },
              supplier: { type: Type.STRING, description: "اسم المورد اختيارياً إن وُجد" },
              referenceCode: { type: Type.STRING, description: "رقم الفاتورة أو مرجع القيد المحاسبي" },
              taxAmount: { type: Type.NUMBER, description: "قيمة الضريبة اختيارياً إن وُجدت" }
            },
            required: ["amount", "description", "category", "projectId", "type"]
          }
        }
      });

      const text = response.text?.trim();
      const parsed = text ? JSON.parse(text) : null;
      res.json({ success: true, data: parsed });
    } catch (error: any) {
      console.error("Server Smart Transaction Sync Error:", error);
      let status = 500;
      let message = error?.message || "خطأ داخلي بالتصنيف ذو الذكاء الاصطناعي";
      const hasCustomKey = !!(req.body.customApiKey && req.body.customApiKey.trim());

      const errStr = (String(error) + " " + (error?.message || "") + " " + JSON.stringify(error || {})).toLowerCase();
      const isQuotaError = errStr.includes("429") || 
                           errStr.includes("resource_exhausted") || 
                           errStr.includes("spending cap") || 
                           errStr.includes("spend cap") ||
                           errStr.includes("quota") ||
                           error?.status === 429;

      if (isQuotaError) {
        status = 429;
        if (hasCustomKey) {
          message = "مفتاح API المخصص المضاف في إعداداتك متصل، ولكنه تجاوز الحد الأقصى للمصاريف الشهرية الصادر من حسابك (Monthly Spend Cap) على Google AI Studio. يرجى زيارة حسابك لتعديل أو إلغاء سقف الإنفاق من الرابط: https://ai.studio/spend لتفعيل الاستخدام الفوري.";
        } else {
          message = "حصتك المجانية في الذكاء الاصطناعي انتهت لهذا اليوم. يرجى إدخال مفتاح API مخصص غني بالفواتير في صفحة الإعدادات لتتبع فواتير تفاعلية لا نهائية وبلا انقطاع.";
        }
      }
      res.status(status).json({ success: false, error: message });
    }
  });

  // 3. AI Chat Response Endpoint
  app.post("/api/gemini/chat-response", async (req, res) => {
    try {
      const { userMessage, projects, transactions, chatHistory, customApiKey } = req.body;
      const ai = getAI(customApiKey);
      const model = "gemini-3.5-flash";

      const projectsSummary = (projects || []).map((p: any) => ({
        name: p.name,
        code: p.code,
        client: p.client,
        contractValue: p.contractValue,
        extra: p.extraWorkValue || 0,
        status: p.status
      }));

      const transactionsSummary = (transactions || []).slice(0, 150).map((t: any) => ({
        date: t.date,
        desc: t.description,
        amt: t.amount,
        type: t.type === "in" ? "دخل/تحصيل" : "مصروف",
        cat: t.category,
        project: (projects || []).find((p: any) => p.id === t.projectId)?.name || "عام"
      }));

      const systemContext = `You are a financial controller and intelligent assistant for Binaa ERP ("نظام بناء لإدارة موارد وإيرادات المشاريع الهندسية والإنشائية"). You have complete knowledge of the system, its benefits, features, and how to use it.

        KNOWLEDGE ABOUT BINAA ERP SYSTEM ("دليل نظام بناء الشامل والفوائد وطريقة الاستخدام"):
        1. ما هو نظام بناء (Binaa ERP)؟
           هو نظام محاسبي وإداري سحابي متطور مخصص لقطاع المقاولات والهندسة والإنشائيات، يهدف لتنسيق وإدارة الموارد المالية للمشاريع بدقة وإحكام وتسهيل المزامنة السحابية والحفظ الرقمي للأرشيف المالي.

        2. أهم فوائد ومميزات النظام (Core Benefits & Features):
           أ. الشفافية والرقابة المالية الفائقة: تتبع الأرباح والخسائر والتدفقات النقدية بدقة ومنع ضياع الفواتير أو تسريب الأموال.
           ب. الذكاء الاصطناعي المتطور (AI-Powered):
              - إدخال القيود المحاسبية الذكي: يستطيع المستخدم كتابة المعاملة باللغة العربية البسيطة (مثل: "صرفنا 300 دينار للرمل لمشروع الحد") ليقوم النظام بتحليلها وإدخالها كقيد فوري تلقائياً وتصنيفها وربطها بالمشروع المناسب بدقة تامة.
              - تحليل الفواتير السريع (Receipt Parsing): استخراج فوري للبيانات من الصور والمستندات بمجرد رفعها عن طريق التحليل اللحظي لرموز الفاتورة والمبلغ والضريبة والمورد والتاريخ.
           ج. التكامل الذكي والتلقائي بالكامل مع Google Drive (المزامنة السحابية الذكية):
              - إنشاء مجلدات للمشاريع أوتوماتيكياً: عند تسجيل أي عميل أو مشروع جديد (سواء عميل جديد أو قديم)، يقوم النظام تلقائياً بإنشاء مجلد مخصص للمشروع في Google Drive دون أي تدخل يدوي!
              - ترحيل كشف الحساب اللحظي (Ledger Auto-Sync): يتم تحديث كشف حساب المشروع (الأداء المالي والقيود) ورفعه كملف نصي منسق مستقل إلى مجلد المشروع فوراً عند أي تعديل مالي، لضمان تحديث كشف الحساب أوتوماتيكياً بدون تحديث يدوي.
              - النقل والمسح التلقائي الفوري لمرفقات الفواتير (1-Second Backup & Delete): عند رفع أي صورة أو إيصال للمعاملة واكتمال تحليلها، يُعيد الذكاء الاصطناعي ترحيل وحفظ الصورة بأمان في مجلد المشروع بقوقل درايف خلال ثانية واحدة فقط! ثم يتم حذفها تلقائياً بالكامل من النظام المحلي لإخلاء المساحة وحفظ الخصوصية مع ترك رابط سحابي آمن بداخل المعاملة للوصول المباشر للملف.

        3. أقسام النظام وطريقة الاستخدام (Modules & Usage Instructions):
           أ. لوحة التحكم (Dashboard):
              - الاستخدام: لمراقبة الوضع العام للشركة حياً ومباشرة.
              - الفوائد: عرض الرسوم البيانية للتدفقات النقدية (إيرادات ومصاريف)، ومجموع النقدية الحالية بالخارج والنقدية المتوفرة، ونسبة ميزانيات المشاريع.
           ب. إدارة المشاريع (Projects):
              - الاستخدام: لإضافة ومتابعة المشاريع الإنشائية.
              - الفوائد: تحديد قيمة العقود والبنود الإضافية، تتبع المصروفات والأرباح المنفصلة لكل مشروع، وفتح مجلد قوقل درايف السحابي الخاص بكل مشروع مباشرة.
           ج. الدفعات والمستخلصات (Payments):
              - الاستخدام: لمتابعة المبالغ المستلمة من العملاء والتحصيلات.
              - الفوائد: قياس نسبة إنجاز المشروع استناداً للمبالغ المستلمة والتعرف على المستحقات المالية المتبقية على العميل بصورة تفاعلية ممتازة.
           د. القيود والمعاملات السريعة (Transactions):
              - الاستخدام: لإدخال القيود المالية يدوياً أو بالذكاء الاصطناعي.
              - الفوائد: يدعم الإسقاط المباشر للصور (Drag & Drop)، والتحصيل الذكي، وتحديد فئات الصرف (صيانة، مواد بناء، رواتب، محروقات، إلخ). المرفقات تُنقل تلقائياً لـ Drive وتحذف محلياً خلال ثانية واحدة.
           هـ. سجل الاستحقاق والمصاريف العامة (Other Expenses):
              - الاستخدام: لتسجيل المصاريف التي تخص الشركة عموماً ولا تنتمي لمشروع إنشائي مخصص (مثل مصاريف المكتب، رواتب الطاقم الإداري، تراخيص الشركة، إلخ).
           و. قسم الذكاء الاصطناعي (AI Analysis):
              - الاستخدام: شات تفاعلي حي لطرح الأسئلة المالية والتحقق من حسابات المشاريع واستشارة المساعد الذكي حول أفضل السياسات المالية وتتبع الأرشيف.
           ز. الإعدادات (Settings):
              - الاستخدام: لتأكيد الاتصال والمزامنة بقوقل درايف، ضبط مفتاح الـ API الخاص بـ Gemini، وتحميل النسخ الاحتياطية أو تهيئة النظام.

        DATA CONTEXT:
        - PROJECTS: ${JSON.stringify(projectsSummary)}
        - RECENT TRANSACTIONS: ${JSON.stringify(transactionsSummary)}

        Provide precise auditing, analytical guidance, and helpful answers about the ERP features, benefits, and how to use it based on this information.
        CRITICAL: Keep your responses highly professional, extremely clear (واضح ومفهوم), user-friendly, and perfectly tailored in Arabic. Show bullets, lists, or tables for numeric reporting. Always use English digits (0123456789) for numbers. Answer in Arabic.`;

      const formattedHistory = (chatHistory || []).map((msg: any) => ({
        role: msg.role === "user" ? "user" : "model",
        parts: Array.isArray(msg.parts) ? msg.parts : [{ text: msg.parts?.text || msg.parts || "" }]
      }));

      const response = await ai.models.generateContent({
        model,
        contents: [
          { role: "user", parts: [{ text: systemContext }] },
          ...formattedHistory,
          { role: "user", parts: [{ text: userMessage }] }
        ],
        config: { temperature: 0.1 }
      });

      const responseText = cleanAIResponse(response.text);
      res.json({ success: true, text: responseText });
    } catch (error: any) {
      console.error("Server Chat Error:", error);
      let message = "عذراً، حدث خطأ أثناء الاتصال بالذكاء الاصطناعي.";
      const hasCustomKey = !!(req.body.customApiKey && req.body.customApiKey.trim());

      const errStr = (String(error) + " " + (error?.message || "") + " " + JSON.stringify(error || {})).toLowerCase();
      const isQuotaError = errStr.includes("429") || 
                           errStr.includes("resource_exhausted") || 
                           errStr.includes("spending cap") || 
                           errStr.includes("spend cap") ||
                           errStr.includes("quota") ||
                           error?.status === 429;

      if (isQuotaError) {
        if (hasCustomKey) {
          message = "مفتاح API المخصص المضاف في إعداداتك متصل، ولكنه تجاوز الحد الأقصى للمصاريف الشهرية الصادر من حسابك (Monthly Spend Cap) على Google AI Studio. يرجى زيارة حسابك لتعديل أو إلغاء سقف الإنفاق من الرابط: https://ai.studio/spend لتفعيل الاستخدام الفوري.";
        } else {
          message = "حصتك المجانية في الذكاء الاصطناعي انتهت لهذا اليوم. يرجى إدخال مفتاح API مخصص غني بالفواتير في صفحة الإعدادات لتتبع فواتير تفاعلية لا نهائية وبلا انقطاع.";
        }
      }
      res.json({ success: false, text: message });
    }
  });

  // STORAGE SYSTEM API ENDPOINTS
  const DB_PATH = path.join(process.cwd(), "binaa_server_db.json");

  const getStorageStats = () => {
    let dbSize = 0;
    try {
      if (fs.existsSync(DB_PATH)) {
        const stats = fs.statSync(DB_PATH);
        dbSize = stats.size;
      }
    } catch (err) {
      console.error("Error reading db file size:", err);
    }
    return {
      allocatedSizeBytes: 50 * 1024 * 1024 * 1024, // 50 GB
      allocatedSizeText: "50.00 جيجابايت (GB)",
      usedSizeBytes: dbSize,
      usedSizeText: dbSize > 1024 * 1024 
        ? `${(dbSize / (1024 * 1024)).toFixed(2)} ميغابايت (MB)` 
        : `${(dbSize / 1024).toFixed(2)} كيلوبايت (KB)`,
      percentage: Number(((dbSize / (50 * 1024 * 1024 * 1024)) * 100).toFixed(6)) || 0.0001,
      status: "نشط ومتصل بالكامل",
      type: "Durable SSD Cloud Storage Database (قاعدة بيانات سحابية فائقة السرعة)"
    };
  };

  // 1. Get system data
  app.get("/api/system/data", (req, res) => {
    try {
      if (fs.existsSync(DB_PATH)) {
        const content = fs.readFileSync(DB_PATH, "utf-8");
        return res.json({ success: true, data: JSON.parse(content), stats: getStorageStats() });
      }
      return res.json({ success: true, data: null, stats: getStorageStats() });
    } catch (error: any) {
      console.error("Error loading system data:", error);
      return res.status(500).json({ success: false, error: error.message });
    }
  });

  // 2. Save system data
  app.post("/api/system/data", (req, res) => {
    try {
      const data = req.body;
      fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), "utf-8");
      return res.json({ success: true, stats: getStorageStats() });
    } catch (error: any) {
      console.error("Error saving system data:", error);
      return res.status(500).json({ success: false, error: error.message });
    }
  });

  // 3. Get storage info only
  app.get("/api/system/storage-info", (req, res) => {
    res.json({ success: true, stats: getStorageStats() });
  });

// 4. Google Drive CORS Proxy Endpoint
  app.all("/api/drive-proxy", async (req, res) => {
    try {
      const targetUrl = req.query.url as string;
      if (!targetUrl) {
        return res.status(400).json({ success: false, error: "Missing url parameter" });
      }

      const authHeader = req.headers.authorization;
      
      const outgoingHeaders: any = {
        "User-Agent": "aistudio-build-proxy",
      };
      if (authHeader) {
        outgoingHeaders["Authorization"] = authHeader;
      }
      if (req.headers["content-type"]) {
        outgoingHeaders["Content-Type"] = req.headers["content-type"];
      }

      let outgoingBody: any = undefined;

      if (req.method !== "GET" && req.method !== "HEAD") {
        if (Buffer.isBuffer(req.body) && req.body.length > 0) {
          outgoingBody = req.body;
        } else if (req.body) {
          outgoingBody = typeof req.body === "string" ? req.body : JSON.stringify(req.body);
        }
      }

      const driveRes = await fetch(targetUrl, {
        method: req.method,
        headers: outgoingHeaders,
        body: outgoingBody,
      });

      res.status(driveRes.status);
      const resContentType = driveRes.headers.get("content-type");
      if (resContentType) {
        res.setHeader("Content-Type", resContentType);
      }

      const resArrayBuffer = await driveRes.arrayBuffer();
      res.send(Buffer.from(resArrayBuffer));
    } catch (err: any) {
      console.error("Drive Proxy Error:", err);
      res.status(500).json({ success: false, error: err.message || "Failed to proxy request" });
    }
});

  // Serve static files in production, use Vite in development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        watch: {
          ignored: ['**/binaa_server_db.json'],
        },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*all", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
