import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import { SortableContext } from '@dnd-kit/sortable';
import { BudgetTreeNodeRow } from './BudgetTreeNodeRow';
import type { BudgetTreeNode } from '../../types/budget';

const makeNode = (overrides: Partial<BudgetTreeNode> = {}): BudgetTreeNode => ({
  id: 'n1',
  parentId: null,
  level: 0,
  nodeType: 'group',
  groupId: 'g1',
  name: 'Chi phí cần thiết',
  ratioPercent: 10,
  isActive: true,
  sortOrder: 1,
  classification: 'expense',
  children: [],
  ...overrides,
});

const renderRow = (props: Partial<React.ComponentProps<typeof BudgetTreeNodeRow>> & { node: BudgetTreeNode }) => {
  const onUpdate = vi.fn();
  render(
    <DndContext>
      <SortableContext items={[props.node.id]}>
        <BudgetTreeNodeRow
          onUpdate={onUpdate}
          onDelete={() => {}}
          onAddChild={() => {}}
          isExpanded={false}
          onToggleExpand={() => {}}
          {...props}
        />
      </SortableContext>
    </DndContext>
  );
  return onUpdate;
};

describe('BudgetTreeNodeRow input modes', () => {
  it('legacy percent mode works when explicitly passed', () => {
    const onUpdate = renderRow({ node: makeNode(), inputMode: 'percent' });
    const input = screen.getByDisplayValue('10') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '12.5' } });
    expect(onUpdate).toHaveBeenCalledWith('n1', { ratioPercent: 12.5 });
  });

  it('legacy percent mode shows equivalent amount when a valid base is given', () => {
    renderRow({ node: makeNode({ ratioPercent: 10 }), inputMode: 'percent', allocationBase: 80 });
    expect(screen.getByText(/8 triệu/)).toBeTruthy();
  });

  it('absolute amount mode (default) edits fixedAmount directly and updates report % only', () => {
    const onUpdate = renderRow({ node: makeNode({ ratioPercent: 10, fixedAmount: 8 }), inputMode: 'amount', allocationBase: 80 });
    const input = screen.getByDisplayValue('8') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '16' } });
    expect(onUpdate).toHaveBeenCalledWith('n1', { fixedAmount: 16, ratioPercent: 20 });
  });

  it('absolute amount mode preserves exact typed fixedAmount when income/base rises (report % updates dynamically)', () => {
    // Previously entered 29.603 at 55tr, now base is 80tr -> displayed amount MUST stay 29.603, report % = 37%
    const onUpdate = renderRow({
      node: makeNode({ ratioPercent: 53.82, fixedAmount: 29.603 }),
      allocationBase: 80,
      referenceAmount: 25,
    });
    expect(screen.getByDisplayValue('29.603')).toBeInTheDocument();
    expect(screen.getByText('≈ 37%')).toBeInTheDocument();
    expect(screen.getByText(/Trước: 25tr/)).toBeInTheDocument();

    fireEvent.change(screen.getByDisplayValue('29.603'), { target: { value: '30.5' } });
    expect(onUpdate).toHaveBeenCalledWith('n1', { fixedAmount: 30.5, ratioPercent: (30.5 / 80) * 100 });
  });

  it('absolute amount mode keeps editing fixedAmount even when allocationBase is 0 (no fallback to percent)', () => {
    const onUpdate = renderRow({ node: makeNode({ ratioPercent: 10, fixedAmount: 12.5 }), allocationBase: 0 });
    const input = screen.getByDisplayValue('12.5') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '15' } });
    expect(onUpdate).toHaveBeenCalledWith('n1', { fixedAmount: 15, ratioPercent: 10 });
  });

  it('absolute amount mode keeps 3 decimal places in million unit (0.055 trieu stays 0.055)', () => {
    const onUpdate = renderRow({ node: makeNode({ ratioPercent: (0.055 / 59) * 100, fixedAmount: 0.055 }), allocationBase: 59 });
    const input = screen.getByDisplayValue('0.055') as HTMLInputElement;
    expect(input).toBeTruthy();
    expect(screen.getByText('triệu')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: '0.125' } });
    expect(onUpdate).toHaveBeenCalledWith('n1', { fixedAmount: 0.125, ratioPercent: (0.125 / 59) * 100 });
  });

  it('accepts both dot (English iOS) and comma (Vietnamese iOS) decimal typing in amount and percent modes', () => {
    const onAmountUpdate = renderRow({ node: makeNode({ fixedAmount: 0 }), allocationBase: 100 });
    const amountInput = screen.getByDisplayValue<HTMLInputElement>('0');
    expect(amountInput.type).toBe('text');
    expect(amountInput).toHaveAttribute('inputmode', 'decimal');
    fireEvent.change(amountInput, { target: { value: '14,' } });
    expect(amountInput.value).toBe('14,');
    fireEvent.change(amountInput, { target: { value: '14,52' } });
    expect(onAmountUpdate).toHaveBeenLastCalledWith('n1', { fixedAmount: 14.52, ratioPercent: 14.52 });

    const onPctUpdate = renderRow({ node: makeNode({ ratioPercent: 5 }), inputMode: 'percent' });
    const pctInput = screen.getByDisplayValue<HTMLInputElement>('5');
    expect(pctInput.type).toBe('text');
    expect(pctInput).toHaveAttribute('inputmode', 'decimal');
    fireEvent.change(pctInput, { target: { value: '7,5' } });
    expect(onPctUpdate).toHaveBeenLastCalledWith('n1', { ratioPercent: 7.5 });
  });
});
