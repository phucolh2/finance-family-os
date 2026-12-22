import React, { useState } from 'react';
import { Plus, Trash2, Edit3, X, ChevronRight, ChevronDown, Check, GripVertical } from 'lucide-react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { BudgetTreeNode } from '../../types/budget';
import { BUDGET_PILLARS } from '../../constants/pillars';
import {
  type MoneyInputUnit,
  percentToAmount,
  roundMillion,
  roundRatio,
  parseNonNegativeDecimal,
  sanitizeDecimalDraft,
  isValidBase,
  hasFixedAmount,
  resolveDisplayNodeAmount,
  computeReportPercent,
} from '../../utils/budgetAmount';
import { formatTableMoneyVNDMillion } from '../../utils/format';

interface BudgetTreeNodeRowProps {
  node: BudgetTreeNode;
  onUpdate: (id: string, updatedFields: Partial<BudgetTreeNode>) => void;
  onDelete: (id: string) => void;
  onAddChild: (parentId: string) => void;
  isExpanded: boolean;
  onToggleExpand: () => void;
  inputMode?: 'percent' | 'amount';
  amountUnit?: MoneyInputUnit;
  allocationBase?: number;
  referenceAmount?: number;
}

export const BudgetTreeNodeRow: React.FC<BudgetTreeNodeRowProps> = ({
  node,
  onUpdate,
  onDelete,
  onAddChild,
  isExpanded,
  onToggleExpand,
  inputMode = 'amount',
  allocationBase,
  referenceAmount,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: node.id });
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(node.name);
  const [editNote, setEditNote] = useState(node.note || '');
  const [editClassification, setEditClassification] = useState<BudgetTreeNode['classification']>(node.classification);
  const [amountDraft, setAmountDraft] = useState<string | null>(null);
  const [percentDraft, setPercentDraft] = useState<string | null>(null);

  const amountMode = inputMode === 'amount';
  const safeBase = isValidBase(allocationBase) ? allocationBase : 0;
  const amountValue = amountMode
    ? resolveDisplayNodeAmount(node, safeBase)
    : roundMillion(percentToAmount(node.ratioPercent, safeBase));
  const reportRatio = isValidBase(allocationBase)
    ? computeReportPercent(amountValue, allocationBase)
    : node.ratioPercent;
  const percentDisplayValue = roundRatio(reportRatio);
  const ratioBadgeText =
    reportRatio > 0 && reportRatio < 0.01
      ? `≈ ${Number(reportRatio.toFixed(4))}%`
      : `≈ ${roundRatio(reportRatio)}%`;
  const hasRefDiff =
    typeof referenceAmount === 'number' &&
    Number.isFinite(referenceAmount) &&
    Math.abs(amountValue - referenceAmount) > 0.0005;

  const isGroup = node.nodeType === 'group';

  const handleSave = () => {
    if (!editName.trim()) return;
    onUpdate(node.id, { name: editName, note: editNote, classification: editClassification });
    setIsEditing(false);
  };

  const handleCancel = () => {
    setEditName(node.name);
    setEditNote(node.note || '');
    setEditClassification(node.classification);
    setIsEditing(false);
  };

  const indentClass =
    node.level === 1
      ? 'ml-2.5 sm:ml-6 border-l-2 border-family-accent/15 pl-2.5 sm:pl-4'
      : node.level === 2
        ? 'ml-5 sm:ml-10 border-l-2 border-family-accent/15 pl-2.5 sm:pl-4'
        : '';

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    position: 'relative' as const,
    zIndex: isDragging ? 10 : 0,
  };

  const pillarKey = node.classification && BUDGET_PILLARS[node.classification] ? node.classification : 'debt_reserve';
  const groupLeftStripe =
    pillarKey === 'expense'
      ? 'border-l-4 border-l-rose-500'
      : pillarKey === 'investment'
        ? 'border-l-4 border-l-blue-500'
        : pillarKey === 'savings'
          ? 'border-l-4 border-l-emerald-500'
          : 'border-l-4 border-l-amber-500';

  return (
    <div ref={setNodeRef} style={style} className={`tabular-nums ${indentClass}`}>
      <div
        className={`flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 px-3 py-2.5 sm:px-4 sm:py-3 rounded-xl border transition ${
          isGroup
            ? `bg-white border-family-accent/15 shadow-2xs hover:border-family-accent/30 ${groupLeftStripe}`
            : 'bg-[#fcfaf7] border-family-accent/10 hover:bg-white hover:border-family-accent/25'
        } ${!node.isActive ? 'opacity-55' : ''}`}
      >
        {/* Top / Left Section: Drag + Expand + Title / Inline Editor */}
        <div className="flex items-start sm:items-center gap-1.5 sm:gap-2 flex-1 min-w-0">
          <div
            {...attributes}
            {...listeners}
            className="cursor-grab hover:bg-family-bgDark p-1 rounded-lg shrink-0 mt-0.5 sm:mt-0 touch-none"
          >
            <GripVertical className="w-3.5 h-3.5 text-family-textLight" />
          </div>

          {isGroup && (
            <button
              type="button"
              onClick={onToggleExpand}
              className="p-1 hover:bg-family-bgDark rounded-lg text-family-textMuted shrink-0 mt-0.5 sm:mt-0 cursor-pointer"
            >
              {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
          )}

          {isEditing ? (
            <div className="flex flex-col sm:flex-row gap-2 w-full">
              <input
                type="text"
                value={editName}
                onChange={(e) => { setEditName(e.target.value); }}
                className="text-xs sm:text-sm font-bold bg-white border border-family-accent/35 rounded-lg px-2.5 py-1.5 text-family-text focus:outline-none focus:ring-2 focus:ring-family-accent/25 w-full sm:w-48"
                placeholder="Tên hạng mục..."
              />
              <input
                type="text"
                value={editNote}
                onChange={(e) => { setEditNote(e.target.value); }}
                className="text-xs bg-white border border-family-accent/20 rounded-lg px-2.5 py-1.5 text-family-textMuted focus:outline-none focus:ring-2 focus:ring-family-accent/20 w-full sm:flex-1"
                placeholder="Ghi chú..."
              />
              {isGroup && (
                <select
                  value={editClassification && BUDGET_PILLARS[editClassification] ? editClassification : BUDGET_PILLARS.debt_reserve.id}
                  onChange={(e) => { setEditClassification(e.target.value as any); }}
                  className="text-xs bg-white border border-family-accent/25 rounded-lg px-2 py-1.5 text-family-text focus:outline-none focus:ring-2 focus:ring-family-accent/25"
                >
                  {node.level > 0 && <option value="">Kế thừa nhóm cha</option>}
                  <option value={BUDGET_PILLARS.expense.id}>{BUDGET_PILLARS.expense.label}</option>
                  <option value={BUDGET_PILLARS.investment.id}>{BUDGET_PILLARS.investment.label}</option>
                  <option value={BUDGET_PILLARS.savings.id}>{BUDGET_PILLARS.savings.label}</option>
                  <option value={BUDGET_PILLARS.debt_reserve.id}>{BUDGET_PILLARS.debt_reserve.label}</option>
                </select>
              )}
            </div>
          ) : (
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                <span className={`font-bold text-family-text leading-snug ${isGroup ? 'text-sm sm:text-base font-serif' : 'text-xs sm:text-sm'}`}>
                  {node.name}
                </span>
                {isGroup ? (
                  <select
                    value={node.classification && BUDGET_PILLARS[node.classification] ? node.classification : BUDGET_PILLARS.debt_reserve.id}
                    onChange={(e) => { onUpdate(node.id, { classification: e.target.value as any }); }}
                    className="text-[10px] uppercase font-bold bg-family-bgDark/70 border border-family-accent/20 rounded-lg px-2 py-0.5 text-family-text focus:outline-none focus:ring-1 focus:ring-family-accent transition cursor-pointer"
                  >
                    {node.level > 0 && <option value="">Kế thừa nhóm cha</option>}
                    <option value={BUDGET_PILLARS.expense.id}>{BUDGET_PILLARS.expense.label}</option>
                    <option value={BUDGET_PILLARS.investment.id}>{BUDGET_PILLARS.investment.label}</option>
                    <option value={BUDGET_PILLARS.savings.id}>{BUDGET_PILLARS.savings.label}</option>
                    <option value={BUDGET_PILLARS.debt_reserve.id}>{BUDGET_PILLARS.debt_reserve.label}</option>
                  </select>
                ) : node.classification || node.level === 0 ? (() => {
                  const pillar = node.classification && BUDGET_PILLARS[node.classification]
                    ? BUDGET_PILLARS[node.classification]
                    : BUDGET_PILLARS.debt_reserve;
                  return (
                    <span className={`text-[9px] uppercase px-1.5 py-0.5 rounded font-bold tracking-wider ${pillar.bgClass} ${pillar.colorClassDark} border ${pillar.borderClass}`}>
                      {pillar.label}
                    </span>
                  );
                })() : null}
                {!node.isActive && (
                  <span className="text-[9px] bg-stone-100 px-1.5 py-0.5 rounded-full text-family-textMuted font-bold border border-stone-200">
                    Tắt
                  </span>
                )}
              </div>
              {node.note && (
                <p className="text-[11px] text-family-textMuted line-clamp-1 mt-0.5">
                  {node.note}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Bottom / Right Section: Value Input (Left) + Action Controls (Right) — Never Overflows Mobile Width! */}
        <div className="flex items-center justify-between lg:justify-end gap-2 w-full lg:w-auto pt-1.5 lg:pt-0 border-t lg:border-t-0 border-family-accent/8">
          <div className="flex items-center gap-1.5 min-w-0">
            {amountMode ? (
              <>
                <span className="hidden sm:inline text-xs text-family-textMuted">Số tiền:</span>
                <div className="inline-flex items-center rounded-lg border border-family-accent/25 bg-white focus-within:border-family-accent focus-within:ring-2 focus-within:ring-family-accent/20 px-2 py-1">
                  <input
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    value={amountDraft ?? amountValue}
                    onChange={(e) => {
                      const raw = sanitizeDecimalDraft(e.target.value, false);
                      setAmountDraft(raw);
                      const parsed = roundMillion(parseNonNegativeDecimal(raw));
                      const nextRatio = isValidBase(allocationBase)
                        ? computeReportPercent(parsed, allocationBase)
                        : (hasFixedAmount(node) ? node.ratioPercent : 0);
                      onUpdate(node.id, {
                        fixedAmount: parsed,
                        ratioPercent: nextRatio,
                      });
                    }}
                    onBlur={() => { setAmountDraft(null); }}
                    className="w-16 sm:w-20 text-right font-bold text-xs sm:text-sm bg-transparent text-family-accent focus:outline-none tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <span className="text-[11px] font-bold text-family-textMuted ml-1">
                    triệu
                  </span>
                </div>
                <div className="flex flex-col items-end">
                  <span
                    className="text-[10px] text-family-textLight whitespace-nowrap"
                    title={`Tỷ lệ % chỉ để report tham khảo trên thu nhập / ngân sách (${ratioBadgeText})`}
                  >
                    {ratioBadgeText}
                  </span>
                  {hasRefDiff && (
                    <span
                      className="text-[9px] text-stone-400 whitespace-nowrap"
                      title="Số tiền tham chiếu từ mốc trước"
                    >
                      Trước: {roundMillion(referenceAmount!)}tr
                    </span>
                  )}
                </div>
              </>
            ) : (
              <>
                <span className="hidden sm:inline text-xs text-family-textMuted">Tỷ lệ:</span>
                <div className="inline-flex items-center rounded-lg border border-family-accent/25 bg-white focus-within:border-family-accent focus-within:ring-2 focus-within:ring-family-accent/20 px-2 py-1">
                  <input
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    value={percentDraft ?? percentDisplayValue}
                    onChange={(e) => {
                      const raw = sanitizeDecimalDraft(e.target.value, false);
                      setPercentDraft(raw);
                      const val = parseNonNegativeDecimal(raw);
                      const clamped = Math.max(0, Math.min(100, val));
                      onUpdate(node.id, { ratioPercent: clamped });
                    }}
                    onBlur={() => { setPercentDraft(null); }}
                    className="w-14 sm:w-16 text-right font-bold text-xs sm:text-sm bg-transparent text-family-accent focus:outline-none"
                  />
                  <span className="text-[11px] font-bold text-family-textMuted ml-0.5">%</span>
                </div>
                {isValidBase(allocationBase) && (
                  <span className="text-[10px] text-family-textLight whitespace-nowrap truncate" title="Số tiền tương đương trên gốc phân bổ">
                    ≈ {formatTableMoneyVNDMillion(percentToAmount(node.ratioPercent, allocationBase))}
                  </span>
                )}
              </>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-1.5 sm:border-l sm:border-family-accent/12 sm:pl-2.5 shrink-0">
            {isEditing ? (
              <>
                <button
                  type="button"
                  onClick={handleSave}
                  title="Lưu thay đổi"
                  className="h-7 w-7 flex items-center justify-center rounded-lg bg-emerald-500 text-white hover:bg-emerald-600 transition shadow-2xs cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleCancel}
                  title="Hủy"
                  className="h-7 w-7 flex items-center justify-center rounded-lg bg-stone-100 border border-stone-200 text-stone-600 hover:bg-red-50 hover:text-red-600 transition cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => { setIsEditing(true); }}
                  title="Sửa tên hạng mục"
                  className="h-7 w-7 flex items-center justify-center rounded-lg bg-family-bgDark/60 border border-family-accent/12 text-family-textMuted hover:text-family-accent hover:bg-white transition cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                {isGroup && (
                  <button
                    type="button"
                    onClick={() => { onAddChild(node.id); }}
                    title="Thêm danh mục con"
                    className="h-7 w-7 flex items-center justify-center rounded-lg bg-family-bgDark/60 border border-family-accent/12 text-family-accent hover:bg-family-accent hover:text-white transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                )}

                <label className="relative inline-flex items-center cursor-pointer mx-0.5" title={node.isActive ? 'Đang bật (Nhấn để tắt)' : 'Đang tắt (Nhấn để bật)'}>
                  <input
                    type="checkbox"
                    className="sr-only peer"
                    checked={node.isActive}
                    onChange={(e) => { onUpdate(node.id, { isActive: e.target.checked }); }}
                  />
                  <div className="w-8 h-4 bg-stone-200 rounded-full peer peer-checked:after:translate-x-4 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition peer-checked:bg-family-accent" />
                </label>

                <button
                  type="button"
                  onClick={() => { onDelete(node.id); }}
                  title="Xóa hạng mục"
                  className="h-7 w-7 flex items-center justify-center rounded-lg bg-red-50 border border-red-200/70 text-red-500 hover:bg-red-600 hover:text-white transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
