
import React, { useState } from 'react';
import { Project, Transaction, MiscExpense } from '../types';
import { 
  TrendingUp, 
  PieChart as PieChartIcon,
  Target,
  BarChart3,
  Activity,
  Briefcase,
  Wallet,
  Scale,
  Info,
  Receipt,
  Sparkles,
  X
} from 'lucide-react';
import { motion } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import { getAIChatResponse } from '../services/geminiService';
import { 
  Tooltip, 
  ResponsiveContainer,
  Cell,
  PieChart,
  Pie,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend
} from 'recharts';

interface Props {
  projects: Project[];
  transactions: Transaction[];
  miscExpenses: MiscExpense[];
}

const Dashboard: React.FC<Props> = ({ projects, transactions, miscExpenses }) => {
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);
  const [aiSummary, setAiSummary] = useState<string | null>(null);

  const totalContractValue = projects.reduce((sum, p) => sum + (p.contractValue || 0) + (p.extraWorkValue || 0), 0);
  const totalIncomeNet = transactions.filter(t => t.type === 'in').reduce((sum, t) => sum + t.amount, 0);
  const totalExpensesNet = transactions.filter(t => t.type === 'out').reduce((sum, t) => sum + t.amount, 0);
  const totalProfit = totalIncomeNet - totalExpensesNet;
  const profitMargin = totalIncomeNet > 0 ? (totalProfit / totalIncomeNet) * 100 : 0;
  const uncollectedBalance = totalContractValue - totalIncomeNet;

  const totalMiscBalance = miscExpenses.reduce((sum, e) => sum + (e.type === 'in' ? e.amount : -e.amount), 0);

  // Current Month Performance (Combined)
  const now = new Date();
  const curMonth = now.getMonth();
  const curYear = now.getFullYear();
  const monthNamesStr = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const curMonthName = monthNamesStr[curMonth];

  const thisMonthTrans = transactions.filter(t => {
    const d = new Date(t.date);
    return d.getMonth() === curMonth && d.getFullYear() === curYear;
  });
  const thisMonthMisc = miscExpenses.filter(e => {
    const d = new Date(e.date);
    return d.getMonth() === curMonth && d.getFullYear() === curYear;
  });

  const monthIncome = thisMonthTrans.filter(t => t.type === 'in').reduce((sum, t) => sum + t.amount, 0) +
                      thisMonthMisc.filter(e => e.type === 'in').reduce((sum, e) => sum + e.amount, 0);
  const monthExpense = thisMonthTrans.filter(t => t.type === 'out').reduce((sum, t) => sum + t.amount, 0) +
                       thisMonthMisc.filter(e => e.type === 'out').reduce((sum, e) => sum + e.amount, 0);
  const monthlyNetProfit = monthIncome - monthExpense;

  const totalFuel = transactions.filter(t => t.category === 'fuel').reduce((sum, t) => sum + t.amount, 0);
  const totalSalaries = transactions.filter(t => t.category === 'salary').reduce((sum, t) => sum + t.amount, 0);

  const handleGenerateAiSummary = async () => {
    setIsGeneratingSummary(true);
    try {
      const response = await getAIChatResponse(
        "أعطني ملخصاً تنفيذياً سريعاً لحالة الشركة المالية بناءً على المشاريع والمصاريف الحالية. ركز على التحديات والفرص ونسب الإنجاز التقريبية.",
        projects,
        transactions,
        []
      );
      setAiSummary(response);
    } catch (error) {
      setAiSummary("عذراً، يجب التأكد من ضبط مفتاح API في الإعدادات بشكل صحيح.");
    } finally {
      setIsGeneratingSummary(false);
    }
  };

  const categoryData = [
    { name: 'رواتب', value: totalSalaries, color: '#3b82f6' },
    { name: 'مواد', value: transactions.filter(t => t.category === 'materials').reduce((sum, t) => sum + t.amount, 0), color: '#f59e0b' },
    { name: 'وقود', value: totalFuel, color: '#ec4899' },
    { name: 'إدارية', value: transactions.filter(t => t.category === 'admin_expenses').reduce((sum, t) => sum + t.amount, 0), color: '#8b5cf6' },
    { name: 'أخرى', value: transactions.filter(t => t.category === 'other').reduce((sum, t) => sum + t.amount, 0), color: '#94a3b8' },
  ].filter(d => d.value > 0);

  const projectPerformance = projects.map(p => {
    const pTrans = transactions.filter(t => t.projectId === p.id);
    const income = pTrans.filter(t => t.type === 'in').reduce((sum, t) => sum + t.amount, 0);
    const expenses = pTrans.filter(t => t.type === 'out').reduce((sum, t) => sum + t.amount, 0);
    const profit = income - expenses;
    return { name: p.name, profit, income, expenses };
  }).sort((a, b) => b.profit - a.profit).slice(0, 5);

  const monthlyData = [
    { month: 'يناير', دخل: 0, مصروف: 0 },
    { month: 'فبراير', دخل: 0, مصروف: 0 },
    { month: 'مارس', دخل: 0, مصروف: 0 },
  ];
  
  transactions.forEach(t => {
    const date = new Date(t.date);
    const monthIndex = date.getMonth();
    const monthNames = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    const mName = monthNames[monthIndex];
    let dataPoint = monthlyData.find(d => d.month === mName);
    if (!dataPoint && monthlyData.length < 12) {
      dataPoint = { month: mName, دخل: 0, مصروف: 0 };
      monthlyData.push(dataPoint);
    }
    if (dataPoint) {
      if (t.type === 'in') dataPoint.دخل += t.amount;
      else dataPoint.مصروف += t.amount;
    }
  });

  miscExpenses.forEach(e => {
    const date = new Date(e.date);
    const monthIndex = date.getMonth();
    const mName = monthNamesStr[monthIndex];
    let dataPoint = monthlyData.find(d => d.month === mName);
    if (!dataPoint && monthlyData.length < 12) {
      dataPoint = { month: mName, دخل: 0, مصروف: 0 };
      monthlyData.push(dataPoint);
    }
    if (dataPoint) {
      if (e.type === 'in') dataPoint.دخل += e.amount;
      else dataPoint.مصروف += e.amount;
    }
  });

  return (
    <div className="space-y-8 pb-16 font-['Cairo']" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-slate-900 tracking-tight">لوحة القيادة المالية</h1>
          <p className="text-slate-500 font-bold text-sm mt-1">تحليل شامل للتدفقات النقدية والربحية الفعلية (الصافي)</p>
        </div>
        <div className="flex items-center gap-3">
          <button 
            onClick={handleGenerateAiSummary}
            disabled={isGeneratingSummary}
            className="px-6 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-2xl font-black text-sm shadow-xl hover:shadow-emerald-200 flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50"
          >
            {isGeneratingSummary ? (
              <Activity className="animate-spin" size={18} />
            ) : (
              <Sparkles size={18} />
            )}
            {isGeneratingSummary ? "جاري التحليل..." : "توليد تقرير ذكي"}
          </button>
          <div className="flex items-center gap-2 bg-white px-4 py-2 rounded-2xl border border-slate-100 shadow-sm">
             <Activity size={16} className="text-emerald-500" />
             <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">تحديث تلقائي مفعل</span>
          </div>
        </div>
      </div>

      {aiSummary && (
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white border border-emerald-100 p-8 rounded-[2.5rem] relative overflow-hidden shadow-xl"
        >
          <div className="absolute top-0 left-0 p-4 text-emerald-50/50">
            <Sparkles size={120} />
          </div>
          <div className="relative z-10">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-emerald-500 rounded-xl flex items-center justify-center text-white shadow-lg">
                  <Sparkles size={22} />
                </div>
                <h3 className="text-xl font-black text-slate-900">تحليل رادار النظام (AI)</h3>
              </div>
              <button 
                onClick={() => setAiSummary(null)} 
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 hover:bg-slate-200 hover:text-slate-600 transition-colors"
              >
                <X size={18} />
              </button>
            </div>
            <div className="text-slate-700 leading-relaxed font-medium markdown-container prose prose-slate max-w-none">
              <ReactMarkdown>{aiSummary}</ReactMarkdown>
            </div>
          </div>
        </motion.div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard 
          title="إجمالي قيمة العقود" 
          value={totalContractValue} 
          subtext="إجمالي العقود الموقعة"
          icon={<Briefcase size={22} />} 
          color="blue"
          trend={projects.length + " مشاريع"}
        />
        <StatCard 
          title="إجمالي الدخل المحصل" 
          value={totalIncomeNet} 
          subtext="المبالغ المستلمة فعلياً"
          icon={<TrendingUp size={22} />} 
          color="emerald"
          trend="المحصل"
        />
        <StatCard 
          title="إجمالي المصاريف (الصرف)" 
          value={totalExpensesNet} 
          subtext="كافة المصاريف التشغيلية"
          icon={<Wallet size={22} />} 
          color="rose"
          highlight={false}
          trend="المصروف"
        />
        <StatCard 
          title="صافي الربح الفعلي" 
          value={totalProfit} 
          subtext="الأرباح بعد خصم المصاريف"
          icon={<Target size={22} />} 
          color="indigo"
          highlight
          trend={profitMargin.toFixed(1) + "%"}
        />
      </div>

      <div className="bg-white p-8 rounded-[3rem] border border-slate-100 shadow-sm">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center shadow-sm">
            <TrendingUp size={20} />
          </div>
          <div>
            <h3 className="text-lg font-black text-slate-900">ملخص الربح الشهري الشامل</h3>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">يشمل المشاريع والمصاريف النثرية لشهـر {curMonthName}</p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
           <div className="p-6 bg-slate-50 rounded-2xl border border-slate-100">
              <p className="text-[9px] font-black text-slate-400 uppercase mb-1">دخل الشهر الحالي</p>
              <p className="text-2xl font-black text-emerald-600" dir="ltr">+{monthIncome.toLocaleString('en-US')} BD</p>
           </div>
           <div className="p-6 bg-slate-50 rounded-2xl border border-slate-100">
              <p className="text-[9px] font-black text-slate-400 uppercase mb-1">مصروف الشهر الحالي</p>
              <p className="text-2xl font-black text-rose-600" dir="ltr">-{monthExpense.toLocaleString('en-US')} BD</p>
           </div>
           <div className="p-6 bg-blue-600 rounded-2xl border border-blue-500 shadow-lg md:col-span-2">
              <p className="text-[9px] font-black text-blue-100 uppercase mb-1">الربح الصافي لهذا الشهر</p>
              <div className="flex items-baseline gap-2">
                <p className="text-4xl font-black text-white" dir="ltr">{monthlyNetProfit.toLocaleString('en-US')} BD</p>
                <div className={`px-2 py-0.5 rounded-lg text-[8px] font-black uppercase ${monthlyNetProfit >= 0 ? 'bg-emerald-500/20 text-emerald-100' : 'bg-rose-500/20 text-rose-100'}`}>
                  {monthlyNetProfit >= 0 ? 'فائض' : 'عجز'}
                </div>
              </div>
           </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-3">
               <div className="w-10 h-10 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center"><BarChart3 size={20} /></div>
               <h3 className="text-lg font-black text-slate-900">مقارنة الدخل والمصاريف (شهرياً)</h3>
            </div>
          </div>
          <div className="h-[350px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 12, fontWeight: 700, fill: '#94a3b8' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 700, fill: '#94a3b8' }} />
                <Tooltip 
                  contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 20px 40px rgba(0,0,0,0.1)', fontFamily: 'Cairo' }}
                  cursor={{ fill: '#f8fafc' }}
                />
                <Legend iconType="circle" wrapperStyle={{ paddingTop: '20px', fontSize: '12px', fontWeight: 900 }} />
                <Bar dataKey="دخل" fill="#10b981" radius={[6, 6, 0, 0]} barSize={35} name="إجمالي الدخل" />
                <Bar dataKey="مصروف" fill="#f43f5e" radius={[6, 6, 0, 0]} barSize={35} name="إجمالي المصروف" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm flex flex-col">
          <div className="flex items-center gap-3 mb-8">
             <div className="w-10 h-10 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center"><PieChartIcon size={20} /></div>
             <h3 className="text-lg font-black text-slate-900">توزيع المصاريف</h3>
          </div>
          <div className="flex-1 h-[250px] w-full relative">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {categoryData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
               <div className="text-center">
                  <p className="text-[10px] font-black text-slate-400 uppercase">المجموع</p>
                  <p className="text-lg font-black text-slate-900">{totalExpensesNet.toLocaleString('en-US')} د.ب</p>
               </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm">
          <div className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-3">
               <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center"><TrendingUp size={20} /></div>
               <h3 className="text-lg font-black text-slate-900">أعلى المشاريع ربحاً (صافي)</h3>
            </div>
          </div>
          <div className="space-y-4">
            {projectPerformance.length > 0 ? projectPerformance.map((p, idx) => (
              <div key={idx} className="flex items-center justify-between p-3 bg-slate-50/50 rounded-xl border border-slate-50 hover:bg-white hover:border-blue-100 transition-all">
                 <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center font-black text-blue-600 shadow-sm border border-slate-100 text-xs">{idx+1}</div>
                    <div>
                       <h4 className="text-xs font-bold text-slate-900 no-underline">{p.name}</h4>
                       <p className="text-[8px] text-slate-400 font-bold uppercase tracking-widest">الربحية الفعلية</p>
                    </div>
                 </div>
                 <div className="text-right">
                    <p className={`text-sm font-black ${p.profit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{p.profit.toLocaleString('en-US')} د.ب</p>
                 </div>
              </div>
            )) : (
              <div className="py-10 text-center text-slate-400 font-bold italic">لا توجد بيانات مشاريع كافية للعرض</div>
            )}
          </div>
        </div>

        <div className="bg-slate-900 text-white p-10 rounded-[3rem] shadow-2xl relative overflow-hidden flex flex-col justify-between">
           <div className="relative z-10">
              <div className="flex items-center gap-3 mb-10">
                 <div className="w-12 h-12 bg-white/10 text-blue-400 rounded-2xl flex items-center justify-center"><Scale size={24} /></div>
                 <h3 className="text-xl font-black">ملخص التحصيل والذمم</h3>
              </div>
              
              <div className="space-y-8">
                 <div className="space-y-2">
                    <p className="text-[11px] font-black text-slate-500 uppercase tracking-[0.2em]">الرصيد المعلق عند العملاء</p>
                    <div className="flex items-baseline gap-3">
                       <span className="text-5xl font-black text-white">{uncollectedBalance.toLocaleString('en-US', { minimumFractionDigits: 3 })}</span>
                       <span className="text-sm font-bold text-slate-500 uppercase">د.ب</span>
                    </div>
                 </div>
              </div>
           </div>
        </div>
      </div>
    </div>
  );
};

const StatCard = ({ title, value, subtext, icon, color, trend, highlight }: any) => {
  const colors: Record<string, string> = {
    blue: 'bg-blue-50 text-blue-600 border-blue-100',
    emerald: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    rose: 'bg-rose-50 text-rose-600 border-rose-100',
    indigo: 'bg-[#1a4a8d] text-white border-blue-800'
  };
  
  return (
    <div className={`p-7 rounded-[2.5rem] border transition-all hover:shadow-xl group relative overflow-hidden ${colors[color]} ${highlight ? 'shadow-2xl' : 'bg-white shadow-sm'}`}>
      <div className="flex items-start justify-between mb-6 relative z-10">
        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-transform group-hover:scale-110 shadow-sm ${highlight ? 'bg-white/10' : 'bg-white'}`}>
          {icon}
        </div>
        <div className={`text-[10px] font-black px-3 py-1 rounded-full ${highlight ? 'bg-white/10' : 'bg-slate-50 text-slate-500'}`}>
          {trend}
        </div>
      </div>
      <div className="relative z-10">
        <p className={`text-[10px] font-black uppercase tracking-widest mb-1 ${highlight ? 'text-blue-200' : 'text-slate-400'}`}>{title}</p>
        <div className="flex items-baseline gap-1.5">
          <h4 className="text-3xl font-black tracking-tight" dir="ltr">{value.toLocaleString('en-US', { minimumFractionDigits: 3 })}</h4>
          <span className={`text-[10px] font-black uppercase ${highlight ? 'text-blue-300' : 'text-slate-400'}`}>د.ب</span>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
