import { formatTableMoneyVNDMillion } from '../../utils/format';

export const CustomChartTooltip = ({ active, payload, label, formatter }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white/97 backdrop-blur-xl border border-family-accent/20 p-3.5 rounded-2xl shadow-family-md animate-fade-up min-w-[180px] tabular-nums">
        <p className="text-[11px] font-bold text-family-textMuted mb-2.5 uppercase tracking-wider border-b border-family-accent/10 pb-1.5">
          {label}
        </p>
        <div className="space-y-1.5">
          {payload.map((entry: any, index: number) => {
            const formattedValue = formatter
              ? formatter(entry.value, entry.name, entry, index, payload)
              : formatTableMoneyVNDMillion(entry.value);

            return (
              <div key={`item-${index}`} className="flex items-center justify-between gap-5">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shadow-2xs shrink-0"
                    style={{ backgroundColor: entry.color }}
                  />
                  <span className="text-xs font-medium text-family-text truncate">
                    {entry.name}
                  </span>
                </div>
                <span className="text-xs font-bold text-family-accent shrink-0">
                  {formattedValue}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return null;
};
