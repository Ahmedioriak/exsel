import React, { useState } from 'react';
import { ExpenseBook, MiscExpense } from '../types';
import { 
  Plus, 
  Search, 
  Trash2, 
  ChevronLeft, 
  ArrowRight,
  Receipt,
  Wallet,
  Calendar,
  DollarSign,
  TrendingUp,
  TrendingDown,
  ArrowUpRight,
  MoreVertical,
  X,
  FileText,
  Pencil
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface Props {
  books: ExpenseBook[];
  items: MiscExpense[];
  onAddBook: (book: ExpenseBook) => void;
  onUpdateBook: (book: ExpenseBook) => void;
  onDeleteBook: (id: string) => void;
  onAddItem: (item: MiscExpense) => void;
  onUpdateItem: (item: MiscExpense) => void;
  onDeleteItem: (id: string) => void;
}

type ViewMode = 'list' | 'detail';

const OtherExpenses: React.FC<Props> = ({ 
  books, 
  items, 
  onAddBook, 
  onUpdateBook,
  onDeleteBook, 
  onAddItem, 
  onUpdateItem,
  onDeleteItem 
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [showBookModal, setShowBookModal] = useState(false);
  const [showItemModal, setShowItemModal] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [editingBookId, setEditingBookId] = useState<string | null>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [deletingBookId, setDeletingBookId] = useState<string | null>(null);
  const [deletingItemId, setDeletingItemId] = useState<string | null>(null);
  const [taxMode, setTaxMode] = useState<'none' | 'inclusive' | 'exclusive'>('none');
  const [inputAmount, setInputAmount] = useState<number>(0);

  // Quick Entry Row State
  const [quickEntry, setQuickEntry] = useState({
    description: '',
    amount: '',
    type: 'out' as 'in' | 'out',
    date: new Date().toISOString().split('T')[0]
  });

  const calculateNetAndTax = (val: number, mode: 'none' | 'inclusive' | 'exclusive') => {
    let net = val;
    let tax = 0;
    if (mode === 'inclusive') {
      tax = Number((val / 11).toFixed(3));
      net = Number((val - tax).toFixed(3));
    } else if (mode === 'exclusive') {
      tax = Number((val * 0.1).toFixed(3));
    }
    return { net, tax };
  };

  const handleQuickAdd = () => {
    if (quickEntry.description && Number(quickEntry.amount) > 0 && selectedBookId) {
      const { net, tax } = calculateNetAndTax(Number(quickEntry.amount), taxMode);
      const newItem: MiscExpense = {
        id: Math.random().toString(36).substr(2, 9),
        bookId: selectedBookId,
        description: quickEntry.description,
        amount: net,
        taxAmount: tax,
        type: quickEntry.type,
        date: quickEntry.date
      };
      onAddItem(newItem);
      setQuickEntry({
        ...quickEntry,
        description: '',
        amount: '',
      });
      // Optionally focus the first input again if needed, done via autoFocus or refs
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleQuickAdd();
    }
  };

  // Book Form State
  const [bookName, setBookName] = useState('');
  const [bookDate, setBookDate] = useState(new Date().toISOString().split('T')[0]);

  // Item Form State
  const [itemDesc, setItemDesc] = useState('');
  const [itemType, setItemType] = useState<'in' | 'out'>('out');
  const [itemDate, setItemDate] = useState(new Date().toISOString().split('T')[0]);

  const handleAddBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (bookName) {
      if (editingBookId) {
        const updatedBook: ExpenseBook = {
          ...books.find(b => b.id === editingBookId)!,
          name: bookName,
          date: bookDate
        };
        onUpdateBook(updatedBook);
      } else {
        const newBook: ExpenseBook = {
          id: Math.random().toString(36).substr(2, 9),
          name: bookName,
          date: bookDate
        };
        onAddBook(newBook);
      }
      setBookName('');
      setEditingBookId(null);
      setShowBookModal(false);
    }
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (itemDesc && inputAmount > 0 && selectedBookId) {
      const { net, tax } = calculateNetAndTax(inputAmount, taxMode);
      if (editingItemId) {
        const updatedItem: MiscExpense = {
          ...items.find(i => i.id === editingItemId)!,
          description: itemDesc,
          amount: net,
          taxAmount: tax,
          type: itemType,
          date: itemDate
        };
        onUpdateItem(updatedItem);
      } else {
        const newItem: MiscExpense = {
          id: Math.random().toString(36).substr(2, 9),
          bookId: selectedBookId,
          description: itemDesc,
          amount: net,
          taxAmount: tax,
          type: itemType,
          date: itemDate
        };
        onAddItem(newItem);
      }
      setItemDesc('');
      setInputAmount(0);
      setEditingItemId(null);
      setShowItemModal(false);
    }
  };

  const openEditBook = (book: ExpenseBook) => {
    setEditingBookId(book.id);
    setBookName(book.name);
    setBookDate(book.date);
    setShowBookModal(true);
  };

  const openEditItem = (item: MiscExpense) => {
    setEditingItemId(item.id);
    setItemDesc(item.description);
    setInputAmount(item.amount + (item.taxAmount || 0));
    setTaxMode(item.taxAmount ? 'inclusive' : 'none');
    setItemType(item.type);
    setItemDate(item.date);
    setShowItemModal(true);
  };

  const selectedBook = books.find(b => b.id === selectedBookId);
  const selectedBookItems = items.filter(i => i.bookId === selectedBookId);
  
  const totals = selectedBookItems.reduce((acc, curr) => {
    if (curr.type === 'in') acc.income += curr.amount;
    else acc.expense += curr.amount;
    return acc;
  }, { income: 0, expense: 0 });

  const balance = totals.income - totals.expense;

  if (viewMode === 'detail' && selectedBook) {
    return (
      <motion.div 
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.98 }}
        className="space-y-6 font-['Cairo']"
        dir="rtl"
      >
        {/* Header Section */}
        <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => { setViewMode('list'); setSelectedBookId(null); }}
              className="w-10 h-10 bg-slate-50 text-slate-400 rounded-xl flex items-center justify-center hover:bg-slate-900 hover:text-white transition-all shadow-sm"
            >
              <ArrowRight size={20} />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-black text-slate-900">{selectedBook.name}</h2>
                <button 
                  onClick={() => { 
                    if (deletingBookId === selectedBook.id) {
                      onDeleteBook(selectedBook.id); 
                      setViewMode('list'); 
                      setSelectedBookId(null); 
                      setDeletingBookId(null);
                    } else {
                      setDeletingBookId(selectedBook.id);
                      setTimeout(() => setDeletingBookId(null), 4000);
                    }
                  }}
                  className={`p-1.5 border rounded-lg transition-all shadow-sm flex items-center gap-1.5 ${
                    deletingBookId === selectedBook.id 
                    ? 'bg-rose-600 border-rose-600 text-white px-3' 
                    : 'bg-rose-50 border-slate-100 text-rose-500 hover:bg-rose-600 hover:text-white'
                  }`}
                  title="حذف الملف"
                >
                  {deletingBookId === selectedBook.id && <span className="text-[10px] font-bold">تأكيد الحذف؟</span>}
                  <Trash2 size={14} />
                </button>
              </div>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-0.5 flex items-center gap-1">
                <Calendar size={12} /> {selectedBook.date}
              </p>
            </div>
          </div>

          <div className="flex bg-slate-50 p-1.5 rounded-2xl border border-slate-100 gap-6 px-10">
            <div className="text-center">
              <p className="text-[8px] font-black text-slate-400 uppercase tracking-tighter">تدفق وارد (+)</p>
              <p className="text-sm font-black text-emerald-600" dir="ltr">+{totals.income.toLocaleString('en-US')} د.ب</p>
            </div>
            <div className="text-center border-x border-slate-200 px-6">
              <p className="text-[8px] font-black text-slate-400 uppercase tracking-tighter">تدفق صادر (-)</p>
              <p className="text-sm font-black text-rose-600" dir="ltr">-{totals.expense.toLocaleString('en-US')} د.ب</p>
            </div>
            <div className="text-center">
              <p className="text-[8px] font-black text-slate-400 uppercase tracking-tighter">الرصيد النهائي</p>
              <p className={`text-sm font-black ${balance >= 0 ? 'text-blue-600' : 'text-rose-700'}`} dir="ltr">
                {balance.toLocaleString('en-US')} د.ب
              </p>
            </div>
          </div>

          <button 
            onClick={() => setShowItemModal(true)}
            className="w-full md:w-auto px-6 py-2.5 bg-slate-900 text-white rounded-xl font-black text-[10px] flex items-center justify-center gap-2 hover:bg-black transition-all shadow-lg"
          >
            <Plus size={16} /> إضافة عملية
          </button>
        </div>

        {/* Entries List */}
        <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-slate-50/50 border-b border-slate-100">
                <th className="text-right py-4 px-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">التاريخ</th>
                <th className="text-right py-4 px-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">الوصف</th>
                <th className="text-right py-4 px-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">النوع</th>
                <th className="text-left py-4 px-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">المبلغ</th>
                <th className="text-center py-4 px-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {/* Quick Entry Row */}
              <tr className="bg-blue-50/20 border-b-2 border-blue-100 shadow-inner">
                <td className="py-3 px-6">
                  <input 
                    type="date"
                    className="w-full bg-transparent border-none outline-none text-xs font-bold text-slate-500"
                    value={quickEntry.date}
                    onChange={e => setQuickEntry({...quickEntry, date: e.target.value})}
                  />
                </td>
                <td className="py-3 px-6">
                  <input 
                    placeholder="اسم المصروف / الربح..."
                    className="w-full bg-transparent border-none outline-none font-bold text-slate-900 placeholder:text-slate-300"
                    value={quickEntry.description}
                    onChange={e => setQuickEntry({...quickEntry, description: e.target.value})}
                    onKeyDown={handleKeyPress}
                  />
                </td>
                <td className="py-3 px-6">
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={() => setQuickEntry({...quickEntry, type: 'out'})}
                        className={`px-3 py-1 rounded-lg text-[9px] font-black transition-all ${quickEntry.type === 'out' ? 'bg-rose-600 text-white shadow-md' : 'bg-slate-100 text-slate-400'}`}
                      >
                        مصروف (-)
                      </button>
                      <button 
                        onClick={() => setQuickEntry({...quickEntry, type: 'in'})}
                        className={`px-3 py-1 rounded-lg text-[9px] font-black transition-all ${quickEntry.type === 'in' ? 'bg-emerald-600 text-white shadow-md' : 'bg-slate-100 text-slate-400'}`}
                      >
                        ربح (+)
                      </button>
                    </div>
                    <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
                      <button onClick={() => setTaxMode('none')} className={`px-2 py-0.5 rounded-md text-[7px] font-black transition-all ${taxMode === 'none' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-400'}`}>بدون</button>
                      <button onClick={() => setTaxMode('inclusive')} className={`px-2 py-0.5 rounded-md text-[7px] font-black transition-all ${taxMode === 'inclusive' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-400'}`}>شامل</button>
                      <button onClick={() => setTaxMode('exclusive')} className={`px-2 py-0.5 rounded-md text-[7px] font-black transition-all ${taxMode === 'exclusive' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-400'}`}>مضاف</button>
                    </div>
                  </div>
                </td>
                <td className="py-3 px-6">
                  <input 
                    type="number"
                    placeholder="المبلغ"
                    className="w-full bg-transparent border-none outline-none font-black text-left text-sm text-slate-900 placeholder:text-slate-300"
                    value={quickEntry.amount}
                    onChange={e => setQuickEntry({...quickEntry, amount: e.target.value})}
                    onKeyDown={handleKeyPress}
                    dir="ltr"
                  />
                </td>
                <td className="py-3 px-6 text-center">
                  <button 
                    onClick={handleQuickAdd}
                    className="p-2 bg-slate-900 text-white rounded-lg hover:bg-black transition-all shadow-md group"
                    title="تسجيل سريع"
                  >
                    <Plus size={16} className="group-active:scale-90" />
                  </button>
                </td>
              </tr>

              {selectedBookItems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-20 text-center">
                    <div className="flex flex-col items-center gap-3 text-slate-300">
                      <Receipt size={64} className="opacity-20" />
                      <p className="font-bold text-sm">لا توجد عمليات مضافة بعد</p>
                    </div>
                  </td>
                </tr>
              ) : (
                selectedBookItems.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/30 transition-all group">
                    <td className="py-4 px-6 text-xs font-bold text-slate-500 whitespace-nowrap">{item.date}</td>
                    <td className="py-4 px-6 font-bold text-slate-900">{item.description}</td>
                    <td className="py-4 px-6">
                      <span className={`px-2.5 py-1 rounded-lg text-[9px] font-black flex items-center gap-1.5 w-fit ${item.type === 'in' ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-rose-50 text-rose-600 border border-rose-100'}`}>
                        {item.type === 'in' ? <TrendingUp size={12}/> : <TrendingDown size={12}/>}
                        {item.type === 'in' ? 'وارد' : 'صادر'}
                      </span>
                    </td>
                    <td className={`py-4 px-6 text-left font-black text-sm ${item.type === 'in' ? 'text-emerald-600' : 'text-rose-600'}`} dir="ltr">
                      {item.type === 'in' ? '+' : '-'}{item.amount.toLocaleString('en-US', { minimumFractionDigits: 3 })}
                    </td>
                    <td className="py-4 px-6 text-center">
                      <div className="flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100 transition-all">
                        <button 
                          onClick={() => openEditItem(item)}
                          className="p-2 text-slate-300 hover:text-blue-500 transition-colors"
                          title="تعديل"
                        >
                          <Pencil size={16} />
                        </button>
                        <button 
                          onClick={() => {
                            if (deletingItemId === item.id) {
                              onDeleteItem(item.id);
                              setDeletingItemId(null);
                            } else {
                              setDeletingItemId(item.id);
                              setTimeout(() => setDeletingItemId(null), 3000);
                            }
                          }}
                          className={`p-2 transition-all flex items-center gap-1 ${deletingItemId === item.id ? 'text-rose-600 bg-rose-50 rounded-lg px-3' : 'text-slate-300 hover:text-rose-500'}`}
                          title="حذف"
                        >
                          {deletingItemId === item.id && <span className="text-[8px] font-black">حذف؟</span>}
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

        {/* Item Modal */}
        <AnimatePresence>
          {showItemModal && (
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
                className="bg-white rounded-[2.5rem] w-full max-w-lg p-10 shadow-2xl overflow-hidden relative"
              >
                <button onClick={() => setShowItemModal(false)} className="absolute top-8 left-8 text-slate-400 hover:text-slate-900 transition-colors"><X size={24} /></button>
                <div className="flex items-center gap-3 mb-8">
                  <div className="w-10 h-10 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center shadow-sm">
                    {editingItemId ? <Pencil size={20} /> : <TrendingUp size={20} />}
                  </div>
                  <h3 className="text-xl font-black text-slate-900">
                    {editingItemId ? 'تعديل بيانات العملية' : 'إضافة عملية مالية'}
                  </h3>
                </div>

                <form onSubmit={handleAddItem} className="space-y-6">
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-slate-400 px-2 uppercase tracking-widest">المبلغ (اكتب الرقم هنا أولاً)</label>
                      <input 
                        type="number" 
                        step="0.001" 
                        required 
                        autoFocus
                        className="w-full px-6 py-5 bg-blue-50/50 border-2 border-blue-100 rounded-2xl font-black text-blue-600 text-3xl outline-none focus:border-blue-500 transition-all text-center" 
                        value={inputAmount === 0 ? '' : inputAmount} 
                        onChange={e => setInputAmount(Number(e.target.value))} 
                        placeholder="0.000"
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2 bg-slate-100 p-1 rounded-xl border border-slate-200">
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
                        شامل ضريبة
                      </button>
                      <button 
                        type="button" 
                        onClick={() => setTaxMode('exclusive')}
                        className={`py-2 rounded-lg font-black text-[8px] transition-all ${taxMode === 'exclusive' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-400 hover:text-indigo-600'}`}
                      >
                        يضاف عليها
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-3 bg-slate-50 p-1.5 rounded-2xl border border-slate-100">
                      <button 
                        type="button" 
                        onClick={() => setItemType('in')}
                        className={`py-3 rounded-xl font-black text-[10px] transition-all flex items-center justify-center gap-2 ${itemType === 'in' ? 'bg-emerald-600 text-white shadow-lg' : 'text-slate-400 hover:text-emerald-600'}`}
                      >
                        <TrendingUp size={14}/> وارد (+)
                      </button>
                      <button 
                        type="button" 
                        onClick={() => setItemType('out')}
                        className={`py-3 rounded-xl font-black text-[10px] transition-all flex items-center justify-center gap-2 ${itemType === 'out' ? 'bg-rose-600 text-white shadow-lg' : 'text-slate-400 hover:text-rose-600'}`}
                      >
                        <TrendingDown size={14}/> صادر (-)
                      </button>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-slate-400 px-2 uppercase tracking-widest">الوصف</label>
                      <input 
                        required 
                        placeholder="ماذا صرفت؟"
                        className="w-full px-5 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900 outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all" 
                        value={itemDesc} 
                        onChange={e => setItemDesc(e.target.value)} 
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-slate-400 px-2 uppercase tracking-widest">التاريخ</label>
                      <input 
                        type="date" 
                        required 
                        className="w-full px-5 py-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900 outline-none" 
                        value={itemDate} 
                        onChange={e => setItemDate(e.target.value)} 
                      />
                    </div>
                  </div>

                  <div className="pt-4 flex gap-4">
                    <button type="submit" className="flex-1 bg-slate-900 text-white py-4 rounded-2xl font-black shadow-lg hover:bg-black transition-all">
                      {editingItemId ? 'حفظ التعديلات' : 'إضافة بنجاح'}
                    </button>
                    <button 
                      type="button" 
                      onClick={() => {
                        setShowItemModal(false);
                        setEditingItemId(null);
                        setInputAmount(0);
                        setItemDesc('');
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
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-2">
        <div>
          <h2 className="text-xl font-black text-slate-900">مصاريف أخرى & نثرية</h2>
          <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest mt-1">إدارة الدفاتر المحاسبية العامة</p>
        </div>
        <div className="relative w-full max-w-xs">
          <Search className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
          <input 
            type="text" 
            placeholder="البحث في الدفاتر..." 
            className="w-full pr-10 pl-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold shadow-sm outline-none focus:ring-2 focus:ring-blue-500/20" 
            value={searchTerm} 
            onChange={(e) => setSearchTerm(e.target.value)} 
          />
        </div>
      </div>

      {/* Aggregate Summary Section */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center shadow-sm">
            <Receipt size={22} />
          </div>
          <div>
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">إجمالي المبالغ الداخلة</p>
            <p className="text-lg font-black text-emerald-600" dir="ltr">{items.filter(i => i.type === 'in').reduce((sum, i) => sum + i.amount, 0).toLocaleString('en-US')} BD</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center shadow-sm">
            <Wallet size={22} />
          </div>
          <div>
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">إجمالي المصاريف العامة</p>
            <p className="text-lg font-black text-rose-600" dir="ltr">{items.filter(i => i.type === 'out').reduce((sum, i) => sum + i.amount, 0).toLocaleString('en-US')} BD</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center shadow-sm">
            <TrendingUp size={22} />
          </div>
          <div>
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">صافي الرصيد النثري</p>
            <p className={`text-lg font-black ${items.reduce((sum, i) => sum + (i.type === 'in' ? i.amount : -i.amount), 0) >= 0 ? 'text-blue-600' : 'text-rose-700'}`} dir="ltr">
              {items.reduce((sum, i) => sum + (i.type === 'in' ? i.amount : -i.amount), 0).toLocaleString('en-US')} BD
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {/* ADD NEW BOOK BOX */}
        <button 
          onClick={() => setShowBookModal(true)}
          className="h-40 bg-white rounded-3xl border-2 border-dashed border-slate-100 flex flex-col items-center justify-center gap-3 hover:border-blue-500/30 hover:bg-blue-50/10 hover:shadow-lg transition-all group shadow-sm"
        >
          <div className="w-10 h-10 bg-slate-50 text-slate-300 rounded-xl flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white transition-all shadow-sm">
            <Plus size={24} />
          </div>
          <div className="text-center px-4">
            <span className="block text-md font-black text-slate-900">إنشاء دفتر جديد</span>
            <span className="block text-[8px] text-slate-400 font-black uppercase tracking-widest tracking-tighter mt-1">مصاريف مكتب، رواتب إضافية، إلخ</span>
          </div>
        </button>

        {books.filter(b => b.name.toLowerCase().includes(searchTerm.toLowerCase())).map((book) => {
          const bookItems = items.filter(i => i.bookId === book.id);
          const bookTotal = bookItems.reduce((sum, item) => sum + (item.type === 'in' ? item.amount : -item.amount), 0);
          
          return (
            <div 
              key={book.id} 
              className="h-40 bg-white rounded-3xl p-5 border border-slate-100 shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all cursor-pointer group flex flex-col relative overflow-hidden"
              onClick={() => { setSelectedBookId(book.id); setViewMode('detail'); }}
            >
              <div className="absolute top-0 right-0 w-1 h-full bg-slate-900 opacity-0 group-hover:opacity-100 transition-all"></div>
              
              <div className="absolute top-3 left-3 z-10 flex gap-1">
                <button 
                  onClick={(e) => { e.stopPropagation(); openEditBook(book); }}
                  className="p-1.5 bg-blue-50 border border-blue-100 rounded-lg text-blue-500 hover:bg-blue-600 hover:text-white transition-all shadow-sm"
                  title="تعديل"
                >
                  <Pencil size={14} />
                </button>
                <button 
                  onClick={(e) => { 
                    e.stopPropagation(); 
                    if (deletingBookId === book.id) {
                       onDeleteBook(book.id); 
                       setDeletingBookId(null);
                    } else {
                       setDeletingBookId(book.id);
                       setTimeout(() => setDeletingBookId(null), 3000);
                    }
                  }}
                  className={`p-1.5 border rounded-lg transition-all shadow-sm flex items-center gap-1 ${
                    deletingBookId === book.id 
                    ? 'bg-rose-600 border-rose-600 text-white px-3' 
                    : 'bg-rose-50 border-rose-100 text-rose-500 hover:bg-rose-600 hover:text-white'
                  }`}
                  title="حذف الملف"
                >
                  {deletingBookId === book.id && <span className="text-[8px] font-black">حذف؟</span>}
                  <Trash2 size={14} />
                </button>
              </div>

              <div className="flex justify-between items-start mb-3">
                <div className="w-8 h-8 bg-slate-50 rounded-lg flex items-center justify-center text-slate-400 group-hover:bg-slate-900 group-hover:text-white transition-all">
                  <Receipt size={16} />
                </div>
                <div className="flex items-center gap-1.5 text-slate-400">
                   <Calendar size={10} />
                   <span className="text-[7px] font-black uppercase">{book.date}</span>
                </div>
              </div>

              <div className="flex-1 min-h-0">
                <h3 className="text-lg font-black text-slate-900 group-hover:text-blue-600 transition-colors truncate">{book.name}</h3>
                <p className="text-[8px] text-slate-400 font-black uppercase tracking-widest mt-0.5">{bookItems.length} عمليات مسجلة</p>
              </div>

              <div className="mt-3 pt-3 border-t border-slate-50 flex justify-between items-end">
                <div className="space-y-0.5">
                  <p className="text-[7px] font-black text-slate-400 uppercase tracking-tighter">الرصيد الحالي</p>
                  <p className={`text-sm font-black ${bookTotal >= 0 ? 'text-emerald-600' : 'text-rose-600'}`} dir="ltr">
                    {bookTotal.toLocaleString('en-US')} BD
                  </p>
                </div>
                <div className="opacity-0 group-hover:opacity-100 transition-all">
                   <ArrowUpRight size={14} className="text-slate-900" />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Book Modal */}
      <AnimatePresence>
        {showBookModal && (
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
              <button onClick={() => setShowBookModal(false)} className="absolute top-8 left-8 text-slate-400 hover:text-slate-900 transition-colors"><X size={24} /></button>
              <div className="flex items-center gap-3 mb-8">
                <div className="w-10 h-10 bg-slate-900 text-white rounded-xl flex items-center justify-center shadow-lg">
                  {editingBookId ? <Pencil size={20} /> : <FileText size={20} />}
                </div>
                <h3 className="text-xl font-black text-slate-900">
                  {editingBookId ? 'تعديل بيانات السجل' : 'إنشاء سجل مالي جديد'}
                </h3>
              </div>

              <form onSubmit={handleAddBook} className="space-y-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 px-2 uppercase tracking-widest">اسم السجل (مثلاً: مصاريف المكتب)</label>
                  <input 
                    required 
                    className="w-full px-6 py-4 bg-slate-50 border border-slate-200 rounded-2xl font-bold text-slate-900 outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all" 
                    value={bookName} 
                    onChange={e => setBookName(e.target.value)} 
                    placeholder="أدخل اسماً للسجل..."
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 px-2 uppercase tracking-widest">تاريخ الافتتاح</label>
                  <input 
                    type="date" 
                    required 
                    className="w-full px-6 py-4 bg-slate-50 border border-slate-200 rounded-2xl font-bold text-slate-900 outline-none" 
                    value={bookDate} 
                    onChange={e => setBookDate(e.target.value)} 
                  />
                </div>
                <div className="pt-4 flex gap-4">
                  <button type="submit" className="flex-1 bg-slate-900 text-white py-4 rounded-2xl font-black shadow-lg hover:bg-black transition-all">
                    {editingBookId ? 'حفظ التعديلات' : 'تفعيل السجل الآن'}
                  </button>
                  <button 
                    type="button" 
                    onClick={() => {
                      setShowBookModal(false);
                      setEditingBookId(null);
                      setBookName('');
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
    </div>
  );
};

export default OtherExpenses;
