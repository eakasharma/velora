import { useMemo } from "react";
import { EChart } from "./EChart";

interface StatCardProps {
  index?: string;
  label: string;
  value: string;
  delta?: string;
  deltaTone?: "positive" | "negative" | "neutral";
  footnote?: string;
  sparkline?: number[];
  sparkColor?: string;
}

export function StatCard({
  index,
  label,
  value,
  delta,
  deltaTone = "neutral",
  footnote,
  sparkline,
  sparkColor = "#5B21B6",
}: StatCardProps) {
  const toneClass =
    deltaTone === "positive"
      ? "bg-[#E6F4EE] text-[#0D5C46] border-[#0D5C46]"
      : deltaTone === "negative"
        ? "bg-[#FDECEC] text-[#991B1B] border-[#991B1B]"
        : "bg-[#F3EEFE] text-[#5B21B6] border-[#5B21B6]";

  const sparkOption = useMemo(() => {
    if (!sparkline || sparkline.length < 3) return null;
    return {
      animation: false,
      grid: { top: 4, bottom: 2, left: 2, right: 2 },
      xAxis: { type: "category", show: false, data: sparkline.map((_, i) => i) },
      yAxis: { type: "value", show: false, scale: true },
      series: [
        {
          type: "line",
          data: sparkline,
          smooth: 0.3,
          symbol: "none",
          lineStyle: { color: sparkColor, width: 1.8 },
          areaStyle: {
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: `${sparkColor}28` },
                { offset: 1, color: `${sparkColor}00` },
              ],
            },
          },
        },
      ],
    };
  }, [sparkline, sparkColor]);

  return (
    <div className="bg-white border-[1.5px] border-[#161616] rounded-[6px] p-4 flex flex-col justify-between gap-2.5 transition-colors hover:border-[#5B21B6]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {index && (
            <span className="num text-[10px] font-medium px-1.5 py-0.5 rounded-[2px] border border-[#161616] text-[#161616] bg-[#F5F2FC]">
              {index}
            </span>
          )}
          <span className="font-display text-[11px] font-medium uppercase tracking-[0.06em] text-[#161616]">
            {label}
          </span>
        </div>
        {delta && (
          <span
            className={`num text-[10px] font-medium px-2 py-0.5 rounded-[2px] border ${toneClass}`}
          >
            {delta}
          </span>
        )}
      </div>

      <div className="flex items-end justify-between gap-3">
        <div className="num text-[24px] sm:text-[26px] font-normal tracking-tight text-[#161616] leading-none">
          {value}
        </div>
        {sparkOption && (
          <div className="w-[80px] shrink-0">
            <EChart option={sparkOption} height={34} />
          </div>
        )}
      </div>

      {footnote && (
        <div className="text-[11.5px] text-[#161616] pt-2 border-t border-[#161616]/20 leading-snug">
          {footnote}
        </div>
      )}
    </div>
  );
}