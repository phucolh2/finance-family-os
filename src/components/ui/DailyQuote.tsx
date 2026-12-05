import React, { useState, useEffect, useMemo } from 'react';
import { Quote, Sparkles, RefreshCw, Heart } from 'lucide-react';
import { RELATIONSHIP_QUOTES } from '../../data/relationshipQuotes';
import { KNOWLEDGE_ITEMS } from '../../data/knowledgeItems';
import { usePointerSpotlight } from '../../hooks/usePointerSpotlight';
import { LoveBurstOverlay, useLoveBurst } from './LoveBurstOverlay';

export const DailyQuote: React.FC = () => {
  const allQuotes = useMemo(
    () => [
      ...RELATIONSHIP_QUOTES.map(q => ({ ...q, type: q.type as 'relationship' | 'economics' })),
      ...KNOWLEDGE_ITEMS.map(item => ({
        text: item.familyApplication,
        source: item.name,
        type: 'economics' as const,
      })),
    ],
    []
  );

  const [quoteIndex, setQuoteIndex] = useState<number>(-1);
  const [spinTick, setSpinTick] = useState(0);
  const [heartTick, setHeartTick] = useState(0);
  const spotlight = usePointerSpotlight<HTMLDivElement>();
  const { particles, triggerBurst } = useLoveBurst();

  useEffect(() => {
    if (allQuotes.length === 0) return;
    const storedQuoteIndex = sessionStorage.getItem('dailyQuoteIndex');
    let index = 0;

    if (storedQuoteIndex !== null) {
      const parsed = parseInt(storedQuoteIndex, 10);
      if (!Number.isNaN(parsed) && parsed >= 0 && parsed < allQuotes.length) {
        index = parsed;
      } else {
        index = Math.floor(Math.random() * allQuotes.length);
        sessionStorage.setItem('dailyQuoteIndex', index.toString());
      }
    } else {
      index = Math.floor(Math.random() * allQuotes.length);
      sessionStorage.setItem('dailyQuoteIndex', index.toString());
    }

    setQuoteIndex(index);
  }, [allQuotes.length]);

  const quote = quoteIndex >= 0 ? allQuotes[quoteIndex] : null;
  if (!quote?.text) return null;

  const handleCycleQuote = () => {
    if (allQuotes.length <= 1) return;
    const nextIndex = (quoteIndex + 1 + Math.floor(Math.random() * (allQuotes.length - 1))) % allQuotes.length;
    setQuoteIndex(nextIndex);
    sessionStorage.setItem('dailyQuoteIndex', nextIndex.toString());
    setSpinTick(prev => prev + 1);
  };

  return (
    <div
      {...spotlight}
      className="group spot-surface bg-gradient-to-r from-pink-50/55 via-amber-50/30 to-indigo-50/55 border border-pink-100/70 hover:border-pink-200/80 rounded-2xl p-4 flex items-start justify-between gap-3 mb-6 shadow-sm hover:shadow-md transition"
    >
      <div key={quoteIndex} className="relative z-10 flex items-start gap-3.5 min-w-0 animate-fade-up">
        <div className="bg-white p-2 rounded-full shadow-sm text-pink-500 shrink-0 group-hover:scale-110 group-hover:-rotate-6 transition-transform duration-200">
          {quote.type === 'relationship' ? (
            <Quote className="w-5 h-5" />
          ) : (
            <Sparkles className="w-5 h-5 text-indigo-500" />
          )}
        </div>
        <div className="space-y-1 min-w-0">
          <p className="text-sm font-medium text-family-text italic">
            "{quote.text}"
          </p>
          <p className="text-xs text-family-textMuted font-medium">
            — {quote.source}
          </p>
        </div>
      </div>

      <div className="relative z-10 flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={(e) => {
            setHeartTick((t) => t + 1);
            triggerBurst(
              e.clientX || e.clientY
                ? { x: e.clientX, y: e.clientY }
                : e.currentTarget
            );
          }}
          title="Thả tim cho câu truyền cảm hứng"
          aria-label="Thả tim cho câu truyền cảm hứng"
          className="p-1.5 rounded-xl bg-white/70 hover:bg-rose-50 border border-pink-200/50 text-rose-500 transition btn-spring active:scale-90 cursor-pointer"
        >
          <Heart
            key={heartTick}
            className={`w-3.5 h-3.5 ${heartTick > 0 ? 'fill-rose-500 animate-heart-pop' : ''}`}
          />
        </button>

        <button
          type="button"
          onClick={handleCycleQuote}
          title="Đổi câu truyền cảm hứng khác"
          aria-label="Đổi câu truyền cảm hứng khác"
          className="p-1.5 rounded-xl bg-white/70 hover:bg-white border border-pink-200/50 text-family-textLight hover:text-family-accent transition btn-spring active:scale-90 cursor-pointer"
        >
          <RefreshCw
            style={{ transform: `rotate(${spinTick * 180}deg)` }}
            className="w-3.5 h-3.5 transition-transform duration-500 ease-out"
          />
        </button>
      </div>

      <LoveBurstOverlay particles={particles} />
    </div>
  );
};
