import React, { useState } from "react";
import { LayoutChangeEvent, View } from "react-native";
import Svg, { Line, Polyline, Text as SvgText } from "react-native-svg";
import { c } from "../theme";

export interface Series { name: string; color: string; values: number[] }

/** Prosty wykres liniowy (SVG) - bez zewnetrznych bibliotek wykresow. */
export function LineChart({ series, labels, height = 200 }: { series: Series[]; labels: string[]; height?: number }) {
  const [w, setW] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  const padL = 52, padR = 10, padT = 10, padB = 24;
  const all = series.flatMap((s) => s.values);
  const n = labels.length;
  let body: React.ReactNode = null;
  if (w > 0 && n > 0 && all.length) {
    let min = Math.min(...all), max = Math.max(...all);
    if (min === max) { min -= 0.01 * (min || 1); max += 0.01 * (max || 1); }
    const span = max - min; min -= span * 0.08; max += span * 0.08;
    const iw = w - padL - padR, ih = height - padT - padB;
    const x = (i: number) => padL + (n === 1 ? iw / 2 : (i / (n - 1)) * iw);
    const y = (v: number) => padT + (1 - (v - min) / (max - min)) * ih;
    const decimals = max < 0.1 ? 5 : 4;
    const ticks = [0, 1, 2, 3].map((k) => min + ((max - min) * k) / 3);
    body = (
      <Svg width={w} height={height}>
        {ticks.map((tv, i) => (
          <React.Fragment key={i}>
            <Line x1={padL} x2={w - padR} y1={y(tv)} y2={y(tv)} stroke={c.border} strokeWidth={1} />
            <SvgText x={padL - 6} y={y(tv) + 4} fontSize={10} fill={c.muted} textAnchor="end">{tv.toFixed(decimals)}</SvgText>
          </React.Fragment>
        ))}
        {series.map((s) => (
          <Polyline key={s.name} fill="none" stroke={s.color} strokeWidth={2} points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")} />
        ))}
        <SvgText x={padL} y={height - 6} fontSize={10} fill={c.muted} textAnchor="start">{labels[0]}</SvgText>
        {n > 1 ? <SvgText x={w - padR} y={height - 6} fontSize={10} fill={c.muted} textAnchor="end">{labels[n - 1]}</SvgText> : null}
      </Svg>
    );
  }
  return <View onLayout={onLayout} style={{ width: "100%", height }}>{body}</View>;
}
