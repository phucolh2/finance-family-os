import React, { useState, useRef, useEffect, useId, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Sparkles,
  Calendar,
  Pause,
  Play,
  EyeOff,
  Check,
  X,
  Wand2,
  MousePointerClick,
} from 'lucide-react';
import { useSeasonalTheme } from '../../hooks/useSeasonalTheme';
import {
  SEASON_METADATA,
  SEASON_ORDER,
  getSeasonalHolidayMoment,
  triggerSeasonalShower,
  type SeasonIntensity,
} from '../../utils/seasonalTheme';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';
import { HelpTooltip } from '../ui/HelpTooltip';

const INTENSITY_OPTIONS: readonly { id: SeasonIntensity; label: string }[] = [
  { id: 'subtle', label: 'Dịu nhẹ' },
  { id: 'lively', label: 'Sinh động' },
  { id: 'festive', label: 'Lễ hội' },
];

export const SeasonSelectorButton: React.FC = () => {
  const {
    prefs,
    autoSeason,
    activeSeason,
    reducedMotion,
    setMode,
    setIntensity,
    togglePaused,
    togglePointerMagic,
  } = useSeasonalTheme();

  const [isOpen, setIsOpen] = useState(false);
  const { isRendered, isClosing } = useAnimatedPresence(isOpen, 160);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [panelPos, setPanelPos] = useState<{ top: number; left: number; width: number }>({
    top: 56,
    left: 12,
    width: 344,
  });
  const dialogId = useId();

  const updatePanelPosition = useCallback(() => {
    if (typeof window === 'undefined' || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const width = Math.min(348, Math.max(272, vw - 24));
    const desiredLeft = rect.right - width;
    const clampedLeft = Math.max(12, Math.min(desiredLeft, vw - width - 12));
    setPanelPos({
      top: Math.min(rect.bottom + 8, window.innerHeight - 140),
      left: clampedLeft,
      width,
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updatePanelPosition();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) {
        return;
      }
      setIsOpen(false);
    };

    window.addEventListener('resize', updatePanelPosition);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);

    return () => {
      window.removeEventListener('resize', updatePanelPosition);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [isOpen, updatePanelPosition]);

  const activeMeta = activeSeason ? SEASON_METADATA[activeSeason] : null;
  const autoMeta = SEASON_METADATA[autoSeason];
  const holidayMoment = activeSeason ? getSeasonalHolidayMoment(activeSeason) : null;

  const triggerClass = activeMeta
    ? activeMeta.buttonClassName
    : 'bg-stone-100/90 hover:bg-stone-200/80 border-stone-200/90 text-stone-600';

  const triggerTitle = activeMeta
    ? `Hiệu ứng Mùa: ${activeMeta.name} (${activeMeta.effectTitle})${prefs.paused ? ' — Đang tạm dừng' : ''}`
    : 'Hiệu ứng Mùa đang tắt — Bấm để chọn mùa';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setIsOpen((prev) => !prev);
        }}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-controls={isRendered ? dialogId : undefined}
        title={triggerTitle}
        aria-label={triggerTitle}
        className={`group relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border btn-spring cursor-pointer active:scale-95 shadow-2xs shrink-0 ${triggerClass}`}
      >
        <span className="text-xs leading-none group-hover:scale-110 transition-transform duration-150">
          {activeMeta ? activeMeta.emoji : <Sparkles className="w-3.5 h-3.5 text-stone-400" />}
        </span>
        <span className="hidden xl:inline text-[11px] font-bold">
          {activeMeta ? activeMeta.shortLabel : 'Tắt mùa'}
        </span>
        {activeSeason && prefs.paused && (
          <span
            aria-hidden="true"
            className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0"
          />
        )}
      </button>

      {isRendered &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            id={dialogId}
            role="dialog"
            aria-label="Tùy chỉnh Hiệu ứng Mùa"
            style={{
              top: panelPos.top,
              left: panelPos.left,
              width: panelPos.width,
            }}
            className={`fixed z-[90] bg-white/98 backdrop-blur-xl rounded-2xl border border-family-accent/20 shadow-family-md p-3.5 space-y-3 text-family-text ${
              isClosing ? 'animate-modal-out pointer-events-none' : 'animate-modal-in'
            }`}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-family-accent/10">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-sm leading-none">{activeMeta ? activeMeta.emoji : '🌿'}</span>
                <h4 className="text-xs font-serif font-bold text-family-text flex items-center gap-1">
                  <span>Studio Mùa · 2027</span>
                  <HelpTooltip
                    position="bottom"
                    text="Hòa sắc bầu trời cực quang, họa tiết viền 4 mùa và hạt chuyển động tương tác chạm. Mọi tính năng đều giữ nguyên độ nét số liệu và tự dừng khi ẩn tab."
                  />
                </h4>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                }}
                className="p-1 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
                aria-label="Đóng bảng chọn mùa"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Live Atmospheric Story Banner + Interactive Burst Button */}
            {activeMeta && (
              <div
                className={`relative overflow-hidden rounded-xl border border-family-accent/15 bg-gradient-to-r ${activeMeta.auroraGradient} p-2.5 space-y-1.5`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-family-text flex items-center gap-1">
                      <span>{activeMeta.festivalName}</span>
                    </div>
                    {holidayMoment && (
                      <p className="text-[10px] font-semibold text-family-text/85 mt-0.5">
                        {holidayMoment}
                      </p>
                    )}
                    <p className="text-[10px] italic text-family-textMuted mt-0.5">
                      "{activeMeta.poeticLine}"
                    </p>
                  </div>
                  {!reducedMotion && !prefs.paused && (
                    <button
                      type="button"
                      onClick={(e) => {
                        triggerSeasonalShower(
                          e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : undefined
                        );
                      }}
                      className="btn-spring shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/90 hover:bg-white border border-family-accent/20 text-[10px] font-bold text-family-text shadow-2xs active:scale-95 cursor-pointer"
                      title="Thả một cơn mưa phép màu theo mùa đang chọn"
                    >
                      <Wand2 className="w-3 h-3 text-family-accent" />
                      <span>Thả phép màu</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Auto mode + 4 Seasons Grid */}
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => {
                  setMode('auto');
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition cursor-pointer ${
                  prefs.mode === 'auto'
                    ? 'bg-family-accent/10 border-family-accent/40 text-family-text shadow-2xs'
                    : 'bg-stone-50/70 hover:bg-stone-100/80 border-stone-200/70 text-family-textMuted'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Calendar className="w-3.5 h-3.5 text-family-accent shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold flex items-center gap-1.5">
                      <span>Tự động theo tháng</span>
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full border ${autoMeta.badgeClassName}`}
                      >
                        {autoMeta.emoji} {autoMeta.name}
                      </span>
                    </div>
                    <p className="text-[10px] text-family-textMuted truncate">
                      {autoMeta.effectTitle} ({autoMeta.monthsLabel})
                    </p>
                  </div>
                </div>
                {prefs.mode === 'auto' && (
                  <Check className="w-3.5 h-3.5 text-family-accent shrink-0" />
                )}
              </button>

              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                {SEASON_ORDER.map((seasonId) => {
                  const meta = SEASON_METADATA[seasonId];
                  const isSelected = prefs.mode === seasonId;
                  return (
                    <button
                      key={seasonId}
                      type="button"
                      onClick={() => {
                        setMode(seasonId);
                      }}
                      className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl border text-left transition cursor-pointer ${
                        isSelected
                          ? `${meta.badgeClassName} font-bold shadow-2xs`
                          : 'bg-white hover:bg-stone-50 border-stone-200/80 text-family-text'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-sm leading-none shrink-0">{meta.emoji}</span>
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold truncate">{meta.name}</div>
                          <div className="text-[9px] text-family-textMuted truncate">
                            {meta.monthsLabel}
                          </div>
                        </div>
                      </div>
                      {isSelected && <Check className="w-3 h-3 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Intensity presets + Interactive Touch + WCAG Pause/Off */}
            {activeSeason ? (
              <div className="space-y-2 pt-1.5 border-t border-family-accent/10">
                <div className="flex items-center justify-between gap-2">
                  <div
                    className="inline-flex rounded-lg bg-stone-100 p-0.5 border border-stone-200/70"
                    role="group"
                    aria-label="Mật độ hiệu ứng mùa"
                  >
                    {INTENSITY_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setIntensity(opt.id);
                        }}
                        className={`px-2 py-1 rounded-md text-[10px] font-semibold transition cursor-pointer ${
                          prefs.intensity === opt.id
                            ? 'bg-white text-family-text shadow-2xs'
                            : 'text-family-textMuted hover:text-family-text'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={togglePointerMagic}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-semibold transition cursor-pointer ${
                      prefs.pointerMagic
                        ? 'bg-indigo-50/90 border-indigo-200/80 text-indigo-800'
                        : 'bg-white border-stone-200 text-stone-500'
                    }`}
                    title="Chạm màn hình để tỏa vòng sáng & lùa gió khi rê chuột"
                  >
                    <MousePointerClick className="w-3 h-3 shrink-0" />
                    <span>{prefs.pointerMagic ? 'Chạm sáng: Bật' : 'Chạm sáng: Tắt'}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-1.5">
                  {!reducedMotion ? (
                    <button
                      type="button"
                      onClick={togglePaused}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-200/90 bg-white hover:bg-stone-50 text-[10px] font-semibold text-family-text transition cursor-pointer"
                    >
                      {prefs.paused ? (
                        <>
                          <Play className="w-3 h-3 text-emerald-600" />
                          <span>Tiếp tục</span>
                        </>
                      ) : (
                        <>
                          <Pause className="w-3 h-3 text-amber-600" />
                          <span>Tạm dừng</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <span className="text-[10px] text-amber-700 font-medium">
                      Chế độ Giảm chuyển động đang bật
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setMode('off');
                      setIsOpen(false);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-200/90 bg-white hover:bg-rose-50 hover:border-rose-200 text-[10px] font-semibold text-stone-600 hover:text-rose-700 transition cursor-pointer"
                    title="Tắt hoàn toàn hiệu ứng mùa"
                  >
                    <EyeOff className="w-3 h-3" />
                    <span>Tắt</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="pt-1.5 border-t border-family-accent/10 flex items-center justify-between text-[10px] text-family-textMuted">
                <span>Hiệu ứng mùa đang tắt.</span>
                <button
                  type="button"
                  onClick={() => {
                    setMode('auto');
                  }}
                  className="font-bold text-family-accent hover:underline cursor-pointer"
                >
                  Bật lại tự động
                </button>
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
};
