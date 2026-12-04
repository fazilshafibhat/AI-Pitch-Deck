"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatChartValue, type SlideDataMap } from "@/lib/schemas/slide-layouts";
import { SLIDE_THEME } from "@/lib/slides/theme";

type ChartData = SlideDataMap["chart"]["chart"];

/** Width the chart was designed at; text and marks scale from here. */
const DESIGN_WIDTH = 1100;

/** Track an element's size so the chart can scale with the slide. */
function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { ref, ...size };
}

/**
 * Single-series column chart (e.g. market size by year).
 * One colour, no legend (the caption names the series), hairline grid,
 * value labelled only on the last column, hover tooltip for the rest.
 */
export function SlideChart({ chart, interactive }: { chart: ChartData; interactive: boolean }) {
  const { ref, width, height } = useElementSize<HTMLDivElement>();
  const scale = width > 0 ? width / DESIGN_WIDTH : 1;
  const fontSize = Math.max(9, Math.round(18 * scale));
  const lastIndex = chart.points.length - 1;
  const format = (value: number) => formatChartValue(value, chart.unit);

  return (
    <div ref={ref} className="h-full w-full">
      {width > 0 && height > 0 ? (
        <BarChart
          width={width}
          height={height}
          data={chart.points}
          margin={{ top: fontSize * 2, right: 8, bottom: 0, left: 0 }}
          accessibilityLayer
        >
          <CartesianGrid vertical={false} stroke={SLIDE_THEME.border} strokeWidth={1} />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={{ stroke: SLIDE_THEME.border }}
            tick={{ fill: SLIDE_THEME.muted, fontSize }}
            tickMargin={fontSize * 0.5}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={{ fill: SLIDE_THEME.muted, fontSize: fontSize * 0.85 }}
            tickFormatter={format}
            width={fontSize * 4.5}
          />
          {interactive ? (
            <Tooltip
              cursor={{ fill: SLIDE_THEME.surfaceSoft }}
              formatter={(value) => [format(Number(value)), chart.caption]}
              contentStyle={{
                borderRadius: 8,
                border: `1px solid ${SLIDE_THEME.border}`,
                fontSize: 13,
                color: SLIDE_THEME.ink,
              }}
            />
          ) : null}
          <Bar
            dataKey="value"
            fill={SLIDE_THEME.accent}
            radius={[4, 4, 0, 0]}
            maxBarSize={Math.max(12, Math.round(40 * scale))}
            isAnimationActive={false}
          >
            {/* Label only the latest value — the axis and tooltip carry the rest */}
            <LabelList
              dataKey="value"
              position="top"
              content={({ x, y, width: barWidth, value, index }) =>
                index === lastIndex ? (
                  <text
                    x={Number(x) + Number(barWidth) / 2}
                    y={Number(y) - fontSize * 0.6}
                    textAnchor="middle"
                    fill={SLIDE_THEME.ink}
                    fontSize={fontSize}
                    fontWeight={600}
                  >
                    {format(Number(value))}
                  </text>
                ) : null
              }
            />
          </Bar>
        </BarChart>
      ) : null}
    </div>
  );
}
