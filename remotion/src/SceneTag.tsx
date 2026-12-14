import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { SANS_FONT } from './theme';

/**
 * 장면 라벨 (job.scenes[].tag): 화면 위쪽 1/3에 고정된 베이지 알약 라벨 + 짧은 지시선.
 * AI 영상 모델이 그림 속 글자를 망가뜨리므로 글자는 여기서 그린다. 장면 확대·움직임과 상관없이 제자리에 있다.
 */
export const SceneTag: React.FC<{ text: string; durationInFrames: number; overlap: number }> = ({ text, durationInFrames, overlap }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const delay = Math.round(fps * 0.2);
  const pop = spring({ frame: frame - delay, fps, config: { damping: 16, stiffness: 170, mass: 0.7 } });
  const line = interpolate(frame - delay, [4, 16], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const outLen = Math.max(1, overlap);
  const out = interpolate(frame, [durationInFrames - outLen, durationInFrames], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const k = Math.min(width, height) / 1080;
  const fontSize = Math.round((text.length <= 4 ? 66 : 58) * k);
  const top = height * 0.15;
  const lineH = 120 * k;
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top, display: 'flex', flexDirection: 'column', alignItems: 'center', opacity: out * Math.min(1, pop * 1.4), pointerEvents: 'none' }}>
      <div style={{
        transform: `scale(${0.82 + 0.18 * pop})`, transformOrigin: '50% 100%',
        padding: `${Math.round(16 * k)}px ${Math.round(44 * k)}px`, borderRadius: 999,
        background: 'rgba(241, 228, 207, 0.93)', border: `${Math.max(2, Math.round(3 * k))}px solid rgba(255, 250, 240, 0.85)`,
        boxShadow: `0 ${Math.round(10 * k)}px ${Math.round(36 * k)}px rgba(0,0,0,0.28)`,
        fontFamily: SANS_FONT, fontWeight: 800, fontSize, lineHeight: 1.15, letterSpacing: '-0.01em', color: '#4a2e20', whiteSpace: 'nowrap',
      }}>{text}</div>
      <div style={{ width: Math.max(2, Math.round(3 * k)), height: lineH * line, background: 'rgba(241, 228, 207, 0.85)', boxShadow: '0 0 8px rgba(0,0,0,0.25)' }} />
      <div style={{ width: 16 * k, height: 16 * k, borderRadius: '50%', background: '#f1e4cf', boxShadow: '0 0 10px rgba(0,0,0,0.3)', opacity: line, transform: `scale(${line})` }} />
    </div>
  );
};
