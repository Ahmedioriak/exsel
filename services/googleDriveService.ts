import { getCachedAccessToken, clearCachedAccessToken } from "./googleAuth";

const DRIVE_API_URL = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD_API_URL = "https://www.googleapis.com/upload/drive/v3";

/**
 * Basic helper to perform authenticated fetch requests to Google Drive API
 */
async function driveFetch(endpoint: string, options: RequestInit = {}): Promise<any> {
  const token = getCachedAccessToken();
  if (!token) {
    throw new Error("لم يتم تسجيل الدخول إلى Google Drive أو انتهت صلاحية الجلسة.");
  }

  const headers = new Headers(options.headers || {});
  headers.set("Authorization", `Bearer ${token}`);

  const proxyUrl = `/api/drive-proxy?url=${encodeURIComponent(`${DRIVE_API_URL}${endpoint}`)}`;
  const response = await fetch(proxyUrl, {
    ...options,
    headers,
  });

  if (!response.ok) {
    if (response.status === 401) {
      clearCachedAccessToken();
    }
    const errText = await response.text();
    console.error("Google Drive API Error Response:", errText);
    throw new Error(`خطأ في Google Drive API: ${response.statusText}. التفاصيل: ${errText}`);
  }

  return response.json();
}

/**
 * Find a folder by name optionally inside a parent folder
 */
export async function findDriveFolder(folderName: string, parentId?: string): Promise<string | null> {
  try {
    let query = `mimeType = 'application/vnd.google-apps.folder' and name = '${folderName.replace(/'/g, "\\'")}' and trashed = false`;
    if (parentId) {
      query += ` and '${parentId}' in parents`;
    }
    
    const url = `/files?q=${encodeURIComponent(query)}&fields=files(id,name)`;
    const result = await driveFetch(url, { method: "GET" });
    
    if (result.files && result.files.length > 0) {
      return result.files[0].id;
    }
    return null;
  } catch (error) {
    console.error(`Error finding folder ${folderName}:`, error);
    return null;
  }
}

/**
 * Create a folder in Google Drive
 */
