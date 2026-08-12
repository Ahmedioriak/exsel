import React, { useState } from 'react';
import { Project, Transaction } from '../types';
import { 
  Plus, 
  Search, 
  Trash2, 
  ArrowRight,
  Calendar,
  ArrowDownCircle,
  TrendingUp,
  X,
  Briefcase,
  User,
  Hash,
  ArrowUpRight,
  Pencil
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface Props {
  projects: Project[];
  transactions: Transaction[];
  onAddTransaction: (transaction: Transaction) => void;
  onUpdateTransaction: (transaction: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
  onUpdateProject: (project: Project) => void;
}

const ProjectPayments: React.FC<Props> = ({ 
  projects, 
  transactions, 
  onAddTransaction, 
  onUpdateTransaction,
  onDeleteTransaction,
  onUpdateProject
}) => {
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [deletingPaymentId, setDeletingPaymentId] = useState<string | null>(null);
  const [taxMode, setTaxMode] = useState<'none' | 'inclusive' | 'exclusive'>('none');
  const [inputAmount, setInputAmount] = useState<number>(0);

  // Payment Form State
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [desc, setDesc] = useState('دفعة من المشروع');

  const selectedProject = projects.find(p => p.id === selectedProjectId);
  const projectPayments = transactions.filter(t => t.projectId === selectedProjectId && t.type === 'in');
  
  const totalCollected = projectPayments.reduce((sum, t) => sum + t.amount, 0);

  const calculateNetAndTax = (val: number, mode: 'none' | 'inclusive' | 'exclusive') => {
    let net = val;
    let tax = 0;
    if (mode === 'inclusive') {
      tax = Number((val / 11).toFixed(3));
      net = Number((val - tax).toFixed(3));
    } else if (mode === 'exclusive') {
      tax = Number((val * 0.1).toFixed(3));
      // In payment modal, if person enters 100 and says "exclusive", we probably mean 100 is net and 10 is tax.
    }
    return { net, tax };
  };

  const handleAddPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputAmount > 0 && selectedProjectId) {
      const { net, tax } = calculateNetAndTax(inputAmount, taxMode);
      
      if (editingPaymentId) {
        const updatedTransaction: Transaction = {
          ...transactions.find(t => t.id === editingPaymentId)!,
          amount: net,
          taxAmount: tax,
          date: date,
          description: desc,
        };
        onUpdateTransaction(updatedTransaction);
      } else {
        const newTransaction: Transaction = {
          id: Math.random().toString(36).substr(2, 9),
          projectId: selectedProjectId,
          type: 'in',
          amount: net,
          taxAmount: tax,
          date: date,
          description: desc,
          category: 'client_payment'
        };
        onAddTransaction(newTransaction);
      }
      setInputAmount(0);
      setDesc('دفعة من المشروع');
      setEditingPaymentId(null);
      setShowModal(false);
    }
  };

  const openEditModal = (payment: Transaction) => {
    setEditingPaymentId(payment.id);
    // If we want to restore inputAmount, we might need a better way, but for now:
    setInputAmount(payment.amount + (payment.taxAmount || 0));
    setTaxMode(payment.taxAmount ? 'inclusive' : 'none');
    setDate(payment.date);
    setDesc(payment.description);
    setShowModal(true);
  };

  if (selectedProjectId && selectedProject) {
    return (
      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-6 font-['Cairo']"
        dir="rtl"
      >
        {/* Header Section */}
        <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setSelectedProjectId(null)}
              className="w-10 h-10 bg-slate-50 text-slate-400 rounded-xl flex items-center justify-center hover:bg-slate-900 hover:text-white transition-all shadow-sm"
            >
              <ArrowRight size={20} />
            </button>
            <div>
              <h2 className="text-xl font-bold text-slate-900 no-underline">{selectedProject.name}</h2>
              <div className="flex items-center gap-3 text-slate-400 font-bold text-[10px] mt-1">
                <span className="flex items-center gap-1.5"><User size={12}/> {selectedProject.client}</span>
                <span className="flex items-center gap-1.5"><Hash size={12}/> {selectedProject.code}</span>
              </div>
            </div>
          </div>

          <div className="flex bg-slate-50 p-1.5 rounded-2xl border border-slate-100 gap-8 px-12">
            <div className="text-center">
              <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">مجموع الدفعات المحصلة</p>
              <p className="text-lg font-black text-emerald-600" dir="ltr">
                {totalCollected.toLocaleString('en-US', { minimumFractionDigits: 3 })} BD
              </p>
            </div>
            <div className="text-center border-r border-slate-200 pr-8">
              <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">قيمة العقد</p>
              <p className="text-lg font-black text-slate-400" dir="ltr">
                {selectedProject.contractValue.toLocaleString('en-US', { minimumFractionDigits: 3 })} BD
              </p>
            </div>
          </div>

          <button 
            onClick={() => setShowModal(true)}
            className="w-full md:w-auto px-8 py-3 bg-emerald-600 text-white rounded-xl font-black text-[10px] flex items-center justify-center gap-2 hover:bg-emerald-700 transition-all shadow-lg shadow-emerald-500/20"
          >
            <Plus size={16} /> تسجيل دفعة جديدة
          </button>
        </div>

        {/* Payments Table */}
        <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-slate-50/50 border-b border-slate-100">
                <th className="text-right py-4 px-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">التاريخ</th>
                <th className="text-right py-4 px-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">بيان الدفعة</th>
                <th className="text-left py-4 px-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">المبلغ المحصل</th>
                <th className="text-center py-4 px-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {projectPayments.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-20 text-center">
                    <div className="flex flex-col items-center gap-3 text-slate-300">
                      <ArrowDownCircle size={64} className="opacity-10" />
                      <p className="font-bold text-sm">لم يتم تسجيل أي دفعات لهذا المشروع بعد</p>
                    </div>
                  </td>
                </tr>
              ) : (
                projectPayments.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/30 transition-all group">
                    <td className="py-4 px-6 text-xs font-bold text-slate-500 whitespace-nowrap">{item.date}</td>
                    <td className="py-4 px-6 font-bold text-slate-900">{item.description}</td>
                    <td className="py-4 px-6 text-left font-black text-sm text-emerald-600" dir="ltr">
                      +{item.amount.toLocaleString('en-US', { minimumFractionDigits: 3 })}
                    </td>
                    <td className="py-4 px-6 text-center">
                      <div className="flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100 transition-all">
                        <button 
                          onClick={() => openEditModal(item)}
                          className="p-2 text-slate-300 hover:text-blue-500 transition-colors"
                          title="تعديل"
                        >
                          <Pencil size={16} />
                        </button>
                        <button 
                          onClick={() => {
                            if (deletingPaymentId === item.id) {
                              onDeleteTransaction(item.id);
                              setDeletingPaymentId(null);
                            } else {
                              setDeletingPaymentId(item.id);
                              setTimeout(() => setDeletingPaymentId(null), 3000);
                            }
                          }}
                          className={`p-2 transition-all flex items-center gap-1 ${deletingPaymentId === item.id ? 'text-rose-600 bg-rose-50 rounded-lg px-3 uppercase text-[10px] font-black' : 'text-slate-400 hover:text-rose-500'}`}
                          title="حذف"
                        >
                          {deletingPaymentId === item.id && <span>تأكيد؟</span>}
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Payment Modal */}
        <AnimatePresence>
          {showModal && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[110] flex items-center justify-center p-6"
            >
              <motion.div 
                initial={{ scale: 0.95, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.95, y: 20 }}
                className="bg-white rounded-[2.5rem] w-full max-w-lg p-10 shadow-2xl relative"
              >
                <button onClick={() => setShowModal(false)} className="absolute top-8 left-8 text-slate-400 hover:text-slate-900 transition-colors"><X size={24} /></button>
                <div className="flex items-center gap-3 mb-8">
                  <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center shadow-sm">
                    {editingPaymentId ? <Pencil size={20} /> : <TrendingUp size={20} />}
                  </div>
                  <h3 className="text-xl font-black text-slate-900">
                    {editingPaymentId ? 'تعديل بيانات الدفعة' : 'تسجيل دفعة للمشروع'}
                  </h3>
                </div>

                <form onSubmit={handleAddPayment} className="space-y-6">
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-slate-400 px-2 uppercase tracking-widest">المبلغ المحصل</label>
                      <input 
                        type="number" 
                        step="0.001" 
                        required 
                        autoFocus
                        className="w-full px-6 py-5 bg-emerald-50/30 border-2 border-emerald-100 rounded-2xl font-black text-emerald-600 text-3xl outline-none focus:border-emerald-500 transition-all text-center" 
                        value={inputAmount === 0 ? '' : inputAmount} 
                        onChange={e => setInputAmount(Number(e.target.value))} 
                        placeholder="0.000"
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2 bg-slate-50 p-1 rounded-xl">
                      <button 
                        type="button" 
                        onClick={() => setTaxMode('none')}
                        className={`py-2 rounded-lg font-black text-[8px] transition-all ${taxMode === 'none' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                      >
                        بدون ضريبة
                      </button>
                      <button 
                        type="button" 
                        onClick={() => setTaxMode('inclusive')}
                        className={`py-2 rounded-lg font-black text-[8px] transition-all ${taxMode === 'inclusive' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-400 hover:text-blue-600'}`}
                      >
                        شامل الضريبة
                      </button>
                      <button 
                        type="button" 
                        onClick={() => setTaxMode('exclusive')}
                        className={`py-2 rounded-lg font-black text-[8px] transition-all ${taxMode === 'exclusive' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-400 hover:text-indigo-600'}`}
                      >
                        يضاف عليها
                      </button>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-slate-400 px-2 uppercase tracking-widest">البيان / الوصف</label>
                      <input 
                        required 
                        className="w-full px-5 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900 outline-none focus:border-emerald-500 transition-all" 
                        value={desc} 
                        onChange={e => setDesc(e.target.value)} 
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-slate-400 px-2 uppercase tracking-widest">تاريخ الاستلام</label>
                      <input 
                        type="date" 
                        required 
                        className="w-full px-5 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900 outline-none" 
                        value={date} 
                        onChange={e => setDate(e.target.value)} 
                      />
                    </div>
                  </div>

                  <div className="pt-4 flex gap-4">
                    <button type="submit" className="flex-1 bg-slate-900 text-white py-4 rounded-2xl font-black shadow-lg hover:bg-black transition-all">
                      {editingPaymentId ? 'حفظ التعديلات' : 'تأكيد الاستلام'}
                    </button>
                    <button 
                      type="button" 
                      onClick={() => {
                        setShowModal(false);
                        setEditingPaymentId(null);
                        setInputAmount(0);
                        setDesc('دفعة من المشروع');
                      }} 
                      className="px-8 py-4 bg-slate-100 text-slate-500 rounded-2xl font-black hover:bg-slate-200 transition-all font-Cairo"
                    >
                      إلغاء
                    </button>
                  </div>
                </form>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    );
  }

  return (
    <div className="space-y-6 font-['Cairo']" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h2 className="text-xl font-black text-slate-900">دفعات المشاريع (التحصيل)</h2>
          <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest mt-1">سجل المبالغ المحصلة من العملاء لكل مشروع</p>
        </div>
        <div className="relative w-full max-w-xs">
          <Search className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
          <input 
            type="text" 
            placeholder="البحث في المشاريع..." 
            className="w-full pr-10 pl-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold shadow-sm outline-none focus:ring-2 focus:ring-emerald-500/20" 
            value={searchTerm} 
            onChange={(e) => setSearchTerm(e.target.value)} 
          />
        </div>
      </div>

      {/* Aggregate Summary Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center shadow-sm">
            <ArrowDownCircle size={22} />
          </div>
          <div>
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">إجمالي المبالغ المحصلة</p>
            <p className="text-lg font-black text-emerald-600" dir="ltr">{transactions.filter(t => t.type === 'in' && t.category === 'client_payment').reduce((sum, t) => sum + t.amount, 0).toLocaleString('en-US')} BD</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center shadow-sm">
            <Briefcase size={22} />
          </div>
          <div>
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">إجمالي قيمة عقود المشاريع</p>
            <p className="text-lg font-black text-slate-900" dir="ltr">{projects.reduce((sum, p) => sum + p.contractValue, 0).toLocaleString('en-US')} BD</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {projects.filter(p => p.name.toLowerCase().includes(searchTerm.toLowerCase())).map((project) => {
          const payments = transactions.filter(t => t.projectId === project.id && t.type === 'in');
          const collectedCount = payments.length;
          const collectedSum = payments.reduce((sum, t) => sum + t.amount, 0);
          
          return (
            <div 
              key={project.id} 
              className="min-h-40 bg-white rounded-3xl p-6 border border-slate-100 shadow-sm hover:shadow-2xl hover:-translate-y-2 transition-all cursor-pointer group relative overflow-hidden"
              onClick={() => setSelectedProjectId(project.id)}
            >
              <div className="absolute top-0 right-0 w-2 h-full bg-emerald-500 opacity-0 group-hover:opacity-100 transition-all"></div>
              
              <div className="flex justify-between items-start mb-4">
                <div className="w-12 h-12 bg-emerald-50 rounded-2xl flex items-center justify-center text-emerald-600 transition-all group-hover:bg-emerald-600 group-hover:text-white shadow-inner">
                  <ArrowDownCircle size={24} />
                </div>
                <div className="flex flex-col items-end gap-1">
                  <div className="opacity-0 group-hover:opacity-100 transition-all">
                     <ArrowUpRight size={18} className="text-slate-900" />
                  </div>
                  <span className="text-[10px] font-black text-slate-400 bg-slate-50 px-2 py-1 rounded-lg border border-slate-100">{project.code}</span>
                </div>
              </div>

              <div className="space-y-1">
                <h3 className="text-lg font-black text-slate-900 group-hover:text-emerald-700 transition-colors no-underline break-words leading-tight">{project.name}</h3>
                  <div className="flex items-center gap-2 mt-1">
                     <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">{project.client}</p>
                     <div className="h-1 w-1 bg-slate-200 rounded-full"></div>
                     <p className="text-[10px] text-emerald-600 font-black uppercase tracking-widest">{collectedCount} دفعات</p>
                  </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-50 flex flex-col">
                <p className="text-[9px] font-black text-slate-400 uppercase tracking-tighter mb-1">إجمالي المحصل الفعلي</p>
                <div className="flex items-baseline gap-1.5">
                   <span className="text-2xl font-black text-emerald-600" dir="ltr">
                    {collectedSum.toLocaleString('en-US', { minimumFractionDigits: 3 })}
                  </span>
                  <span className="text-xs font-black text-slate-300 uppercase italic">BD</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default ProjectPayments;
