import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * A small one-series bar chart (the dashboard's <flux:chart> of tickets per
 * day). Plain divs, no chart library: each bar is as tall as its share of the
 * busiest day, and shows the exact count on hover or keyboard focus.
 */
export function TrendChart({ data, valueLabel }: { data: { label: string; value: number }[]; valueLabel: string }) {
  const max = Math.max(1, ...data.map((point) => point.value));
  // A round top for the y-axis: 4 gridlines at whole numbers.
  const step = Math.max(1, Math.ceil(max / 4));
  const top = step * 4;
  const ticks = [4, 3, 2, 1, 0].map((n) => n * step);

  return (
    <figure className="mt-6">
      <div className="flex gap-3">
        <div className="flex h-48 flex-col justify-between text-right text-xs text-muted-foreground tabular-nums" aria-hidden>
          {ticks.map((tick) => (
            <span key={tick} className="-translate-y-1/2 leading-none first:translate-y-0 last:translate-y-0">
              {tick}
            </span>
          ))}
        </div>
        <div className="relative h-48 flex-1">
          {/* Recessive gridlines behind the bars. */}
          <div className="absolute inset-0 flex flex-col justify-between" aria-hidden>
            {ticks.map((tick) => (
              <div key={tick} className="border-t border-dashed border-border last:border-solid" />
            ))}
          </div>
          <ol className="relative flex h-full items-end gap-0.5">
            {data.map((point) => (
              <li key={point.label} className="flex h-full flex-1 items-end justify-center">
                <Tooltip>
                  <TooltipTrigger asChild>
                    {/* The full-height button is the hover target; the bar inside it is the mark. */}
                    <button type="button" className="group flex h-full w-full items-end justify-center rounded-sm focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none">
                      <span
                        className="w-3/5 rounded-t-[4px] bg-sky-500 transition-opacity group-hover:opacity-80 dark:bg-sky-400"
                        style={{ height: `${(point.value / top) * 100}%` }}
                      />
                      <span className="sr-only">
                        {point.label}: {point.value} {valueLabel.toLowerCase()}
                      </span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>
                    <div className="font-medium">{point.label}</div>
                    <div>
                      {valueLabel}: <span className="tabular-nums">{point.value}</span>
                    </div>
                  </TooltipContent>
                </Tooltip>
              </li>
            ))}
          </ol>
        </div>
      </div>
      <ol className="mt-2 ml-7 flex gap-0.5 text-xs text-muted-foreground" aria-hidden>
        {data.map((point, index) => (
          // Every other label, so they never collide on narrow screens.
          <li key={point.label} className="flex-1 truncate text-center">
            {index % 2 === 0 ? point.label : ""}
          </li>
        ))}
      </ol>
    </figure>
  );
}
