
export type TransactionType = 'in' | 'out';
export type TransactionCategory = 'salary' | 'materials' | 'client_payment' | 'fuel' | 'fuel_consumption' | 'admin_expenses' | 'other';
export type TaxSetting = 'inclusive' | 'exclusive' | 'none';

export interface Project {
  id: string;
  name: string;
  code: string;
  contractValue: number;      // قيمة العقد الأساسي (صافي)
  extraWorkValue: number;     // قيمة الأعمال الإضافية
  client: string;
  clientPhone?: string;
  clientEmail?: string;
  status: 'active' | 'completed' | 'on-hold';
  taxSetting?: TaxSetting;
  driveFolderId?: string;     // معرف مجلد جوجل درايف للمشروع
  driveFolderUrl?: string;    // رابط المجلد لسهولة الوصول إليه
}

export interface Transaction {
  id: string;
  projectId: string;
  date: string;
  amount: number;
  taxAmount?: number;         // مبلغ الضريبة (VAT)
  type: TransactionType;
  category: TransactionCategory;
  description: string;
  supplier?: string;          // اسم المورد
  referenceCode?: string;     // كود الرصيد / المرجع
  isBankVerified?: boolean;   // التحقق البنكي - ضروري قبل الرصيد
  attachment?: string;
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  type: 'warning' | 'info' | 'success';
  date: Date;
  isRead: boolean;
}

export interface DashboardStats {
  totalProfit: number;
  activeProjectsCount: number;
  totalSalaries: number;
  totalFuel: number;          // إجمالي المحروقات
  totalIncome: number;
  totalExpenses: number;
  totalContractValue: number; // إجمالي قيم العقود
  totalRemainingBalance: number; // إجمالي المبالغ المتبقية عند العملاء
}

export interface CompanySettings {
  companyName: string;
  crNumber: string;           
  vatNumber?: string;         
  address: string;
  phone: string;
  email: string;
  logo?: string;              
  bankName?: string;
  iban?: string;
  geminiApiKey?: string;      // API Key للذكاء الاصطناعي
  adminEmail?: string;        // بريد الدخول الرئيسي
  adminPassword?: string;     // كلمة مرور الدخول الرئيسي
  quickEmail?: string;        // البريد السريع الإضافي (مثال: 1)
  quickPassword?: string;     // كلمة المرور السريعة الإضافية (مثال: 1)
  googleClientId?: string;    // معرف عميل جوجل لتسجيل الدخول
  googleDriveRootFolderName?: string; // اسم مجلد قوقل درايف الرئيسي للمشاريع
}

export interface ExpenseBook {
  id: string;
  name: string;
  date: string;
  description?: string;
}

export interface MiscExpense {
  id: string;
  bookId: string;
  date: string;
  description: string;
  amount: number;
  taxAmount?: number;
  type: 'in' | 'out';
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string | Date;
}