export async function createDriveFolder(folderName: string, parentId?: string): Promise<string> {
  const body: any = {
    name: folderName,
    mimeType: "application/vnd.google-apps.folder",
  };
  if (parentId) {
    body.parents = [parentId];
  }

  const result = await driveFetch("/files", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  return result.id;
}

/**
 * Ensures a main parent folder exists in Drive and returns its ID
 */
export async function getOrCreateRootFolder(): Promise<string> {
  let rootName = "ERP Binaa - نظام بناء للمقاولات";
  try {
    const savedSettings = localStorage.getItem("binaa_settings");
    if (savedSettings) {
      const parsed = JSON.parse(savedSettings);
      if (parsed.googleDriveRootFolderName && parsed.googleDriveRootFolderName.trim()) {
        rootName = parsed.googleDriveRootFolderName.trim();
      }
    }
  } catch (e) {
    console.warn("Could not read googleDriveRootFolderName from localStorage:", e);
  }

  let folderId = await findDriveFolder(rootName);
  if (!folderId) {
    folderId = await createDriveFolder(rootName);
  }
  return folderId;
}

/**
 * Ensures a project folder inside the main Binaa folder exists and returns its ID
 */
export async function getOrCreateProjectFolder(projectName: string): Promise<string> {
  const rootId = await getOrCreateRootFolder();
  let projFolderId = await findDriveFolder(projectName, rootId);
  if (!projFolderId) {
    projFolderId = await createDriveFolder(projectName, rootId);
  }
  return projFolderId;
}

/**
 * Verifies if an existing drive folder ID actually exists, is not trashed and is accessible.
 * If yes, returns it. If not, looks up by name or creates a new one, and returns its ID.
 */
export async function getValidProjectFolderId(projectName: string, existingFolderId?: string): Promise<string> {
  const token = getCachedAccessToken();
  if (!token) {
    throw new Error("لم يتم تسجيل الدخول إلى Google Drive.");
  }

  if (existingFolderId) {
    try {
      const folderInfo = await driveFetch(`/files/${existingFolderId}?fields=id,trashed,mimeType`);
      if (folderInfo && !folderInfo.trashed && folderInfo.mimeType === "application/vnd.google-apps.folder") {
        return folderInfo.id;
      }
    } catch (e) {
      console.warn(`Folder ID ${existingFolderId} validation failed or not found, auto-creating/finding...`, e);
    }
  }

  // Fallback: look up by name or create a new one
  return await getOrCreateProjectFolder(projectName);
}

/**
 * Permanently deletes the main Binaa root folder and everything inside it from Google Drive
 */
export async function deleteAllBinaaDriveData(): Promise<boolean> {
  const token = getCachedAccessToken();
  if (!token) {
    throw new Error("لم يتم ربط أو تسجيل الدخول في حساب قوقل درايف لنتمكن من تنظيفه.");
  }

  let rootName = "ERP Binaa - نظام بناء للمقاولات";
  try {
    const savedSettings = localStorage.getItem("binaa_settings");
    if (savedSettings) {
      const parsed = JSON.parse(savedSettings);
      if (parsed.googleDriveRootFolderName && parsed.googleDriveRootFolderName.trim()) {
        rootName = parsed.googleDriveRootFolderName.trim();
      }
    }
  } catch (e) {
    console.warn("Could not read googleDriveRootFolderName from localStorage:", e);
  }

  const folderId = await findDriveFolder(rootName);
  if (folderId) {
    await deleteDriveFile(folderId);
    return true;
  }
  return false;
}

/**
 * Utility to convert base64 data URL to an actual Blob
 */
function dataURItoBlob(dataURI: string): Blob {
  // convert base64/URLEncoded data component to raw binary data held in a string
  let byteString;
  if (dataURI.split(",")[0].indexOf("base64") >= 0) {
    byteString = atob(dataURI.split(",")[1]);
  } else {
    byteString = unescape(dataURI.split(",")[1]);
  }

  // separate out the mime component
  const mimeString = dataURI.split(",")[0].split(":")[1].split(";")[0];

  // write the bytes of the string to a typed array
  const ia = new Uint8Array(byteString.length);
  for (let i = 0; i < byteString.length; i++) {
    ia[i] = byteString.charCodeAt(i);
  }

  return new Blob([ia], { type: mimeString });
}

/**
 * Upload a file (either Blob, string content, or base64 attachments) to a Google Drive folder
 */
export async function uploadFileToFolder(
  folderId: string,
  fileName: string,
  mimeType: string,
  content: string | Blob
): Promise<any> {
  const token = getCachedAccessToken();
  if (!token) {
    throw new Error("لم يتم تسجيل الدخول إلى Google Drive.");
  }

  let finalBlob: Blob;
  if (content instanceof Blob) {
    finalBlob = content;
  } else if (typeof content === "string" && content.startsWith("data:")) {
    finalBlob = dataURItoBlob(content);
  } else {
    // Treat plain string as text/plain or equivalent
    finalBlob = new Blob([content], { type: mimeType });
  }

  // Google Drive multipart upload requires both metadata and media content
  const boundary = "------BinaaErpMultipartUploadBoundary";
  const metadata = {
    name: fileName,
    parents: [folderId],
  };

  const metadataPart = [
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    JSON.stringify(metadata),
    "",
  ].join("\r\n");

  const mediaHeader = [
    `--${boundary}`,
    `Content-Type: ${finalBlob.type || mimeType}`,
    "",
    "",
  ].join("\r\n");

  const footer = `\r\n--${boundary}--`;

  // Read media blob content or load into arrayBuffer
  const arrayBuffer = await finalBlob.arrayBuffer();
  
  // Assemble the body using Uint8Array
  const encoder = new TextEncoder();
  const metadataBytes = encoder.encode(metadataPart);
  const mediaHeaderBytes = encoder.encode(mediaHeader);
  const footerBytes = encoder.encode(footer);

  const payload = new Uint8Array(
    metadataBytes.byteLength + mediaHeaderBytes.byteLength + arrayBuffer.byteLength + footerBytes.byteLength
  );

  payload.set(metadataBytes, 0);
  payload.set(mediaHeaderBytes, metadataBytes.byteLength);
  payload.set(new Uint8Array(arrayBuffer), metadataBytes.byteLength + mediaHeaderBytes.byteLength);
  payload.set(footerBytes, metadataBytes.byteLength + mediaHeaderBytes.byteLength + arrayBuffer.byteLength);

  const proxyUrl = `/api/drive-proxy?url=${encodeURIComponent(`${DRIVE_UPLOAD_API_URL}/files?uploadType=multipart`)}`;
  const response = await fetch(proxyUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body: payload,
  });

  if (!response.ok) {
    if (response.status === 401) {
      clearCachedAccessToken();
    }
    const errText = await response.text();
    console.error("Upload error response:", errText);
    throw new Error(`تعذر رفع الملف إلى قوقل درايف: ${response.statusText}`);
  }

  return response.json();
}

