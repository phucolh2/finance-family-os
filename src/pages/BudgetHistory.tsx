import React, { useState, useEffect } from 'react';
import { useAppContext } from '../context/AppContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { WarningBox } from '../components/ui/WarningBox';
import { Trash2, Plus, Save, BarChart2, Check, Sliders, AlertTriangle, Sparkles, PieChart as PieChartIcon } from 'lucide-react';
import type { BudgetTreeNode } from '../types/budget';
import { BudgetVersionCompareChart } from '../components/budget/BudgetVersionCompareChart';
import { BudgetHistoryTrendChart } from '../components/budget/BudgetHistoryTrendChart';
import { BudgetDetailedList } from '../components/budget/BudgetDetailedList';
import { BudgetDonutChart } from '../components/budget/BudgetDonutChart';
import { BudgetRadarChart } from '../components/budget/BudgetRadarChart';
import { BudgetTreeNodeRow } from '../components/budget/BudgetTreeNodeRow';
import { rebuildTreeFromFlatRatios } from '../engines/budgetEngine';
import { DEFAULT_BUDGET_TREE, DEFAULT_FAMILY_PROFILE, DEFAULT_ASSUMPTIONS } from '../data/defaultInputs';
import { ObservationControls } from '../components/ui/ObservationControls';
import { PageHeader } from '../components/ui/PageHeader';
import { HelpTooltip } from '../components/ui/HelpTooltip';
import { MoMDeltaBadge } from '../components/ui/MoMDeltaBadge';
import { SmartAllocationAdvisorModal } from '../components/ui/SmartAllocationAdvisorModal';
import { createAdvisorSnapshot } from '../engines/SmartAllocationAdvisor';
import { runProjection } from '../engines/projectionEngine';
import {
  computeReportPercent,
  convertTreeToAmountMode,
  isAmountModeSchedule,
  isValidBase,
  resolveActiveNodeAmount,
  resolveDisplayNodeAmount,
  roundMillion,
  roundRatio,
  sumActiveGroupsAmount,
  syncTreeReportRatios,
} from '../utils/budgetAmount';
import { formatTableMoneyVNDMillion } from '../utils/format';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import type { DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable';

export const BudgetHistory: React.FC = () => {
  const { 
    state, 
    addBudgetScheduleItem, 
    updateBudgetScheduleItem, 
    deleteBudgetScheduleItem, 
    selectedPeriodKey,
  } = useAppContext();

  // Sort schedule items by date
  const sortedHistory = [...(state.budgetSchedule || [])].sort((a, b) => {
    if (a.effectiveYear !== b.effectiveYear) {
      return a.effectiveYear - b.effectiveYear;
    }
    return a.effectiveMonth - b.effectiveMonth;
  });

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const nowRef = new Date();
  const currentMonthPeriodKey = `${nowRef.getFullYear()}-${String(nowRef.getMonth() + 1).padStart(2, '0')}`;
  const effectiveObservedKey =
    selectedPeriodKey ||
    (state.resolvedMonthlyDbMap?.[currentMonthPeriodKey]
      ? currentMonthPeriodKey
      : state.resolvedMonthlyDb?.[0]?.periodKey || undefined);

  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(() => {
    if (effectiveObservedKey && sortedHistory.length > 0) {
      const [y, m] = effectiveObservedKey.split('-').map(Number);
      const pastOrActive = sortedHistory.filter(
        (item) => item.effectiveYear < y || (item.effectiveYear === y && item.effectiveMonth <= m)
      );
      if (pastOrActive.length > 0) {
        return pastOrActive[pastOrActive.length - 1].id;
      }
    }
    return sortedHistory.length > 0 ? sortedHistory[0].id : null;
  });

  const activeVersion = sortedHistory.find(item => item.id === selectedVersionId) || sortedHistory[0];

  // Workspace Tabs: charts (BI visual analysis, default) vs editor (inputs & trees), persisted across reloads
  const [workspaceTab, setWorkspaceTabState] = useState<'editor' | 'charts'>(() => {
    try {
      return localStorage.getItem('budget_workspace_tab') === 'editor' ? 'editor' : 'charts';
    } catch {
      return 'charts';
    }
  });
  const setWorkspaceTab = (tab: 'editor' | 'charts') => {
    setWorkspaceTabState(tab);
    try {
      localStorage.setItem('budget_workspace_tab', tab);
    } catch {
      /* ignore */
    }
  };

  // Workspace Local States (bound to active version)
  const [rootGroups, setRootGroups] = useState<BudgetTreeNode[]>([]);
  const [editMonth, setEditMonth] = useState<number>(1);
  const [editYear, setEditYear] = useState<number>(2028);
  const [editNote, setEditNote] = useState<string>('');
  const [editBaseAmount, setEditBaseAmount] = useState<number | ''>('');
  
  // Find the real resolved income at the active milestone month using O(1) index map
  const activeVersionKey = activeVersion 
    ? `${activeVersion.effectiveYear}-${String(activeVersion.effectiveMonth).padStart(2, '0')}`
    : (effectiveObservedKey || '2026-10');
  const previewPeriodKey = workspaceTab === 'charts' && effectiveObservedKey 
    ? effectiveObservedKey 
    : activeVersionKey;
  const activeDbItem = state.resolvedMonthlyDbMap?.[previewPeriodKey];
  const actualIncome = activeDbItem ? activeDbItem.income : 80;
  const activeVersionDbIncome = state.resolvedMonthlyDbMap?.[activeVersionKey]?.income ?? actualIncome;
  const activeVersionAnchorBase =
    activeVersion?.allocationBaseAmount && activeVersion.allocationBaseAmount > 0
      ? activeVersion.allocationBaseAmount
      : activeVersionDbIncome;
  const allocationBase = activeVersion?.allocationBaseAmount && activeVersion.allocationBaseAmount > 0 
    ? activeVersion.allocationBaseAmount 
    : actualIncome;

  // Mọi thao tác nhập liệu dùng Số tiền tuyệt đối (triệu VND); % chỉ dùng để tính Report.
  const liveBase = typeof editBaseAmount === 'number' && editBaseAmount > 0 ? editBaseAmount : actualIncome;
  const hasReportBase = isValidBase(liveBase);
  const isCustomBudgetCap = typeof editBaseAmount === 'number' && editBaseAmount > 0;
  const [formError, setFormError] = useState<string | null>(null);

  // Preceding milestone as absolute-amount reference for the active edited version
  const activeVersionIdx = activeVersion ? sortedHistory.findIndex(v => v.id === activeVersion.id) : -1;
  const prevMilestone = activeVersionIdx > 0 ? sortedHistory[activeVersionIdx - 1] : null;
  const prevMilestoneRefMap: Record<string, number> = (() => {
    const map: Record<string, number> = {};
    if (!prevMilestone) return map;
    const prevKey = `${prevMilestone.effectiveYear}-${String(prevMilestone.effectiveMonth).padStart(2, '0')}`;
    const prevIncome = state.resolvedMonthlyDbMap?.[prevKey]?.income ?? actualIncome;
    const prevAnchor =
      prevMilestone.allocationBaseAmount && prevMilestone.allocationBaseAmount > 0
        ? prevMilestone.allocationBaseAmount
        : prevIncome;
    const prevGroupsRaw =
      prevMilestone.rootGroups && prevMilestone.rootGroups.length > 0
        ? prevMilestone.rootGroups
        : prevMilestone.ratios && prevMilestone.ratios.length > 0
          ? rebuildTreeFromFlatRatios(prevMilestone.ratios)
          : [];
    const prevNormalized = convertTreeToAmountMode(prevGroupsRaw, prevAnchor);
    const indexNodes = (nodes: BudgetTreeNode[]) => {
      nodes.forEach((n) => {
        map[n.id] = resolveDisplayNodeAmount(n, prevAnchor);
        if (n.children) indexNodes(n.children);
      });
    };
    indexNodes(prevNormalized);
    return map;
  })();
  const prevMilestoneTotal = prevMilestone
    ? (() => {
        const prevKey = `${prevMilestone.effectiveYear}-${String(prevMilestone.effectiveMonth).padStart(2, '0')}`;
        const prevIncome = state.resolvedMonthlyDbMap?.[prevKey]?.income ?? actualIncome;
        const prevAnchor =
          prevMilestone.allocationBaseAmount && prevMilestone.allocationBaseAmount > 0
            ? prevMilestone.allocationBaseAmount
            : prevIncome;
        const prevGroupsRaw =
          prevMilestone.rootGroups && prevMilestone.rootGroups.length > 0
            ? prevMilestone.rootGroups
            : prevMilestone.ratios && prevMilestone.ratios.length > 0
              ? rebuildTreeFromFlatRatios(prevMilestone.ratios)
              : [];
        return sumActiveGroupsAmount(convertTreeToAmountMode(prevGroupsRaw, prevAnchor), prevAnchor);
      })()
    : 0;

  // New version creator state
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  
  React.useEffect(() => {
    setIsCreatingNew(false);
    if (selectedPeriodKey) {
      const [y, m] = selectedPeriodKey.split('-').map(Number);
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
  }, [selectedPeriodKey]);
  const [newMonth, setNewMonth] = useState<number>(10);
  const [newYear, setNewYear] = useState<number>(2027);
  const [newNote, setNewNote] = useState<string>('');
  const [newBaseAmount, setNewBaseAmount] = useState<number | ''>('');

  // AI Advisor Modal states
  const [isAdvisorOpen, setIsAdvisorOpen] = useState(false);
  const [advisorSnapshot, setAdvisorSnapshot] = useState<any>(null);

  const handleOpenAiAdvisor = () => {
    const periodKey = `${editYear}-${String(editMonth).padStart(2, '0')}`;
    const proj = runProjection({
      profile: state.profile || DEFAULT_FAMILY_PROFILE,
      incomeSchedule: state.incomeSchedule || [],
      budgetSchedule: state.budgetSchedule || [],
      lifeStages: state.lifeStages || [],
      lifeEvents: state.lifeEvents || [],
      assets: state.assets || [],
      assumptions: state.assumptions || DEFAULT_ASSUMPTIONS,
      investmentDeals: state.investmentDeals || [],
      savingsDeposits: state.savingsDeposits || [],
      sinkingFunds: state.sinkingFunds || [],
      debts: state.debts || [],
      fundTransfers: state.fundTransfers || [],
      expenseSchedule: state.expenseSchedule || [],
    });
    setAdvisorSnapshot(createAdvisorSnapshot(state, proj, periodKey));
    setIsAdvisorOpen(true);
  };

  const handleApplyAiRatiosToEditor = (_targetRatios: Record<string, number>) => {
    const baseForAi = hasReportBase ? liveBase : 80;
    const nextGroups = rootGroups.map(group => {
      const gName = group.name.toLowerCase();
      const gId = (group.groupId || '').toLowerCase();
      let r = group.ratioPercent;

      if (gName.includes('cần thiết') || gName.includes('nhà cửa') || gId.includes('housing')) {
        r = 25.0;
      } else if (gName.includes('yêu thương') || gName.includes('kết nối') || gId.includes('family')) {
        r = 7.0;
      } else if (gName.includes('không cần thiết') || gName.includes('tận hưởng') || gId.includes('wants')) {
        r = 5.5;
      } else if (gName.includes('học tập')) {
        r = 1.5;
      } else if (gName.includes('bé') || gName.includes('con') || gId.includes('baby')) {
        r = 10.0;
      } else if (gName.includes('dự phòng') || gId.includes('safety')) {
        r = 7.5;
      } else if (gName.includes('tiết kiệm') || gId.includes('saving')) {
        r = 2.5;
      } else if (gName.includes('đầu tư') || gId.includes('invest')) {
        r = 41.0;
      }

      const nextAmt = roundMillion((baseForAi * r) / 100);
      return {
        ...group,
        fixedAmount: nextAmt,
        ratioPercent: r
      };
    });

    setRootGroups(nextGroups);
    setEditNote(prev => prev ? `${prev} (AI gợi ý 4 Trụ Cột)` : 'Cấu trúc 4 Trụ Cột Hạnh Phúc do AI gợi ý');
  };

  // Expanded groups in tree editor
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    group_housing_basic: true,
    group_future_investing: true,
    group_safety_reserve: true,
    group_family_experience: true,
    group_health_growth: true,
  });

  // Sync workspace state when active version changes (converting legacy % items to fixedAmount anchored to their own milestone base)
  useEffect(() => {
    if (activeVersion) {
      setEditMonth(activeVersion.effectiveMonth);
      setEditYear(activeVersion.effectiveYear);
      setEditNote(activeVersion.note || '');
      setEditBaseAmount(activeVersion.allocationBaseAmount || '');

      const rawTree =
        activeVersion.rootGroups && activeVersion.rootGroups.length > 0
          ? activeVersion.rootGroups
          : activeVersion.ratios && activeVersion.ratios.length > 0
            ? rebuildTreeFromFlatRatios(activeVersion.ratios)
            : DEFAULT_BUDGET_TREE;

      setRootGroups(convertTreeToAmountMode(rawTree, activeVersionAnchorBase));
      setFormError(null);
    }
  }, [activeVersion?.id]);

  const handleAddRootGroup = () => {
    const newGroup: BudgetTreeNode = {
      id: `group_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      parentId: null,
      level: 0,
      nodeType: 'group',
      groupId: `custom_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      name: 'Nhóm phân bổ mới',
      ratioPercent: 0,
      fixedAmount: 0,
      isActive: true,
      sortOrder: rootGroups.length + 1,
      classification: 'expense',
      children: []
    };
    setRootGroups([...rootGroups, newGroup]);
    setExpandedGroups((prev) => ({ ...prev, [newGroup.id]: true }));
  };

  const handleToggleExpand = (groupId: string) => {
    setExpandedGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }));
  };

  const handleUpdateNode = (id: string, fields: Partial<BudgetTreeNode>) => {
    const updateRecursive = (nodes: BudgetTreeNode[]): BudgetTreeNode[] => {
      return nodes.map((node) => {
        if (node.id === id) {
          const updatedNode = { ...node, ...fields };
          const parentFixed = fields.fixedAmount;

          if (node.nodeType === 'group' && parentFixed !== undefined && node.children && node.children.length > 0) {
            const activeChildren = node.children.filter(c => c.isActive);
            if (activeChildren.length > 0) {
              const originalChildrenSum = activeChildren.reduce(
                (sum, c) => sum + resolveDisplayNodeAmount(c, liveBase),
                0
              );

              if (originalChildrenSum > 0) {
                let runningSum = 0;
                let seenActive = 0;
                updatedNode.children = node.children.map((child) => {
                  if (!child.isActive) return child;
                  seenActive += 1;
                  const childCurr = resolveDisplayNodeAmount(child, liveBase);
                  const nextChildAmt =
                    seenActive === activeChildren.length
                      ? Math.max(0, roundMillion(parentFixed - runningSum))
                      : roundMillion((childCurr / originalChildrenSum) * parentFixed);
                  runningSum += nextChildAmt;
                  return {
                    ...child,
                    fixedAmount: nextChildAmt,
                    ratioPercent: hasReportBase ? computeReportPercent(nextChildAmt, liveBase) : child.ratioPercent,
                  };
                });
              } else {
                const equalShare = roundMillion(parentFixed / activeChildren.length);
                let runningSum = 0;
                let seenActive = 0;
                updatedNode.children = node.children.map((child) => {
                  if (!child.isActive) return child;
                  seenActive += 1;
                  const share =
                    seenActive === activeChildren.length
                      ? Math.max(0, roundMillion(parentFixed - runningSum))
                      : equalShare;
                  runningSum += share;
                  return {
                    ...child,
                    fixedAmount: share,
                    ratioPercent: hasReportBase ? computeReportPercent(share, liveBase) : child.ratioPercent,
                  };
                });
              }
            }
          }
          return updatedNode;
        }

        if (node.children && node.children.length > 0) {
          const updatedChildren = updateRecursive(node.children);
          const hasChildChange = node.children.some(
            (c, idx) =>
              c.fixedAmount !== updatedChildren[idx].fixedAmount ||
              c.ratioPercent !== updatedChildren[idx].ratioPercent ||
              c.isActive !== updatedChildren[idx].isActive
          );
          if (hasChildChange && node.nodeType === 'group') {
            const activeChildren = updatedChildren.filter(c => c.isActive);
            const childrenAmtSum = roundMillion(
              activeChildren.reduce((sum, c) => sum + resolveDisplayNodeAmount(c, liveBase), 0)
            );
            return {
              ...node,
              children: updatedChildren,
              fixedAmount: childrenAmtSum,
              ratioPercent: hasReportBase ? computeReportPercent(childrenAmtSum, liveBase) : node.ratioPercent,
            };
          }

          return { ...node, children: updatedChildren };
        }
        return node;
      });
    };

    setRootGroups(updateRecursive(rootGroups));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const activeId = active.id as string;
    const overId = over.id as string;

    let activeParentId: string | null = null;
    let overParentId: string | null = null;
    let isActiveRoot = false;
    let isOverRoot = false;

    rootGroups.forEach(g => {
      if (g.id === activeId) isActiveRoot = true;
      if (g.id === overId) isOverRoot = true;
      if (g.children?.some(c => c.id === activeId)) activeParentId = g.id;
      if (g.children?.some(c => c.id === overId)) overParentId = g.id;
    });

    if (isActiveRoot && isOverRoot) {
      const oldIndex = rootGroups.findIndex(g => g.id === activeId);
      const newIndex = rootGroups.findIndex(g => g.id === overId);
      setRootGroups(arrayMove(rootGroups, oldIndex, newIndex));
    } else if (activeParentId && overParentId && activeParentId === overParentId) {
      const updateRecursive = (nodes: BudgetTreeNode[]): BudgetTreeNode[] => {
        return nodes.map(node => {
          if (node.id === activeParentId && node.children) {
            const oldIndex = node.children.findIndex(c => c.id === activeId);
            const newIndex = node.children.findIndex(c => c.id === overId);
            return {
              ...node,
              children: arrayMove(node.children, oldIndex, newIndex)
            };
          }
          if (node.children && node.children.length > 0) {
            return { ...node, children: updateRecursive(node.children) };
          }
          return node;
        });
      };
      setRootGroups(updateRecursive(rootGroups));
    }
  };

  const handleDeleteNode = (id: string) => {
    const deleteRecursive = (nodes: BudgetTreeNode[]): BudgetTreeNode[] => {
      return nodes
        .filter((n) => n.id !== id)
        .map((node) => {
          if (node.children && node.children.length > 0) {
            return { ...node, children: deleteRecursive(node.children) };
          }
          return node;
        });
    };

    const nextGroups = deleteRecursive(rootGroups);

    const finalGroups = nextGroups.map((group) => {
      if (group.children && group.children.length > 0) {
        const activeChildren = group.children.filter((c) => c.isActive);
        const childrenAmtSum = roundMillion(
          activeChildren.reduce((sum, c) => sum + resolveDisplayNodeAmount(c, liveBase), 0)
        );
        return {
          ...group,
          fixedAmount: childrenAmtSum,
          ratioPercent: hasReportBase ? computeReportPercent(childrenAmtSum, liveBase) : group.ratioPercent,
        };
      }
      return group;
    });

    setRootGroups(finalGroups);
  };

  const handleAddChild = (parentId: string) => {
    const addRecursive = (nodes: BudgetTreeNode[]): BudgetTreeNode[] => {
      return nodes.map((node) => {
        if (node.id === parentId) {
          const children = node.children || [];
          const newChild: BudgetTreeNode = {
            id: `item_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            parentId: parentId,
            level: 1,
            nodeType: 'item',
            groupId: node.groupId,
            name: 'Hạng mục mới',
            ratioPercent: 0,
            fixedAmount: 0,
            isActive: true,
            sortOrder: children.length + 1,
          };
          return { ...node, children: [...children, newChild] };
        }
        if (node.children && node.children.length > 0) {
          return { ...node, children: addRecursive(node.children) };
        }
        return node;
      });
    };

    setRootGroups(addRecursive(rootGroups));
    setExpandedGroups((prev) => ({ ...prev, [parentId]: true }));
  };

  const handleSaveChanges = () => {
    if (!activeVersion) {
      setFormError('Không tìm thấy mốc ngân sách để cập nhật.');
      return;
    }
    if (state.profile?.lockedUntilPeriod && `${editYear}-${String(editMonth).padStart(2, '0')}` <= state.profile.lockedUntilPeriod) {
      setFormError(`Không thể lưu. Tháng ${editMonth}/${editYear} đã bị chốt sổ.`);
      return;
    }
    if (editMonth < 1 || editMonth > 12) {
      setFormError('Tháng hiệu lực phải từ 1 đến 12.');
      return;
    }
    if (editYear < 2026 || editYear > 2060) {
      setFormError('Năm hiệu lực phải từ 2026 đến 2060.');
      return;
    }

    const syncedGroups = syncTreeReportRatios(rootGroups, liveBase);
    updateBudgetScheduleItem({
      id: activeVersion.id,
      effectiveMonth: editMonth,
      effectiveYear: editYear,
      note: editNote,
      allocationBaseAmount: editBaseAmount === '' ? undefined : editBaseAmount,
      allocationMode: 'amount',
      rootGroups: syncedGroups,
    });
    setRootGroups(syncedGroups);
    setFormError(null);
  };

  const handleCreateNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (newMonth < 1 || newMonth > 12) {
      setFormError('Tháng hiệu lực phải từ 1 đến 12.');
      return;
    }
    if (newYear < 2026 || newYear > 2060) {
      setFormError('Năm hiệu lực phải từ 2026 đến 2060.');
      return;
    }

    // Inherit exact entered absolute amounts from the latest milestone <= (newMonth/newYear) as reference for the new month
    const priorVersions = sortedHistory.filter(
      (item) => item.effectiveYear < newYear || (item.effectiveYear === newYear && item.effectiveMonth <= newMonth)
    );
    const refVersion = priorVersions.length > 0 ? priorVersions[priorVersions.length - 1] : activeVersion;
    const refKey = refVersion ? `${refVersion.effectiveYear}-${String(refVersion.effectiveMonth).padStart(2, '0')}` : previewPeriodKey;
    const refIncome = state.resolvedMonthlyDbMap?.[refKey]?.income ?? actualIncome;
    const refAnchor =
      refVersion?.allocationBaseAmount && refVersion.allocationBaseAmount > 0
        ? refVersion.allocationBaseAmount
        : refIncome;

    const rawTemplate =
      refVersion?.rootGroups && refVersion.rootGroups.length > 0
        ? refVersion.rootGroups
        : refVersion?.ratios && refVersion.ratios.length > 0
          ? rebuildTreeFromFlatRatios(refVersion.ratios)
          : DEFAULT_BUDGET_TREE;

    // Preserves fixedAmount untouched even when budget/income increases in newYear/newMonth
    const newMonthKey = `${newYear}-${String(newMonth).padStart(2, '0')}`;
    const targetMonthIncome = state.resolvedMonthlyDbMap?.[newMonthKey]?.income ?? actualIncome;
    const targetReportBase =
      typeof newBaseAmount === 'number' && newBaseAmount > 0 ? newBaseAmount : targetMonthIncome;

    const templateFixedTree = syncTreeReportRatios(
      convertTreeToAmountMode(rawTemplate, refAnchor),
      targetReportBase
    );

    const newItem = {
      effectiveMonth: newMonth,
      effectiveYear: newYear,
      note: newNote,
      allocationBaseAmount: newBaseAmount === '' ? undefined : newBaseAmount,
      allocationMode: 'amount' as const,
      rootGroups: templateFixedTree,
    };

    addBudgetScheduleItem(newItem);
    setIsCreatingNew(false);
    setNewNote('');
    setNewBaseAmount('');
    setFormError(null);
  };

  const savedTreeStr = JSON.stringify(
    activeVersion?.rootGroups && activeVersion.rootGroups.length > 0
      ? activeVersion.rootGroups
      : (activeVersion?.ratios && activeVersion.ratios.length > 0
          ? rebuildTreeFromFlatRatios(activeVersion.ratios)
          : DEFAULT_BUDGET_TREE)
  );

  const currentTreeStr = JSON.stringify(rootGroups);

  const isDirty = activeVersion ? (
    !isAmountModeSchedule(activeVersion) ||
    editMonth !== activeVersion.effectiveMonth ||
    editYear !== activeVersion.effectiveYear ||
    editNote !== (activeVersion.note || '') ||
    editBaseAmount !== (activeVersion.allocationBaseAmount || '') ||
    currentTreeStr !== savedTreeStr
  ) : false;

  const totalAllocatedAmount = sumActiveGroupsAmount(rootGroups, liveBase);
  const totalReportPercent = hasReportBase ? computeReportPercent(totalAllocatedAmount, liveBase) : 0;
  const remainingUnallocated = roundMillion(liveBase - totalAllocatedAmount);




  return (
    <div className="space-y-6">
      {/* Top Page Header */}
      <PageHeader
        icon={<PieChartIcon className="w-5 h-5 text-cyan-600" />}
        title="Phân Bổ Ngân Sách"
        helpText="Quản lý và thay đổi tỷ lệ phần trăm phân bổ dòng tiền tại các mốc thời gian khác nhau."
        subtitle="Quản lý và trực quan hóa cơ cấu ngân sách 4 trụ cột của gia đình qua các mốc thời gian cuộc đời."
        actions={<ObservationControls />}
      />


      
      {/* Workspace tab selectors */}
      <div className="flex">
        <div className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto bg-family-bgDark/70 p-1 rounded-xl border border-family-accent/15 shrink-0">
          <button
            type="button"
            onClick={() => { setWorkspaceTab('charts'); }}
            className={`text-xs py-2 px-3 sm:px-4 rounded-lg font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
              workspaceTab === 'charts' ? 'bg-family-accent text-white shadow-2xs' : 'text-family-textMuted hover:text-family-text'
            }`}
          >
            <BarChart2 className="w-3.5 h-3.5 shrink-0" /> 1. Trực quan hóa BI
          </button>
          <button
            type="button"
            onClick={() => { setWorkspaceTab('editor'); }}
            className={`text-xs py-2 px-3 sm:px-4 rounded-lg font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
              workspaceTab === 'editor' ? 'bg-family-accent text-white shadow-2xs' : 'text-family-textMuted hover:text-family-text'
            }`}
          >
            <Sliders className="w-3.5 h-3.5 shrink-0" /> 2. Biên tập Ngân sách
          </button>
        </div>
      </div>

      {formError && <WarningBox type="danger" message={formError} />}

      {/* Creation Modal / Form - Only shown if triggered */}
      {isCreatingNew && (
        <Card className="border-family-accent/30 bg-family-bgDark/20 shadow-md">
          <CardHeader>
            <CardTitle>Thêm cột mốc ngân sách lịch sử</CardTitle>
            <CardDescription>
              Tạo mốc mới. Số tiền từng hạng mục sẽ lấy nguyên theo mốc trước làm tham chiếu, không tự phình to dù thu nhập/ngân sách tăng.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateNew} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Input
                  label="Tháng hiệu lực"
                  type="number"
                  min={1}
                  max={12}
                  value={newMonth}
                  onChange={(e) => { setNewMonth(Number(e.target.value)); }}
                  required
                />
                <Input
                  label="Năm hiệu lực"
                  type="number"
                  min={2026}
                  max={2060}
                  value={newYear}
                  onChange={(e) => { setNewYear(Number(e.target.value)); }}
                  required
                />
                <Input
                  label="Ghi chú hoàn cảnh"
                  type="text"
                  placeholder="Ví dụ: Khi sinh bé thứ 2..."
                  value={newNote}
                  onChange={(e) => { setNewNote(e.target.value); }}
                />
                <Input
                  label={
                    <span className="flex items-center gap-1">
                      Số tiền phân bổ <HelpTooltip text="Bỏ trống để dùng Toàn bộ thu nhập tháng (triệu VND, tối đa 3 số lẻ)" />
                    </span>
                  }
                  type="number"
                  step="any"
                  inputMode="decimal"
                  placeholder="Triệu VND"
                  value={newBaseAmount}
                  onChange={(e) => { setNewBaseAmount(e.target.value === '' ? '' : Number(e.target.value)); }}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => { setIsCreatingNew(false); }}>Hủy</Button>
                <Button type="submit" className="gap-2">
                  <Check className="w-4 h-4" /> Khởi tạo phiên bản
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* TAB 1: PURE FULL-WIDTH BI VISUALIZATION CENTER */}
      {workspaceTab === 'charts' && (() => {
        const isChartVersionAmountMode = isAmountModeSchedule(activeVersion);
        const calcAmounts = (groups: BudgetTreeNode[], base: number) => {
          const getAmt = (g: BudgetTreeNode) =>
            isChartVersionAmountMode
              ? resolveActiveNodeAmount(g, base)
              : (g.ratioPercent / 100) * base;
          return {
            expenseAmt: groups
              .filter(g => g.isActive && g.classification === 'expense')
              .reduce((sum, g) => sum + getAmt(g), 0),
            investmentAmt: groups
              .filter(g => g.isActive && g.classification === 'investment')
              .reduce((sum, g) => sum + getAmt(g), 0),
            savingsAmt: groups
              .filter(g => g.isActive && g.classification === 'savings')
              .reduce((sum, g) => sum + getAmt(g), 0),
            reserveAmt: groups
              .filter(g => g.isActive && (g.classification === 'debt_reserve' || !g.classification))
              .reduce((sum, g) => sum + getAmt(g), 0),
          };
        };

        const chartGroups =
          activeVersion?.rootGroups && activeVersion.rootGroups.length > 0
            ? activeVersion.rootGroups
            : rootGroups;
        const chartBase = isChartVersionAmountMode ? actualIncome : allocationBase;
        const { expenseAmt, investmentAmt, savingsAmt, reserveAmt } = calcAmounts(chartGroups, chartBase);
        const chartAllocatedTotal = roundMillion(expenseAmt + investmentAmt + savingsAmt + reserveAmt);

        // Previous month (T-1) comparison resolved from observed/preview period
        const [curY, curM] = previewPeriodKey.split('-').map(Number);
        const hasValidPeriod = Number.isFinite(curY) && Number.isFinite(curM);
        const prevM = hasValidPeriod ? (curM === 1 ? 12 : curM - 1) : 0;
        const prevY = hasValidPeriod ? (curM === 1 ? curY - 1 : curY) : 0;
        const prevKey = hasValidPeriod ? `${prevY}-${String(prevM).padStart(2, '0')}` : '';
        const prevLabel = hasValidPeriod ? `T${prevM}/${prevY}` : undefined;
        const prevDbItem = prevKey ? state.resolvedMonthlyDbMap?.[prevKey] : undefined;

        let prevComparison: {
          income: number;
          base: number;
          expenseAmt: number;
          investmentAmt: number;
          savingsAmt: number;
          reserveAmt: number;
        } | null = null;

        if (prevDbItem && sortedHistory.length > 0) {
          const pastPrevVersions = sortedHistory.filter(
            (item) => item.effectiveYear < prevY || (item.effectiveYear === prevY && item.effectiveMonth <= prevM)
          );
          const prevVersion = pastPrevVersions.length > 0 ? pastPrevVersions[pastPrevVersions.length - 1] : sortedHistory[0];
          const prevGroups: BudgetTreeNode[] = prevVersion
            ? (prevVersion.rootGroups || rebuildTreeFromFlatRatios(prevVersion.ratios || []))
            : rootGroups;
          const prevIncome = prevDbItem.income;
          const prevBase =
            prevVersion?.allocationBaseAmount && prevVersion.allocationBaseAmount > 0
              ? prevVersion.allocationBaseAmount
              : prevIncome;
          const prevAmtMode = isAmountModeSchedule(prevVersion);
          const calcPrevAmt = (g: BudgetTreeNode) =>
            prevAmtMode ? resolveActiveNodeAmount(g, prevBase) : (g.ratioPercent / 100) * prevBase;
          prevComparison = {
            income: prevIncome,
            base: prevBase,
            expenseAmt: prevGroups.filter(g => g.isActive && g.classification === 'expense').reduce((s, g) => s + calcPrevAmt(g), 0),
            investmentAmt: prevGroups.filter(g => g.isActive && g.classification === 'investment').reduce((s, g) => s + calcPrevAmt(g), 0),
            savingsAmt: prevGroups.filter(g => g.isActive && g.classification === 'savings').reduce((s, g) => s + calcPrevAmt(g), 0),
            reserveAmt: prevGroups.filter(g => g.isActive && (g.classification === 'debt_reserve' || !g.classification)).reduce((s, g) => s + calcPrevAmt(g), 0),
          };
        }

        return (
          <div className="space-y-4 sm:space-y-6 tabular-nums">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 sm:p-4 rounded-2xl border border-family-accent/15 shadow-2xs">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] text-family-textMuted uppercase font-bold tracking-wider">Kế hoạch áp dụng:</span>
                  <span className="text-sm font-extrabold text-family-accent">
                    Tháng {workspaceTab === 'charts' && effectiveObservedKey
                      ? `${effectiveObservedKey.split('-')[1]}/${effectiveObservedKey.split('-')[0]}`
                      : (activeVersion ? `${activeVersion.effectiveMonth}/${activeVersion.effectiveYear}` : '—')}
                  </span>
                </div>
                {workspaceTab === 'charts' && effectiveObservedKey && activeVersion && previewPeriodKey !== activeVersionKey ? (
                  <p className="text-[11px] text-family-textMuted mt-0.5">
                    {isChartVersionAmountMode
                      ? `Tham chiếu số tiền cố định từ mốc Tháng ${activeVersion.effectiveMonth}/${activeVersion.effectiveYear} (${formatTableMoneyVNDMillion(chartAllocatedTotal)} — không tự tăng khi thu nhập tăng).`
                      : `Kế thừa cơ cấu tỷ lệ từ mốc Tháng ${activeVersion.effectiveMonth}/${activeVersion.effectiveYear} (${activeVersion.note || 'Không có ghi chú'}).`}
                  </p>
                ) : (
                  <p className="text-[11px] text-family-textMuted mt-0.5">{activeVersion?.note || 'Không có ghi chú'}</p>
                )}
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-4 pt-2 sm:pt-0 border-t sm:border-t-0 border-family-accent/10">
                {activeVersion?.allocationBaseAmount && activeVersion.allocationBaseAmount > 0 && (
                  <div>
                    <span className="text-[10px] text-amber-700 uppercase font-bold tracking-wider block">Gốc phân bổ</span>
                    <span className="text-base sm:text-lg font-extrabold text-amber-700">
                      {formatTableMoneyVNDMillion(allocationBase)}
                    </span>
                  </div>
                )}
                <div className="sm:pl-4 sm:border-l border-family-accent/15 text-right ml-auto sm:ml-0">
                  <span className="text-[10px] text-family-textMuted uppercase font-bold tracking-wider block">
                    {workspaceTab === 'charts' ? 'Thu nhập tháng quan sát' : 'Thu nhập thực tế mốc'}
                  </span>
                  <span className="text-base sm:text-lg font-extrabold text-family-text block">
                    {formatTableMoneyVNDMillion(actualIncome)}
                  </span>
                  <MoMDeltaBadge
                    current={actualIncome}
                    previous={prevComparison ? prevComparison.income : null}
                    prevLabel={prevLabel}
                    formatKind="money"
                    polarity="higher_good"
                    className="mt-1"
                  />
                </div>
              </div>
            </div>

            {/* KPI CARDS ROW (1 Hero + 2x2 Pillars on Mobile, 5 Columns on Desktop) */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5 sm:gap-4 stagger-grid">
              <Card className="col-span-2 md:col-span-1 bg-white border border-family-accent/15">
                <CardContent className="p-3 sm:p-4 flex sm:flex-col items-center justify-between sm:justify-center text-left sm:text-center gap-1.5">
                  <div className="flex flex-col sm:items-center">
                    <span className="text-[10px] uppercase text-family-textMuted font-bold sm:mb-0.5">
                      {activeVersion?.allocationBaseAmount ? 'Gốc Phân Bổ' : 'Thu Nhập'}
                    </span>
                    <span className="text-base sm:text-lg font-extrabold text-family-text">{formatTableMoneyVNDMillion(allocationBase)}</span>
                  </div>
                  <MoMDeltaBadge
                    current={allocationBase}
                    previous={prevComparison ? prevComparison.base : null}
                    prevLabel={prevLabel}
                    formatKind="money"
                    polarity={activeVersion?.allocationBaseAmount ? 'neutral' : 'higher_good'}
                  />
                </CardContent>
              </Card>
              <Card className="bg-rose-50/70 border border-rose-200/70">
                <CardContent className="p-3 sm:p-4 flex flex-col items-start sm:items-center justify-center sm:text-center gap-1">
                  <span className="text-[10px] uppercase text-rose-700 font-bold">Tổng Chi Phí</span>
                  <span className="text-base sm:text-lg font-extrabold text-rose-600">{formatTableMoneyVNDMillion(expenseAmt)}</span>
                  <MoMDeltaBadge
                    current={expenseAmt}
                    previous={prevComparison ? prevComparison.expenseAmt : null}
                    prevLabel={prevLabel}
                    formatKind="money"
                    polarity="lower_good"
                  />
                </CardContent>
              </Card>
              <Card className="bg-blue-50/70 border border-blue-200/70">
                <CardContent className="p-3 sm:p-4 flex flex-col items-start sm:items-center justify-center sm:text-center gap-1">
                  <span className="text-[10px] uppercase text-blue-700 font-bold">Tổng Đầu Tư</span>
                  <span className="text-base sm:text-lg font-extrabold text-blue-600">{formatTableMoneyVNDMillion(investmentAmt)}</span>
                  <MoMDeltaBadge
                    current={investmentAmt}
                    previous={prevComparison ? prevComparison.investmentAmt : null}
                    prevLabel={prevLabel}
                    formatKind="money"
                    polarity="higher_good"
                  />
                </CardContent>
              </Card>
              <Card className="bg-emerald-50/70 border border-emerald-200/70">
                <CardContent className="p-3 sm:p-4 flex flex-col items-start sm:items-center justify-center sm:text-center gap-1">
                  <span className="text-[10px] uppercase text-emerald-700 font-bold">Tổng Tiết Kiệm</span>
                  <span className="text-base sm:text-lg font-extrabold text-emerald-600">{formatTableMoneyVNDMillion(savingsAmt)}</span>
                  <MoMDeltaBadge
                    current={savingsAmt}
                    previous={prevComparison ? prevComparison.savingsAmt : null}
                    prevLabel={prevLabel}
                    formatKind="money"
                    polarity="higher_good"
                  />
                </CardContent>
              </Card>
              <Card className="bg-amber-50/70 border border-amber-200/70">
                <CardContent className="p-3 sm:p-4 flex flex-col items-start sm:items-center justify-center sm:text-center gap-1">
                  <span className="text-[10px] uppercase text-amber-800 font-bold">Tổng Dự Phòng</span>
                  <span className="text-base sm:text-lg font-extrabold text-amber-600">{formatTableMoneyVNDMillion(reserveAmt)}</span>
                  <MoMDeltaBadge
                    current={reserveAmt}
                    previous={prevComparison ? prevComparison.reserveAmt : null}
                    prevLabel={prevLabel}
                    formatKind="money"
                    polarity="neutral"
                  />
                </CardContent>
              </Card>
            </div>

            {/* CHARTS ROW (Donut & Radar) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
              <Card className="border border-family-accent/10 bg-family-bgDark/5">
                <CardHeader className="pb-2 border-b border-family-accent/5">
                  <CardTitle className="text-sm uppercase tracking-wide flex items-center gap-1.5">
                    <span>Cơ Cấu Phân Bổ</span>
                    <HelpTooltip text="Phân bổ tỷ trọng và giá trị dự kiến giữa 4 trụ cột: Chi phí, Đầu tư, Tiết kiệm và Dự phòng dựa trên thu nhập tháng quan sát." />
                  </CardTitle>
                  <CardDescription className="text-xs">Tỷ trọng Chi phí vs Đầu tư vs Tiết kiệm</CardDescription>
                </CardHeader>
                <CardContent className="min-h-[256px] pt-3">
                  <BudgetDonutChart rootGroups={chartGroups} income={chartBase} />
                </CardContent>
              </Card>
              
              <Card className="border border-family-accent/10 bg-family-bgDark/5">
                <CardHeader className="pb-2 border-b border-family-accent/5">
                  <CardTitle className="text-sm uppercase tracking-wide flex items-center gap-1.5">
                    <span>Sức Khỏe Ngân Sách</span>
                    <HelpTooltip text="Biểu đồ Radar đối chiếu tỷ lệ % report của ngân sách hiện tại với quy tắc tham chiếu 50/30/20 dựa trên thu nhập quan sát." />
                  </CardTitle>
                  <CardDescription className="text-xs">Tỷ lệ Report so với Chuẩn 50/30/20</CardDescription>
                </CardHeader>
                <CardContent className="h-64 pt-4">
                  <BudgetRadarChart rootGroups={chartGroups} income={chartBase} />
                </CardContent>
              </Card>
            </div>

            {/* Top Row: Detailed List (Full Width) */}
          <Card className="border border-family-accent/10 p-4 bg-family-bgDark/5 flex flex-col mb-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-family-accent/5 pb-3 mb-4">
              <div>
                <h4 className="font-bold text-sm text-family-text uppercase tracking-wide">
                  Chi tiết hạng mục phân bổ
                </h4>
                <p className="text-xs text-family-textMuted mt-0.5">Số tiền cố định và tỷ lệ % quy đổi để report theo thu nhập tháng quan sát</p>
              </div>
            </div>

            <div className="bg-family-bgDark/20 rounded-xl p-4 shadow-inner">
              <BudgetDetailedList rootGroups={chartGroups} income={chartBase} />
            </div>
          </Card>

          {/* Middle Row: Charts */}
          <div className="grid grid-cols-1 gap-6">
            {/* Card 2: Historical Compare Stacked Bar (%) */}
            <Card className="border border-family-accent/10 p-4 bg-family-bgDark/5 flex flex-col">
              <div className="border-b border-family-accent/5 pb-3 mb-4">
                <h4 className="font-bold text-sm text-family-text uppercase tracking-wider flex items-center gap-1.5">
                  <span>Biến động tỷ trọng qua các mốc (%)</span>
                  <HelpTooltip text="So sánh sự dịch chuyển tỷ lệ phân bổ (%) qua từng phiên bản ngân sách khi gia đình thay đổi mục tiêu theo thời gian." />
                </h4>
                <p className="text-xs text-family-textMuted mt-0.5">So sánh dịch chuyển cơ cấu tỷ trọng giữa các phiên bản</p>
              </div>
              <div className="h-80 flex items-center justify-center bg-family-bgDark/20 rounded-xl p-2 shadow-inner mt-auto">
                <BudgetVersionCompareChart schedule={state.budgetSchedule} />
              </div>
            </Card>
          </div>

          {/* Bottom Row: Full-width Trend Chart */}
          <div className="mt-6">
            {/* Card 3: Historical Cost Trend Bar Chart */}
            <Card className="border border-family-accent/10 p-4 bg-family-bgDark/5 flex flex-col w-full">
              <div className="border-b border-family-accent/5 pb-3 mb-4">
                <h4 className="font-bold text-sm text-family-text uppercase tracking-wider flex items-center gap-1.5">
                  <span>Xu hướng chi phí theo thời gian</span>
                  <HelpTooltip text="Theo dõi biến động quy mô tiền mặt thực chi hàng tháng (đơn vị: triệu VND) theo từng nhóm ngân sách xuyên suốt lịch sử." />
                </h4>
                <p className="text-xs text-family-textMuted mt-0.5">Số tiền mặt hàng tháng (Triệu VND) phân phối qua các mốc</p>
              </div>
              <div className="h-[340px] flex items-center justify-center bg-family-bgDark/20 rounded-xl p-2 shadow-inner w-full">
                <BudgetHistoryTrendChart schedule={state.budgetSchedule} resolvedMonthlyDb={state.resolvedMonthlyDb || []} />
              </div>
            </Card>
          </div>
        </div>
      )})()}

      {/* TAB 2: EDITING AND MILESTONE TREE CONFIGURATION */}
      {workspaceTab === 'editor' && (
        <div className="grid grid-cols-1 xl:grid-cols-4 gap-6 items-start">
          
          {/* Timeline Navigator Panel (with Add Milestone and Reset actions inside!) */}
          <Card className="xl:col-span-1 border border-family-accent/10 shadow-sm self-start">
            <CardHeader className="pb-3 border-b border-family-accent/5 flex flex-col gap-2">
              <div className="flex justify-between items-center">
                <CardTitle className="text-sm uppercase tracking-wider text-family-textMuted">
                  Mốc thời gian
                </CardTitle>
                <div className="flex gap-1.5">

                  <Button size="sm" onClick={() => { 
                    setIsCreatingNew(true); 
                    const now = new Date();
                    let cKey = selectedPeriodKey || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
                    if (!selectedPeriodKey && state.profile) {
                      const startYear = state.profile.planningStartYear || now.getFullYear();
                      const startMonth = state.profile.planningStartMonth || now.getMonth() + 1;
                      if (now.getFullYear() * 12 + now.getMonth() + 1 < startYear * 12 + startMonth) {
                        cKey = `${startYear}-${String(startMonth).padStart(2, '0')}`;
                      }
                    }
                    setNewYear(parseInt(cKey.split('-')[0], 10));
                    setNewMonth(parseInt(cKey.split('-')[1], 10));
                  }} className="h-7 px-2 text-[10px] gap-1" title="Tạo mốc mới">
                    <Plus className="w-3 h-3" />
                  </Button>
                </div>
              </div>
              <CardDescription className="text-[11px]">Chọn mốc để chỉnh sửa cây ngân sách con</CardDescription>
            </CardHeader>
            <CardContent className="pt-4 max-h-[500px] overflow-y-auto pr-1">
              <div className="relative border-l-2 border-family-accent/25 ml-4 pl-4 space-y-5">
                {sortedHistory.map((item) => {
                  const isSelected = item.id === selectedVersionId;
                  const itemAmountMode = isAmountModeSchedule(item);
                  const hasTree = item.rootGroups && item.rootGroups.length > 0;
                  const childRatios = hasTree ? item.rootGroups : [];
                  const itemTotal = childRatios.reduce((sum, g) => sum + (g.isActive ? g.ratioPercent : 0), 0);
                  const hasMismatch = !itemAmountMode && Math.abs(itemTotal - 100) > 0.05;
                  const itemFixedTotal = itemAmountMode ? sumActiveGroupsAmount(childRatios) : 0;

                  return (
                    <div key={item.id} className="relative group">
                      {/* Node Dot */}
                      <div 
                        onClick={() => { setSelectedVersionId(item.id); }}
                        className={`absolute -left-[25px] top-1.5 w-3.5 h-3.5 rounded-full border-2 border-family-bgDeep cursor-pointer transition duration-150 ${
                          isSelected 
                            ? 'bg-family-accent scale-125 ring-4 ring-family-accent/20' 
                            : 'bg-family-textLight hover:bg-family-accent'
                        }`}
                      />
                      
                      {/* Navigation Item card */}
                      <div 
                        onClick={() => { setSelectedVersionId(item.id); }}
                        className={`p-3 rounded-xl border cursor-pointer transition ${
                          isSelected 
                            ? 'bg-family-accent/15 border-family-accent/40 shadow-sm' 
                            : 'bg-family-bgDark/20 border-family-accent/5 hover:border-family-accent/15'
                        }`}
                      >
                        <div className="flex justify-between items-center gap-1.5">
                          <span className="text-xs font-bold text-family-text flex flex-wrap items-center gap-1">
                            Tháng {item.effectiveMonth}/{item.effectiveYear}
                            {itemAmountMode && (
                              <span className="text-[9px] text-emerald-700 bg-emerald-100/80 px-1.5 py-0.5 rounded font-bold">
                                {formatTableMoneyVNDMillion(itemFixedTotal)}
                              </span>
                            )}
                            {item.status === 'cancelled' ? (
                              <span className="text-[10px] text-red-400 bg-red-400/10 px-1.5 py-0.5 rounded">Đã hủy</span>
                            ) : item.endYear ? (
                              <span className="text-[10px] text-yellow-400 bg-yellow-400/10 px-1.5 py-0.5 rounded">Tới {item.endMonth}/{item.endYear}</span>
                            ) : null}
                          </span>
                          
                          <div className="flex items-center gap-1.5 shrink-0">
                            {hasMismatch && (
                              <span title="Mốc cũ theo % (bấm Lưu để chuyển sang Số tiền cố định)" className="inline-flex items-center">
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                              </span>
                            )}
                            {isSelected && isDirty && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSaveChanges();
                                }}
                                className="p-1 rounded-md bg-family-accent text-white hover:bg-family-accent/80 transition cursor-pointer"
                                title="Lưu thay đổi"
                              >
                                <Save className="w-3 h-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteBudgetScheduleItem(item.id);
                                if (selectedVersionId === item.id) {
                                  const remaining = sortedHistory.filter(h => h.id !== item.id);
                                  setSelectedVersionId(remaining.length > 0 ? remaining[0].id : null);
                                }
                              }}
                              disabled={sortedHistory.length <= 1}
                              className="p-1 rounded-md text-family-textMuted hover:text-red-500 hover:bg-red-500/10 transition disabled:opacity-50"
                              title="Xóa mốc"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                        <p className="text-[10px] text-family-textMuted truncate mt-1">
                          {item.note || 'Không có ghi chú'}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Right Editor Workspace Column (3/4 width) */}
          <div className="xl:col-span-3 space-y-6">
            {activeVersion ? (
              <Card className="border border-family-accent/10 shadow-md">
                
                {/* Workspace Header: Selected Milestone Title and Save actions */}
                <CardHeader className="border-b border-family-accent/10 pb-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                      <CardTitle className="text-xl font-serif flex items-center gap-2">
                        Biên tập mốc: <span className="text-family-accent">Tháng {editMonth}/{editYear}</span>
                      </CardTitle>
                      <CardDescription>
                        Nhập trực tiếp Số tiền tuyệt đối (triệu VND). Tỷ lệ % chỉ mang tính báo cáo và giữ nguyên số tiền làm tham chiếu tháng sau dù thu nhập/ngân sách tăng.
                      </CardDescription>
                    </div>
                    
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <Button
                        type="button"
                        onClick={handleOpenAiAdvisor}
                        className="gap-2 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white font-bold text-xs h-9 shadow-sm"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-amber-300" /> AI Gợi Ý Phân Bổ
                      </Button>

                      {isDirty && (
                        <Button 
                          onClick={handleSaveChanges} 
                          className="gap-2 self-start md:self-center text-xs h-9"
                        >
                          <Save className="w-4 h-4" /> Lưu thay đổi của mốc
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Settings form fields (effective date inputs moved here!) */}
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mt-4 bg-family-bgDark/35 p-4 rounded-2xl border border-family-accent/5">
                    <Input
                      label={
                        <span className="flex items-center gap-1">
                          Tháng hiệu lực <HelpTooltip text="Tháng bắt đầu áp dụng bảng số tiền ngân sách này" />
                        </span>
                      }
                      placeholder="VD: 1"
                      type="number"
                      min={1}
                      max={12}
                      value={editMonth}
                      onChange={(e) => { setEditMonth(Number(e.target.value)); }}
                    />
                    <Input
                      label="Năm hiệu lực"
                      placeholder="VD: 2026"
                      type="number"
                      min={2026}
                      max={2060}
                      value={editYear}
                      onChange={(e) => { setEditYear(Number(e.target.value)); }}
                    />
                    <Input
                      label="Ghi chú hoàn cảnh mốc"
                      placeholder="VD: Lên chức, kết hôn, đổi việc..."
                      type="text"
                      value={editNote}
                      onChange={(e) => { setEditNote(e.target.value); }}
                    />
                    <Input
                      label={
                        <span className="flex items-center gap-1">
                          Ngân sách / Gốc report <HelpTooltip text="Tùy chọn hạn mức để tính % report & dư chưa phân bổ (triệu VND). Khi con số này hoặc thu nhập tăng lên, số tiền từng hạng mục đã nhập vẫn giữ nguyên." />
                        </span>
                      }
                      placeholder="Để trống = Thu nhập"
                      type="number"
                      step="any"
                      inputMode="decimal"
                      value={editBaseAmount}
                      onChange={(e) => { setEditBaseAmount(e.target.value === '' ? '' : Number(e.target.value)); }}
                    />
                  </div>
                </CardHeader>

                <CardContent className="pt-4 space-y-3">
                  {/* Ultra-Compact Sticky Allocation & Mode Bar */}
                  <div className="sticky top-0 z-20 bg-white/96 backdrop-blur-xl border border-family-accent/20 rounded-xl px-3 py-2 shadow-family-sm space-y-1.5 tabular-nums">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] sm:text-xs font-bold text-family-text flex items-center gap-1">
                          Nhập theo:
                          <HelpTooltip text="Cơ chế Số tiền tuyệt đối (triệu VND, tối đa 3 số lẻ). Tỷ lệ % chỉ để report tham khảo. Các số đã nhập sẽ tự động giữ nguyên làm tham chiếu cho các tháng sau dù ngân sách/thu nhập tăng lên." />
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-family-accent text-white text-[11px] font-bold shadow-2xs">
                          Số tiền (triệu)
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-stone-100 text-family-textMuted text-[10px] font-semibold">
                          % chỉ để report
                        </span>
                      </div>

                      <div className="flex items-center gap-2 ml-auto flex-wrap">
                        {hasReportBase ? (
                          <div className="text-[11px] sm:text-xs text-family-textMuted text-right leading-tight">
                            <span className="hidden md:inline">
                              {isCustomBudgetCap ? 'Ngân sách' : `Thu nhập T${editMonth}/${editYear}`}:{' '}
                              <strong className="text-family-text">
                                {formatTableMoneyVNDMillion(liveBase)}
                              </strong>{' '}
                              •{' '}
                            </span>
                            <span>Đã phân bổ: </span>
                            <span className={`font-bold ${remainingUnallocated >= -0.01 ? 'text-family-text' : 'text-red-600'}`}>
                              {formatTableMoneyVNDMillion(totalAllocatedAmount)}
                            </span>
                            <span className="text-family-textMuted">
                              {' '}({roundRatio(totalReportPercent)}%)
                            </span>
                            {remainingUnallocated > 0.005 && (
                              <span className="ml-1.5 font-bold text-emerald-700">
                                · Dư chưa phân bổ: +{formatTableMoneyVNDMillion(remainingUnallocated)}
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="text-[11px] text-family-textMuted font-semibold">
                            Đã phân bổ: <strong className="text-family-text">{formatTableMoneyVNDMillion(totalAllocatedAmount)}</strong>
                          </div>
                        )}

                        {isDirty && (
                          <Button
                            size="sm"
                            onClick={handleSaveChanges}
                            className="h-7 px-2.5 text-[11px] shrink-0"
                          >
                            <Save className="w-3 h-3" /> Lưu
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="h-1 w-full bg-family-bgDark rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          remainingUnallocated < -0.01
                            ? 'bg-red-500'
                            : Math.abs(remainingUnallocated) <= 0.05
                              ? 'bg-emerald-500'
                              : 'bg-amber-500'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(0, totalReportPercent))}%` }}
                      />
                    </div>
                  </div>

                  {prevMilestone && (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-stone-50/90 border border-stone-200/80 text-[11px] text-family-textMuted">
                      <span>
                        📌 <strong>Tham chiếu từ Tháng {prevMilestone.effectiveMonth}/{prevMilestone.effectiveYear}:</strong>{' '}
                        tổng phân bổ cố định <strong>{formatTableMoneyVNDMillion(prevMilestoneTotal)}</strong> (giữ nguyên làm chuẩn khi ngân sách/thu nhập tăng).
                      </span>
                    </div>
                  )}

                  {!isAmountModeSchedule(activeVersion) && (
                    <WarningBox
                      type="info"
                      message="Mốc này đang ở cấu trúc % cũ. Hệ thống đã quy đổi sang Số tiền tuyệt đối theo mốc gốc — hãy bấm Lưu để khóa số tiền cố định qua các tháng sau."
                    />
                  )}

                  {hasReportBase && remainingUnallocated < -0.01 && (
                    <WarningBox
                      type="warning"
                      message={`Tổng số tiền đã phân bổ (${formatTableMoneyVNDMillion(totalAllocatedAmount)}) đang vượt ${formatTableMoneyVNDMillion(Math.abs(remainingUnallocated))} so với thu nhập/ngân sách (${formatTableMoneyVNDMillion(liveBase)}). Khoản vượt sẽ tính là thâm hụt dòng tiền nếu không giảm bớt.`}
                    />
                  )}

                  <div className="space-y-3">
                    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                      <SortableContext items={rootGroups.map(g => g.id)} strategy={verticalListSortingStrategy}>
                        {rootGroups.map((group) => {
                          const isExpanded = !!expandedGroups[group.id];
                          const childIds = group.children ? group.children.map(c => c.id) : [];
                          return (
                            <div key={group.id} className="space-y-2 border border-family-accent/10 rounded-2xl p-1.5 sm:p-2.5 bg-family-bgDark/15">
                              <BudgetTreeNodeRow
                                node={group}
                                onUpdate={handleUpdateNode}
                                onDelete={handleDeleteNode}
                                onAddChild={handleAddChild}
                                isExpanded={isExpanded}
                                onToggleExpand={() => { handleToggleExpand(group.id); }}
                                inputMode="amount"
                                allocationBase={liveBase}
                                referenceAmount={prevMilestoneRefMap[group.id]}
                              />
                              {isExpanded && group.children && group.children.length > 0 && (
                                <SortableContext items={childIds} strategy={verticalListSortingStrategy}>
                                  {group.children.map((child) => (
                                    <BudgetTreeNodeRow
                                      key={child.id}
                                      node={child}
                                      onUpdate={handleUpdateNode}
                                      onDelete={handleDeleteNode}
                                      onAddChild={handleAddChild}
                                      isExpanded={false}
                                      onToggleExpand={() => {}}
                                      inputMode="amount"
                                      allocationBase={liveBase}
                                      referenceAmount={prevMilestoneRefMap[child.id]}
                                    />
                                  ))}
                                </SortableContext>
                              )}
                            </div>
                          );
                        })}
                      </SortableContext>
                    </DndContext>
                    <Button variant="outline" type="button" onClick={handleAddRootGroup} className="w-full border-dashed text-family-textMuted hover:text-family-text border-family-accent/20">
                      <Plus className="w-4 h-4 mr-2" /> Tạo nhóm phân bổ mới
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="bg-family-bgDark/20 border border-dashed border-family-accent/20 rounded-2xl p-12 text-center text-family-textMuted font-bold">
                Vui lòng chọn một mốc thời gian để biên tập
              </div>
            )}
          </div>

        </div>
      )}

      {/* AI Advisor Modal with direct editor callback */}
      <SmartAllocationAdvisorModal
        isOpen={isAdvisorOpen}
        onClose={() => setIsAdvisorOpen(false)}
        snapshot={advisorSnapshot}
        defaultMode="income"
        onApplyBudgetToEditor={handleApplyAiRatiosToEditor}
      />
    </div>
  );
};
