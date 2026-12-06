import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Send, Loader2, Bot, Sparkles, Globe, RefreshCw, ArrowRight } from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { getActiveGeminiApiKey, sendChatMessage } from '../../services/aiService';
import { getSmartContextPrompts, extractFollowUpQuestions, getFallbackFollowUps, TAB_NAMES } from './copilotSuggestions';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';

interface ChatMessage {
  role: 'user' | 'model';
  content: string;
  isWebSearch?: boolean;
  followUps?: string[];
}

interface CopilotChatProps {
  activeTab?: string;
  isOpen?: boolean;
  onToggleOpen?: (open: boolean) => void;
}

export const CopilotChat: React.FC<CopilotChatProps> = ({ 
  activeTab = 'dashboard', 
  isOpen: propIsOpen, 
  onToggleOpen 
}) => {
  const { state, selectedPeriodKey } = useAppContext();
  const [internalOpen, setInternalOpen] = useState(false);
  
  const isControlled = propIsOpen !== undefined;
  const isOpen = isControlled ? propIsOpen : internalOpen;
  
  const setIsOpen = (val: boolean) => {
    if (onToggleOpen) {
      onToggleOpen(val);
    }
    if (!isControlled) {
      setInternalOpen(val);
    }
  };

  const [apiKey, setApiKey] = useState(() => getActiveGeminiApiKey());
  const [draftApiKey, setDraftApiKey] = useState('');
  const useWebSearch = false;
  
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const saved = sessionStorage.getItem('finance_copilot_history');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        // fallback
      }
    }
    return [
      { 
        role: 'model', 
        content: '👋 Xin chào hai vợ chồng! Tôi là **Trợ lý Gia đình** — Người bạn đồng hành và cố vấn tài chính thân thiết của anh chị.\n\nTôi đã kết nối trực tiếp với toàn bộ dữ liệu thu nhập, chi tiêu thực tế, các quỹ mục tiêu và tài sản ròng của gia đình. Anh chị có thể hỏi tôi bất kỳ điều gì về chi tiêu, dự đoán thời gian đạt mục tiêu tài chính, hay lời khuyên đầu tư nhé!' 
      }
    ];
  });

  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Lưu lịch sử chat vào sessionStorage
  useEffect(() => {
    try {
      sessionStorage.setItem('finance_copilot_history', JSON.stringify(messages));
    } catch {
      // ignore
    }
  }, [messages]);

  // Tự động cuộn xuống cuối tin nhắn
  useEffect(() => {
    if (messagesEndRef.current && isOpen) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, isLoading]);

  const executeSendMessage = async (textToSend: string, searchOverride?: boolean) => {
    const promptText = textToSend.trim();
    if (!promptText || !apiKey || isLoading) return;

    const shouldSearch = searchOverride !== undefined ? searchOverride : useWebSearch;

    setInput('');
    setMessages(prev => [...prev, { role: 'user', content: promptText, isWebSearch: shouldSearch }]);
    setIsLoading(true);

    try {
      // Chuyển đổi lịch sử chat sang định dạng Gemini (loại bỏ tin lỗi nếu có)
      const chatHistory = messages
        .filter(m => m.content && !m.content.startsWith('❌ **Tạm thời không thể kết nối') && !m.content.startsWith('❌ **Không thể kết nối'))
        .slice(-10) // Lấy tối đa 10 tin gần nhất để giữ context gọn gàng
        .map(m => ({
          role: m.role,
          parts: [{ text: m.content }]
        }));

      const rawResponseText = await sendChatMessage(
        apiKey,
        promptText,
        chatHistory,
        state,
        shouldSearch,
        selectedPeriodKey
      );
      
      // Bóc tách câu hỏi gợi mở tiếp theo
      const { cleanText, followUps } = extractFollowUpQuestions(rawResponseText);
      const finalFollowUps = followUps.length > 0 ? followUps : getFallbackFollowUps(promptText);

      setMessages(prev => [...prev, { 
        role: 'model', 
        content: cleanText, 
        followUps: finalFollowUps 
      }]);
    } catch (error: any) {
      console.error('Copilot Error:', error);
      setMessages(prev => [...prev, { 
        role: 'model', 
        content: `❌ **Tạm thời không thể kết nối tới Trợ lý Gia đình**: ${error.message || 'Máy chủ AI đang bận hoặc mạng không ổn định.'}\n\n*Gợi ý:* Hãy kiểm tra kết nối mạng và thử bấm gửi lại câu hỏi sau vài giây nhé.` 
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeSendMessage(input);
  };

  const handleClearChat = () => {
    if (window.confirm('Bạn có muốn xóa toàn bộ lịch sử trò chuyện này không?')) {
      const initial: ChatMessage[] = [
        { 
          role: 'model', 
          content: 'Đã làm mới cuộc trò chuyện! Tôi sẵn sàng hỗ trợ vợ chồng bạn với dữ liệu tài chính mới nhất.' 
        }
      ];
      setMessages(initial);
      sessionStorage.removeItem('finance_copilot_history');
    }
  };

  // Helper render văn bản markdown cơ bản (in đậm, danh sách, ngắt dòng)
  const renderFormattedMessage = (content: string) => {
    const lines = content.split('\n');
    return (
      <div className="space-y-1.5 leading-relaxed text-[13px] sm:text-sm">
        {lines.map((line, lineIdx) => {
          if (!line.trim()) {
            return <div key={lineIdx} className="h-2" />;
          }

          // Tiêu đề nhỏ (### )
          if (line.startsWith('### ')) {
            return (
              <h4 key={lineIdx} className="font-bold text-slate-900 text-sm mt-2 mb-1">
                {line.replace('### ', '')}
              </h4>
            );
          }

          // Dòng gạch đầu dòng (- hoặc *)
          if (line.trim().startsWith('- ') || line.trim().startsWith('* ')) {
            const cleanLine = line.trim().replace(/^[-*]\s+/, '');
            return (
              <div key={lineIdx} className="flex items-start gap-1.5 ml-1">
                <span className="text-indigo-500 font-bold mt-0.5">•</span>
                <span dangerouslySetInnerHTML={{ __html: formatInlineMarkdown(cleanLine) }} />
              </div>
            );
          }

          // Dòng đánh số (1. 2. 3.)
          const numMatch = line.trim().match(/^(\d+)\.\s+(.*)/);
          if (numMatch) {
            return (
              <div key={lineIdx} className="flex items-start gap-1.5 ml-1">
                <span className="text-indigo-600 font-semibold min-w-4 text-xs mt-0.5">{numMatch[1]}.</span>
                <span dangerouslySetInnerHTML={{ __html: formatInlineMarkdown(numMatch[2]) }} />
              </div>
            );
          }

          return (
            <p key={lineIdx} dangerouslySetInnerHTML={{ __html: formatInlineMarkdown(line) }} />
          );
        })}
      </div>
    );
  };

  // Helper in đậm **text**
  const formatInlineMarkdown = (text: string) => {
    return text
      .replace(/\*\*(.*?)\*\*/g, '<strong class="font-bold text-slate-900">$1</strong>')
      .replace(/\*(.*?)\*/g, '<em class="italic">$1</em>');
  };

  // Danh sách câu hỏi gợi ý thông minh dựa trên màn hình hiện tại và dữ liệu thực tế
  const contextPrompts = getSmartContextPrompts(activeTab, state);
  const currentTabName = TAB_NAMES[activeTab] || 'Gợi ý thông minh';
  const { isRendered, isClosing } = useAnimatedPresence(isOpen, 170);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [isOpen]);

  // Khi đóng: nếu được điều khiển từ thanh Header của Layout thì ẩn hoàn toàn FAB nổi để không che khuất nội dung trên mobile
  if (!isRendered) {
    if (isControlled) return null;
    return (
      <div className="fixed bottom-[5.25rem] sm:bottom-[6.25rem] right-4 sm:right-6 z-40 print:hidden flex items-center justify-end">
        <div className="relative flex items-center group">
          {/* Tooltip bay sang trái khi hover trên desktop */}
          <div className="hidden sm:block absolute right-full mr-3 pointer-events-none opacity-0 group-hover:opacity-100 transition duration-200 transform translate-x-2 group-hover:translate-x-0">
            <div className="bg-slate-900/90 backdrop-blur-md text-white text-xs font-bold px-3 py-1.5 rounded-xl shadow-xl whitespace-nowrap flex items-center gap-1.5 border border-white/10">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Trợ lý Gia đình</span>
            </div>
          </div>

          <button
            onClick={() => setIsOpen(true)}
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-gradient-to-r from-indigo-600 via-purple-600 to-indigo-700 hover:from-indigo-700 hover:to-purple-700 text-white shadow-[0_8px_25px_rgba(79,70,229,0.35)] hover:shadow-[0_8px_35px_rgba(79,70,229,0.55)] transition duration-300 transform hover:scale-105 active:scale-95 flex items-center justify-center cursor-pointer relative group"
            title="Trợ lý Gia đình"
          >
            <Bot className="w-6 h-6 sm:w-7 sm:h-7 text-amber-300 group-hover:rotate-12 transition-transform" />
            <span className="absolute -top-0.5 -right-0.5 flex h-3.5 w-3.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-gradient-to-tr from-emerald-500 to-teal-400 border-2 border-white shadow-xs"></span>
            </span>
          </button>
        </div>
      </div>
    );
  }

  // CỬA SỔ CHAT (KHI ĐANG MỞ) - Bottom sheet mượt mà trên Mobile, Floating panel trên Desktop
  return createPortal(
    <div
      role="dialog"
      aria-label="Trợ lý Gia đình"
      className={`fixed inset-x-0 bottom-0 sm:inset-auto sm:bottom-6 sm:right-6 w-full sm:w-[440px] md:w-[460px] h-[86dvh] sm:h-[640px] max-h-[88dvh] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col z-[110] border border-family-accent/15 overflow-hidden print:hidden ${
        isClosing ? 'animate-modal-out pointer-events-none' : 'animate-modal-in'
      }`}
    >
      
      {/* HEADER */}
      <div className="bg-gradient-to-r from-indigo-600 via-purple-600 to-indigo-700 p-4 text-white flex items-center justify-between shadow-md shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-white/15 backdrop-blur-sm flex items-center justify-center shadow-inner">
            <Bot className="w-5 h-5 text-amber-300" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="font-bold text-sm leading-none">Trợ lý Gia đình</h3>
              <span className="px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider bg-emerald-500 text-white rounded-md">
                Live AI
              </span>
            </div>
            <p className="text-[11px] text-indigo-100 mt-1 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
              {selectedPeriodKey
                ? `Đã đồng bộ số liệu kỳ ${selectedPeriodKey.split('-').reverse().join('/')}`
                : 'Đã nạp toàn bộ dữ liệu tài chính gia đình'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {/* Nút xóa lịch sử chat */}
          <button 
            onClick={handleClearChat}
            className="p-1.5 hover:bg-white/15 rounded-lg transition-colors text-white/80 hover:text-white cursor-pointer"
            title="Làm mới cuộc trò chuyện"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          
          {/* Nút đóng */}
          <button 
            onClick={() => setIsOpen(false)} 
            className="p-1.5 hover:bg-white/15 rounded-lg transition-colors text-white/80 hover:text-white ml-1 cursor-pointer"
            title="Thu nhỏ"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* CHAT MESSAGES AREA */}
      <div className="flex-1 overflow-y-auto p-4 bg-slate-50 space-y-3.5">
        {messages.map((msg, idx) => (
          <div 
            key={idx} 
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} animate-in fade-in duration-200`}
          >
            {msg.role === 'model' && (
              <div className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0 mr-2 mt-1">
                <Sparkles className="w-4 h-4 text-indigo-600" />
              </div>
            )}
            
            <div 
              className={`max-w-[85%] p-3.5 rounded-2xl shadow-xs ${
                msg.role === 'user' 
                  ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-br-xs' 
                  : 'bg-white border border-slate-200/80 text-slate-800 rounded-tl-xs'
              }`}
            >
              {msg.isWebSearch && (
                <div className="flex items-center gap-1 text-[10px] font-bold text-emerald-200 mb-1">
                  <Globe className="w-3 h-3" /> Đã kết hợp tra cứu Internet
                </div>
              )}
              {msg.role === 'user' ? (
                <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
              ) : (
                <>
                  {renderFormattedMessage(msg.content)}

                  {/* CÁC CÂU HỎI GỢI MỞ TIẾP THEO NHƯ AI THÔNG MINH */}
                  {msg.followUps && msg.followUps.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-slate-100">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-indigo-600 mb-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                        <span>Câu hỏi gợi mở tiếp theo:</span>
                      </div>
                      <div className="flex flex-col gap-1.5">
                        {msg.followUps.map((fu, fuIdx) => (
                          <button
                            key={fuIdx}
                            type="button"
                            onClick={() => executeSendMessage(fu)}
                            disabled={isLoading}
                            className="text-left px-3 py-2 rounded-xl bg-indigo-50/70 hover:bg-indigo-100/90 border border-indigo-100 text-indigo-950 text-xs font-medium transition hover:translate-x-1 flex items-center justify-between group cursor-pointer shadow-2xs"
                          >
                            <span>{fu}</span>
                            <ArrowRight className="w-3.5 h-3.5 text-indigo-400 group-hover:text-indigo-600 shrink-0 ml-1.5 transition-transform group-hover:translate-x-0.5" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex justify-start items-center gap-2 animate-pulse">
            <div className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
            </div>
            <div className="bg-white border border-slate-200 p-3 rounded-2xl rounded-tl-xs shadow-xs text-xs text-slate-500 flex items-center gap-2">
              <span>Trợ lý Gia đình đang suy nghĩ và tính toán...</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* QUICK PROMPTS CHIPS BAR (Cập nhật thông minh theo Tab và Hành vi gia đình) */}
      <div className="px-3 pt-2 pb-1 bg-white border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1 shrink-0 flex items-center gap-1 bg-slate-50 py-0.5 rounded-md border border-slate-100">
          <Sparkles className="w-3 h-3 text-indigo-500" /> {currentTabName}:
        </span>
        {contextPrompts.map((qp, qpIdx) => (
          <button
            key={qpIdx}
            type="button"
            onClick={() => executeSendMessage(qp.prompt)}
            disabled={isLoading}
            className="whitespace-nowrap px-2.5 py-1 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 border border-slate-200 rounded-full text-[11px] font-medium text-slate-600 transition shrink-0 cursor-pointer"
            title={qp.prompt}
          >
            {qp.label}
          </button>
        ))}
      </div>

      {/* INPUT CONTROLS & FORM */}
      <div className="p-3 bg-white border-t border-slate-200 shrink-0 space-y-2">
        {!apiKey && (
          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200/80 text-[11px] text-amber-900 space-y-1.5">
            <p className="font-semibold">Chưa cấu hình Gemini API Key (chỉ lưu cục bộ trên trình duyệt này):</p>
            <div className="flex items-center gap-1.5">
              <input
                type="password"
                value={draftApiKey}
                onChange={(e) => { setDraftApiKey(e.target.value); }}
                placeholder="Dán Gemini API Key..."
                className="flex-1 px-2.5 py-1 rounded-lg border border-amber-300 bg-white text-xs focus:outline-none focus:border-indigo-400"
              />
              <button
                type="button"
                onClick={() => {
                  const trimmed = draftApiKey.trim();
                  if (!trimmed) return;
                  localStorage.setItem('gemini_api_key', trimmed);
                  setApiKey(trimmed);
                  setDraftApiKey('');
                }}
                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer"
              >
                Lưu Key
              </button>
            </div>
          </div>
        )}
        <div className="flex items-center justify-end text-xs px-1">
          <span className="text-[10px] text-slate-400">
            Model: Gemini 3 Flash
          </span>
        </div>

        {/* Input Bar */}
        <form onSubmit={handleFormSubmit} className="relative flex items-center">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Hỏi về chi tiêu, dự đoán mục tiêu tài chính..."
            className="w-full pl-4 pr-12 py-2.5 bg-slate-100 border border-transparent rounded-full focus:bg-white focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 focus:outline-none text-xs sm:text-sm text-slate-800 transition"
            disabled={isLoading}
          />
          <button 
            type="submit"
            disabled={!input.trim() || isLoading}
            className="absolute right-1.5 p-2 bg-indigo-600 text-white rounded-full hover:bg-indigo-700 disabled:opacity-40 disabled:hover:bg-indigo-600 transition-colors flex items-center justify-center shadow-xs cursor-pointer"
            title="Gửi câu hỏi"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>

    </div>,
    document.body
  );
};