/**
 * Delete a file or folder from Google Drive by ID
 */
export async function deleteDriveFile(fileId: string): Promise<any> {
  const token = getCachedAccessToken();
  if (!token) return;

  try {
    const proxyUrl = `/api/drive-proxy?url=${encodeURIComponent(`${DRIVE_API_URL}/files/${fileId}`)}`;
    const response = await fetch(proxyUrl, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    if (!response.ok) {
      console.warn(`Could not delete file ${fileId}:`, response.statusText);
    }
  } catch (error) {
    console.error(`Error deleting file ${fileId} from Drive:`, error);
  }
}

/**
 * Write/Append transaction ledger report summary for a project inside its drive folder.
 * Creates an elegant text log describing current balance, expenses and incomes.
 */
export async function syncProjectLedgerToFolder(
  folderId: string,
  projectName: string,
  transactions: any[]
): Promise<any> {
  const inTx = transactions.filter((t) => t.type === "in");
  const outTx = transactions.filter((t) => t.type === "out");
  const totalIn = inTx.reduce((sum, t) => sum + t.amount, 0);
  const totalOut = outTx.reduce((sum, t) => sum + t.amount, 0);
  const balance = totalIn - totalOut;

  let reportText = `================================================
تقرير كشف المعاملات المالي - نظام بناء للمقاولات
================================================
المشروع: ${projectName}
تاريخ التحديث: ${new Date().toLocaleString("ar-BH")}
إجمالي التحصيل والوارد: ${totalIn.toFixed(3)} BD
إجمالي المصاريف والمنصرف: ${totalOut.toFixed(3)} BD
رصيد المشروع الحالي: ${balance.toFixed(3)} BD
الحالة: ${balance >= 0 ? "فائض مالي" : "عجز مالي"}

------------------------------------------------
سجل تفصيلي بكافة المعاملات المالية الحالية:
------------------------------------------------
`;

  const allTx = [...transactions].sort((a,b) => b.date.localeCompare(a.date));
  allTx.forEach((t, i) => {
    reportText += `[${i + 1}] التاريخ: ${t.date} | القيمة: ${t.amount.toFixed(3)} BD ${t.taxAmount ? `(شاملة ضريبة: ${t.taxAmount.toFixed(3)} BD)` : ""} | الاتجاه: ${t.type === "in" ? "وارد / مقبوضات" : "صادر / مصروفات"} | صنف: ${t.category} | المورد/الجهة: ${t.supplier || "غير محدد"}
     - البيان: ${t.description}
     - كود المرجع: ${t.referenceCode || "بدون"}
     ---------------------------------------------\n`;
  });

  reportText += `\n* تم توليد ومزامنة هذه المذكرة تلقائياً بمجرد المزامنة والتحليل الفوري عبر نظام Binaa ERP الذكي.`;

  // Search if ledger file "الأداء المالي للمشروع والقيود.txt" already exists inside folder to update it or create new
  const token = getCachedAccessToken();
  if (!token) return;

  try {
    const query = `name = 'الأداء المالي للمشروع والقيود.txt' and '${folderId}' in parents and trashed = false`;
    const searchUrl = `/files?q=${encodeURIComponent(query)}&fields=files(id)`;
    const searchResult = await driveFetch(searchUrl, { method: "GET" });

    if (searchResult.files && searchResult.files.length > 0) {
      // It exists! We can overwrite it to keep it fresh with new transactions
      const existingFileId = searchResult.files[0].id;

      // Automatically delete any older duplicate files to guarantee ONLY ONE file exists
      if (searchResult.files.length > 1) {
        for (let i = 1; i < searchResult.files.length; i++) {
          await deleteDriveFile(searchResult.files[i].id);
        }
      }
      
      const fileBlob = new Blob([reportText], { type: "text/plain; charset=UTF-8" });
      const proxyUrl = `/api/drive-proxy?url=${encodeURIComponent(`${DRIVE_UPLOAD_API_URL}/files/${existingFileId}?uploadType=media`)}`;
      const patchResponse = await fetch(proxyUrl, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "text/plain; charset=UTF-8",
        },
        body: fileBlob,
      });

      if (!patchResponse.ok) {
        throw new Error("Could not update existing balance sheet");
      }
      return await patchResponse.json();
    } else {
      // Create new file
      return await uploadFileToFolder(folderId, "الأداء المالي للمشروع والقيود.txt", "text/plain; charset=UTF-8", reportText);
    }
  } catch (error) {
    console.error("Error syncing project ledger output to Google Drive:", error);
    // Fallback simply write new uploader anyway
    return await uploadFileToFolder(folderId, "الأداء المالي للمشروع والقيود.txt", "text/plain; charset=UTF-8", reportText);
  }
}

