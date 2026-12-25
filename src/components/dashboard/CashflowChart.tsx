import { formatCurrency } from "@/lib/utils";

export interface MonthlyCashflowPoint {
  key: string;
  month: string;
  inflow: number;
  outflow: number;
}

export function CashflowChart({ data }: { data: MonthlyCashflowPoint[] }) {
  const maxVal = Math.max(
    1,
    ...data.flatMap((d) => [d.inflow, d.outflow])
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 text-xs text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-teal-600" />
          Kas Masuk
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-rose-400" />
          Kas Keluar
        </span>
      </div>

      <div className="relative h-48">
        {/* Subtle horizontal reference gridlines */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between"
        >
          <div className="border-b border-dashed border-slate-100" />
          <div className="border-b border-dashed border-slate-100" />
          <div className="border-b border-dashed border-slate-100" />
          <div className="border-b border-slate-200/80" />
        </div>

        <div className="relative grid h-full grid-cols-6 items-end gap-1.5 sm:gap-4">
          {data.map((d) => {
            const inPct = Math.round((d.inflow / maxVal) * 100);
            const outPct = Math.round((d.outflow / maxVal) * 100);
            return (
              <div key={d.key} className="flex h-full min-w-0 flex-col items-center justify-end gap-1.5">
                <div className="flex w-full flex-1 items-end justify-center gap-1">
                  <div
                    title={`Masuk ${d.month}: ${formatCurrency(d.inflow)}`}
                    style={{ height: `${Math.max(d.inflow > 0 ? 6 : 2, inPct)}%` }}
                    className={`w-full max-w-[20px] rounded-t-md transition-all ${
                      d.inflow > 0 ? "bg-teal-600" : "bg-slate-200"
                    }`}
                  />
                  <div
                    title={`Keluar ${d.month}: ${formatCurrency(d.outflow)}`}
                    style={{ height: `${Math.max(d.outflow > 0 ? 6 : 2, outPct)}%` }}
                    className={`w-full max-w-[20px] rounded-t-md transition-all ${
                      d.outflow > 0 ? "bg-rose-400" : "bg-slate-200"
                    }`}
                  />
                </div>
                <span className="whitespace-nowrap text-[10px] font-medium text-slate-500 sm:text-[11px]">
                  {d.month}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
