import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, RotateCcw, Send, X } from 'lucide-react';
import { AnalyticsRange } from './SalesAnalytics';

export interface AnalyticsContextPayload {
  timeframe: string;
  orderCount: number;
  totalRevenueNaira: number;
  averageOrderValueNaira: number;
  totalBagsSold: number;
  totalMetricTonnesSold: number;
  warehouseStockBags: number;
  warehouseStockValueNaira: number;
  lowStockItems: Array<{
    name: string;
    sku: string;
    stockBags: number;
    reorderLevel: number;
    unitPriceNaira: number;
  }>;
  topVarieties: Array<{
    name: string;
    bagsSold: number;
    revenueNaira: number;
    sharePercent: number;
  }>;
  paymentMix: Array<{
    method: string;
    orders: number;
    revenueNaira: number;
    sharePercent: number;
  }>;
  salespersonPerformance: Array<{
    name: string;
    orders: number;
    bagsSold: number;
    revenueNaira: number;
  }>;
  trendBuckets: Array<{
    period: string;
    revenueNaira: number;
    bagsSold: number;
    orders: number;
  }>;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timeframeLabel: string;
}

interface AnalyticsChatbotProps {
  range: AnalyticsRange;
  timeframeLabel: string;
  analyticsContext: AnalyticsContextPayload;
}

const SUGGESTED_PROMPTS = [
  'Analyze my sales performance for this period',
  'Give me practical advice on how to increase my rice sales',
  'Which rice brands should I restock or promote next?',
];

export const AnalyticsChatbot: React.FC<AnalyticsChatbotProps> = ({
  range,
  timeframeLabel,
  analyticsContext,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [messages, loading, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    setError(null);
    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
      timeframeLabel,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/analytics/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: messages.map((m) => ({ role: m.role, text: m.text })),
          timeframeLabel,
          analyticsContext,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        throw new Error(
          data.error || `Unable to reach analytics advisor (HTTP ${res.status}).`
        );
      }

      const aiMsg: ChatMessage = {
        id: `m_${Date.now()}`,
        role: 'model',
        text: data.reply,
        timeframeLabel,
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendPrompt(input);
  };

  return (
    <>
      {isOpen && (
        <section
          aria-label="Sales and Growth Advisor chat"
          className="fixed bottom-22 right-5 z-40 w-[calc(100vw-2.5rem)] sm:w-[400px] h-[min(540px,calc(100vh-7rem))] bg-white border border-slate-200 rounded-xl shadow-xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-white shrink-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-emerald-700 shrink-0" />
                <h2 className="font-display text-sm font-semibold text-slate-900 truncate">
                  Sales & Growth Advisor
                </h2>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                {timeframeLabel} · {analyticsContext.orderCount} orders ·{' '}
                {analyticsContext.lowStockItems.length} low-stock alerts
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setError(null);
                  }}
                  title="Clear chat"
                  aria-label="Clear chat"
                  className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Minimize chat"
                aria-label="Close chat"
                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Conversation Feed */}
          <div className="flex-1 p-4 space-y-3.5 overflow-y-auto bg-white">
            {messages.length === 0 ? (
              <div className="space-y-4 py-2">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Ask a question about your{' '}
                  <span className="font-medium text-slate-900">{timeframeLabel}</span> numbers or
                  choose a prompt below for advice on increasing rice sales and restocking.
                </p>
                <div className="space-y-2">
                  {SUGGESTED_PROMPTS.map((prompt) => (
                    <button
                      key={`${range}-${prompt}`}
                      type="button"
                      disabled={loading}
                      onClick={() => sendPrompt(prompt)}
                      className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:border-emerald-700 hover:text-emerald-800 hover:bg-emerald-50/40 disabled:opacity-50 transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div className="text-[11px] text-slate-400 mb-1">
                    {msg.role === 'user' ? 'You' : 'Sales Advisor'} · {msg.timeframeLabel}
                  </div>
                  <div
                    className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-50 border border-slate-200 text-slate-800'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))
            )}

            {loading && (
              <div className="flex flex-col items-start">
                <div className="text-[11px] text-slate-400 mb-1">
                  Sales Advisor · {timeframeLabel}
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-500">
                  Analyzing {timeframeLabel.toLowerCase()} figures...
                </div>
              </div>
            )}

            {error && (
              <div className="border border-red-200 bg-red-50 rounded-lg px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={handleSubmit}
            className="p-3 border-t border-slate-200 bg-slate-50/70 flex items-center gap-2 shrink-0"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={1500}
              placeholder={`Ask about ${timeframeLabel.toLowerCase()} sales...`}
              className="flex-1 min-w-0 px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send message"
              className="inline-flex items-center justify-center p-2.5 text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 transition-colors shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>
      )}

      {/* Fixed Bottom-Right Launcher Icon */}
      <button
        type="button"
        onClick={() => {
          setIsOpen((prev) => {
            const next = !prev;
            if (next) {
              setTimeout(() => inputRef.current?.focus(), 60);
            }
            return next;
          });
        }}
        aria-expanded={isOpen}
        aria-label={isOpen ? 'Close Sales Advisor' : 'Open Sales Advisor'}
        title={isOpen ? 'Close Sales Advisor' : 'Open Sales & Growth Advisor'}
        className="fixed bottom-5 right-5 z-40 w-13 h-13 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white shadow-lg flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
      >
        {isOpen ? <X className="w-5 h-5" /> : <MessageSquare className="w-5 h-5" />}
      </button>
    </>
  );
};
