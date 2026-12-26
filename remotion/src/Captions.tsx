import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { Caption } from './types';
import { Theme, SANS_FONT } from './theme';

// 나레이션 자막: 말하는 단어가 강조색으로 바뀐다. 화면 아래 UI(제목·버튼)를 피해 중하단에 둔다.
export const Captions: React.FC<{ captions: Caption[]; theme: Theme; lang: string }> = ({ captions, theme, lang }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const landscape = width > height;
  const t = frame / fps;
  const cur = captions.find(c => t >= c.start - 0.05 && t < c.end);
  if (!cur) return null;
  const local = Math.max(0, Math.round((t - cur.start) * fps));
  // 자막에는 늘 검은 테두리가 있다 → 글자색이 어두운 테마(플랫·화이트보드 등)에서는 흰 글자로 (테두리와 뭉쳐 안 읽히지 않게)
  const hx = /^#([0-9a-f]{6})$/i.exec(theme.fg), n = hx ? parseInt(hx[1], 16) : 0xffffff;
  const fg = 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) < 128 ? '#FFFFFF' : theme.fg;
  const pop = spring({ frame: local, fps, config: { damping: 14, stiffness: 220, mass: 0.6 } });
  return (
    <AbsoluteFill style={{ justifyContent: 'flex-start', alignItems: 'center', top: landscape ? 868 : 1290 }}>
      <div style={{
        maxWidth: landscape ? 1600 : 940, textAlign: 'center', fontFamily: SANS_FONT, fontWeight: 800,
        fontSize: landscape ? (lang === 'ko' ? 62 : 58) : (lang === 'ko' ? 76 : 70), lineHeight: 1.18, letterSpacing: lang === 'ko' ? -1 : 0,
        transform: `scale(${interpolate(pop, [0, 1], [0.86, 1])}) translateY(${interpolate(pop, [0, 1], [18, 0])}px)`,
        opacity: interpolate(pop, [0, 1], [0, 1]),
      }}>
        {cur.words.map((w, i) => {
          const active = t >= w.start - 0.03 && t < w.end + 0.08;
          const said = t >= w.start - 0.03;
          return (
            <span key={i} style={{
              color: active ? theme.accent : said ? fg : 'rgba(255,255,255,0.78)',
              WebkitTextStroke: landscape ? '8px rgba(0,0,0,0.85)' : '10px rgba(0,0,0,0.85)', paintOrder: 'stroke fill',
              textShadow: '0 6px 24px rgba(0,0,0,0.55)',
              display: 'inline-block', margin: landscape ? '0 8px' : '0 10px',
              transform: active ? 'scale(1.08)' : 'scale(1)',
            }}>{w.text}</span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
