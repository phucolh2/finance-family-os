import React, { useState } from 'react';
import { useAppContext } from '../../context/AppContext';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '../ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { WarningBox } from '../../components/ui/WarningBox';
import { Calendar, Save, Trash2, RefreshCw, Zap, Plus, ChevronDown, ChevronRight, CheckCircle2, StickyNote, X, Check, AlertTriangle, FolderOpen, Clock, Calculator, Camera, Loader2 } from 'lucide-react';
import { safeNumber } from '../../utils/math';
import { formatTableMoneyVNDMillion } from '../../utils/format';
import { analyzeNoteMoney, formatTimestampInsertText } from '../../utils/noteMoneyParser';
import { scanReceiptImage } from '../../services/receiptScanner';
import { rebuildTreeFromFlatRatios, collectLeafNodes } from '../../engines/budgetEngine';
import { isWithinObservationPeriod, getPeriodGuardMessage } from '../../utils/periodGuard';
import {
  roundMillion,
  parseNonNegativeDecimal,
  isAmountModeSchedule,
  resolveActiveNodeAmount,
  hasFixedAmount,
} from '../../utils/budgetAmount';

import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip } from 'recharts';

const CHART_COLORS = ['#10b981', '#f59e0b', '#3b82f6', '#8b5cf6', '#ec4899', '#06b6d4', '#f43f5e', '#f97316', '#14b8a6'];


