import React, { useState } from 'react';
import { Project, Transaction, TaxSetting, CompanySettings } from '../types';
import TransactionGrid from './TransactionGrid';
import { ProjectDriveTab } from './ProjectDriveTab';
import { 
  Plus, Search, FileText, TrendingUp, TrendingDown, 
  Edit3, Trash2, X, Phone, User, DollarSign, 
  PlusCircle, AlertTriangle, Info, AlertCircle,
  ArrowRight, LayoutGrid, Receipt, Wallet, 
  CheckCircle2, Clock, BarChart3, ChevronLeft,
  Briefcase, Hash, ExternalLink, Calendar,
  ArrowDownCircle, ArrowUpCircle,
  Pencil as PencilIcon,
  MoreVertical,
  Percent,
  Activity,
  Layers,
  ArrowUpRight,
  Calculator,
  Grid,
  Cloud
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface Props {
  projects: Project[];
  transactions: Transaction[];
  onAddProject: (project: Project) => void;
  onUpdateProject: (project: Project) => void;
  onDeleteProject: (id: string) => void;
  onAddTransaction: (transaction: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
  onUpdateTransaction: (transaction: Transaction) => void;
  settings?: CompanySettings;
}

type ViewMode = 'list' | 'detail';
type DetailTab = 'overview' | 'excel' | 'drive';

const ProjectGrid: React.FC<Props> = ({ 
  projects, 
  transactions, 
  onAddProject, 
  onUpdateProject, 
  onDeleteProject,
  onAddTransaction,
  onDeleteTransaction,
  onUpdateTransaction,
  settings
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>('overview');
  const [searchTerm, setSearchTerm] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [inputAmount, setInputAmount] = useState<number>(0);
  const [taxSetting, setTaxSetting] = useState<TaxSetting>('inclusive');

  const [formData, setFormData] = useState<Partial<Project>>({
    status: 'active',
    contractValue: 0,
    extraWorkValue: 0,
    taxSetting: 'inclusive'
  });

  const [deletingProjectId, setDeletingProjectId] = useState<string | null>(null);

  const calculateNetValue = (amount: number, setting: TaxSetting) => {
    if (setting === 'inclusive') return amount / 1.1;
    if (setting === 'exclusive') return amount;
    return amount;
  };

  const calculateProjectFinancials = (projectId: string) => {
    const project = projects.find(p => p.id === projectId);
    const pTrans = transactions.filter(t => t.projectId === projectId);
    
    const collectedNet = pTrans.filter(t => t.type === 'in').reduce((sum, t) => sum + t.amount, 0);
    const expensesNet = pTrans.filter(t => t.type === 'out').reduce((sum, t) => sum + t.amount, 0);
    const totalContractNet = (project?.contractValue || 0) + (project?.extraWorkValue || 0);
    const remainingNet = totalContractNet - collectedNet;

    return { 
      collected: collectedNet, 
      expenses: expensesNet, 
      totalContract: totalContractNet, 
      remaining: remainingNet, 
      profit: collectedNet - expensesNet,
      expensesList: pTrans.filter(t => t.type === 'out')
    };
  };

  const filteredProjects = projects.filter(p => 
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    p.code.toLowerCase().includes(searchTerm.toLowerCase()) || 
    p.client.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.name && formData.code) {
      const netValue = calculateNetValue(inputAmount, taxSetting);
      const projectData = { 
        ...formData, 
        contractValue: Number(netValue.toFixed(3)),
        taxSetting: taxSetting
      } as Project;

      if (editingProject) {
        onUpdateProject({ ...editingProject, ...projectData });
      } else {
        onAddProject({ ...projectData, id: Math.random().toString(36).substr(2, 9) });
      }
      setShowModal(false);
    }
  };

  const openAddModal = () => {
    setEditingProject(null);
    setInputAmount(0);
    setTaxSetting('inclusive');
    setFormData({ status: 'active', name: '', code: '', contractValue: 0, client: '', taxSetting: 'inclusive' });
    setShowModal(true);
  };

  const openEditModal = (project: Project) => {
    setEditingProject(project);
    const setting = project.taxSetting || 'inclusive';
    setTaxSetting(setting);
    let displayVal = project.contractValue;
    if (setting === 'inclusive') displayVal = Number((project.contractValue * 1.1).toFixed(3));
    setInputAmount(displayVal);
    setFormData({ ...project });
    setShowModal(true);
  };

  if (viewMode === 'detail' && selectedProjectId) {
    const project = projects.find(p => p.id === selectedProjectId);
    const financials = calculateProjectFinancials(selectedProjectId);
    if (!project) return null;

    const profitColor = financials.profit >= 0 ? 'emerald' : 'rose';

    return (
      <div className="space-y-6 animate-in fade-in slide-in-from-bottom-8 duration-500 font-['Cairo'] pb-20" dir="rtl">
        {/* Modern Detail Header */}
        <div className="relative bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm overflow-hidden shrink-0">
          <div className="absolute top-0 right-0 w-full h-1.5 bg-gradient-to-r from-blue-600 to-indigo-600"></div>
          <div className="flex flex-col lg:flex-row justify-between items-center gap-4">
            <div className="flex items-center gap-4">
               <button onClick={() => setViewMode('list')} className="w-10 h-10 bg-slate-50 text-slate-400 rounded-xl flex items-center justify-center hover:bg-slate-900 hover:text-white transition-all shadow-sm"><ArrowRight size={20} /></button>
               <div>
                  <div className="flex items-center gap-2 mb-0.5">
                    <h2 className="text-xl font-bold text-slate-900 tracking-tight leading-none no-underline">{project.name}</h2>
                    <div className="flex gap-1">
                        <button 
                          onClick={() => openEditModal(project)}
                          className="p-1.5 text-slate-300 hover:text-blue-600 transition-colors"
                          title="تعديل"
                        >
                          <Edit3 size={16} />
                        </button>
                        <button 
                          onClick={() => {
                            if (deletingProjectId === project.id) {
                                onDeleteProject(project.id);
                                setViewMode('list');
                                setDeletingProjectId(null);
                            } else {
                                setDeletingProjectId(project.id);
                                setTimeout(() => setDeletingProjectId(null), 3000);
                            }
                          }}
                          className={`p-1.5 rounded-lg transition-all flex items-center gap-2 ${
                            deletingProjectId === project.id 
                            ? 'bg-rose-600 text-white px-3' 
                            : 'text-slate-300 hover:text-rose-600'
                          }`}
                          title="حذف المشروع"
                        >
                          {deletingProjectId === project.id && <span className="text-[9px] font-black">حذف؟</span>}
                          <Trash2 size={16} />
                        </button>
                    </div>
                    <span className={`px-3 py-0.5 rounded-full text-[7px] font-black border uppercase tracking-widest ${project.status === 'active' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-slate-50 text-slate-400 border-slate-200'}`}>
                      {project.status === 'active' ? 'نشط' : 'مغلق'}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-slate-400 font-bold text-[10px]">
                    <span className="flex items-center gap-1.5 bg-slate-50 px-2 py-0.5 rounded-lg"><User size={12} className="text-blue-500"/> {project.client}</span>
                    <span className="flex items-center gap-1.5 bg-slate-50 px-2 py-0.5 rounded-lg"><Hash size={12} className="text-indigo-500"/> {project.code}</span>
                  </div>
               </div>
            </div> <div className="flex bg-slate-50 p-1 rounded-xl border border-slate-200">
                <button onClick={() => setDetailTab('overview')} className={`px-4 py-2 rounded-lg font-black text-[9px] transition-all flex items-center gap-2 ${detailTab === 'overview' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}><BarChart3 size={14}/> نظرة عامة</button>
                <button onClick={() => setDetailTab('excel')} className={`px-4 py-2 rounded-lg font-black text-[9px] transition-all flex items-center gap-2 ${detailTab === 'excel' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}><Calculator size={14}/> سجل المصاريف (Excel)</button>
                <button onClick={() => setDetailTab('drive')} className={`px-4 py-2 rounded-lg font-black text-[9px] transition-all flex items-center gap-2 ${detailTab === 'drive' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}><Cloud size={14}/> أرشيف Google Drive</button>
             </div>
          </div>
        </div>

        {detailTab === 'overview' && (
          <div className="space-y-6 animate-in fade-in duration-300">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
               <DetailStatCard title="إجمالي العقد" value={financials.totalContract} icon={<Receipt size={18}/>} color="blue" description="الصافي الأساسي" />
               <DetailStatCard title="الصافي المحصل" value={financials.collected} icon={<ArrowDownCircle size={18}/>} color="emerald" description="التدفق النقد" />
               <DetailStatCard title="الرصيد المتبقي" value={financials.remaining} icon={<Clock size={18}/>} color="amber" description="في انتظار التحصيل" />
               <DetailStatCard title="إجمالي التكاليف" value={financials.expenses} icon={<ArrowUpCircle size={18}/>} color="rose" description="مصاريف المشروع" />
               <DetailStatCard title="هامش الربح" value={financials.profit} icon={<TrendingUp size={18}/>} color={profitColor} highlight description="الربحية الفعلية" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
               <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-100 shadow-sm p-6">
                  <div className="flex items-center gap-3 mb-6">
                     <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600 shadow-sm"><BarChart3 size={20} /></div>
                     <div>
                        <h3 className="text-lg font-black text-slate-900">أداء المشروع المالي</h3>
                        <p className="text-slate-400 font-bold text-[10px]">تحليل الصحة المالية</p>
                     </div>
                  </div>
                  <div className="grid grid-cols-2 gap-8">
                     <div className="space-y-3">
                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">نسبة التحصيل</p>
                        <div className="flex items-end gap-2">
                           <span className="text-3xl font-black text-slate-900">{Math.round((financials.collected / financials.totalContract) * 100 || 0)}%</span>
                        </div>
                        <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                           <div className="h-full bg-blue-600 rounded-full" style={{ width: `${Math.min(100, (financials.collected / financials.totalContract) * 100)}%` }}></div>
                        </div>
                     </div>
                     <div className="space-y-3">
                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">هامش الربح</p>
                        <div className="flex items-end gap-2">
                           <span className={`text-3xl font-black ${financials.profit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                              {financials.collected > 0 ? Math.round((financials.profit / financials.collected) * 100) : 0}%
                           </span>
                        </div>
                        <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                           <div className={`h-full rounded-full ${financials.profit >= 0 ? 'bg-emerald-500' : 'bg-rose-500'}`} style={{ width: `${Math.max(0, Math.min(100, (financials.profit / (financials.collected || 1)) * 100))}%` }}></div>
                        </div>
                     </div>
                  </div>
               </div>

               <div className="bg-slate-900 rounded-3xl p-6 text-white flex flex-col justify-between relative overflow-hidden shadow-xl">
                  <div className="absolute -top-10 -left-10 w-32 h-32 bg-blue-600/20 blur-[50px] rounded-full"></div>
                  <div className="relative z-10">
                     <h4 className="text-lg font-black mb-0.5">المركز المالي</h4>
                     <p className="text-slate-400 font-bold text-[9px] uppercase tracking-widest mb-6 opacity-70">إحصائيات المشروع</p>
                     <div className="space-y-3">
                        <div className="flex justify-between items-center border-b border-white/5 pb-2">
                           <span className="text-[9px] font-bold text-slate-500">إيرادات محصلة</span>
                           <span className="text-sm font-black" dir="ltr">{financials.collected.toLocaleString('en-US')} BD</span>
                        </div>
                        <div className="flex justify-between items-center border-b border-white/5 pb-2">
                           <span className="text-[9px] font-bold text-slate-500">مصاريف فعلية</span>
                           <span className="text-sm font-black text-rose-400" dir="ltr">{financials.expenses.toLocaleString('en-US')} BD</span>
                        </div>
                     </div>
                  </div>
                  <button onClick={() => setDetailTab('excel')} className="relative z-10 mt-6 w-full py-3 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl font-black text-[9px] uppercase transition-all flex items-center justify-center gap-2">
                     سجل المصاريف <ArrowUpRight size={12} />
                  </button>
               </div>
            </div>
          </div>
        )}

        {detailTab === 'excel' && (
          <div className="animate-in fade-in slide-in-from-top-4 duration-300">
             <TransactionGrid 
               transactions={transactions} 
               projects={projects} 
               onAddTransaction={onAddTransaction} 
               onDeleteTransaction={onDeleteTransaction} 
               onUpdateTransaction={onUpdateTransaction} 
               fixedProjectId={selectedProjectId}
               settings={settings}
             />
          </div>
        )}

        {detailTab === 'drive' && (
          <ProjectDriveTab 
            project={project}
            transactions={transactions}
            onUpdateProject={onUpdateProject}
            onDeleteTransaction={onDeleteTransaction}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-2">
        <div>
          <h2 className="text-xl font-black text-slate-900">المشاريع النشطة</h2>
          <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest mt-1">إدارة الحسابات والـ Excel حسب كل مشروع</p>
        </div>
        <div className="relative w-full max-w-xs">
          <Search className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
          <input type="text" placeholder="بحث..." className="w-full pr-10 pl-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold shadow-sm outline-none focus:ring-2 focus:ring-blue-500/20" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
        </div>
      </div>

      {/* Aggregate Summary Section */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center shadow-sm">
            <Briefcase size={22} />
          </div>
          <div>
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">إجمالي قيمة العقود</p>
            <p className="text-lg font-black text-slate-900" dir="ltr">{projects.reduce((sum, p) => sum + (p.contractValue || 0) + (p.extraWorkValue || 0), 0).toLocaleString('en-US')} BD</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center shadow-sm">
            <TrendingUp size={22} />
          </div>
          <div>
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">إجمالي التحصيل</p>
            <p className="text-lg font-black text-emerald-600" dir="ltr">{transactions.filter(t => t.type === 'in' && t.projectId).reduce((sum, t) => sum + t.amount, 0).toLocaleString('en-US')} BD</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center shadow-sm">
            <TrendingDown size={22} />
          </div>
          <div>
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">إجمالي المصاريف</p>
            <p className="text-lg font-black text-rose-600" dir="ltr">{transactions.filter(t => t.type === 'out' && t.projectId).reduce((sum, t) => sum + t.amount, 0).toLocaleString('en-US')} BD</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {/* ADD NEW PROJECT BOX */}
        <button 
          onClick={openAddModal}
          className="h-28 bg-white rounded-2xl border-2 border-dashed border-slate-100 flex flex-col items-center justify-center gap-2 hover:border-blue-500/30 hover:bg-blue-50/10 hover:shadow-lg transition-all group shadow-sm"
        >
          <div className="w-8 h-8 bg-slate-50 text-slate-300 rounded-lg flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white transition-all shadow-sm">
            <Plus size={20} />
          </div>
          <div className="text-center px-4">
            <span className="block text-sm font-black text-slate-900">إضافة مشروع</span>
            <span className="block text-[7px] text-slate-400 font-black uppercase tracking-widest">سجل مالي فوري</span>
          </div>
        </button>

        <AnimatePresence mode="popLayout">
          {filteredProjects.map((project) => {
            const stats = calculateProjectFinancials(project.id);
            return (
              <motion.div 
                layout
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.2 } }}
                key={project.id} 
                className="min-h-56 bg-white rounded-[2.5rem] p-8 border border-slate-100 shadow-sm hover:shadow-2xl hover:-translate-y-2 transition-all cursor-pointer group flex flex-col relative overflow-hidden"
                onClick={() => { setSelectedProjectId(project.id); setViewMode('detail'); setDetailTab('overview'); }}
              >
                <div className="absolute top-0 right-0 w-2 h-full bg-blue-600 opacity-0 group-hover:opacity-100 transition-all"></div>
                
                {/* Floating Action Buttons */}
                <div className="absolute top-4 left-4 flex gap-2.5 opacity-0 group-hover:opacity-100 transition-all z-10">
                  <button 
                    onClick={(e) => { e.stopPropagation(); openEditModal(project); }}
                    className="p-2.5 bg-white border border-slate-200 rounded-2xl text-slate-400 hover:text-blue-600 hover:bg-blue-50 hover:border-blue-100 transition-all shadow-md"
                    title="تعديل"
                  >
                    <Edit3 size={18} />
                  </button>
                  <button 
                    onClick={(e) => { 
                      e.stopPropagation(); 
                      if (deletingProjectId === project.id) {
                         onDeleteProject(project.id);
                         setDeletingProjectId(null);
                      } else {
                         setDeletingProjectId(project.id);
                         setTimeout(() => setDeletingProjectId(null), 3000); // Reset after 3s
                      }
                    }}
                    className={`p-2.5 border rounded-2xl transition-all shadow-md group/del flex items-center gap-2 ${
                      deletingProjectId === project.id 
                      ? 'bg-rose-600 border-rose-600 text-white w-auto px-4' 
                      : 'bg-white border-slate-200 text-slate-400 hover:text-white hover:bg-rose-600 hover:border-rose-600'
                    }`}
                    title={deletingProjectId === project.id ? "تأكيد الحذف النهائي" : "حذف المشروع نهائياً"}
                  >
                    {deletingProjectId === project.id && <span className="text-[10px] font-black whitespace-nowrap">تأكيد المسح؟</span>}
                    <Trash2 size={18} className={`${deletingProjectId === project.id ? 'scale-110' : 'group-hover/del:scale-110'} transition-transform`} />
                  </button>
                </div>

                <div className="flex justify-between items-start mb-6">
                  <div className="w-14 h-14 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-400 group-hover:bg-blue-50 group-hover:text-blue-600 transition-all shadow-inner">
                    <Briefcase size={28} />
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        onUpdateProject({ ...project, status: project.status === 'active' ? 'completed' : 'active' });
                      }}
                      className={`px-4 py-1.5 rounded-full text-[10px] font-black border uppercase tracking-widest transition-all hover:scale-105 shadow-sm ${project.status === 'active' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-slate-50 text-slate-400 border-slate-200'}`}
                    >
                      {project.status === 'active' ? 'نشط' : 'منتهي'}
                    </button>
                    <span className="text-[10px] font-black text-slate-400 bg-slate-50 px-2 py-1 rounded-lg border border-slate-100">{project.code}</span>
                  </div>
                </div>

                <div className="flex-1 min-h-0 space-y-2">
                  <h3 className="text-xl font-black text-slate-900 group-hover:text-blue-600 transition-colors no-underline break-words leading-tight">{project.name}</h3>
                  <div className="flex items-center gap-2">
                    <User size={14} className="text-slate-300" />
                    <p className="text-xs text-slate-500 font-bold tracking-wide">{project.client}</p>
                  </div>
                </div>

                <div className="mt-8 pt-6 border-t border-slate-100 grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-tighter">قيمة العقد</p>
                    <p className="text-sm font-black text-slate-700" dir="ltr">{(project.contractValue + (project.extraWorkValue || 0)).toLocaleString('en-US')} BD</p>
                  </div>
                  <div className="space-y-1 text-right">
                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-tighter">الربح الصافي</p>
                    <p className={`text-xl font-black ${stats.profit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`} dir="ltr">{stats.profit.toLocaleString('en-US')} BD</p>
                  </div>
                </div>

                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-all">
                   <div className="flex items-center gap-1.5 text-[8px] font-black text-blue-600 uppercase tracking-widest bg-blue-50 px-3 py-1 rounded-full border border-blue-100 shadow-sm">
                      عرض التفاصيل الكاملة <ArrowUpRight size={10} />
                   </div>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md z-[100] flex items-center justify-center p-6 font-['Cairo']">
          <div className="bg-white rounded-[3rem] w-full max-w-xl p-12 shadow-2xl animate-in zoom-in duration-300">
            <h3 className="text-2xl font-black text-slate-900 mb-8 tracking-tight">{editingProject ? 'تعديل بيانات المشروع' : 'إنشاء مشروع جديد'}</h3>
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="space-y-1">
                 <label className="text-[10px] font-black text-slate-400 px-2 uppercase tracking-[0.2em]">المنطق المالي</label>
                 <div className="grid grid-cols-3 gap-3 bg-slate-50 p-1.5 rounded-2xl border border-slate-200">
                    <button type="button" onClick={() => setTaxSetting('none')} className={`py-3 rounded-xl font-black text-[9px] transition-all uppercase ${taxSetting === 'none' ? 'bg-white text-slate-900 shadow-sm border border-slate-100' : 'text-slate-400 hover:text-slate-600'}`}>بدون ضريبة</button>
                    <button type="button" onClick={() => setTaxSetting('inclusive')} className={`py-3 rounded-xl font-black text-[9px] transition-all uppercase ${taxSetting === 'inclusive' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400 hover:text-blue-600'}`}>شامل الضريبة</button>
                    <button type="button" onClick={() => setTaxSetting('exclusive')} className={`py-3 rounded-xl font-black text-[9px] transition-all uppercase ${taxSetting === 'exclusive' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-400 hover:text-indigo-600'}`}>يضاف عليها الضريبة</button>
                 </div>
              </div>
              <div className="space-y-1"><label className="text-[10px] font-black text-slate-400 px-2 uppercase tracking-widest">اسم المشروع</label><input required className="w-full px-6 py-4 bg-slate-50 border border-slate-200 rounded-2xl font-bold text-slate-900 outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} /></div>
              <div className="grid grid-cols-2 gap-6">
                <div className="space-y-1"><label className="text-[10px] font-black text-slate-400 px-2 uppercase tracking-widest">كود المشروع</label><input required className="w-full px-6 py-4 bg-slate-50 border border-slate-200 rounded-2xl font-bold text-slate-900 outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500" value={formData.code} onChange={e => setFormData({...formData, code: e.target.value})} /></div>
                <div className="space-y-1"><label className="text-[10px] font-black text-slate-400 px-2 uppercase tracking-widest">قيمة العقد الأولية</label><input type="number" step="0.001" className="w-full px-6 py-4 bg-slate-50 border border-slate-200 rounded-2xl font-black text-blue-600 text-xl outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500" value={inputAmount} onChange={e => setInputAmount(Number(e.target.value))} /></div>
              </div>
              <div className="space-y-1"><label className="text-[10px] font-black text-slate-400 px-2 uppercase tracking-widest">اسم العميل / الجهة</label><input required className="w-full px-6 py-4 bg-slate-50 border border-slate-200 rounded-2xl font-bold text-slate-900 outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500" value={formData.client} onChange={e => setFormData({...formData, client: e.target.value})} /></div>
              <div className="pt-6 flex gap-4">
                <button type="submit" className="flex-1 bg-slate-900 text-white py-4 rounded-2xl font-black shadow-lg hover:bg-black transition-all">حفظ التغييرات</button>
                <button type="button" onClick={() => setShowModal(false)} className="px-10 py-4 bg-slate-100 text-slate-500 rounded-2xl font-black hover:bg-slate-200 transition-all">إلغاء</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

const DetailStatCard = ({ title, value, icon, color, highlight, description }: any) => {
  const colors: Record<string, string> = { 
    blue: 'bg-blue-50 text-blue-600 border-blue-100', 
    emerald: 'bg-emerald-50 text-emerald-600 border-emerald-100', 
    amber: 'bg-amber-50 text-amber-600 border-amber-100', 
    rose: 'bg-rose-50 text-rose-500 border-rose-100', 
    indigo: 'bg-slate-900 text-white border-slate-800' 
  };
  return (
    <div className={`p-3 rounded-2xl border transition-all hover:shadow-md group ${highlight ? colors.indigo : colors[color]} shadow-sm`}>
      <div className="flex items-center gap-2 mb-2 opacity-90">
        <div className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all shadow-sm ${highlight ? 'bg-white/10' : 'bg-white group-hover:scale-110'}`}>{icon}</div>
        <div>
           <span className="text-[8px] font-black uppercase tracking-widest block leading-none mb-0.5">{title}</span>
           <span className={`text-[6px] font-bold uppercase tracking-widest block opacity-50 ${highlight ? 'text-blue-300' : ''}`}>{description}</span>
        </div>
      </div>
      <div className="flex items-baseline gap-1">
        <span className="text-lg font-black tracking-tight" dir="ltr">{value.toLocaleString('en-US', { minimumFractionDigits: 3 })}</span>
        <span className="text-[7px] font-black opacity-40 uppercase">د.ب</span>
      </div>
    </div>
  );
};

export default ProjectGrid;
