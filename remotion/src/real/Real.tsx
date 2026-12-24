import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { cancelRender, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type { DrawSlot } from '../draw/Drawn';
import { finish, weather } from '../draw/scene';
import { parseSpec } from '../draw/spec';
import { H, palette, rng, W } from '../draw/util';
import { GRADE, INDOOR, Stage } from './stage';

let stage: Stage | null = null, gl: HTMLCanvasElement | null = null;
const getStage = () => { if (!stage) { gl = document.createElement('canvas'); stage = new Stage(gl, p => staticFile(p)); } return stage; };
/** 쇼츠 한 편의 실사풍 장면을 차례로 이어 붙인 영상 (render-job.mjs가 먼저 렌더해 각 장면의 배경 영상으로 쓴다) */
export const Real: React.FC<{ slots: DrawSlot[]; cast?: number }> = ({ slots, cast = 1 }) => {
  const frame = useCurrentFrame(), { fps } = useVideoConfig(), ref = useRef<HTMLCanvasElement>(null);
  const specs = useMemo(() => slots.map((s, i) => parseSpec(s.draw, s.idx ?? i)), [slots]);
  useLayoutEffect(() => {
    let i = slots.findIndex(s => frame >= s.from && frame < s.from + s.dur); if (i < 0) i = slots.length - 1;
    const s = slots[i], c = ref.current?.getContext('2d'); if (!s || !c) return;
    const h = delayRender('real ' + frame, { timeoutInMilliseconds: 170000 }); let live = true;
    (async () => {
      const st = getStage(), q = specs[i], shot = await st.shot(q, s.seed, cast, !!s.low); if (!live) return;
      const t = (frame - s.from) / fps; st.render(shot, q, t, s.dur / fps); paint(c, gl!, q, t, s.seed);
    })().then(() => continueRender(h)).catch(e => { if (live) cancelRender(e); else continueRender(h); });
    return () => { live = false; continueRender(h); };
  }, [frame, fps, slots, specs, cast]);
  return <canvas ref={ref} width={W} height={H} style={{ width: '100%', height: '100%' }} />;
};
/** 3D 화면 위에 색 보정·날씨·필름 느낌을 얹는다 */
export function paint(c: CanvasRenderingContext2D, img: HTMLCanvasElement, q: ReturnType<typeof parseSpec>, t: number, seed: number) {
  const p = palette(q.time, q.who[0]?.mood || ''), r = rng(seed * 131 + 7), bits = Array.from({ length: 90 }, () => [r(), r(), r(), r()]);
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.lineCap = 'round'; c.filter = GRADE[q.time] || 'none'; c.drawImage(img, 0, 0, W, H); c.filter = 'none';
  weather(c, INDOOR.includes(q.place) && ['rain', 'snow', 'leaves', 'petals', 'fog'].includes(q.weather) ? '' : q.weather, t, { bits, p, dust: 0.3 }); finish(c, t, p.night, 0.8);
}
