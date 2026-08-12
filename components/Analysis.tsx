import React, { useState, useRef, useEffect } from 'react';
import { Project, Transaction, ChatMessage } from '../types';
import { getAIChatResponse } from '../services/geminiService';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { 
  Loader2, 
  Send, 
  User, 
  Bot, 
  Trash2, 
  MessageSquare
} from 'lucide-react';

interface Props {
  projects: Project[];
  transactions: Transaction[];
  messages: ChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
}

const Analysis: React.FC<Props> = ({ projects, transactions, messages, setMessages }) => {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!input.trim() || loading) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      text: input,
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    const history = messages.map(m => ({
      role: m.role as 'user' | 'model',
      parts: [{ text: m.text }]
    }));

    try {
      const aiResponse = await getAIChatResponse(input, projects, transactions, history);
      const finalCleanText = aiResponse?.replace(/Launch|Run|Thinking|Thought/gi, '').trim() || 'لا توجد بيانات متاحة.';
      const modelMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: finalCleanText,
        timestamp: new Date()
      };
      setMessages(prev => [...prev, modelMsg]);
    } catch (err) {
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        role: 'model',
        text: 'عذراً، حدث خطأ في استلام الرد.',
        timestamp: new Date()
      }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto h-[calc(100vh-160px)] flex flex-col gap-4">
      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-slate-100 rounded-xl flex items-center justify-center text-slate-400">
            <MessageSquare size={20} />
          </div>
          <div>
            <h2 className="text-md font-black text-slate-900">المساعد المالي المباشر</h2>
          </div>
        </div>
        <button 
          onClick={() => setMessages([messages[0]])} 
          className="p-2 text-slate-300 hover:text-rose-500 transition-all"
        >
          <Trash2 size={18} />
        </button>
      </div>

      <div ref={scrollRef} className="flex-1 bg-slate-50 rounded-[2rem] border border-slate-100 overflow-y-auto p-6 space-y-4">
        {messages.map((msg) => (
          <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-start' : 'justify-end'}`}>
            <div className={`flex gap-3 max-w-[85%] ${msg.role === 'user' ? 'flex-row' : 'flex-row-reverse'}`}>
              <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 shadow-sm ${
                msg.role === 'user' ? 'bg-white text-slate-400 border border-slate-200' : 'bg-slate-900 text-white'
              }`}>
                {msg.role === 'user' ? <User size={14}/> : <Bot size={14}/>}
              </div>
              <div className={`p-4 rounded-2xl font-bold text-sm shadow-sm ${
                msg.role === 'user' 
                  ? 'bg-white text-slate-700 border border-slate-200 rounded-tr-none' 
                  : 'bg-slate-900 text-white rounded-tl-none markdown-container'
              }`}>
                {msg.role === 'model' ? (
                  <div className="prose prose-invert prose-sm max-w-none">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {msg.text}
                    </ReactMarkdown>
                  </div>
                ) : (
                  msg.text
                )}
              </div>
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-end pr-12">
            <div className="bg-slate-200 h-8 w-12 rounded-full flex items-center justify-center animate-pulse">
              <div className="flex gap-1">
                <div className="w-1 h-1 bg-slate-400 rounded-full animate-bounce"></div>
                <div className="w-1 h-1 bg-slate-400 rounded-full animate-bounce delay-100"></div>
              </div>
            </div>
          </div>
        )}
      </div>

      <form onSubmit={handleSend} className="bg-white p-2 rounded-2xl border border-slate-200 shadow-xl flex items-center gap-2">
        <input 
          type="text"
          placeholder="اكتب سؤالك المالي هنا..."
          className="flex-1 px-4 py-3 bg-transparent outline-none font-bold text-sm"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <button 
          type="submit" 
          disabled={!input.trim() || loading} 
          className="w-12 h-12 rounded-xl bg-blue-600 text-white flex items-center justify-center disabled:opacity-30 hover:bg-blue-700 transition-all"
        >
          <Send size={18} className="-rotate-90" />
        </button>
      </form>
    </div>
  );
};

export default Analysis;