export const ExpenseScheduleView: React.FC = () => {
  const { state, addExpenseScheduleItem, updateExpenseScheduleItem, deleteExpenseScheduleItem, updateToolConfig, selectedPeriodKey } = useAppContext();
  const [editingNoteCatId, setEditingNoteCatId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [scanningNoteCatId, setScanningNoteCatId] = useState<string | null>(null);
  const [noteScanMessage, setNoteScanMessage] = useState<string | null>(null);
  const noteReceiptInputRef = React.useRef<HTMLInputElement | null>(null);
  const expenseNotesMap = React.useMemo<Record<string, string>>(() => {
    const raw: unknown = state.toolConfigs?.expenseNotes;
    return raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, string>)
      : {};
  }, [state.toolConfigs?.expenseNotes]);

  // Sort schedule items by date
  const sortedHistory = [...(state.expenseSchedule || [])].sort((a, b) => {
    if (a.effectiveYear !== b.effectiveYear) {
      return a.effectiveYear - b.effectiveYear;
    }
    return a.effectiveMonth - b.effectiveMonth;
  });

  const currentMonthPeriodKey = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
  const effectiveObservedKey = selectedPeriodKey
    || (state.resolvedMonthlyDbMap?.[currentMonthPeriodKey]
      ? currentMonthPeriodKey
      : state.resolvedMonthlyDb && state.resolvedMonthlyDb.length > 0
        ? state.resolvedMonthlyDb[state.resolvedMonthlyDb.length - 1].periodKey
        : currentMonthPeriodKey);

  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(() => {
    if (sortedHistory.length === 0) return null;
    if (effectiveObservedKey) {
      const [y, m] = effectiveObservedKey.split('-').map(Number);
      const pastOrActive = sortedHistory.filter(
        (item) => item.effectiveYear < y || (item.effectiveYear === y && item.effectiveMonth <= m)
      );
      if (pastOrActive.length > 0) {
        return pastOrActive[pastOrActive.length - 1].id;
      }
    }
    return sortedHistory[0].id;
  });

  const activeVersion = sortedHistory.find(item => item.id === selectedVersionId) || sortedHistory[0];

  // Get active budget categories for the selected period
  const activeBudgetPeriod = activeVersion 
    ? `${activeVersion.effectiveYear}-${String(activeVersion.effectiveMonth).padStart(2, '0')}`
    : selectedPeriodKey || `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;

  React.useEffect(() => {
    setEditingNoteCatId(null);
    setNoteDraft('');
  }, [activeBudgetPeriod]);
  
  const activeDbItem = state.resolvedMonthlyDb?.find(db => db.periodKey === activeBudgetPeriod);
  
  // Extract categories from active budget schedule
  const activeBudgetSchedule = React.useMemo(() => {
    let budget = state.budgetSchedule.length > 0 ? state.budgetSchedule[state.budgetSchedule.length - 1] : null;
    const targetMonthValue = activeVersion 
      ? activeVersion.effectiveYear * 12 + activeVersion.effectiveMonth 
      : (selectedPeriodKey ? parseInt(selectedPeriodKey.split('-')[0], 10) * 12 + parseInt(selectedPeriodKey.split('-')[1], 10) : new Date().getFullYear() * 12 + new Date().getMonth() + 1);

    if (state.budgetSchedule.length > 0) {
      const pastOrActive = state.budgetSchedule.filter(b => b.effectiveYear * 12 + b.effectiveMonth <= targetMonthValue);
      if (pastOrActive.length > 0) {
        pastOrActive.sort((a,b) => (a.effectiveYear * 12 + a.effectiveMonth) - (b.effectiveYear * 12 + b.effectiveMonth));
        budget = pastOrActive[pastOrActive.length - 1];
      }
    }
    return budget;
  }, [state.budgetSchedule, selectedPeriodKey, activeVersion]);

  const budgetTree = activeBudgetSchedule 
    ? (activeBudgetSchedule.rootGroups || rebuildTreeFromFlatRatios(activeBudgetSchedule.ratios || []))
    : [];

  const [isCreatingNew, setIsCreatingNew] = useState(false);
  
  React.useEffect(() => {
    setIsCreatingNew(false);
    if (effectiveObservedKey) {
      const [y, m] = effectiveObservedKey.split('-').map(Number);
      setNewYear(y);
      setNewMonth(m);
      
      const pastOrActiveItems = sortedHistory.filter((item) => {
        if (item.effectiveYear < y) return true;
        if (item.effectiveYear === y && item.effectiveMonth <= m) return true;
        return false;
      });
      if (pastOrActiveItems.length > 0) {
        const effective = pastOrActiveItems[pastOrActiveItems.length - 1];
        if (effective.id !== selectedVersionId) {
          setSelectedVersionId(effective.id);
        }
      }
    }
  }, [effectiveObservedKey]);

  const [newMonth, setNewMonth] = useState<number>(() => {
    if (selectedPeriodKey) return parseInt(selectedPeriodKey.split('-')[1], 10);
    return new Date().getMonth() + 1;
  });
  const [newYear, setNewYear] = useState<number>(() => {
    if (selectedPeriodKey) return parseInt(selectedPeriodKey.split('-')[0], 10);
    return new Date().getFullYear();
  });
  const [newNote, setNewNote] = useState<string>('');

  // Local state for categories
  const [categories, setCategories] = useState<Record<string, number>>(activeVersion?.categories || {});
  const [isSettled, setIsSettled] = useState(activeVersion?.status === 'settled');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [highlightedCatId, setHighlightedCatId] = useState<string | null>(null);
  const [justFilledMissingNames, setJustFilledMissingNames] = useState<string[]>([]);
  const [expenseDrafts, setExpenseDrafts] = useState<Record<string, string>>({});

  const toggleGroup = (groupId: string) => {
    setExpandedGroups(prev => ({
      ...prev,
      [groupId]: !prev[groupId] ? true : false
    }));
  };

  // Calculate aggregated life event impacts for the currently viewed month
  const eventImpacts = React.useMemo(() => {
    const impacts: Record<string, { total: number, names: string[] }> = {};
    if (!activeVersion) return impacts;
    
    const targetMonthValue = activeVersion.effectiveYear * 12 + activeVersion.effectiveMonth;
    
    (state.lifeEvents || []).forEach(event => {
      const eventMonthValue = event.year * 12 + event.month;
      const duration = event.recurringDurationMonths || Infinity;
      const eventEndMonthValue = duration === Infinity ? Infinity : eventMonthValue + duration - 1;
      
      // if event is active in this month
      if (eventMonthValue <= targetMonthValue && targetMonthValue <= eventEndMonthValue && event.recurringMonthlyImpact && event.recurringMonthlyImpact > 0 && event.spendingCategory) {
        // spendingCategory format is usually "groupId/childId", we need just "childId" for ExpenseSchedule matching
        const parts = event.spendingCategory.split('/');
        const categoryId = parts.length > 1 ? parts[1] : parts[0];
        
        if (!impacts[categoryId]) {
          impacts[categoryId] = { total: 0, names: [] };
        }
        impacts[categoryId].total += event.recurringMonthlyImpact;
        impacts[categoryId].names.push(event.name);
      }
    });
    return impacts;
  }, [state.lifeEvents, activeVersion]);

  // Update categories when version changes
  React.useEffect(() => {
    if (activeVersion) {
      setCategories(activeVersion.categories || {});
      setIsSettled(activeVersion.status === 'settled');
    } else {
      setCategories({});
      setIsSettled(false);
    }
    setHighlightedCatId(null);
    setJustFilledMissingNames([]);
    setExpenseDrafts({});
  }, [activeVersion?.id, activeVersion?.status]);

  React.useEffect(() => {
    if (!highlightedCatId) return;
    const timer = window.setTimeout(() => setHighlightedCatId(null), 2600);
    return () => window.clearTimeout(timer);
  }, [highlightedCatId]);

  const handleCreateNew = () => {
    if (newMonth < 1 || newMonth > 12 || newYear < 2000) return;
    
    addExpenseScheduleItem({
      effectiveMonth: newMonth,
      effectiveYear: newYear,
      note: newNote,
      categories: {},
      status: 'active'
    });
    
    setIsCreatingNew(false);
    setNewNote('');
  };

  const handleSave = () => {
    if (activeVersion) {
      const expenseTreeTemp = budgetTree.filter((g: any) => g.classification === 'expense');
      const allCatIds = expenseTreeTemp.flatMap((g: any) => collectLeafNodes(g)).map((c: any) => c.id);
      const categoriesToSave = { ...categories };
      allCatIds.forEach(id => {
        if (categoriesToSave[id] === undefined) {
          categoriesToSave[id] = 0; // Initialize empty inputs with 0 on save
        }
      });
      updateExpenseScheduleItem({
        ...activeVersion,
        categories: categoriesToSave,
        status: isSettled ? 'settled' : 'active'
      });
      setJustFilledMissingNames([]);
    }
  };

  const handleDelete = () => {
    if (activeVersion && window.confirm('Bạn có chắc chắn muốn xóa mốc thời gian này?')) {
      deleteExpenseScheduleItem(activeVersion.id);
      setSelectedVersionId(null);
    }
  };

  const handleCategoryChange = (id: string, value: string) => {
    const numValue = parseFloat(value);
    setCategories(prev => ({
      ...prev,
      [id]: isNaN(numValue) ? 0 : numValue
    }));
    // If user manually edits, it's no longer 'settled'
    if (isSettled) {
      setIsSettled(false);
    }
  };


  let activeIncome = activeDbItem ? safeNumber(activeDbItem.income, 0) : 0;
  if (!activeDbItem) {
    const targetMonthValue = activeVersion 
      ? activeVersion.effectiveYear * 12 + activeVersion.effectiveMonth 
      : (selectedPeriodKey ? parseInt(selectedPeriodKey.split('-')[0], 10) * 12 + parseInt(selectedPeriodKey.split('-')[1], 10) : new Date().getFullYear() * 12 + new Date().getMonth() + 1);
    
    const applicableIncomeSchedules = state.incomeSchedule.filter(
      (s) => s.effectiveYear * 12 + s.effectiveMonth <= targetMonthValue
    );
    if (applicableIncomeSchedules.length > 0) {
      applicableIncomeSchedules.sort((a,b) => (b.effectiveYear * 12 + b.effectiveMonth) - (a.effectiveYear * 12 + a.effectiveMonth));
      activeIncome = applicableIncomeSchedules[0].incomeMonthly;
    }
  }
  
  const useAmountBudget = isAmountModeSchedule(activeBudgetSchedule);
  const resolveNodeBudget = (node: any) =>
    useAmountBudget || hasFixedAmount(node)
      ? resolveActiveNodeAmount(node, activeIncome)
      : (activeIncome * node.ratioPercent) / 100;

  const expenseTree = budgetTree.filter((g: any) => g.classification === 'expense');
  const allCategories = expenseTree.flatMap((g: any) => collectLeafNodes(g));

  // Calculate strict total budget from fixedAmount (amount mode) or fallback legacy ratio
  const totalBudget = allCategories.reduce((sum, cat) => sum + resolveNodeBudget(cat), 0);

  const totalActual = allCategories.reduce((sum, catNode) => {
    let val = safeNumber(categories[catNode.id], 0);
    if (val === -1) {
      val = resolveNodeBudget(catNode);
    }
    return sum + val;
  }, 0);

  // Collect validation warnings and exact missing (newly added) categories
  const validationWarnings: string[] = [];
  const missingCategories: { id: string; name: string; groupId: string; groupName: string; budget: number }[] = [];
  const missingCategoryIds = new Set<string>();
  const missingCountByGroup: Record<string, number> = {};

  if (activeDbItem) {
    const isNewRecord = Object.keys(activeVersion?.categories || {}).length === 0;
    expenseTree.forEach((group: any) => {
      const leaves = collectLeafNodes(group);
      leaves.forEach(cat => {
        let actual = safeNumber(categories[cat.id], 0);
        const budget = resolveNodeBudget(cat);

        if (categories[cat.id] === undefined && activeVersion && !isNewRecord) {
          missingCategories.push({
            id: cat.id,
            name: cat.name,
            groupId: group.id,
            groupName: group.name,
            budget,
          });
          missingCategoryIds.add(cat.id);
          missingCountByGroup[group.id] = (missingCountByGroup[group.id] || 0) + 1;
        }

        if (actual === -1) actual = budget; // dynamically mapped

        const totalCatActual = actual;

        if (!isSettled && totalCatActual > budget + 1e-6) {
          validationWarnings.push(`"${cat.name}" vượt ngân sách (lố ${formatTableMoneyVNDMillion(totalCatActual - budget)}).`);
        }
      });
    });
  }
  const hasMissingCategories = missingCategories.length > 0;
  const hasValidationError = validationWarnings.length > 0;
  const canSaveActiveVersion = !hasValidationError && (activeVersion ? isWithinObservationPeriod(activeVersion.effectiveMonth, activeVersion.effectiveYear, selectedPeriodKey) : false);

  const handleJumpToCategory = (catId: string, groupId: string) => {
    setExpandedGroups(prev => ({ ...prev, [groupId]: true }));
    setHighlightedCatId(catId);
    const prefersReduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const rowEl = document.getElementById(`expense-cat-${catId}`);
        rowEl?.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'center' });
        const inputEl = document.getElementById(`expense-input-${catId}`) as HTMLInputElement | null;
        if (inputEl && !inputEl.disabled) {
          inputEl.focus({ preventScroll: true });
          inputEl.select();
        }
      });
    });
  };

  const handleOpenMissingGroups = () => {
    const nextExpanded: Record<string, boolean> = { ...expandedGroups };
    missingCategories.forEach(item => {
      nextExpanded[item.groupId] = true;
    });
    setExpandedGroups(nextExpanded);
    if (missingCategories[0]) {
      handleJumpToCategory(missingCategories[0].id, missingCategories[0].groupId);
    }
  };

  const handleFillMissingZero = () => {
    if (missingCategories.length === 0) return;
    const nextCats = { ...categories };
    const nextExpanded = { ...expandedGroups };
    const filledNames: string[] = [];
    missingCategories.forEach(item => {
      nextCats[item.id] = 0;
      nextExpanded[item.groupId] = true;
      filledNames.push(item.name);
    });
    setCategories(nextCats);
    setExpandedGroups(nextExpanded);
    if (isSettled) setIsSettled(false);
    setJustFilledMissingNames(filledNames);
  };

  // const totalRemaining = totalBudget - totalActual;
  
  /* const savingsThisMonth = (state.savingsDeposits || [])
    .filter(d => activeVersion && d.startMonth === activeVersion.effectiveMonth && d.startYear === activeVersion.effectiveYear)
    .reduce((sum, d) => sum + d.principal, 0); */

  // const idleMoney = totalRemaining - savingsThisMonth;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-4 gap-6 items-start h-full">
      {/* Left Column: Timeline (Moved to right/bottom visually via CSS order) */}
      <Card className="order-2 xl:order-2 xl:col-span-1 border border-family-accent/10 shadow-sm self-start">
        <CardHeader className="pb-3 border-b border-family-accent/5 flex flex-col gap-2">
          <div className="flex justify-between items-center">
            <CardTitle className="text-sm uppercase tracking-wider text-family-textMuted">Mốc thời gian</CardTitle>
            <div className="flex gap-1.5">
              <Button size="sm" onClick={() => { setIsCreatingNew(true); }} className="h-7 px-2 text-[10px] gap-1" title="Thêm mốc kế toán">
                <Plus className="w-3 h-3" /> Thêm mốc
              </Button>
            </div>
          </div>
          <CardDescription className="text-[11px]">Chọn mốc để nhập chi tiêu thường xuyên</CardDescription>
        </CardHeader>
        <CardContent className="pt-4 max-h-[500px] overflow-y-auto pr-1">
          {isCreatingNew && (
            <div className="p-3 border rounded-xl bg-gray-50 flex flex-col gap-3 mb-4 text-sm shadow-inner">
              <h4 className="font-semibold text-family-text">Thêm Mốc Mới</h4>
              <div className="grid grid-cols-2 gap-2">
                <Input type="number" inputMode="numeric" placeholder="Tháng" value={newMonth} onChange={e => { setNewMonth(Number(e.target.value)); }} />
                <Input type="number" inputMode="numeric" placeholder="Năm" value={newYear} onChange={e => { setNewYear(Number(e.target.value)); }} />
              </div>
              <Input placeholder="Ghi chú (tùy chọn)" value={newNote} onChange={e => { setNewNote(e.target.value); }} />
              <div className="flex justify-end gap-2 mt-2 items-center">
                {!isWithinObservationPeriod(newMonth, newYear, selectedPeriodKey) && (
                  <span className="text-red-500 text-xs flex-1 text-right pr-2">{getPeriodGuardMessage(selectedPeriodKey)}</span>
                )}
                <Button variant="outline" size="sm" onClick={() => { setIsCreatingNew(false); }}>Hủy</Button>
                <Button size="sm" onClick={handleCreateNew} disabled={!isWithinObservationPeriod(newMonth, newYear, selectedPeriodKey)}>Lưu mốc</Button>
              </div>
            </div>
          )}

          <div className="relative border-l-2 border-family-accent/25 ml-4 pl-4 space-y-5 mt-2">
            {sortedHistory.map((item) => {
              const isSelected = item.id === selectedVersionId;
              return (
                <div key={item.id} className="relative group">
                  <div 
                    onClick={() => { setSelectedVersionId(item.id); }}
                    className={`absolute -left-[25px] top-1.5 w-3.5 h-3.5 rounded-full border-2 border-family-bgDeep cursor-pointer transition duration-150 ${
                      isSelected ? 'bg-family-accent scale-125 ring-4 ring-family-accent/20' : 'bg-family-textMuted/40 group-hover:bg-family-accent/60'
                    }`}
                  />
                  <div 
                    onClick={() => { setSelectedVersionId(item.id); }}
                    className={`cursor-pointer rounded-2xl p-3 transition border ${
                      isSelected ? 'bg-family-accent/10 border-family-accent/30 shadow-sm' : 'bg-white border-transparent hover:bg-family-bgDark/5 hover:border-family-accent/15'
                    }`}
                  >
                    <div className="font-bold text-sm text-family-text flex items-center justify-between">
                      <span>Tháng {item.effectiveMonth}/{item.effectiveYear}</span>
                      {item.status === 'settled' && (
                        <span className="text-[10px] bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full font-bold border border-emerald-200">Đã chốt</span>
                      )}
                    </div>
                    {item.note && <div className="text-[11px] text-family-textMuted mt-1 line-clamp-2">{item.note}</div>}
                  </div>
                </div>
              );
            })}
          </div>
          {sortedHistory.length === 0 && (
            <div className="text-center text-family-textMuted py-8 text-sm">
              <Calendar className="w-8 h-8 mx-auto mb-2 opacity-20" />
              Chưa có mốc Kế toán nào<br/>
              <span className="text-xs">Hãy tạo một mốc thời gian để bắt đầu.</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Right Column: Editor (Moved to left/top visually via CSS order) */}
      <div className="order-1 xl:order-1 w-full xl:col-span-3 flex flex-col gap-4">
        {activeVersion ? (
          <Card className="flex-1 border border-family-accent/10 shadow-md">
            <CardHeader className="flex flex-col border-b border-family-accent/10 pb-3.5">
              <div className="flex flex-col gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex-1">
                    <CardTitle className="text-base sm:text-xl font-serif flex flex-wrap items-center gap-1.5">
                      <span>Chi tiêu thường xuyên:</span>
                      <span className="text-family-accent whitespace-nowrap">Tháng {activeVersion.effectiveMonth}/{activeVersion.effectiveYear}</span>
                    </CardTitle>
                    <CardDescription className="hidden sm:block mt-0.5">
                      Nhập số tiền thực tế chi tiêu thường xuyên. Số tiền dư sẽ tự động chuyển vào phần Tiết kiệm/Đầu tư.
                    </CardDescription>
                  </div>
                </div>
                
                <div className="flex flex-wrap items-center justify-between gap-2 bg-stone-50/90 p-2 rounded-xl border border-stone-200/80">
                  <div className="flex items-center gap-2">
                    {/* Nút Điền nhanh */}
                    {!isSettled && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const newCats = { ...categories };
                          const expenseTreeTemp = budgetTree.filter((g: any) => g.classification === 'expense');
                          const allCatIds = expenseTreeTemp.flatMap((g: any) => collectLeafNodes(g)).map((c: any) => c.id);
                          allCatIds.forEach(id => {
                            newCats[id] = -1;
                          });
                          setCategories(newCats);
                        }}
                        className="text-[11px] h-7 px-2.5 rounded-lg border-blue-200 text-blue-600 hover:bg-blue-50"
                        title="Tự động điền số liệu bằng đúng mức Ngân sách phân bổ"
                      >
                        <Zap className="w-3.5 h-3.5 mr-1" /> Dùng hết NS
                      </Button>
                    )}

                    {/* Công tắc Chốt sổ */}
                    <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-lg border border-stone-200/90 shadow-2xs shrink-0">
                      <span className={`text-xs font-semibold ${isSettled ? 'text-emerald-600' : 'text-stone-600'}`}>
                        {isSettled ? 'Đã khóa sổ' : 'Chốt sổ'}
                      </span>
                      <button
                        type="button"
                        onClick={() => { setIsSettled(!isSettled); }}
                        title="Khóa dữ liệu tháng này để không bị vô tình chỉnh sửa"
                        className={`w-9 h-5 flex items-center rounded-full p-0.5 transition-colors duration-200 focus:outline-none shrink-0 cursor-pointer ${
                          isSettled ? 'bg-emerald-500' : 'bg-stone-300'
                        }`}
                      >
                        <div className={`bg-white w-4 h-4 rounded-full shadow-sm transform duration-200 ${
                          isSettled ? 'translate-x-4' : 'translate-x-0'
                        }`} />
                      </button>
                    </div>

                  </div>
                  
                  <div className="flex items-center gap-1.5 flex-wrap justify-end">
                    {activeVersion && !isWithinObservationPeriod(activeVersion.effectiveMonth, activeVersion.effectiveYear, selectedPeriodKey) && (
                      <span className="text-red-500 text-[10px] w-full text-right">{getPeriodGuardMessage(selectedPeriodKey)}</span>
                    )}
                    <Button variant="outline" size="sm" onClick={() => { 
                      setCategories({}); 
                      setIsSettled(false); 
                      if (activeVersion) {
                        updateExpenseScheduleItem({
                          ...activeVersion,
                          categories: {},
                          status: 'active'
                        });
                      }
                    }} className="h-7 px-2.5 text-xs gap-1 shrink-0 border-orange-200 text-orange-600 hover:bg-orange-50 hover:text-orange-700">
                      <RefreshCw className="w-3.5 h-3.5" /> Đặt lại
                    </Button>
                    <Button variant="danger" size="sm" onClick={handleDelete} className="h-7 px-2.5 text-xs gap-1 shrink-0">
                      <Trash2 className="w-3.5 h-3.5" /> Xóa mốc
                    </Button>
                    <Button 
                      size="sm" 
                      onClick={handleSave} 
                      className="h-7 px-3 text-xs gap-1 shrink-0"
                      disabled={hasValidationError || (activeVersion ? !isWithinObservationPeriod(activeVersion.effectiveMonth, activeVersion.effectiveYear, selectedPeriodKey) : false)}
                    >
                      <Save className="w-3.5 h-3.5" /> Lưu mốc
                    </Button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4 bg-family-bgDark/30 p-3.5 sm:p-5 rounded-2xl border border-family-accent/12 tabular-nums">
                <div className="flex flex-col justify-center gap-3">
                  <div className="px-4 py-3.5 bg-gradient-to-br from-amber-50/90 to-white rounded-xl border border-family-accent/15 flex-1 shadow-2xs flex flex-col justify-center">
                    <div className="text-[10px] text-family-textMuted font-bold uppercase tracking-widest mb-1 flex items-center gap-1.5">
                      <div className="w-2 h-2 rounded-full bg-family-accent"></div>
                      Tổng Thực Chi
                    </div>
                    <div className="text-2xl sm:text-3xl font-extrabold text-family-accent">{formatTableMoneyVNDMillion(totalActual)}</div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="px-3.5 py-3 bg-white rounded-xl border border-family-accent/12 shadow-2xs">
                      <div className="text-[10px] text-family-textMuted font-bold uppercase tracking-wider mb-1">Ngân Sách</div>
                      <div className="text-base sm:text-lg font-extrabold text-family-text">{formatTableMoneyVNDMillion(totalBudget)}</div>
                    </div>
                    <div className="px-3.5 py-3 bg-white rounded-xl border border-family-accent/12 shadow-2xs">
                      <div className="text-[10px] text-family-textMuted font-bold uppercase tracking-wider mb-1">Chênh Lệch</div>
                      {(() => {
                        const rawTotalRemaining = totalBudget - totalActual;
                        const totalRemaining = Math.abs(rawTotalRemaining) < 0.005 ? 0 : rawTotalRemaining;
                        return (
                          <div className={`text-base sm:text-lg font-extrabold ${totalRemaining >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                            {totalRemaining > 0 ? '+' : ''}{formatTableMoneyVNDMillion(totalRemaining)}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                </div>
                
                <div className="min-h-[220px] flex items-center justify-center relative bg-white rounded-xl border border-family-accent/12 p-3.5 shadow-2xs">
                  {(() => {
                    const pieData = expenseTree.map(group => {
                      const leaves = collectLeafNodes(group);
                      const groupActual = leaves.reduce((sum, cat) => {
                        let val = safeNumber(categories[cat.id], 0);
                        if (val === -1) val = resolveNodeBudget(cat);
                        return sum + val;
                      }, 0);
                      return { name: group.name, value: groupActual };
                    }).filter(d => d.value > 0);

                    const renderCustomizedLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent }: any) => {
                      const RADIAN = Math.PI / 180;
                      const radius = innerRadius + (outerRadius - innerRadius) * 0.55;
                      const x = cx + radius * Math.cos(-midAngle * RADIAN);
                      const y = cy + radius * Math.sin(-midAngle * RADIAN);

                      if (percent < 0.06) return null;

                      return (
                        <text x={x} y={y} fill="white" textAnchor="middle" dominantBaseline="central" fontSize="11" fontWeight="bold" style={{ textShadow: '0px 1px 3px rgba(0,0,0,0.4)' }}>
                          {`${(percent * 100).toFixed(0)}%`}
                        </text>
                      );
                    };

                    if (totalActual === 0) {
                      return (
                        <div className="text-sm text-family-textMuted italic flex flex-col items-center justify-center h-full py-8">
                          <PieChart className="w-10 h-10 mb-2 text-stone-300" />
                          Chưa có dữ liệu chi tiêu
                        </div>
                      );
                    }

                    return (
                      <div className="flex flex-col w-full h-full">
                        <div className="text-[10px] text-family-textMuted font-bold uppercase tracking-widest mb-2 w-full text-left">Cơ cấu Thực chi</div>
                        <div className="flex flex-col sm:flex-row w-full flex-1 items-center gap-4">
                          <div className="w-[160px] h-[160px] relative shrink-0">
                            <ResponsiveContainer width="100%" height="100%">
                              <PieChart>
                                <Pie
                                  data={pieData}
                                  cx="50%"
                                  cy="50%"
                                  outerRadius={76}
                                  dataKey="value"
                                  stroke="white"
                                  strokeWidth={2}
                                  labelLine={false}
                                  label={renderCustomizedLabel}
                                >
                                  {pieData.map((_entry, index) => (
                                    <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                                  ))}
                                </Pie>
                                <RechartsTooltip 
                                  wrapperStyle={{ zIndex: 50 }}
                                  formatter={(value: any) => [formatTableMoneyVNDMillion(value as number), 'Thực chi']}
                                  contentStyle={{ borderRadius: '12px', border: '1px solid rgba(120,86,52,0.15)', boxShadow: '0 8px 24px rgba(0,0,0,0.12)' }}
                                  itemStyle={{ fontWeight: 600 }}
                                />
                              </PieChart>
                            </ResponsiveContainer>
                          </div>
                          <div className="w-full flex-1 flex flex-col gap-2 overflow-y-auto max-h-[165px] pr-1">
                            {pieData.map((d, i) => (
                              <div key={d.name} className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <div className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }}></div>
                                  <span className="text-xs font-medium text-family-text truncate" title={d.name}>{d.name}</span>
                                </div>
                                <span className="text-xs font-bold text-family-accent shrink-0">{formatTableMoneyVNDMillion(d.value)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </CardHeader>
            <CardContent className="pt-6 space-y-6">
              {hasMissingCategories && (
                <div className="rounded-2xl border border-amber-300/90 bg-amber-50/90 p-3.5 sm:p-4 text-amber-950 shadow-2xs space-y-3 animate-in fade-in duration-200">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-family-accent" />
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-xs sm:text-sm font-bold text-amber-950">
                            Cấu trúc ngân sách có {missingCategories.length} khoản chi tiêu mới chưa nhập ở Tháng {activeVersion.effectiveMonth}/{activeVersion.effectiveYear}
                          </h4>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-200/80 text-amber-900">
                            Cần rà soát
                          </span>
                        </div>
                        <p className="text-[11px] sm:text-xs text-amber-900/85 leading-relaxed">
                          Các khoản dưới đây mới được thêm vào Ngân sách sau lần lưu trước của mốc này. Bấm trực tiếp vào từng khoản để mở nhóm &amp; nhập số thực chi (hoặc chọn điền mặc định 0 triệu nếu chưa phát sinh), sau đó bấm <strong className="font-bold text-amber-950">Lưu mốc</strong> để đồng bộ.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 flex-wrap pl-6 sm:pl-0">
                      <button
                        type="button"
                        onClick={handleOpenMissingGroups}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-amber-100/70 border border-amber-300 text-[11px] font-semibold text-amber-900 transition cursor-pointer btn-spring active:scale-95"
                      >
                        <FolderOpen className="w-3.5 h-3.5 text-family-accent" />
                        <span>Mở nhóm</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleFillMissingZero}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold shadow-2xs transition cursor-pointer btn-spring active:scale-95"
                        title="Điền tạm 0 triệu cho toàn bộ khoản mới rồi kiểm tra trước khi Lưu mốc"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Điền 0 triệu ({missingCategories.length})</span>
                      </button>
                    </div>
                  </div>

                  {/* Clickable pills for every newly added / undefined category */}
                  <div className="flex flex-wrap gap-1.5 pl-6">
                    {missingCategories.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleJumpToCategory(item.id, item.groupId)}
                        className="group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white hover:bg-amber-100/80 border border-amber-200/90 hover:border-family-accent/50 text-[11px] text-family-text shadow-2xs transition cursor-pointer text-left"
                        title={`Nhấn để mở nhóm "${item.groupName}" và nhập số tiền cho "${item.name}"`}
                      >
                        <span className="text-[10px] font-semibold text-family-textMuted">{item.groupName} ›</span>
                        <span className="font-bold text-amber-950">{item.name}</span>
                        <span className="text-[10px] font-semibold text-family-accent bg-amber-50 px-1.5 py-0.5 rounded-md border border-amber-200/70">
                          NS: {formatTableMoneyVNDMillion(item.budget)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {!hasMissingCategories && justFilledMissingNames.length > 0 && (
                <div className="rounded-2xl border border-emerald-200/90 bg-emerald-50/90 px-4 py-3 text-emerald-950 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 animate-in fade-in duration-200">
                  <div className="flex items-start gap-2.5 text-xs leading-relaxed">
                    <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" />
                    <div>
                      Đã điền mặc định <strong>0 triệu</strong> cho {justFilledMissingNames.length} khoản mới ({justFilledMissingNames.join(', ')}). Hãy bấm <strong>Lưu mốc</strong> để ghi nhận thay đổi.
                    </div>
                  </div>
                  <Button
                    size="sm"
                    onClick={handleSave}
                    disabled={!canSaveActiveVersion}
                    className="h-7 px-3 text-xs gap-1 shrink-0 self-end sm:self-center"
                  >
                    <Save className="w-3.5 h-3.5" /> Lưu mốc ngay
                  </Button>
                </div>
              )}
              {hasValidationError && (
                <WarningBox 
                  type="danger"
                  message={`Bạn đã nhập quá số tiền phân bổ: ${validationWarnings.join(', ')}. Vui lòng điều chỉnh lại, hoặc bật công tắc "Đã sử dụng hết" ở trên nếu bạn chấp nhận lố ngân sách.`}
                />
              )}

              <div className="space-y-4">
                {expenseTree.map(group => {
                  const leaves = collectLeafNodes(group);
                  if (leaves.length === 0) return null;
                  
                  const isExpanded = expandedGroups[group.id];
                  const groupMissingCount = missingCountByGroup[group.id] || 0;
                  
                  const groupBudget = resolveNodeBudget(group);
                  const groupActual = leaves.reduce((sum, cat) => {
                    let val = safeNumber(categories[cat.id], 0);
                    if (val === -1) val = resolveNodeBudget(cat);
                    return sum + val;
                  }, 0);
                  const rawGroupRemaining = groupBudget - groupActual;
                  const groupRemaining = Math.abs(rawGroupRemaining) < 0.005 ? 0 : rawGroupRemaining;

                  // Check if group is completely filled (-1 dynamically)
                  const isGroupFilled = leaves.length > 0 && leaves.every(cat => {
                    return categories[cat.id] === -1;
                  });

                  const handleToggleGroupFilled = (e: React.MouseEvent) => {
                    e.stopPropagation();
                    const newCats = { ...categories };
                    if (isGroupFilled) {
                      // Unfill all
                      leaves.forEach(cat => {
                        delete newCats[cat.id];
                      });
                    } else {
                      // Fill all with dynamic -1
                      leaves.forEach(cat => {
                        newCats[cat.id] = -1;
                      });
                    }
                    setCategories(newCats);
                  };

                  const usagePct = groupBudget > 0 ? Math.min(100, (groupActual / groupBudget) * 100) : 0;
                  const barColor =
                    groupRemaining < 0
                      ? 'bg-red-500'
                      : usagePct >= 85
                        ? 'bg-amber-500'
                        : 'bg-emerald-500';

                  return (
                    <div key={group.id} className="space-y-2 border border-family-accent/15 rounded-2xl p-4 bg-white/85 shadow-2xs transition tabular-nums">
                      <div className="border-b border-family-accent/10 pb-2.5 mb-3">
                        <div 
                          className="font-bold text-family-text flex items-center gap-2 cursor-pointer hover:text-family-accent group"
                          onClick={() => { toggleGroup(group.id); }}
                        >
                          {isExpanded ? <ChevronDown className="w-4 h-4 text-family-textMuted" /> : <ChevronRight className="w-4 h-4 text-family-textMuted" />}
                          <span>{group.name}</span>
                          {groupMissingCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300/80 shrink-0">
                              {groupMissingCount} khoản mới
                            </span>
                          )}
                          <div className="ml-auto flex items-center gap-2 md:gap-3">
                            <div className="hidden sm:flex items-center gap-1.5 text-[10px] md:text-xs">
                              <span className="px-2 py-0.5 bg-family-bgDark/55 border border-family-accent/10 rounded-lg text-family-textMuted" title="Ngân sách phân bổ">
                                PB: {formatTableMoneyVNDMillion(groupBudget)}
                              </span>
                              <span className="px-2 py-0.5 bg-white border border-family-accent/15 rounded-lg text-family-text font-semibold" title="Thực tế đã chi thường xuyên">
                                TC: {formatTableMoneyVNDMillion(groupActual)}
                              </span>
                              <span className={`px-2 py-0.5 rounded-lg font-bold border ${groupRemaining >= 0 ? 'bg-emerald-50 border-emerald-200/70 text-emerald-700' : 'bg-red-50 border-red-200/70 text-red-600'}`} title="Tiền dư">
                                Dư: {groupRemaining > 0 ? '+' : ''}{formatTableMoneyVNDMillion(groupRemaining)}
                              </span>
                            </div>
                            <div className="sm:hidden text-xs font-bold text-family-textMuted">
                              {formatTableMoneyVNDMillion(groupBudget)}
                            </div>
                            <button 
                              type="button" 
                              onClick={handleToggleGroupFilled}
                              title={isGroupFilled ? "Bỏ dùng hết nhóm" : "Dùng hết toàn bộ nhóm"}
                              className={`p-1 transition-colors rounded-full hover:bg-black/5 cursor-pointer ${isGroupFilled ? 'text-emerald-500' : 'text-gray-300 hover:text-emerald-400'}`}
                            >
                              <CheckCircle2 className="w-5 h-5" />
                            </button>
                          </div>
                        </div>

                        {groupBudget > 0 && (
                          <div className="h-1.5 w-full bg-family-bgDark/60 rounded-full overflow-hidden mt-2">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                              style={{ width: `${usagePct}%` }}
                            />
                          </div>
                        )}
                      </div>
                      
                      {isExpanded && (
                        <div className="space-y-3">
                          {leaves.map(cat => {
                            const budget = resolveNodeBudget(cat);
                            const roundedBudget = roundMillion(budget);
                            
                            const isCatFilled = categories[cat.id] === -1;
                            const actualRaw = safeNumber(categories[cat.id], 0);
                            const actual = isCatFilled ? budget : actualRaw;
                            
                            const eventImpact = eventImpacts[cat.id];
                            const totalCatActual = actual + (eventImpact?.total || 0);
                            const isOver = !isSettled && totalCatActual > budget + 1e-6;
                            
                            const handleToggleCatFilled = () => {
                              if (isCatFilled) {
                                const newCats = { ...categories };
                                delete newCats[cat.id];
                                setCategories(newCats);
                              } else {
                                handleCategoryChange(cat.id, "-1");
                              }
                            };
                            
                            const noteKey = `${activeBudgetPeriod}:${cat.id}`;
                            const rawNote = expenseNotesMap[noteKey];
                            const savedNote = typeof rawNote === 'string' ? rawNote : '';
                            const isEditingNote = editingNoteCatId === cat.id;

                            const handleSaveCategoryNote = (val: string) => {
                              const trimmed = val.trim();
                              const nextNotes = { ...expenseNotesMap };
                              if (trimmed) {
                                nextNotes[noteKey] = trimmed;
                              } else {
                                delete nextNotes[noteKey];
                              }
                              updateToolConfig('expenseNotes', nextNotes);
                              setEditingNoteCatId(null);
                            };

                            const applyNoteTotalToSpent = (amountMillion: number) => {
                              const rounded = roundMillion(amountMillion);
                              setExpenseDrafts((prev) => {
                                if (prev[cat.id] === undefined) return prev;
                                const next = { ...prev };
                                delete next[cat.id];
                                return next;
                              });
                              handleCategoryChange(cat.id, String(rounded));
                            };

                            const scanReceiptIntoNoteDraft = (file: Blob) => {
                              setScanningNoteCatId(cat.id);
                              setNoteScanMessage('Đang đọc ảnh hóa đơn...');
                              void scanReceiptImage({
                                file,
                                onProgress: (info) => {
                                  setNoteScanMessage(info.message);
                                },
                              })
                                .then(({ result }) => {
                                  const oneLine = result.formattedNote.replace(/\n+/g, ' ');
                                  setNoteDraft((prev) =>
                                    prev.trim() ? `${prev.trim()} · ${oneLine}` : oneLine
                                  );
                                  setNoteScanMessage(null);
                                })
                                .catch((err) => {
                                  setNoteScanMessage((err as Error)?.message || 'Không đọc được ảnh.');
                                })
                                .finally(() => {
                                  setScanningNoteCatId(null);
                                });
                            };

                            const noteAnalysis = (isEditingNote || savedNote)
                              ? analyzeNoteMoney(isEditingNote ? noteDraft : savedNote)
                              : null;
                            const suggestedNoteTotal = noteAnalysis && noteAnalysis.shouldSuggestInlineExpense
                              ? (noteAnalysis.hasNegativeOnly
                                  ? noteAnalysis.expenseAbsMillion
                                  : Math.max(0, noteAnalysis.netMillion))
                              : 0;
                            const isNoteTotalApplied =
                              suggestedNoteTotal > 0 &&
                              !isCatFilled &&
                              roundMillion(categories[cat.id] ?? 0) === suggestedNoteTotal;

                            const isMissingCat = missingCategoryIds.has(cat.id);
                            const isHighlighted = highlightedCatId === cat.id;

                            return (
                              <div
                                key={cat.id}
                                id={`expense-cat-${cat.id}`}
                                className={`flex flex-col md:flex-row md:items-center justify-between gap-2.5 p-2.5 sm:p-3 rounded-xl border transition ${
                                  isHighlighted
                                    ? 'bg-amber-50 border-family-accent ring-2 ring-family-accent/35 shadow-sm'
                                    : isMissingCat
                                      ? 'bg-amber-50/55 border-amber-300/75 hover:bg-amber-50/90 hover:border-family-accent/50 shadow-2xs'
                                      : 'bg-stone-50/40 md:bg-transparent hover:bg-white border-stone-100 md:border-transparent hover:border-family-accent/15 hover:shadow-2xs'
                                }`}
                              >
                                <div className="flex-1 min-w-0 space-y-1">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-xs sm:text-sm font-semibold text-family-text">{cat.name}</span>
                                    {isMissingCat && (
                                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-200/80 text-amber-900 border border-amber-300/70">
                                        Mới — cần nhập
                                      </span>
                                    )}
                                    {!isEditingNote && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingNoteCatId(cat.id);
                                          setNoteDraft(savedNote);
                                        }}
                                        title={savedNote ? 'Sửa ghi chú chi tiêu tháng này' : 'Thêm ghi chú chi tiêu (đồng bộ Cloud)'}
                                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] transition-colors cursor-pointer ${
                                          savedNote
                                            ? 'text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200/70'
                                            : 'text-stone-300 hover:text-amber-600 hover:bg-amber-50/70'
                                        }`}
                                      >
                                        <StickyNote className="w-3 h-3" />
                                        {savedNote && <span className="font-semibold">Ghi chú</span>}
                                      </button>
                                    )}
                                  </div>
                                  {cat.note && <div className="text-[11px] text-family-textMuted line-clamp-2">{cat.note}</div>}
                                  {savedNote && !isEditingNote && (
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingNoteCatId(cat.id);
                                          setNoteDraft(savedNote);
                                        }}
                                        className="inline-flex items-start gap-1.5 text-left px-2.5 py-1 rounded-lg bg-[#fef7d6]/80 hover:bg-[#fef7d6] border border-[#f3e19c] text-[11px] text-[#574212] font-medium transition-colors cursor-pointer max-w-full"
                                        title="Nhấn để chỉnh sửa ghi chú"
                                      >
                                        <StickyNote className="w-3 h-3 text-amber-600 shrink-0 mt-0.5" />
                                        <span className="break-words">{savedNote}</span>
                                      </button>
                                      {suggestedNoteTotal > 0 && (
                                        <button
                                          type="button"
                                          onClick={() => { applyNoteTotalToSpent(suggestedNoteTotal); }}
                                          className={`min-h-[32px] sm:min-h-0 inline-flex items-center gap-1 px-2.5 py-1 sm:px-2 sm:py-1 rounded-lg text-[11px] sm:text-[10px] font-bold border transition-colors cursor-pointer ${
                                            isNoteTotalApplied
                                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                              : 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-800'
                                          }`}
                                          title="Gợi ý tính tổng từ ghi chú · Bấm để điền trực tiếp vào ô Thực tế (triệu)"
                                        >
                                          <Calculator className="w-3 h-3 shrink-0" />
                                          <span>
                                            {isNoteTotalApplied
                                              ? `Đã điền ${formatTableMoneyVNDMillion(suggestedNoteTotal)}`
                                              : `Gợi ý tổng ${formatTableMoneyVNDMillion(suggestedNoteTotal)} · Điền`}
                                          </span>
                                        </button>
                                      )}
                                    </div>
                                  )}
                                  {isEditingNote && (
                                    <div className="space-y-1.5 pt-1">
                                      <input
                                        ref={noteReceiptInputRef}
                                        type="file"
                                        accept="image/*"
                                        capture="environment"
                                        aria-label="Quét hóa đơn vào ghi chú chi tiêu"
                                        className="sr-only"
                                        onChange={(e) => {
                                          const file = e.target.files?.[0];
                                          e.target.value = '';
                                          if (file) scanReceiptIntoNoteDraft(file);
                                        }}
                                      />
                                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5">
                                        <input
                                          type="text"
                                          value={noteDraft}
                                          onChange={(e) => { setNoteDraft(e.target.value); }}
                                          onPaste={(e) => {
                                            const items = Array.from(e.clipboardData?.items || []);
                                            const imageFile = items.find((it) => it.type.startsWith('image/'))?.getAsFile();
                                            if (!imageFile) return;
                                            e.preventDefault();
                                            scanReceiptIntoNoteDraft(imageFile);
                                          }}
                                          onKeyDown={(e) => {
                                            if (e.nativeEvent.isComposing) return;
                                            if (e.key === 'Enter') {
                                              e.preventDefault();
                                              handleSaveCategoryNote(noteDraft);
                                            } else if (e.key === 'Escape') {
                                              setEditingNoteCatId(null);
                                              setNoteScanMessage(null);
                                            }
                                          }}
                                          placeholder="Ghi chú hoặc dán/chụp ảnh hóa đơn (VD: 7.21 triệu thẻ TD)..."
                                          autoFocus
                                          className="flex-1 min-w-[180px] h-10 sm:h-8 px-2.5 rounded-lg bg-[#fef7d6]/70 focus:bg-white border border-amber-300 text-base sm:text-xs text-family-text placeholder:text-amber-800/45 focus:outline-none focus:ring-2 focus:ring-amber-400/30"
                                        />
                                        <button
                                          type="button"
                                          disabled={scanningNoteCatId === cat.id}
                                          onClick={() => { noteReceiptInputRef.current?.click(); }}
                                          className="h-10 sm:h-8 min-w-[40px] sm:min-w-0 px-2.5 sm:px-2 rounded-lg bg-amber-100/90 hover:bg-amber-200/80 border border-amber-300 text-amber-900 text-xs sm:text-[11px] inline-flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-50"
                                          title="Chụp/chọn ảnh hóa đơn để đọc tự động"
                                          aria-label="Quét ảnh hóa đơn vào ghi chú"
                                        >
                                          {scanningNoteCatId === cat.id ? (
                                            <Loader2 className="w-4 h-4 sm:w-3.5 sm:h-3.5 animate-spin" />
                                          ) : (
                                            <Camera className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                                          )}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const stamp = formatTimestampInsertText();
                                            setNoteDraft((prev) =>
                                              prev.trim() ? `${prev.trim()} (${stamp}) ` : `${stamp} `
                                            );
                                          }}
                                          className="h-10 sm:h-8 min-w-[40px] sm:min-w-0 px-2.5 sm:px-2 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs sm:text-[11px] inline-flex items-center justify-center cursor-pointer shrink-0"
                                          title="Chèn ngày giờ hiện tại"
                                          aria-label="Chèn ngày giờ vào ghi chú chi tiêu"
                                        >
                                          <Clock className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setNoteScanMessage(null);
                                            handleSaveCategoryNote(noteDraft);
                                          }}
                                          className="h-10 sm:h-8 min-w-[40px] sm:min-w-0 px-3 sm:px-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer shrink-0"
                                          title="Lưu ghi chú lên Cloud"
                                          aria-label="Lưu ghi chú"
                                        >
                                          <Check className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setNoteScanMessage(null);
                                            setEditingNoteCatId(null);
                                          }}
                                          className="h-10 sm:h-8 min-w-[40px] sm:min-w-0 px-2.5 sm:px-2 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-600 text-xs sm:text-[11px] inline-flex items-center justify-center cursor-pointer shrink-0"
                                          title="Đóng"
                                          aria-label="Đóng chỉnh sửa ghi chú"
                                        >
                                          <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                                        </button>
                                      </div>
                                      {noteScanMessage && (
                                        <div role="status" aria-live="polite" className="text-[11px] font-medium text-amber-800">
                                          {noteScanMessage}
                                        </div>
                                      )}
                                      {suggestedNoteTotal > 0 && (
                                        <div className="flex items-center gap-2 flex-wrap">
                                          <span className="inline-flex items-center gap-1 text-xs sm:text-[11px] font-semibold text-amber-800">
                                            <Calculator className="w-3.5 h-3.5 sm:w-3 sm:h-3 shrink-0" />
                                            Gợi ý tổng: {formatTableMoneyVNDMillion(suggestedNoteTotal)}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              applyNoteTotalToSpent(suggestedNoteTotal);
                                              handleSaveCategoryNote(noteDraft);
                                            }}
                                            className="min-h-[34px] sm:min-h-0 px-2.5 py-1 sm:px-2 sm:py-0.5 rounded-lg sm:rounded-md bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-[10px] font-bold cursor-pointer transition-colors"
                                          >
                                            Điền {suggestedNoteTotal} & Lưu
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  )}
                                  {eventImpact && (
                                    <div className="text-[11px] text-orange-600/80 font-medium mt-0.5 flex items-center gap-1">
                                      <WarningBox message={`Cộng ${eventImpact.total} triệu từ sự kiện: ${eventImpact.names.join(', ')}`} type="warning" />
                                    </div>
                                  )}
                                </div>
                                <div className="w-full md:w-auto flex items-center justify-between md:justify-end gap-4 pt-1.5 md:pt-0 border-t border-stone-200/50 md:border-0 shrink-0">
                                  <div className="flex flex-col items-start md:items-end justify-center">
                                    <span className="text-[9px] uppercase font-bold text-family-textMuted tracking-wider">Phân bổ</span>
                                    <span className="text-xs sm:text-sm font-bold text-family-textMuted">{formatTableMoneyVNDMillion(budget)}</span>
                                  </div>
                                  <div className="min-w-[132px] flex flex-col items-end">
                                    <span className="text-[9px] uppercase font-bold text-family-textMuted tracking-wider mb-1">
                                      Thực tế (triệu)
                                    </span>
                                    <div className="relative w-full flex flex-col gap-1 items-end">
                                      <div className="flex items-center gap-1.5 w-full justify-end">
                                        <button 
                                          type="button" 
                                          onClick={handleToggleCatFilled}
                                          title={isCatFilled ? "Bỏ dùng hết" : "Dùng hết mức phân bổ (tự động khớp khi cập nhật NS)"}
                                          className={`p-1 transition-colors cursor-pointer ${isCatFilled ? 'text-emerald-500' : 'text-stone-300 hover:text-emerald-400'}`}
                                        >
                                          <CheckCircle2 className="w-4 h-4" />
                                        </button>
                                        <div className="relative w-[94px]">
                                          <Input 
                                            id={`expense-input-${cat.id}`}
                                            type="number"
                                            inputMode="decimal"
                                            min="0"
                                            step="any"
                                            value={
                                              isCatFilled
                                                ? roundedBudget
                                                : expenseDrafts[cat.id] !== undefined
                                                  ? expenseDrafts[cat.id]
                                                  : categories[cat.id] === undefined
                                                    ? ''
                                                    : roundMillion(categories[cat.id])
                                            }
                                            onChange={(e) => {
                                              const raw = e.target.value;
                                              setExpenseDrafts(prev => ({ ...prev, [cat.id]: raw }));
                                              if (raw.trim() === '') {
                                                handleCategoryChange(cat.id, '0');
                                                return;
                                              }
                                              const parsed = parseNonNegativeDecimal(raw);
                                              handleCategoryChange(cat.id, String(parsed));
                                            }}
                                            onBlur={() => {
                                              setExpenseDrafts(prev => {
                                                if (prev[cat.id] === undefined) return prev;
                                                const next = { ...prev };
                                                delete next[cat.id];
                                                return next;
                                              });
                                            }}
                                            placeholder="0"
                                            className={`text-right font-bold w-full h-8 px-2 text-xs sm:text-sm ${isOver ? 'border-red-500 text-red-600 focus-visible:ring-red-500' : (isCatFilled ? 'text-emerald-600 bg-emerald-50/50' : 'text-family-accent')}`}
                                            disabled={isSettled || isCatFilled}
                                            title={eventImpact ? `Chi phí gốc (chưa tính ${eventImpact.total} triệu từ sự kiện)` : undefined}
                                          />
                                        </div>
                                        {eventImpact && (
                                          <div className="text-sm font-bold text-orange-600 whitespace-nowrap pl-1" title={`Từ sự kiện: ${eventImpact.names.join(', ')}`}>
                                            + {formatTableMoneyVNDMillion(eventImpact.total)}
                                          </div>
                                        )}
                                      </div>
                                      
                                      {/* Total display and Validation */}
                                      <div className="flex flex-col items-end w-full">
                                        {isOver && !eventImpact && <span className="text-[9px] text-red-500 font-bold whitespace-nowrap">Vượt mức!</span>}
                                        {eventImpact && (
                                          <div className="text-[11px] text-orange-600 font-bold whitespace-nowrap mt-0.5">
                                            = {formatTableMoneyVNDMillion(totalCatActual)} <span className="font-medium text-orange-500/80">(Tổng)</span>
                                            {isOver && <span className="text-red-500 ml-2">Vượt mức!</span>}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              
            </CardContent>
          </Card>
        ) : (
          <Card className="flex-1 flex items-center justify-center p-12 text-center text-family-textMuted shadow-sm border border-family-accent/10">
            <div className="flex flex-col items-center">
              <Calendar className="w-12 h-12 mb-4 opacity-20" />
              <h3 className="text-lg font-bold text-family-text mb-1">Chưa chọn mốc Kế toán</h3>
              <p className="text-sm">Vui lòng chọn một mốc thời gian ở cột bên trái để bắt đầu nhập chi tiêu thường xuyên.</p>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
};
