import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { Caption, CaptionStyle } from './types';
import { Theme, SANS_FONT } from './theme';

// 나레이션 자막: 말하는 단어가 강조색으로 바뀐다. 화면 아래 UI(제목·버튼)를 피해 중하단에 둔다.
// opts(job.caption_style)가 있으면 위치·크기·외곽선·애니메이션·단어 강조를 바꾼다. 없으면 기존과 같다.
export const Captions: React.FC<{ captions: Caption[]; theme: Theme; lang: string; opts?: CaptionStyle }> = ({ captions, theme, lang, opts = {} }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const landscape = width > height;
  const t = frame / fps;
  const animate = opts.animate !== false, highlight = opts.highlight !== false;
  const cur = captions.find(c => t >= c.start - (animate ? 0.05 : 0) && t < c.end);
  if (!cur) return null;
  const local = Math.max(0, Math.round((t - cur.start) * fps));
  const pop = animate ? spring({ frame: local, fps, config: { damping: 14, stiffness: 220, mass: 0.6 } }) : 1;
  const fontSize = opts.fontSize || (landscape ? (lang === 'ko' ? 62 : 58) : (lang === 'ko' ? 76 : 70));
  const stroke = opts.strokePx !== undefined ? opts.strokePx * 2 : (landscape ? 8 : 10); // WebkitTextStroke는 절반이 글자 안쪽에 그려진다
  // topPct는 글줄 가운데 높이. 기존 값(top)은 글줄 윗변.
  const top = opts.topPct !== undefined ? Math.round(height * opts.topPct - fontSize * 1.18 / 2) : (landscape ? 868 : 1290);
  return (
    <AbsoluteFill style={{ justifyContent: 'flex-start', alignItems: 'center', top }}>
      <div style={{
        maxWidth: landscape ? 1600 : 940, textAlign: 'center', fontFamily: SANS_FONT, fontWeight: 800,
        fontSize, lineHeight: 1.18, letterSpacing: lang === 'ko' ? -1 : 0,
        ...(animate ? {
          transform: `scale(${interpolate(pop, [0, 1], [0.86, 1])}) translateY(${interpolate(pop, [0, 1], [18, 0])}px)`,
          opacity: interpolate(pop, [0, 1], [0, 1]),
        } : {}),
      }}>
        {cur.words.map((w, i) => {
          const active = highlight && t >= w.start - 0.03 && t < w.end + 0.08;
          const said = !highlight || t >= w.start - 0.03;
          return (
            <span key={i} style={{
              color: active ? theme.accent : said ? (highlight ? theme.fg : '#ffffff') : 'rgba(255,255,255,0.78)',
              WebkitTextStroke: stroke > 0 ? `${stroke}px rgba(0,0,0,${highlight ? 0.85 : 1})` : undefined, paintOrder: 'stroke fill',
              textShadow: opts.shadow === false ? undefined : '0 6px 24px rgba(0,0,0,0.55)',
              display: 'inline-block', margin: landscape ? '0 8px' : `0 ${Math.round(fontSize * 0.13)}px`,
              transform: active ? 'scale(1.08)' : 'scale(1)',
            }}>{w.text}</span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
