import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { render } from './scene';
import { parseSpec } from './spec';
import { H, W } from './util';

export type DrawSlot = { idx?: number; from: number; dur: number; low?: boolean; draw: string; seed: number };
/** 쇼츠 한 편의 그림 장면을 차례로 이어 붙인 영상 (render-job.mjs가 먼저 렌더해 각 장면의 배경 영상으로 쓴다) */
export const Drawn: React.FC<{ slots: DrawSlot[]; cast?: number }> = ({ slots, cast = 1 }) => {
  const frame = useCurrentFrame(), { fps } = useVideoConfig(), ref = useRef<HTMLCanvasElement>(null);
  const specs = useMemo(() => slots.map((s, i) => parseSpec(s.draw, s.idx ?? i)), [slots]);
  useLayoutEffect(() => {
    let i = slots.findIndex(s => frame >= s.from && frame < s.from + s.dur); if (i < 0) i = slots.length - 1;
    const s = slots[i], c = ref.current?.getContext('2d'); if (!s || !c) return;
    render(c, specs[i], (frame - s.from) / fps, s.dur / fps, s.seed, cast, !!s.low);
  }, [frame, fps, slots, specs, cast]);
  return <canvas ref={ref} width={W} height={H} style={{ width: '100%', height: '100%' }} />;
};