/**
 * Generates an elegant CSV spreadsheet content with BOM so Excel displays Arabic perfectly.
 */
export function generateProjectCSV(projectName: string, transactions: any[]): string {
  const inTx = transactions.filter((t) => t.type === "in");
  const outTx = transactions.filter((t) => t.type === "out");
  
  const totalInNet = inTx.reduce((sum, t) => sum + t.amount, 0);
  const totalInTax = inTx.reduce((sum, t) => sum + (t.taxAmount || 0), 0);
  const totalInGross = totalInNet + totalInTax;

  const totalOutNet = outTx.reduce((sum, t) => sum + t.amount, 0);
  const totalOutTax = outTx.reduce((sum, t) => sum + (t.taxAmount || 0), 0);
  const totalOutGross = totalOutNet + totalOutTax;

  const balanceNet = totalInNet - totalOutNet;
  const balanceTax = totalInTax - totalOutTax;
  const balanceGross = totalInGross - totalOutGross;

  // UTF-8 BOM for Arabic Excel support
  let csv = "\uFEFF";

  // Metadata headers in CSV
  csv += `"سجل كشف الحساب المالي للمشروع - تصدير لبرنامج إكسل (Excel)"\n`;
  csv += `"اسم المشروع:","${projectName.replace(/"/g, '""')}"\n`;
  csv += `"تاريخ التحديث والمزامنة:","${new Date().toLocaleString("ar-BH")}"\n`;
  csv += `\n`;
  csv += `"الملخص المالي العام للمشروع","المبلغ الصافي (صافي بدون ضريبة)","مبلغ الضريبة (VAT)","المبلغ الإجمالي (شامل الضريبة)"\n`;
  csv += `"إجمالي المقبوضات والوارد (In):","${totalInNet.toFixed(3)} BD","${totalInTax.toFixed(3)} BD","${totalInGross.toFixed(3)} BD"\n`;
  csv += `"إجمالي المصاريف والمنصرف (Out):","${totalOutNet.toFixed(3)} BD","${totalOutTax.toFixed(3)} BD","${totalOutGross.toFixed(3)} BD"\n`;
  csv += `"رصيد المشروع والمال المتبقي (Balance):","${balanceNet.toFixed(3)} BD","${balanceTax.toFixed(3)} BD","${balanceGross.toFixed(3)} BD"\n`;
  csv += `"حالة ميزانية المشروع الحالية:","${balanceGross >= 0 ? "فائض مالي" : "عجز مالي"}"\n`;
  csv += `\n`; // divider

  // Column titles
  csv += `"الرقم","معرف المعاملة","التاريخ","النوع","التصنيف","المبلغ الصافي (بدون ضريبة) BD","مبلغ الضريبة (VAT) BD","المبلغ الإجمالي الكلي (شامل الضريبة) BD","الجهة / المورد / العميل","البيان والوصف والتفاصيل","رقم المرجع / الإيصال","رابط المرفق السحابي في درايف"\n`;

  // Sort transactions in stable chronological order to assign stable attachment sequence numbers
  const stableOrder = [...transactions].sort((a, b) => {
    const dateCompare = (a.date || "").localeCompare(b.date || "");
    if (dateCompare !== 0) return dateCompare;
    return (a.id || "").localeCompare(b.id || "");
  });
  const txsWithAttachments = stableOrder.filter(t => t.attachment);

  const sortedTx = [...transactions].sort((a, b) => b.date.localeCompare(a.date));
  sortedTx.forEach((t, i) => {
    const idx = i + 1;
    const date = t.date || '';
    const typeAr = t.type === 'in' ? 'وارد / مقبوض مالي' : 'صادر / مصروف مالي';
    
    let catAr = 'مصروفات متنوعة';
    if (t.category === 'salary') catAr = 'رواتب وأجور العمال';
    else if (t.category === 'materials') catAr = 'شراء مواد ومستلزمات';
    else if (t.category === 'client_payment') catAr = 'دفعة مستلمة من العميل';
    else if (t.category === 'fuel') catAr = 'تزويد وقود ومحروقات';
    else if (t.category === 'fuel_consumption') catAr = 'استهلاك وقود ومحروقات';
    else if (t.category === 'admin_expenses') catAr = 'مصاريف إدارية ومكتبية';
    else if (t.category && t.category !== 'other') catAr = t.category;

    const netAmount = t.amount ? t.amount.toFixed(3) : '0.000';
    const taxAmount = t.taxAmount ? t.taxAmount.toFixed(3) : '0.000';
    const grossAmount = (t.amount + (t.taxAmount || 0)).toFixed(3);
    
    const supplier = (t.supplier || '').replace(/"/g, '""');
    const desc = (t.description || '').replace(/"/g, '""');
    const refCode = (t.referenceCode || '').replace(/"/g, '""');
    
    let attachmentCell = 'بدون مرفق';
    if (t.attachment) {
      const attachmentIndex = txsWithAttachments.findIndex(item => item.id === t.id);
      const imgNumber = attachmentIndex !== -1 ? attachmentIndex + 1 : 1;

      if (t.attachment.startsWith('drive:')) {
        const driveId = t.attachment.replace('drive:', '');
        const url = `https://drive.google.com/open?id=${driveId}`;
        attachmentCell = `=HYPERLINK(""${url}"", ""${imgNumber}"")`;
      } else if (t.attachment.startsWith('http')) {
        attachmentCell = `=HYPERLINK(""${t.attachment}"", ""${imgNumber}"")`;
      } else {
        attachmentCell = `${imgNumber}`;
      }
    }

    csv += `"${idx}","${t.id || ''}","${date}","${typeAr}","${catAr}","${netAmount}","${taxAmount}","${grossAmount}","${supplier}","${desc}","${refCode}","${attachmentCell}"\n`;
  });

  return csv;
}

/**
 * Fetches the raw content of a file in Google Drive.
 */
export async function fetchDriveFileContent(fileId: string): Promise<string> {
  const token = getCachedAccessToken();
  if (!token) {
    throw new Error("لم يتم تسجيل الدخول إلى Google Drive.");
  }
  const proxyUrl = `/api/drive-proxy?url=${encodeURIComponent(`${DRIVE_API_URL}/files/${fileId}?alt=media`)}`;
  const response = await fetch(proxyUrl, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!response.ok) {
    if (response.status === 401) {
      clearCachedAccessToken();
    }
    throw new Error(`تعذر جلب محتوى الملف من قوقل درايف: ${response.statusText}`);
  }
  return await response.text();
}

/**
 * Parses a CSV report exported previously back into a list of transactions.
 */
export function parseCSVToTransactions(csvContent: string): any[] {
  const transactions: any[] = [];
  const lines = csvContent.split(/\r?\n/);
  
  for (const line of lines) {
    if (!line.trim()) continue;
    
    // Parse CSV line with quotes
    const cells: string[] = [];
    let currentCell = "";
    let insideQuote = false;
    
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        if (insideQuote && line[i + 1] === '"') {
          // escaped quote
          currentCell += '"';
          i++;
        } else {
          insideQuote = !insideQuote;
        }
      } else if (char === ',' && !insideQuote) {
        cells.push(currentCell);
        currentCell = "";
      } else {
        currentCell += char;
      }
    }
    cells.push(currentCell);
    
    // Check if it's a data row (length >= 12 and first cell is digits)
    if (cells.length >= 12 && /^\d+$/.test(cells[0])) {
      const id = cells[1] || "";
      if (!id) continue;
      
      const date = cells[2] || "";
      const typeAr = cells[3] || "";
      const type = typeAr.includes("وارد") ? "in" : "out";
      
      const catAr = cells[4] || "";
      let category = "other";
      if (catAr.includes("رواتب")) category = "salary";
      else if (catAr.includes("مواد")) category = "materials";
      else if (catAr.includes("دفعة")) category = "client_payment";
      else if (catAr.includes("تزويد")) category = "fuel";
      else if (catAr.includes("استهلاك")) category = "fuel_consumption";
      else if (catAr.includes("إدارية")) category = "admin_expenses";
      else category = catAr;
      
      const amount = parseFloat(cells[5]) || 0;
      const taxAmount = parseFloat(cells[6]) || 0;
      const supplier = cells[8] || "";
      const description = cells[9] || "";
      const referenceCode = cells[10] || "";
      
      let attachment: string | undefined = undefined;
      const attachmentCell = cells[11] || "";
      if (attachmentCell && attachmentCell !== "بدون مرفق") {
        if (attachmentCell.includes("id=")) {
          const match = attachmentCell.match(/id=([^&]+)/);
          if (match) {
            attachment = `drive:${match[1]}`;
          }
        } else if (attachmentCell.startsWith("http")) {
          attachment = attachmentCell;
        } else {
          attachment = attachmentCell;
        }
      }
      
      transactions.push({
        id,
        date,
        type,
        category,
        amount,
        taxAmount,
        supplier,
        description,
        referenceCode,
        attachment
      });
    }
  }
  return transactions.filter(t => t.referenceCode !== "AI-LOCAL-BACKUP" && t.supplier !== "مورد محلي احتياطي");
}

/**
 * Synchronize the project's transactions into an elegant, live, Arabic Excel CSV report in Google Drive.
 * Automatically fetches the existing sheet, extracts past transaction records, merges them with new ones,
 * and writes the complete consolidated ledger back. Returns the merged list of transactions.
 */
export async function syncProjectExcelSheetToFolder(
  folderId: string,
  projectName: string,
  transactions: any[]
): Promise<any[]> {
  const token = getCachedAccessToken();
  if (!token) return transactions;

  const fileName = "كشف الحساب المالي والقيود للمشروع - اكسل.csv";
  let mergedTransactions = [...transactions];

  try {
    const query = `name = '${fileName}' and '${folderId}' in parents and trashed = false`;
    const searchUrl = `/files?q=${encodeURIComponent(query)}&fields=files(id)`;
    const searchResult = await driveFetch(searchUrl, { method: "GET" });

    let existingFileId: string | null = null;
    if (searchResult.files && searchResult.files.length > 0) {
      existingFileId = searchResult.files[0].id;

      // Automatically delete any older duplicate files to guarantee ONLY ONE file exists
      if (searchResult.files.length > 1) {
        for (let i = 1; i < searchResult.files.length; i++) {
          await deleteDriveFile(searchResult.files[i].id);
        }
      }

      // Fetch and parse the existing CSV report
      try {
        const existingCsvContent = await fetchDriveFileContent(existingFileId);
        if (existingCsvContent) {
          // Get local tracker sets
          let deletedIds: string[] = [];
          try {
            deletedIds = JSON.parse(localStorage.getItem("binaa_deleted_transaction_ids") || "[]");
          } catch (e) {}

          let syncedIds: string[] = [];
          try {
            syncedIds = JSON.parse(localStorage.getItem("binaa_synced_transaction_ids") || "[]");
          } catch (e) {}
          const syncedSet = new Set(syncedIds);

          const pastTransactions = parseCSVToTransactions(existingCsvContent);
          const pastMap = new Map<string, any>();
          pastTransactions.forEach((t) => {
            if (t.id && !deletedIds.includes(t.id)) {
              pastMap.set(t.id, t);
            }
          });

          // Detect transactions deleted in Drive directly
          // If a transaction was in syncedSet (previously synced) but is now missing from Google Drive's parsed pastTransactions,
          // then the user deleted it directly in the Drive Excel sheet! We should remove it from the local list.
          const transactionsDeletedInDrive: string[] = [];
          const activeLocalTransactions = transactions.filter((t) => {
            if (t.id && syncedSet.has(t.id) && !pastMap.has(t.id)) {
              transactionsDeletedInDrive.push(t.id);
              return false; // delete from local
            }
            return true;
          });

          if (transactionsDeletedInDrive.length > 0) {
            console.log("Detected deletions in Google Drive Excel. Will delete locally:", transactionsDeletedInDrive);
            try {
              const pendingLocalDeletes = JSON.parse(localStorage.getItem("binaa_pending_local_deletes") || "[]");
              const updatedDeletes = Array.from(new Set([...pendingLocalDeletes, ...transactionsDeletedInDrive]));
              localStorage.setItem("binaa_pending_local_deletes", JSON.stringify(updatedDeletes));
            } catch (e) {}
          }

          const mergedMap = new Map<string, any>();
          
          // Seed map with existing/past transactions (that were not deleted locally)
          pastMap.forEach((t) => {
            mergedMap.set(t.id, t);
          });
          
          // Merge/overwrite with active local transactions
          activeLocalTransactions.forEach((t) => {
            const existing = mergedMap.get(t.id);
            if (existing) {
              const mergedAttachment = t.attachment || existing.attachment;
              mergedMap.set(t.id, { ...existing, ...t, attachment: mergedAttachment });
            } else {
              mergedMap.set(t.id, t);
            }
          });
          
          mergedTransactions = Array.from(mergedMap.values());
        }
      } catch (parseError) {
        console.warn("Could not download or parse existing Drive CSV, writing new content:", parseError);
      }
    }

    // Now generate the complete merged CSV
    const csvText = generateProjectCSV(projectName, mergedTransactions);

    if (existingFileId) {
      // Overwrite the existing file
      const fileBlob = new Blob([csvText], { type: "text/csv; charset=UTF-8" });
      const proxyUrl = `/api/drive-proxy?url=${encodeURIComponent(`${DRIVE_UPLOAD_API_URL}/files/${existingFileId}?uploadType=media`)}`;
      const patchResponse = await fetch(proxyUrl, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "text/csv; charset=UTF-8",
        },
        body: fileBlob,
      });

      if (!patchResponse.ok) {
        if (patchResponse.status === 401) {
          clearCachedAccessToken();
        }
        throw new Error("Could not update existing Excel CSV sheet");
      }
      await patchResponse.json();
    } else {
      // Create new file
      await uploadFileToFolder(folderId, fileName, "text/csv; charset=UTF-8", csvText);
    }

    // Record all successfully synced transaction IDs in localStorage
    try {
      const syncedIds = JSON.parse(localStorage.getItem("binaa_synced_transaction_ids") || "[]");
      const syncedSet = new Set(syncedIds);
      mergedTransactions.forEach((t) => {
        if (t.id) syncedSet.add(t.id);
      });
      localStorage.setItem("binaa_synced_transaction_ids", JSON.stringify(Array.from(syncedSet)));
    } catch (e) {}

    // Sync native Google Sheets as well
    try {
      await syncProjectGoogleSheetsToFolder(folderId, projectName, mergedTransactions);
    } catch (sheetErr) {
      console.error("Failed to sync Google Sheets:", sheetErr);
    }
  } catch (error) {
    console.error("Error syncing project Excel CSV output to Google Drive:", error);
    // Fall-back: write what we can
    try {
      const csvText = generateProjectCSV(projectName, mergedTransactions);
      await uploadFileToFolder(folderId, fileName, "text/csv; charset=UTF-8", csvText);
      await syncProjectGoogleSheetsToFolder(folderId, projectName, mergedTransactions).catch(() => {});
    } catch (fallbackErr) {
      console.error("Fallback upload failed as well:", fallbackErr);
    }
  }

  return mergedTransactions;
}

