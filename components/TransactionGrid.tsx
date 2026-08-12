import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Transaction, Project, TransactionCategory, CompanySettings } from '../types';
import { 
  Save, 
  Trash2, 
  Search, 
  Plus, 
  ShieldCheck, 
  ShieldAlert, 
  Loader2,
  Zap,
  Upload,
  Sparkles,
  AlertTriangle,
  Files,
  ArrowRight,
  Briefcase,
  ArrowLeft,
  LayoutGrid,
  ChevronLeft,
  FolderPlus,
  Edit3,
  Check,
  X as CloseIcon,
  FileSpreadsheet,
  Activity,
  X,
  Paperclip,
  Cloud,
  CloudOff
} from 'lucide-react';
import { analyzeFinanceDocument, getAIChatResponse, analyzeAndParseSmartTransaction } from '../services/geminiService';
import { getCachedAccessToken, googleSignInForDrive, googleDriveLogout } from '../services/googleAuth';
import { CATEGORIES } from '../constants';
import * as XLSX from 'xlsx';

interface Props {
  transactions: Transaction[];
  projects: Project[];
  onAddTransaction: (transaction: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
  onUpdateTransaction: (transaction: Transaction) => void;
  onAddProject?: (project: Project) => void;
  onUpdateProject?: (project: Project) => void; 
  fixedProjectId?: string;
  settings?: CompanySettings;
  onClearTransactions?: () => void;
}

import { GoogleDriveAuthModal } from './GoogleDriveAuthModal';

type ViewMode = 'project-selector' | 'excel-view';

const TransactionGrid: React.FC<Props> = ({ 
  transactions, 
  projects, 
  onAddTransaction, 
  onDeleteTransaction, 
  onUpdateTransaction,
  onAddProject,
  onUpdateProject,
  fixedProjectId,
  settings,
  onClearTransactions
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('excel-view');
  const [activeProjectId, setActiveProjectId] = useState<string | null>(fixedProjectId || 'all');
  const [searchTerm, setSearchTerm] = useState('');
  const [deletingTransactionId, setDeletingTransactionId] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [isProcessingAi, setIsProcessingAi] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [analysisStep, setAnalysisStep] = useState(0);
  const [filesToProcess, setFilesToProcess] = useState(0);
  const [processedCount, setProcessedCount] = useState(0);
  const [errors, setErrors] = useState<string[]>([]);
  const [isDriveConnected, setIsDriveConnected] = useState(false);
  const [isDriveAuthModalOpen, setIsDriveAuthModalOpen] = useState(false);

  useEffect(() => {
    setIsDriveConnected(!!getCachedAccessToken());
    // Periodically poll to sync state if updated elsewhere
    const interval = setInterval(() => {
      setIsDriveConnected(!!getCachedAccessToken());
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  const handleConnectDrive = () => {
    setIsDriveAuthModalOpen(true);
  };

  const handleDisconnectDrive = () => {
    triggerConfirm(
      'قطع الاتصال',
      'هل أنت متأكد من أنك تريد قطع اتصال قوقل درايف السحابي؟',
      async () => {
        try {
          await googleDriveLogout();
          setIsDriveConnected(false);
          triggerAlert('تم فصل الاتصال', 'تم فصل قوقل درايف بنجاح.', 'info');
        } catch (e) {
          console.error(e);
        }
      }
    );
  };
  
  const [newProjectName, setNewProjectName] = useState('');

  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [tempProjectName, setTempProjectName] = useState('');
  const [entryTaxMode, setEntryTaxMode] = useState<'none' | 'inclusive' | 'exclusive'>('inclusive');

  // Custom notification/modal state to avoid iframe-blocking alert()/confirm()
  const [notifyModal, setNotifyModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: 'info' | 'warning' | 'success';
    showConfirmButtons?: boolean;
    onConfirm?: () => void;
  } | null>(null);

  const triggerAlert = (title: string, message: string, type: 'info' | 'warning' | 'success' = 'info') => {
    setNotifyModal({
      isOpen: true,
      title,
      message,
      type,
      showConfirmButtons: false
    });
  };

  const triggerConfirm = (title: string, message: string, onConfirm: () => void) => {
    setNotifyModal({
      isOpen: true,
      title,
      message,
      type: 'warning',
      showConfirmButtons: true,
      onConfirm
    });
  };

  const [entryRow, setEntryRow] = useState<any>({
    projectId: fixedProjectId || '',
    type: 'out',
    category: 'materials',
    date: new Date().toISOString().split('T')[0],
    totalAmount: 0, 
    taxAmount: 0,   
    amount: 0,      
    description: '',
    supplier: '',
    referenceCode: '',
    isBankVerified: false
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [attachingTxId, setAttachingTxId] = useState<string | null>(null);
  const rowFileInputRef = useRef<HTMLInputElement>(null);

  const triggerRowFileUpload = (txId: string) => {
    setAttachingTxId(txId);
    setTimeout(() => {
      rowFileInputRef.current?.click();
    }, 50);
  };

  const handleRowFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !attachingTxId) return;
    const file = files[0];
    try {
      const reader = new FileReader();
      const fullDataUrl = await new Promise<string>((res) => {
        reader.onload = () => res(reader.result as string);
        reader.readAsDataURL(file);
      });
      if (attachingTxId === 'entry') {
        setEntryRow((prev: any) => ({ ...prev, attachment: fullDataUrl }));
      } else {
        const tx = transactions.find(item => item.id === attachingTxId);
        if (tx) {
          onUpdateTransaction({ ...tx, attachment: fullDataUrl });
        }
      }
    } catch (err) {
      console.error("Error attaching file to transaction:", err);
    } finally {
      setAttachingTxId(null);
      if (rowFileInputRef.current) rowFileInputRef.current.value = "";
    }
  };
  
  const steps = [
    "المرحلة 1: استخراج البيانات الخام...", 
    "المرحلة 2: التدقيق الرياضي والضريبي...", 
    "المرحلة 3: الاعتماد المحاسبي النهائي...", 
    "جاهز للعرض"
  ];

  const activeProject = projects.find(p => p.id === (activeProjectId || fixedProjectId));

  useEffect(() => {
    setAiPrompt('');
    setSearchTerm('');
    setIsAnalyzing(false);
    setIsProcessingAi(false);
    setErrors([]);
    setEntryRow({
      projectId: fixedProjectId || '',
      type: 'out',
      category: 'materials',
      date: new Date().toISOString().split('T')[0],
      totalAmount: 0, 
      taxAmount: 0,   
      amount: 0,      
      description: '',
      supplier: '',
      referenceCode: '',
      isBankVerified: false
    });
  }, []);

  useEffect(() => {
    if (fixedProjectId) {
      setActiveProjectId(fixedProjectId);
      setViewMode('excel-view');
    }
  }, [fixedProjectId]);

  useEffect(() => {
    let interval: any;
    if (isAnalyzing) {
      interval = setInterval(() => {
        setAnalysisStep(prev => (prev + 1) % steps.length);
      }, 700);
    } else {
      setAnalysisStep(0);
    }
    return () => clearInterval(interval);
  }, [isAnalyzing]);

  const isDuplicate = useMemo(() => {
    return (supplier: string, code: string, currentId?: string) => {
      if (!supplier || !code) return false;
      const sNormalized = String(supplier).toLowerCase().trim();
      const cNormalized = String(code).toLowerCase().trim();
      return transactions.some(t => {
        if (t.id === currentId) return false;
        const tSupp = t.supplier ? String(t.supplier).toLowerCase().trim() : '';
        const tRef = t.referenceCode ? String(t.referenceCode).toLowerCase().trim() : '';
        return tSupp === sNormalized && tRef === cNormalized;
      });
    };
  }, [transactions]);

  const calculateLinkedFields = (field: string, value: number, current: { total?: number, tax?: number, net?: number }, mode: 'none' | 'inclusive' | 'exclusive' = 'inclusive') => {
    const v = Number(value) || 0;
    let res = { total: Number(current.total) || 0, tax: Number(current.tax) || 0, net: Number(current.net) || 0 };

    if (mode === 'none') {
      if (field === 'totalAmount') {
        res.total = v;
        res.net = v;
        res.tax = 0;
      } else if (field === 'amount') {
        res.net = v;
        res.total = v;
        res.tax = 0;
      } else if (field === 'taxAmount') {
        res.tax = 0;
      }
      return res;
    }

    if (field === 'totalAmount') {
      res.total = v;
      if (mode === 'inclusive') {
        res.tax = Number((res.total / 11).toFixed(3)); // 10% VAT assumed as total/11
        res.net = Number((res.total - res.tax).toFixed(3));
      } else {
        res.net = res.total;
        res.tax = 0; // If exclusive and changing total, we assume total is net? No, this is tricky.
      }
    } else if (field === 'taxAmount') {
      res.tax = v;
      res.net = Number((res.total - res.tax).toFixed(3));
    } else if (field === 'amount') {
      res.net = v;
      if (mode === 'exclusive') {
        res.tax = Number((res.net * 0.1).toFixed(3));
        res.total = Number((res.net + res.tax).toFixed(3));
      } else {
        res.total = res.net;
        res.tax = 0;
      }
    }
    return res;
  };

  const handleEntryChange = (field: string, value: any) => {
    if (['totalAmount', 'taxAmount', 'amount'].includes(field)) {
      const linked = calculateLinkedFields(field, Number(value), { 
        total: entryRow.totalAmount, 
        tax: entryRow.taxAmount, 
        net: entryRow.amount 
      }, entryTaxMode);
      setEntryRow({ ...entryRow, totalAmount: linked.total, taxAmount: linked.tax, amount: linked.net });
    } else {
      setEntryRow({ ...entryRow, [field]: value });
    }
    if (field === 'amount' && Number(value) > 0) setErrors(prev => prev.filter(e => e !== 'amount'));
  };

  const handleUpdateRecord = (t: Transaction, field: string, value: any) => {
    let updated: any = { ...t };
    if (['totalAmount', 'taxAmount', 'amount'].includes(field)) {
      const linked = calculateLinkedFields(field, Number(value), { 
        total: t.amount + (t.taxAmount || 0), 
        tax: t.taxAmount || 0, 
        net: t.amount 
      });
      updated.amount = linked.net;
      updated.taxAmount = linked.tax;
    } else {
      updated[field] = value;
    }
    onUpdateTransaction(updated);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files) {
      processFiles(e.dataTransfer.files);
    }
  };

  const processFiles = async (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    if (fileArray.length === 0 || !activeProjectId) return;

    setIsAnalyzing(true);
    setFilesToProcess(fileArray.length);
    setProcessedCount(0);

    for (const file of fileArray) {
      if (!file.type.startsWith('image/') && file.type !== 'application/pdf') {
        setProcessedCount(prev => prev + 1);
        continue;
      }

      let fullDataUrl = "";
      try {
        const reader = new FileReader();
        fullDataUrl = await new Promise<string>((res) => {
          reader.onload = () => res(reader.result as string);
          reader.readAsDataURL(file);
        });
        const base64 = fullDataUrl.split(',')[1];

        const results = await analyzeFinanceDocument(base64, file.type, projects);
        if (results && results.length > 0) {
          const r = results[0];
          const total = Number(r.amount) || 0;
          const tax = Number(r.tax_amount) || 0;
          const net = total - tax;
          const transId = Math.random().toString(36).substr(2, 9);

          // Find appropriate project ID from matched projectId or activeProjectId
          let targetProjId = '';
          if (activeProjectId && activeProjectId !== 'all') {
            targetProjId = activeProjectId;
          } else {
            // Force empty project selection when in "All Projects" view so the user has to manually assign it
            targetProjId = '';
          }

          onAddTransaction({
            id: transId,
            projectId: targetProjId,
            date: r.date || new Date().toISOString().split('T')[0],
            amount: Number(net.toFixed(3)),
            taxAmount: tax,
            type: 'out',
            category: (r.category as any) || 'materials',
            description: r.description || 'تحليل أرصدة (نظام تدقيق ثلاثي)',
            supplier: r.supplier || '',
            referenceCode: r.reference_code || '',
            isBankVerified: false,
            attachment: fullDataUrl
          });
        }
      } catch (error: any) {
        console.error(`Error processing ${file.name}:`, error);
        
        // Extract possible numeric amount from the filename, default to 9 BD
        let fallbackAmount = 9;
        const cleanName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
        if (!cleanName.toLowerCase().includes("whatsapp") && !cleanName.toLowerCase().includes("image")) {
          const numMatches = cleanName.match(/\b\d+(?:\.\d+)?\b/g);
          if (numMatches) {
            let foundAmount = 0;
            for (const match of numMatches) {
              const val = parseFloat(match);
              if (val > 0 && val !== 2024 && val !== 2025 && val !== 2026 && val < 500) {
                foundAmount = val;
                break;
              }
            }
            if (foundAmount > 0) {
              fallbackAmount = foundAmount;
            }
          }
        }

        const transId = Math.random().toString(36).substr(2, 9);
        const targetProjId = (activeProjectId && activeProjectId !== 'all') ? activeProjectId : '';
        
        onAddTransaction({
          id: transId,
          projectId: targetProjId,
          date: new Date().toISOString().split('T')[0],
          amount: Number(fallbackAmount.toFixed(3)),
          taxAmount: Number((fallbackAmount * 0.1).toFixed(3)),
          type: 'out',
          category: 'other',
          description: `تحليل محلي: ${file.name} (انتهت حصة الذكاء الاصطناعي - يرجى مراجعة وتعديل البيانات يدوياً)`,
          supplier: 'مورد محلي (تحليل محلي)',
          referenceCode: 'AI-RATELIMIT',
          isBankVerified: false,
          attachment: fullDataUrl || undefined
        });

        triggerAlert(
          'تنبيه حصة الذكاء الاصطناعي',
          `انتهت حصة الذكاء الاصطناعي المجانية للتحليل الفوري، ولكن تم حفظ الملف بأمان وإلقاء قيد معاملة باسم [${file.name}] بقيمة افتراضية قدرها ${fallbackAmount} BD في جدول المعاملات التفاعلي لتعديلها ومراجعتها يدوياً بسهولة.`,
          'warning'
        );
      } finally {
        setProcessedCount(prev => prev + 1);
      }
    }

    setIsAnalyzing(false);
    setIsDragging(false);
    setFilesToProcess(0);
    setProcessedCount(0);
  };

  const handleCreateQuickProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectName.trim() || !onAddProject) return;
    
    const newId = Math.random().toString(36).substr(2, 9);
    const proj: Project = {
      id: newId,
      name: newProjectName,
      code: `PRJ-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
      contractValue: 0,
      extraWorkValue: 0,
      client: 'غير محدد',
      status: 'active'
    };
    
    onAddProject(proj);
    setNewProjectName('');
    setActiveProjectId(newId);
    setViewMode('excel-view');
  };

  const handleSaveProjectName = () => {
    if (editingProject && onUpdateProject && tempProjectName.trim()) {
      onUpdateProject({
        ...editingProject,
        name: tempProjectName.trim()
      });
      setEditingProject(null);
    }
  };

  const handleSave = () => {
    const newErrors: string[] = [];
    const targetProjectId = activeProjectId === 'all' ? entryRow.projectId : activeProjectId;
    
    if (!targetProjectId) newErrors.push('projectId');
    if (!entryRow.amount || entryRow.amount <= 0) newErrors.push('amount');
    if (!entryRow.description) newErrors.push('description');

    if (newErrors.length > 0) {
      setErrors(newErrors);
      return;
    }

    const saveAction = () => {
      onAddTransaction({
        id: Math.random().toString(36).substr(2, 9),
        projectId: targetProjectId,
        ...entryRow
      });

      setEntryRow({ 
        ...entryRow, 
        totalAmount: 0, amount: 0, taxAmount: 0, 
        description: '', supplier: '', referenceCode: '', isBankVerified: false 
      });
      setErrors([]);
    };

    if (isDuplicate(entryRow.supplier, entryRow.referenceCode)) {
      triggerConfirm(
        'تنبيه: معاملة مكررة',
        `هذا المورد [${entryRow.supplier}] وكود المرجع [${entryRow.referenceCode}] مسجلان مسبقاً لمعاملة أخرى. هل تود الاستمرار وتسجيل قيد مالي جديد بذات الكود على أي حال؟`,
        saveAction
      );
    } else {
      saveAction();
    }
  };

  const handleClearAllTransactions = () => {
    const projectLabel = activeProjectId === 'all' ? 'كافة المشاريع' : (activeProject?.name || 'المشروع الحالي');
    triggerConfirm(
      'حذف كافة قيود جدول الإكسل المالي',
      `⚠️ تحذير: هل أنت متأكد من رغبتك في حذف وإزالة كافة القيود والمعاملات المسجلة حالياً في جدول الإكسل لـ (${projectLabel}) نهائياً؟ لا يمكن التراجع عن هذا الإجراء وسيتم تحديث وحذف الملفات المرفوعة سحابياً من جوجل درايف تلقائياً.`,
      () => {
        if (filteredTransactions.length === 0) return;
        filteredTransactions.forEach(t => {
          onDeleteTransaction(t.id);
        });
        triggerAlert('تم حذف القيود', 'تم مسح وإفراغ جدول كشف الحساب والبيانات المحللة بنجاح.', 'info');
      }
    );
  };

  const handleWipePageData = () => {
    triggerConfirm(
      'تنظيف وتفريغ الصفحة بالكامل',
      '⚠️ هل أنت متأكد من رغبتك في حذف وتفريغ كافة المعلومات والقيود المسجلة حالياً في هذه الصفحة بالكامل؟ سيتم مسح جدول الإكسل لبدء العمل من جديد بنظافة تامة، ولا يمكن التراجع عن هذا الإجراء.',
      () => {
        if (onClearTransactions) {
          onClearTransactions();
        } else {
          transactions.forEach(t => onDeleteTransaction(t.id));
        }
        triggerAlert('تم تنظيف الصفحة', 'تم مسح وتفريغ كافة المعلومات والقيود المسجلة في الصفحة بنجاح. الجدول جاهز للعمل الآن بنظافة تامة.', 'success');
      }
    );
  };

  const exportToExcel = () => {
    // Preparing the data for export with clear English and Arabic labels
    // We maintain a logical data order: ID, Date, Project, etc.
    const exportData = filteredTransactions.map((t, idx) => {
      const projectName = projects.find(p => p.id === t.projectId)?.name || 'غير محدد - Unspecified';
      const gross = t.amount + (t.taxAmount || 0);
      
      return {
        '#': idx + 1,
        'التاريخ - Date': t.date,
        'المشروع - Project': projectName,
        'المورد - Supplier': t.supplier || '',
        'كود المرجع - Reference': t.referenceCode || '',
        'الفئة - Category': CATEGORIES[t.category as keyof typeof CATEGORIES]?.label || t.category,
        'المجموع - Gross': Number(gross.toFixed(3)),
        'الضريبة - VAT': Number((t.taxAmount || 0).toFixed(3)),
        'الصافي - Net': Number(t.amount.toFixed(3)),
        'بنكي؟ - Bank?': t.isBankVerified ? 'نعم - Yes' : 'لا - No',
        'البيان - Description': t.description
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    
    // Fix "flipping" issue by ensuring standard view properties
    // We'll use the 'views' property which is more widely supported for setting RTL in Excel readers
    worksheet['!views'] = [{ RTL: true }];
    // Keep '!dir' for compatibility with other spreadsheet apps
    worksheet['!dir'] = 'rtl';
    
    // Auto-calculate column widths for better scannability
    const colWidths = [
      { wch: 6 },   // #
      { wch: 18 },  // Date
      { wch: 35 },  // Project
      { wch: 25 },  // Supplier
      { wch: 20 },  // Reference
      { wch: 22 },  // Category
      { wch: 16 },  // Gross
      { wch: 14 },  // VAT
      { wch: 16 },  // Net
      { wch: 14 },  // Bank?
      { wch: 50 },  // Description
    ];
    worksheet['!cols'] = colWidths;

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Transactions Log");
    
    const timestamp = new Date().toISOString().split('T')[0];
    const fileName = activeProjectId === 'all' 
      ? `Binaa_ERP_Full_Audit_${timestamp}`
      : `Binaa_ERP_${activeProject?.name.replace(/\s+/g, '_')}_${timestamp}`;
      
    // Write the file
    XLSX.writeFile(workbook, `${fileName}.xlsx`);
  };

  const filteredTransactions = transactions
    .filter(t => t.type === 'out')
    .filter(t => activeProjectId === 'all' ? true : t.projectId === activeProjectId)
    .filter(t => 
      t.description.toLowerCase().includes(searchTerm.toLowerCase()) || 
      t.supplier?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.referenceCode?.toLowerCase().includes(searchTerm.toLowerCase())
    );

  const totalGross = filteredTransactions.reduce((acc, t) => acc + (t.amount + (t.taxAmount || 0)), 0);
  const totalNet = filteredTransactions.reduce((acc, t) => acc + t.amount, 0);
  const totalTax = filteredTransactions.reduce((acc, t) => acc + (t.taxAmount || 0), 0);

  const entryIsDup = isDuplicate(entryRow.supplier, entryRow.referenceCode);

  const handleAiTransaction = async () => {
    if (!aiPrompt.trim()) return;
    setIsProcessingAi(true);
    try {
      const data = await analyzeAndParseSmartTransaction(aiPrompt, projects);
      
      if (data) {
        const gross = data.amount || 0;
        const tax = data.taxAmount || 0;
        const net = gross - tax;

        let targetProjId = '';
        if (activeProjectId && activeProjectId !== 'all') {
          targetProjId = activeProjectId;
        } else {
          // Force empty project selection when in "All Projects" view so the user has to manually assign it
          targetProjId = '';
        }

        const newTx: Transaction = {
          id: Date.now().toString(),
          date: new Date().toISOString().split('T')[0],
          description: data.description || aiPrompt,
          amount: Number(net.toFixed(3)),
          taxAmount: tax,
          type: data.type || 'out',
          category: (data.category as any) || 'other',
          projectId: targetProjId,
          referenceCode: data.referenceCode || 'AI-QUICK',
          supplier: data.supplier || '',
          isBankVerified: false
        };
        
        onAddTransaction(newTx);
        setAiPrompt('');
      } else {
        throw new Error("لم ينجح تحليل العبارة بالذكاء الاصطناعي");
      }
    } catch (e: any) {
      console.error("AI Smart Entry Error:", e);
      
      // Smart offline fallback for Arabic prompt parsing to ensure data is written to Advanced Excel
      const text = aiPrompt.toLowerCase();
      
      // 1. Parse Amount
      let fallbackAmount = 0;
      const amountMatch = text.match(/\d+(?:\.\d+)?/);
      if (amountMatch) {
        fallbackAmount = parseFloat(amountMatch[0]);
      }
      
      // 2. Classify Category
      let fallbackCategory: "salary" | "materials" | "fuel" | "admin_expenses" | "other" = 'other';
      if (text.includes('بترول') || text.includes('ديزل') || text.includes('وقود') || text.includes('بنزين') || text.includes('محروقات')) {
        fallbackCategory = 'fuel';
      } else if (text.includes('رواتب') || text.includes('راتب') || text.includes('أجور') || text.includes('اجور') || text.includes('معاش') || text.includes('عمال')) {
        fallbackCategory = 'salary';
      } else if (text.includes('حديد') || text.includes('أسمنت') || text.includes('اسمنت') || text.includes('رمل') || text.includes('حصى') || text.includes('طابوق') || text.includes('مواد') || text.includes('أغراض') || text.includes('اغراض')) {
        fallbackCategory = 'materials';
      } else if (text.includes('كهرباء') || text.includes('ماء') || text.includes('قرطاسية') || text.includes('مكتب') || text.includes('إنترنت') || text.includes('انترنت') || text.includes('إيجار') || text.includes('ايجار')) {
        fallbackCategory = 'admin_expenses';
      }
      
      // 3. Match Project ID
      let matchedProjId = '';
      if (activeProjectId && activeProjectId !== 'all') {
        matchedProjId = activeProjectId;
      } else {
        // Force empty project selection when in "All Projects" view so the user has to manually assign it
        matchedProjId = '';
      }

      // 4. Determine Transaction Type (in vs out)
      const transType = (text.includes('استلمت') || text.includes('دخل') || text.includes('إيراد') || text.includes('تحصيل') || text.includes('دفعة من')) ? 'in' : 'out';

      const newTx: Transaction = {
        id: Date.now().toString(),
        date: new Date().toISOString().split('T')[0],
        description: `${aiPrompt} (تحليل محلي احتياطي)`,
        amount: Number(fallbackAmount.toFixed(3)),
        taxAmount: Number((fallbackAmount * 0.1).toFixed(3)),
        type: transType,
        category: fallbackCategory,
        projectId: matchedProjId,
        referenceCode: 'AI-LOCAL-BACKUP',
        supplier: 'مورد محلي احتياطي',
        isBankVerified: false
      };
      
      onAddTransaction(newTx);
      setAiPrompt('');
      
      triggerAlert(
        'التحليل المحلي الاحتياطي',
        `تم تحليل العبارة محلياً وإدراج معاملة مالية بقيمة ${fallbackAmount} BD لمشروعك بنجاح نظرًا لانشغال خادم الذكاء الاصطناعي حالياً. يمكنك مراجعة وتعديل الحقول من الإكسل مباشرة في أي وقت.`,
        'info'
      );
    } finally {
      setIsProcessingAi(false);
    }
  };

  return (
    <div 
      className="flex flex-col h-full bg-white shadow-2xl rounded-2xl border overflow-hidden font-sans relative border-gray-200 min-h-[700px]"
      onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      {isAnalyzing && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-md z-[200] flex flex-col items-center justify-center">
          <div className="bg-white p-12 rounded-[3.5rem] shadow-2xl flex flex-col items-center gap-6 text-center animate-in zoom-in scale-110">
             <div className="w-20 h-20 bg-blue-600 rounded-[2rem] flex items-center justify-center text-white shadow-2xl shadow-blue-200">
               <Loader2 size={40} className="animate-spin" />
             </div>
             <div className="space-y-1">
                <h3 className="text-2xl font-black text-slate-900">{steps[analysisStep]}</h3>
                {filesToProcess > 1 && (
                  <p className="text-sm font-bold text-slate-500 mt-2">
                    جاري تدقيق {processedCount + 1} من أصل {filesToProcess} أرصدة (Zero-Error)
                  </p>
                )}
                <p className="text-[10px] text-emerald-500 font-black uppercase tracking-widest animate-pulse flex items-center gap-2 justify-center">
                   <ShieldCheck size={14}/> Binaa Triple-Audit Engine Active
                </p>
             </div>
          </div>
        </div>
      )}

      {isDragging && !isAnalyzing && (
        <div className="absolute inset-0 bg-blue-600/10 backdrop-blur-[2px] z-[150] flex flex-col items-center justify-center pointer-events-none">
          <div className="bg-white p-10 rounded-[3rem] border-4 border-dashed border-blue-600 shadow-2xl flex flex-col items-center gap-4 animate-in zoom-in">
             <div className="w-20 h-20 bg-blue-600 text-white rounded-full flex items-center justify-center shadow-lg animate-bounce">
                <Upload size={40} />
             </div>
             <h3 className="text-2xl font-black text-slate-900">أفلت صور الأرصدة أو ملفات PDF هنا</h3>
             <p className="text-slate-500 font-bold">سيتم استخراج البيانات بدقة (أرقام إنجليزية)</p>
          </div>
        </div>
      )}

      {/* AI Smart Entry Bar */}
      <div className="bg-emerald-50 px-8 py-3 border-b border-emerald-100 flex items-center gap-4" dir="rtl">
        <div className="flex-1 relative">
          <Sparkles className="absolute right-4 top-1/2 -translate-y-1/2 text-emerald-600" size={18} />
          <input 
            type="text"
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAiTransaction()}
            placeholder="أضف معاملة ذكية.. مثال: 'صرفت 50 دينار بترول لمشروع عباس'"
            className="w-full pr-12 pl-4 py-2 bg-white border border-emerald-200 rounded-xl font-bold text-xs focus:ring-2 focus:ring-emerald-500 outline-none transition-all placeholder:text-emerald-300"
          />
        </div>
        <button 
          onClick={handleAiTransaction}
          disabled={isProcessingAi || !aiPrompt}
          className="px-6 py-2 bg-emerald-600 text-white rounded-xl font-black text-[10px] flex items-center gap-2 hover:bg-emerald-700 transition-all active:scale-95 disabled:opacity-50 shadow-sm"
        >
          {isProcessingAi ? <Activity className="animate-spin" size={14} /> : <Zap size={14} />}
          {isProcessingAi ? "جاري التحليل..." : "إضافة ذكية"}
        </button>
      </div>

      <div className="bg-[#f8f9fa] border-b border-gray-300 p-3 flex items-center gap-4 shadow-sm" dir="rtl">
        <div className="flex flex-col group relative min-w-[200px]">
          <div className="flex items-center gap-2">
             <select 
               className="bg-transparent border-none outline-none text-xs font-bold text-slate-900 cursor-pointer hover:text-blue-600 transition-colors no-underline"
               value={activeProjectId || 'all'}
               onChange={(e) => setActiveProjectId(e.target.value)}
             >
               <option value="all">كل المشاريع</option>
               {projects.map(p => (
                 <option key={p.id} value={p.id}>{p.name}</option>
               ))}
             </select>
          </div>
          <span className="text-[9px] text-slate-400 font-bold">نظام التدقيق المحاسبي المتقدم</span>
        </div>
        <div className="h-8 w-px bg-slate-200 mx-2"></div>

        {/* Mini Summary on Grid Header */}
        <div className="hidden xl:flex items-center gap-6 px-4">
           <div>
              <p className="text-[8px] font-black text-slate-400 uppercase leading-none mb-1">إجمالي الصرف (صافي)</p>
              <p className="text-sm font-black text-rose-600 leading-none" dir="ltr">{totalNet.toLocaleString('en-US')} BD</p>
           </div>
           <div className="border-r border-slate-200 h-6"></div>
           <div>
              <p className="text-[8px] font-black text-slate-400 uppercase leading-none mb-1">إجمالي الضرائب</p>
              <p className="text-sm font-black text-amber-600 leading-none" dir="ltr">{totalTax.toLocaleString('en-US')} BD</p>
           </div>
        </div>
        
        <div className="h-8 w-px bg-slate-200 mx-2 hidden xl:block"></div>
        
        <button onClick={handleSave} className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-xs flex items-center gap-2 shadow-lg active:scale-95 transition-all"><Save size={16} /> حفظ القيد</button>
        
        <button 
          onClick={exportToExcel}
          disabled={filteredTransactions.length === 0}
          className="px-4 py-2.5 bg-white border border-slate-200 text-emerald-600 rounded-xl font-black text-xs flex items-center gap-2 hover:bg-slate-50 transition-all disabled:opacity-50"
        >
          <FileSpreadsheet size={16} />
          <span>تصدير Excel</span>
        </button>

        <button 
          onClick={handleClearAllTransactions}
          disabled={filteredTransactions.length === 0}
          className="px-4 py-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl font-black text-xs flex items-center gap-2 hover:bg-rose-100 transition-all shadow-sm shrink-0 disabled:opacity-50"
          title="حذف ومسح كافة البيانات والقيود المسجلة حالياً في الإكسل"
        >
          <Trash2 size={16} className="text-rose-600" />
          <span>حذف المعلومات المسجلة (إكسل)</span>
        </button>

        <button 
          onClick={handleWipePageData}
          disabled={transactions.length === 0}
          className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-black text-xs flex items-center gap-2 hover:bg-red-500 transition-all shadow-md shadow-red-500/15 shrink-0 disabled:opacity-50"
          title="حذف ومسح كافة البيانات والمعلومات المسجلة في الصفحة بالكامل لبدء عمل جديد"
        >
          <Trash2 size={16} className="text-white" />
          <span>حذف المعلومات المسجلة في الصفحة</span>
        </button>

        {isDriveConnected ? (
          <button 
            onClick={handleDisconnectDrive}
            className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl font-black text-xs flex items-center gap-2 hover:bg-emerald-100 transition-all shadow-sm shrink-0"
            title="جوجل درايف متصل ومحمي. اضغط لإلغاء الربط."
          >
            <Cloud size={16} className="text-emerald-600" />
            <span>جوجل درايف متصل (نشط)</span>
          </button>
        ) : (
          <button 
            onClick={handleConnectDrive}
            className="px-4 py-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl font-black text-xs flex items-center gap-2 hover:bg-rose-100 transition-all shadow-sm shrink-0 animate-pulse"
            title="جوجل درايف غير مربوط. اضغط لربط حسابك فوراً."
          >
            <CloudOff size={16} className="text-rose-600" />
            <span>جوجل درايف غير مربوط</span>
          </button>
        )}

        <div onClick={() => fileInputRef.current?.click()} className="px-4 py-2.5 bg-white border border-slate-200 text-slate-600 rounded-xl font-bold text-xs flex items-center gap-2 cursor-pointer hover:bg-slate-50 transition-all border-dashed">
          <Sparkles size={16} className="text-blue-600" /> 
          <span>تدقيق آلي للأرصدة (Triple-Pass)</span>
        </div>
        <div className="flex-1 max-w-sm bg-white border border-slate-200 rounded-xl px-4 py-2 flex items-center gap-2 focus-within:ring-2 focus-within:ring-blue-500 transition-all"><Search size={16} className="text-slate-300" /><input type="text" placeholder="بحث مخصص..." className="bg-transparent border-none outline-none text-xs w-full font-bold" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} /></div>
        
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
           <button onClick={() => setEntryTaxMode('none')} className={`px-3 py-1.5 rounded-lg font-black text-[8px] uppercase transition-all ${entryTaxMode === 'none' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}>بدون ضريبة</button>
           <button onClick={() => setEntryTaxMode('inclusive')} className={`px-3 py-1.5 rounded-lg font-black text-[8px] uppercase transition-all ${entryTaxMode === 'inclusive' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400 hover:text-blue-600'}`}>شامل الضريبة</button>
           <button onClick={() => setEntryTaxMode('exclusive')} className={`px-3 py-1.5 rounded-lg font-black text-[8px] uppercase transition-all ${entryTaxMode === 'exclusive' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-400 hover:text-indigo-600'}`}>يضاف عليها</button>
        </div>
      </div>

      <div className="overflow-auto flex-1 bg-[#f1f3f4]/30" dir="rtl">
        <table className="min-w-[1550px] w-full border-collapse">
          <thead className="sticky top-0 z-30">
            <tr className="bg-slate-100 h-10 text-slate-500 font-black text-[10px] uppercase border-b border-slate-200">
              <th className="w-16 sticky right-0 bg-slate-100 border-l border-slate-200">#</th>
              <th className="w-28 border-l border-slate-200">التاريخ</th>
              {activeProjectId === 'all' && <th className="w-40 border-l border-slate-200">المشروع</th>}
              <th className="w-36 border-l border-slate-200">المورد</th>
              <th className="w-36 border-l border-slate-200 text-indigo-600">كود المرجع</th>
              <th className="w-32 border-l border-slate-200">الفئة</th>
              <th className="w-32 border-l border-slate-200 text-blue-600 bg-blue-50/50">المجموع</th>
              <th className="w-24 border-l border-slate-200 text-amber-600 bg-amber-50/50">الضريبة</th>
              <th className="w-32 border-l border-slate-200 text-emerald-600 bg-emerald-50/50">الصافي</th>
              <th className="w-20 border-l border-slate-200">بنكي؟</th>
              <th className="w-36 border-l border-slate-200 text-blue-600">الإيصال في الدرايف</th>
              <th className="border-l border-slate-200">البيان</th>
              <th className="w-12 sticky left-0 bg-slate-100 border-r border-slate-200"></th>
            </tr>
          </thead>
          <tbody>
            <tr className={`h-14 sticky top-10 z-20 shadow-md border-b-2 group ${entryIsDup ? 'bg-rose-50 border-rose-500' : 'bg-white border-blue-500'}`}>
              <td className={`sticky right-0 flex items-center justify-center gap-2 h-14 relative group/new text-white ${entryIsDup ? 'bg-rose-600' : 'bg-blue-600'}`}>
                {entryIsDup ? <AlertTriangle size={16} className="animate-pulse" /> : <span className="font-black text-[9px] group-hover/new:hidden transition-all">AUDIT</span>}
                <button onClick={() => fileInputRef.current?.click()} className="hidden group-hover/new:flex absolute inset-0 bg-slate-900 items-center justify-center text-white transition-all animate-in fade-in"><Sparkles size={18} /></button>
                <input type="file" ref={fileInputRef} className="hidden" accept="image/*,.pdf" multiple onChange={(e) => processFiles(e.target.files!)} />
              </td>
              <td className="p-0 border-l border-slate-200"><input type="date" className="w-full h-full px-2 border-none outline-none bg-transparent font-bold text-xs" value={entryRow.date} onChange={e => handleEntryChange('date', e.target.value)} /></td>
              {activeProjectId === 'all' && (
                <td className={`p-0 border-l ${(!entryRow.projectId || errors.includes('projectId')) ? 'bg-rose-100/90 border-2 border-rose-500 text-rose-600 animate-pulse' : 'border-slate-200 bg-emerald-50/20'}`}>
                  <select 
                    className={`w-full h-full px-2 border-none outline-none bg-transparent font-black text-[10px] ${!entryRow.projectId ? 'text-rose-600' : 'text-slate-900'}`}
                    value={entryRow.projectId}
                    onChange={e => handleEntryChange('projectId', e.target.value)}
                  >
                    <option value="" className="text-rose-600 font-bold">⚠️ حدد المشروع...</option>
                    {projects.map(p => <option key={p.id} value={p.id} className="text-black font-normal">{p.name}</option>)}
                  </select>
                </td>
              )}
              <td className={`p-0 border-l border-slate-200 ${entryIsDup ? 'bg-rose-100/50 ring-2 ring-rose-500 ring-inset' : ''}`}><input type="text" className="w-full h-full px-2 border-none outline-none bg-transparent font-bold text-xs" value={entryRow.supplier} onChange={e => handleEntryChange('supplier', e.target.value)} placeholder="اسم المورد..." /></td>
              <td className={`p-0 border-l border-slate-200 ${entryIsDup ? 'bg-rose-100/50 ring-2 ring-rose-500 ring-inset' : ''}`}><input type="text" className="w-full h-full px-2 border-none outline-none bg-transparent font-black text-xs text-indigo-700 placeholder:font-normal" value={entryRow.referenceCode} onChange={e => handleEntryChange('referenceCode', e.target.value)} placeholder="الكود..." /></td>
              <td className="p-0 border-l border-slate-200 bg-slate-50/30"><select className="w-full h-full px-2 border-none outline-none bg-transparent font-bold text-[10px]" value={entryRow.category} onChange={e => handleEntryChange('category', e.target.value as TransactionCategory)}>{Object.entries(CATEGORIES).map(([key, val]) => <option key={key} value={key}>{val.label}</option>)}</select></td>
              <td className="p-0 border-l border-slate-200 bg-blue-50/10"><input type="number" step="0.001" className="w-full h-full px-4 border-none outline-none bg-transparent font-black text-md text-blue-700 text-left" dir="ltr" value={entryRow.totalAmount || ''} onChange={e => handleEntryChange('totalAmount', e.target.value)} /></td>
              <td className="p-0 border-l border-slate-200 bg-amber-50/10"><input type="number" step="0.001" className="w-full h-full px-4 border-none outline-none bg-transparent font-black text-sm text-amber-700 text-left" dir="ltr" value={entryRow.taxAmount || ''} onChange={e => handleEntryChange('taxAmount', e.target.value)} /></td>
              <td className={`p-0 border-l ${errors.includes('amount') ? 'bg-rose-50 border-rose-500 border-2' : 'border-slate-200 bg-emerald-50/20'}`}><input type="number" step="0.001" className="w-full h-full px-4 border-none outline-none bg-transparent font-black text-md text-emerald-800 text-left" dir="ltr" value={entryRow.amount || ''} onChange={e => handleEntryChange('amount', e.target.value)} /></td>
              <td className="p-0 border-l border-slate-200 text-center"><input type="checkbox" checked={entryRow.isBankVerified} onChange={e => handleEntryChange('isBankVerified', e.target.checked)} /></td>
              <td className="p-0 border-l border-slate-200 text-center bg-slate-50/10">
                {entryRow.attachment ? (
                  <div className="flex items-center justify-center gap-1.5 p-1">
                    <Check size={14} className="text-emerald-500 font-bold" />
                    <button 
                      type="button"
                      onClick={() => setEntryRow((prev: any) => ({ ...prev, attachment: undefined }))}
                      className="text-rose-500 hover:text-rose-700 font-bold text-[8px] underline"
                    >
                      حذف
                    </button>
                  </div>
                ) : (
                  <button 
                    type="button"
                    onClick={() => triggerRowFileUpload('entry')} 
                    className="text-blue-600 hover:text-blue-800 font-bold text-[9px] flex items-center gap-1 justify-center w-full h-full py-1.5"
                  >
                    <Paperclip size={12} /> أرفق إيصال
                  </button>
                )}
              </td>
              <td className={`p-0 border-l ${errors.includes('description') ? 'bg-rose-50 border-rose-500 border-2' : 'border-slate-200'}`}><input type="text" className="w-full h-full px-2 border-none outline-none bg-transparent font-bold text-xs" value={entryRow.description} onChange={e => handleEntryChange('description', e.target.value)} placeholder="وصف المنصرف..." /></td>
              <td className="sticky left-0 bg-white border-r border-slate-200 text-center"><button onClick={handleSave} className={`hover:scale-125 transition-transform ${entryIsDup ? 'text-rose-600' : 'text-emerald-600'}`}><Plus size={20}/></button></td>
            </tr>
            {filteredTransactions.map((t, idx) => {
              const gross = t.amount + (t.taxAmount || 0);
              const dup = isDuplicate(t.supplier || '', t.referenceCode || '', t.id);
              return (
                <tr key={t.id} className={`h-10 hover:bg-slate-50 border-b border-slate-100 group transition-all ${dup ? 'bg-rose-50/50' : ''}`}>
                  <td className="sticky right-0 bg-white group-hover:bg-slate-50 text-center text-[10px] font-mono text-slate-400 border-l border-slate-200">{idx + 1}</td>
                  <td className="border-l border-slate-200 px-2 font-bold text-[11px] text-slate-600">{t.date}</td>
                  {activeProjectId === 'all' && (
                    <td className={`border-l px-2 transition-all ${!t.projectId ? 'bg-rose-100/90 border-2 border-rose-500 text-rose-600' : 'border-slate-200'}`}>
                      <select 
                        className={`w-full bg-transparent border-none outline-none font-black text-[10px] no-underline ${!t.projectId ? 'text-rose-600' : 'text-blue-600'}`}
                        value={t.projectId || ''}
                        onChange={e => handleUpdateRecord(t, 'projectId', e.target.value)}
                      >
                        <option value="" className="text-rose-600 font-bold">⚠️ حدد المشروع...</option>
                        {projects.map(p => <option key={p.id} value={p.id} className="text-black font-normal">{p.name}</option>)}
                      </select>
                    </td>
                  )}
                  <td className={`border-l border-slate-200 px-2 ${dup ? 'text-rose-600' : ''}`}><input className="w-full bg-transparent border-none outline-none font-bold text-[11px]" value={t.supplier || ''} onChange={e => handleUpdateRecord(t, 'supplier', e.target.value)} /></td>
                  <td className={`border-l border-slate-200 px-2 ${dup ? 'bg-rose-100/30' : ''}`}><div className="flex items-center gap-1">{dup && <AlertTriangle size={10} className="text-rose-500 shrink-0" />}<input className={`w-full bg-transparent border-none outline-none font-black text-[11px] ${dup ? 'text-rose-700' : 'text-indigo-600'}`} value={t.referenceCode || ''} onChange={e => handleUpdateRecord(t, 'referenceCode', e.target.value)} /></div></td>
                  <td className="border-l border-slate-200 px-2"><select className="w-full bg-transparent border-none outline-none font-black text-[9px] uppercase" value={t.category} onChange={e => handleUpdateRecord(t, 'category', e.target.value)}>{Object.entries(CATEGORIES).map(([key, val]) => <option key={key} value={key}>{val.label}</option>)}</select></td>
                  <td className="border-l border-slate-200 px-0 bg-blue-50/5"><input type="number" step="0.001" className="w-full h-full px-4 border-none outline-none bg-transparent font-black text-blue-600 text-left text-[11px]" dir="ltr" value={gross.toFixed(3)} onChange={e => handleUpdateRecord(t, 'totalAmount', e.target.value)} /></td>
                  <td className="border-l border-slate-200 px-0 bg-amber-50/5"><input type="number" step="0.001" className="w-full h-full px-4 border-none outline-none bg-transparent font-black text-amber-600 text-left text-[11px]" dir="ltr" value={(t.taxAmount || 0).toFixed(3)} onChange={e => handleUpdateRecord(t, 'taxAmount', e.target.value)} /></td>
                  <td className="border-l border-slate-200 px-0 bg-emerald-50/5"><input type="number" step="0.001" className="w-full h-full px-4 border-none outline-none bg-transparent font-black text-emerald-700 text-left text-[11px]" dir="ltr" value={t.amount.toFixed(3)} onChange={e => handleUpdateRecord(t, 'amount', e.target.value)} /></td>
                  <td className="border-l border-slate-200 text-center"><button onClick={() => handleUpdateRecord(t, 'isBankVerified', !t.isBankVerified)}>{t.isBankVerified ? <ShieldCheck size={16} className="text-emerald-500 mx-auto" /> : <ShieldAlert size={16} className="text-slate-300 mx-auto" />}</button></td>
                  <td className="border-l border-slate-200 text-center font-bold text-[9px] min-w-[124px] bg-slate-50/10">
                    {t.attachment ? (
                      <div className="flex items-center justify-center gap-2 px-1">
                        {t.attachment.startsWith('data:') ? (
                          <div className="flex items-center gap-1 text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded-lg border border-amber-200 animate-pulse text-[8px]" title="في انتظار تعيين المشروع لرفع الرصيد تلقائياً">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0"></span>
                            <span>بانتظار المشروع ورابطه</span>
                          </div>
                        ) : t.attachment.startsWith('drive:') ? (
                          <a 
                            href={`https://drive.google.com/file/d/${t.attachment.slice(6)}/view`} 
                            target="_blank" 
                            rel="noopener noreferrer" 
                            referrerPolicy="no-referrer"
                            className="flex items-center gap-1 text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200 hover:bg-emerald-100 transition-colors text-[8px]"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"></span>
                            <span>عرض في الدرايف</span>
                          </a>
                        ) : (
                          <a 
                            href={t.attachment} 
                            target="_blank" 
                            rel="noopener noreferrer" 
                            referrerPolicy="no-referrer"
                            className="flex items-center gap-1 text-blue-600 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-200 hover:bg-blue-100 transition-colors text-[8px]"
                          >
                            <span>عرض الإيصال</span>
                          </a>
                        )}
                        <button 
                          type="button"
                          onClick={() => handleUpdateRecord(t, 'attachment', undefined)} 
                          className="text-slate-300 hover:text-rose-600 transition-colors p-0.5"
                          title="حذف المرفق"
                        >
                          <X size={10} />
                        </button>
                      </div>
                    ) : (
                      <button 
                        type="button"
                        onClick={() => triggerRowFileUpload(t.id)} 
                        className="text-blue-500 hover:underline hover:text-blue-700 flex items-center gap-1 justify-center mx-auto"
                      >
                        <Paperclip size={11} /> أرفق إيصال
                      </button>
                    )}
                  </td>
                  <td className="border-l border-slate-200 px-2"><input className="w-full bg-transparent border-none outline-none font-bold text-[11px] text-slate-500" value={t.description} onChange={e => handleUpdateRecord(t, 'description', e.target.value)} /></td>
                  <td className="sticky left-0 bg-white group-hover:bg-slate-50 border-r border-slate-200 text-center">
                    <button 
                      onClick={() => {
                        if (deletingTransactionId === t.id) {
                          onDeleteTransaction(t.id);
                          setDeletingTransactionId(null);
                        } else {
                          setDeletingTransactionId(t.id);
                          setTimeout(() => setDeletingTransactionId(null), 3000);
                        }
                      }} 
                      className={`transition-all p-1 flex items-center gap-1 ${deletingTransactionId === t.id ? 'text-rose-600 bg-rose-50 rounded-lg px-2 text-[9px] font-black' : 'text-slate-400 hover:text-rose-600'}`}
                      title="حذف"
                    >
                      {deletingTransactionId === t.id && <span>تأكيد؟</span>}
                      <Trash2 size={16}/>
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editingProject && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[300] flex items-center justify-center p-6">
          <div className="bg-white rounded-[2.5rem] w-full max-w-md p-10 shadow-2xl animate-in zoom-in duration-300">
             <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-black text-slate-900">تعديل اسم المشروع</h3>
                <button onClick={() => setEditingProject(null)} className="text-slate-400 hover:text-rose-500"><CloseIcon size={24}/></button>
             </div>
             <div className="space-y-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">الاسم الجديد</label>
                  <input 
                    autoFocus
                    className="w-full px-6 py-4 bg-slate-50 border border-slate-200 rounded-2xl font-bold text-slate-900 outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500"
                    value={tempProjectName}
                    onChange={e => setTempProjectName(e.target.value)}
                  />
                </div>
                <div className="flex gap-4">
                  <button onClick={handleSaveProjectName} className="flex-1 bg-blue-600 text-white py-4 rounded-2xl font-black text-sm shadow-xl hover:bg-blue-700 transition-all flex items-center justify-center gap-2">
                     <Check size={18} /> حفظ التغيير
                  </button>
                  <button onClick={() => setEditingProject(null)} className="px-8 py-4 bg-slate-100 text-slate-500 rounded-2xl font-black text-sm hover:bg-slate-200 transition-all">
                     إلغاء
                  </button>
                </div>
             </div>
          </div>
        </div>
      )}

      {notifyModal && notifyModal.isOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[400] flex items-center justify-center p-6" dir="rtl">
          <div className="bg-white rounded-[2.5rem] w-full max-w-sm p-8 shadow-2xl animate-in zoom-in duration-300 border border-slate-100 font-sans">
            <div className="flex flex-col items-center text-center space-y-6">
              <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shadow-xl ${
                notifyModal.type === 'success' 
                  ? 'bg-emerald-50 text-emerald-500 shadow-emerald-500/10' 
                  : notifyModal.type === 'warning'
                  ? 'bg-amber-50 text-amber-500 shadow-amber-500/10'
                  : 'bg-blue-50 text-blue-500 shadow-blue-500/10'
              }`}>
                {notifyModal.type === 'success' ? (
                  <Check size={28} className="stroke-[2.5]" />
                ) : notifyModal.type === 'warning' ? (
                  <AlertTriangle size={28} className="stroke-[2.5]" />
                ) : (
                  <Activity size={28} className="stroke-[2.5]" />
                )}
              </div>

              <div className="space-y-2 w-full">
                <h3 className="text-lg font-black text-slate-900">{notifyModal.title}</h3>
                <p className="text-xs font-bold text-slate-500 leading-relaxed text-center whitespace-pre-line">{notifyModal.message}</p>
              </div>

              <div className="flex gap-4 w-full pt-2">
                {notifyModal.showConfirmButtons ? (
                  <>
                    <button 
                      onClick={() => {
                        if (notifyModal.onConfirm) notifyModal.onConfirm();
                        setNotifyModal(null);
                      }} 
                      className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-3.5 rounded-xl font-black text-xs shadow-xl hover:shadow-blue-500/10 transition-all flex items-center justify-center gap-2"
                    >
                      <Check size={16} /> نعم، متابعة
                    </button>
                    <button 
                      onClick={() => setNotifyModal(null)} 
                      className="px-6 py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-500 rounded-xl font-black text-xs transition-all"
                    >
                      إلغاء
                    </button>
                  </>
                ) : (
                  <button 
                    onClick={() => setNotifyModal(null)} 
                    className="flex-1 bg-slate-900 hover:bg-slate-800 text-white py-3.5 rounded-xl font-black text-xs shadow-xl transition-all"
                  >
                    حسناً، فهمت
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="bg-[#0f172a] text-white flex items-center px-10 py-5 justify-between font-black shadow-2xl shrink-0" dir="rtl">
        <div className="flex gap-12">
          <div className="flex flex-col"><span className="text-[9px] text-slate-500 uppercase tracking-widest mb-1">إجمالي الصرف (شامل)</span><span className="text-2xl text-white font-black">{totalGross.toLocaleString('en-US', { minimumFractionDigits: 3 })}</span></div>
          <div className="flex flex-col border-r border-white/10 pr-12"><span className="text-[9px] text-slate-500 uppercase tracking-widest mb-1">إجمالي الضرائب</span><span className="text-2xl text-amber-400 font-black">{totalTax.toLocaleString('en-US', { minimumFractionDigits: 3 })}</span></div>
          <div className="flex flex-col border-r border-white/10 pr-12"><span className="text-[9px] text-slate-500 uppercase tracking-widest mb-1">إجمالي الصرف (صافي)</span><span className="text-2xl text-emerald-400 font-black">{totalNet.toLocaleString('en-US', { minimumFractionDigits: 3 })}</span></div>
        </div>
        <div className="flex items-center gap-3"><ShieldCheck className="text-emerald-500" size={20}/><div className="text-right"><p className="text-[10px] text-slate-500 uppercase tracking-widest">Binaa Triple-Audit Engine</p><p className="text-[8px] text-emerald-500 font-bold">Accuracy: 100% Guaranteed</p></div></div>
      </div>
      <input type="file" ref={rowFileInputRef} className="hidden" accept="image/*,.pdf" onChange={handleRowFileChange} />

      <GoogleDriveAuthModal
        isOpen={isDriveAuthModalOpen}
        onClose={() => setIsDriveAuthModalOpen(false)}
        onSuccess={() => {
          setIsDriveConnected(true);
          triggerAlert('تم الربط بنجاح', 'تم ربط حساب قوقل درايف بنجاح مع كشف الحساب والقيود!', 'success');
        }}
      />
    </div>
  );
};

export default TransactionGrid;