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
  it('percent mode (default) keeps legacy behaviour: edits ratioPercent directly', () => {
    const onUpdate = renderRow({ node: makeNode() });
    const input = screen.getByDisplayValue('10') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '12.5' } });
    expect(onUpdate).toHaveBeenCalledWith('n1', { ratioPercent: 12.5 });
  });

  it('percent mode shows equivalent amount when a valid base is given', () => {
    renderRow({ node: makeNode({ ratioPercent: 10 }), allocationBase: 80 });
    expect(screen.getByText(/8 triệu/)).toBeTruthy();
  });

  it('amount mode shows amount derived from ratio and converts typed amount back to percent', () => {
    const onUpdate = renderRow({ node: makeNode({ ratioPercent: 10 }), inputMode: 'amount', allocationBase: 80 });
    const input = screen.getByDisplayValue('8') as HTMLInputElement; // 10% of 80
    fireEvent.change(input, { target: { value: '16' } });
    expect(onUpdate).toHaveBeenCalledWith('n1', { ratioPercent: 20 });
  });

  it('amount mode keeps full ratio precision on convert and displays rounded percent badge (1.5 trieu @ 80 -> 1.875%)', () => {
    const onUpdate = renderRow({ node: makeNode({ ratioPercent: 10 }), inputMode: 'amount', allocationBase: 80 });
    fireEvent.change(screen.getByDisplayValue('8'), { target: { value: '1.5' } });
    expect(onUpdate).toHaveBeenCalledWith('n1', { ratioPercent: 1.875 });
  });

  it('amount mode preserves exact typed amount on blur for large bases (44.5 @ 489.82 stays 44.5, badge shows ≈ 9.08%)', () => {
    const onUpdate = renderRow({ node: makeNode({ ratioPercent: 9.084969988975542 }), inputMode: 'amount', allocationBase: 489.82 });
    const input = screen.getByDisplayValue('44.5') as HTMLInputElement;
    expect(input).toBeTruthy();
    expect(screen.getByText('≈ 9.08%')).toBeTruthy();
    fireEvent.change(input, { target: { value: '44.525' } });
    expect(onUpdate).toHaveBeenCalledWith('n1', { ratioPercent: (44.525 / 489.82) * 100 });
  });

  it('amount mode falls back to percent input when base is invalid (avoid divide by zero)', () => {
    const onUpdate = renderRow({ node: makeNode({ ratioPercent: 10 }), inputMode: 'amount', allocationBase: 0 });
    const input = screen.getByDisplayValue('10') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '15' } });
    expect(onUpdate).toHaveBeenCalledWith('n1', { ratioPercent: 15 });
  });

  it('amount mode keeps 3 decimal places in million unit (0.055 trieu stays 0.055)', () => {
    const onUpdate = renderRow({ node: makeNode({ ratioPercent: (0.055 / 59) * 100 }), inputMode: 'amount', amountUnit: 'million', allocationBase: 59 });
    const input = screen.getByDisplayValue('0.055') as HTMLInputElement;
    expect(input).toBeTruthy();
    fireEvent.change(input, { target: { value: '0.125' } });
    expect(onUpdate).toHaveBeenCalledWith('n1', { ratioPercent: (0.125 / 59) * 100 });
  });

  it('thousand unit displays whole thousand VND and converts typed thousand back to million ratio', () => {
    const onUpdate = renderRow({ node: makeNode({ ratioPercent: (0.055 / 59) * 100 }), inputMode: 'amount', amountUnit: 'thousand', allocationBase: 59 });
    const input = screen.getByDisplayValue('55') as HTMLInputElement;
    expect(input).toBeTruthy();
    expect(screen.getByText('ngàn')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: '155' } });
    expect(onUpdate).toHaveBeenCalledWith('n1', { ratioPercent: (0.155 / 59) * 100 });
  });
});