/**
 * Synchronize/Update a native Google Sheets document named "الأداء المالي والقيود للمشروع" inside the project folder.
 * Uses Google Drive's native conversion of uploaded CSV content into a Spreadsheet.
 */
export async function syncProjectGoogleSheetsToFolder(
  folderId: string,
  projectName: string,
  transactions: any[]
): Promise<any> {
  const token = getCachedAccessToken();
  if (!token) return;

  const sheetName = "الأداء المالي والقيود للمشروع";
  const csvText = generateProjectCSV(projectName, transactions);

  try {
    // Search for existing Google Sheets file with this exact name in the folder
    const query = `name = '${sheetName}' and '${folderId}' in parents and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`;
    const searchUrl = `/files?q=${encodeURIComponent(query)}&fields=files(id)`;
    const searchResult = await driveFetch(searchUrl, { method: "GET" });

    let existingFileId: string | null = null;
    if (searchResult.files && searchResult.files.length > 0) {
      existingFileId = searchResult.files[0].id;
      // Clean up older duplicates if any
      if (searchResult.files.length > 1) {
        for (let i = 1; i < searchResult.files.length; i++) {
          await deleteDriveFile(searchResult.files[i].id);
        }
      }
    }

    // Prepare multipart upload to create or update native Google Sheet
    const finalBlob = new Blob([csvText], { type: "text/csv; charset=UTF-8" });
    const boundary = "------BinaaErpMultipartUploadBoundary";
    
    // For PATCH, we do not need parents parameter
    const metadata = existingFileId
      ? { name: sheetName, mimeType: "application/vnd.google-apps.spreadsheet" }
      : { name: sheetName, parents: [folderId], mimeType: "application/vnd.google-apps.spreadsheet" };

    const metadataPart = [
      `--${boundary}`,
      "Content-Type: application/json; charset=UTF-8",
      "",
      JSON.stringify(metadata),
      "",
    ].join("\r\n");

    const mediaHeader = [
      `--${boundary}`,
      `Content-Type: text/csv; charset=UTF-8`,
      "",
      "",
    ].join("\r\n");

    const footer = `\r\n--${boundary}--`;

    const arrayBuffer = await finalBlob.arrayBuffer();
    const encoder = new TextEncoder();
    const metadataBytes = encoder.encode(metadataPart);
    const mediaHeaderBytes = encoder.encode(mediaHeader);
    const footerBytes = encoder.encode(footer);

    const payload = new Uint8Array(
      metadataBytes.byteLength + mediaHeaderBytes.byteLength + arrayBuffer.byteLength + footerBytes.byteLength
    );

    payload.set(metadataBytes, 0);
    payload.set(mediaHeaderBytes, metadataBytes.byteLength);
    payload.set(new Uint8Array(arrayBuffer), metadataBytes.byteLength + mediaHeaderBytes.byteLength);
    payload.set(footerBytes, metadataBytes.byteLength + mediaHeaderBytes.byteLength + arrayBuffer.byteLength);

    const urlPath = existingFileId ? `/files/${existingFileId}?uploadType=multipart` : `/files?uploadType=multipart`;
    const proxyUrl = `/api/drive-proxy?url=${encodeURIComponent(`${DRIVE_UPLOAD_API_URL}${urlPath}`)}`;
    const response = await fetch(proxyUrl, {
      method: existingFileId ? "PATCH" : "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: payload,
    });

    if (!response.ok) {
      if (response.status === 401) {
        clearCachedAccessToken();
      }
      const errText = await response.text();
      console.error("Create/Update Google Sheet error response:", errText);
    } else {
      return await response.json();
    }
  } catch (error) {
    console.error("Error syncing Google Sheet inside project folder:", error);
  }
}

