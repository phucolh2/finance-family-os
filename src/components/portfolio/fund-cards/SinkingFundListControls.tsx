import React from 'react';
import { Search, LayoutGrid, List, X } from 'lucide-react';

interface SinkingFundListControlsProps {
  totalCount: number;
  filteredCount: number;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  groups: string[];
  selectedGroup: string;
  onGroupChange: (g: string) => void;
  viewMode: 'cards' | 'compact';
  onViewModeChange: (mode: 'cards' | 'compact') => void;
}

export const SinkingFundListControls: React.FC<SinkingFundListControlsProps> = ({
  totalCount,
  filteredCount,
  searchQuery,
  onSearchChange,
  groups,
  selectedGroup,
  onGroupChange,
  viewMode,
  onViewModeChange,
}) => {
  if (totalCount < 4) return null;

  return (
    <div className="bg-stone-50/90 border border-stone-200/80 rounded-2xl p-2.5 sm:p-3 space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        {/* Search Input */}
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-family-textMuted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={`Tìm trong ${totalCount} quỹ (tên quỹ, #nhóm, ngân hàng)...`}
            className="w-full h-8 pl-8 pr-7 bg-white border border-stone-200/90 rounded-xl text-xs text-family-text placeholder:text-family-textLight focus:outline-none focus:border-family-accent"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
              title="Xóa tìm kiếm"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* View Toggle + Count */}
        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
          <span className="text-[11px] font-semibold text-family-textMuted">
            {filteredCount}/{totalCount} quỹ
          </span>
          <div className="inline-flex bg-white p-0.5 rounded-xl border border-stone-200/90">
            <button
              type="button"
              onClick={() => onViewModeChange('compact')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                viewMode === 'compact'
                  ? 'bg-family-accent text-white shadow-2xs'
                  : 'text-family-textMuted hover:text-family-text'
              }`}
              title="Danh sách gọn (tối ưu cho nhiều quỹ)"
            >
              <List className="w-3.5 h-3.5" />
              <span>Gọn</span>
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('cards')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                viewMode === 'cards'
                  ? 'bg-family-accent text-white shadow-2xs'
                  : 'text-family-textMuted hover:text-family-text'
              }`}
              title="Thẻ chi tiết"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Thẻ</span>
            </button>
          </div>
        </div>
      </div>

      {/* Group Tag Filter Chips */}
      {groups.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => onGroupChange('all')}
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition-all cursor-pointer ${
              selectedGroup === 'all'
                ? 'bg-family-text text-white'
                : 'bg-white text-family-textMuted border border-stone-200 hover:border-family-accent/30'
            }`}
          >
            Tất cả ({totalCount})
          </button>
          {groups.map((grp) => (
            <button
              key={grp}
              type="button"
              onClick={() => onGroupChange(selectedGroup === grp ? 'all' : grp)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition-all cursor-pointer ${
                selectedGroup === grp
                  ? 'bg-family-accent text-white'
                  : 'bg-white text-family-textMuted border border-stone-200 hover:border-family-accent/30'
              }`}
            >
              #{grp}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