/**
 * Fetches the Google Drive storage quota (limit and usage)
 */
export async function getDriveStorageQuota(): Promise<{ limit: number; usage: number; remaining: number } | null> {
  const token = getCachedAccessToken();
  if (!token) {
    return null;
  }
  try {
    const proxyUrl = `/api/drive-proxy?url=${encodeURIComponent("https://www.googleapis.com/drive/v3/about?fields=storageQuota")}`;
    const response = await fetch(proxyUrl, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    if (!response.ok) {
      throw new Error(`Quota fetch failed: ${response.statusText}`);
    }
    const result = await response.json();
    if (result && result.storageQuota) {
      const limit = parseInt(result.storageQuota.limit || "0", 10);
      const usage = parseInt(result.storageQuota.usage || "0", 10);
      const remaining = Math.max(0, limit - usage);
      return { limit, usage, remaining };
    }
    return null;
  } catch (error) {
    console.error("Error getting Drive storage quota:", error);
    return null;
  }
}

/**
 * Clears/Deletes all transaction rows in the project's Excel CSV and Google Sheets in Google Drive.
 * Writes a clean, empty template containing only headers and metadata.
 */
export async function clearProjectExcelSheetInFolder(
  folderId: string,
  projectName: string
): Promise<void> {
  const token = getCachedAccessToken();
  if (!token) return;

  const fileName = "كشف الحساب المالي والقيود للمشروع - اكسل.csv";
  const emptyCsvText = generateProjectCSV(projectName, []);

  try {
    // 1. Search for existing CSV file
    const query = `name = '${fileName}' and '${folderId}' in parents and trashed = false`;
    const searchUrl = `/files?q=${encodeURIComponent(query)}&fields=files(id)`;
    const searchResult = await driveFetch(searchUrl, { method: "GET" });

    let existingFileId: string | null = null;
    if (searchResult.files && searchResult.files.length > 0) {
      existingFileId = searchResult.files[0].id;
    }

    if (existingFileId) {
      // Overwrite CSV with empty CSV
      const fileBlob = new Blob([emptyCsvText], { type: "text/csv; charset=UTF-8" });
      const proxyUrl = `/api/drive-proxy?url=${encodeURIComponent(`${DRIVE_UPLOAD_API_URL}/files/${existingFileId}?uploadType=media`)}`;
      const patchResponse = await fetch(proxyUrl, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "text/csv; charset=UTF-8",
        },
        body: fileBlob,
      });

      if (!patchResponse.ok) {
        throw new Error("Could not clear existing Excel CSV sheet");
      }
      await patchResponse.json();
    } else {
      // Create new empty CSV file
      await uploadFileToFolder(folderId, fileName, "text/csv; charset=UTF-8", emptyCsvText);
    }

    // 2. Clear native Google Sheets as well
    await syncProjectGoogleSheetsToFolder(folderId, projectName, []);
  } catch (error) {
    console.error("Error clearing project Excel CSV in Google Drive:", error);
    throw error;
  }
}


