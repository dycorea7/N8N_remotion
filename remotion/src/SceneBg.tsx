import React from 'react';
import { AbsoluteFill, Img, interpolate, OffthreadVideo, useCurrentFrame, useVideoConfig } from 'remotion';
import { resolveSrc } from './assets';

/** 그래픽 장면 뒤에 까는 AI 사진 배경 (visual.bgSrc).
 *  mode: 'dark'  = 어둡게 눌러 흰 글자/카드가 잘 보이게 (기존·글리프)
 *        'paper' = 종이색으로 바래게 해 검은 글자가 잘 보이게 (HUD)
 *        'duotone' = 흑백 사진 위에 원색을 곱해 컬러 블록처럼 (팝)
 *  video(visual.bgVideo)가 있으면 사진 대신 실사 영상을 소리 없이 재생한다 (실사 영상은 줌을 약하게) */
export const SceneBg: React.FC<{ src: string; video?: string; videoStart?: number; durationInFrames: number; mode: 'dark' | 'paper' | 'duotone'; color?: string; index?: number }> = ({ src, video, videoStart = 0, durationInFrames, mode, color = '#ff5a36', index = 0 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  // 어두운 블록 색이면 곱하기 대신 반투명으로 덮는다 (곱하면 사진이 안 보임)
  const hx = color.replace('#', '');
  const darkColor = hx.length === 6 && (0.2126 * parseInt(hx.slice(0, 2), 16) + 0.7152 * parseInt(hx.slice(2, 4), 16) + 0.0722 * parseInt(hx.slice(4, 6), 16)) / 255 < 0.25;
  // 코드로 그린 그림(draw_*.jpg): 위쪽 글씨 자리만 덮고 아래쪽 그림은 또렷하게 보여 준다
  const drawn = /\/draw_\d+\.jpg$/.test(src);
  const p = interpolate(frame, [0, durationInFrames], [0, 1], { extrapolateRight: 'clamp' });
  const zoomIn = index % 2 === 0;
  const scale = video ? 1.02 + 0.03 * p : zoomIn ? 1.06 + 0.08 * p : 1.14 - 0.08 * p;
  const filter = drawn ? 'none' : mode === 'duotone' ? 'grayscale(1) contrast(1.25) brightness(1.05)' : mode === 'paper' ? 'saturate(1.05) contrast(1.08)' : 'saturate(1.05)';
  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <AbsoluteFill style={{ transform: `scale(${scale})` }}>
        {video
          ? <OffthreadVideo src={resolveSrc(video)!} muted trimBefore={Math.max(0, Math.round(videoStart * fps))} style={{ width: '100%', height: '100%', objectFit: 'cover', filter }} />
          : <Img src={resolveSrc(src)!} style={{ width: '100%', height: '100%', objectFit: 'cover', filter }} />}
      </AbsoluteFill>
      {drawn && <AbsoluteFill style={{ background: mode === 'dark'
        ? 'linear-gradient(180deg, rgba(8,8,24,0.66) 0%, rgba(8,8,24,0.5) 42%, rgba(8,8,24,0.06) 62%, rgba(8,8,24,0.1) 100%)'
        : mode === 'paper' ? 'linear-gradient(180deg, rgba(240,238,232,0.9) 0%, rgba(240,238,232,0.8) 40%, rgba(240,238,232,0.1) 60%, rgba(240,238,232,0) 100%)'
        : `linear-gradient(180deg, ${color} 0%, ${color}f0 42%, ${color}26 62%, ${color}00 100%)` }} />}
      {!drawn && mode === 'dark' && <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0.45) 40%, rgba(0,0,0,0.55) 65%, rgba(0,0,0,0.78) 100%)' }} />}
      {/* 종이 막은 글자가 있는 위쪽만 진하게, 아래로 갈수록 옅게 — 사진·영상이 회색으로 바래 보이지 않게 (첫 장면은 더 옅게) */}
      {!drawn && mode === 'paper' && <AbsoluteFill style={{ background: index === 0
        ? 'linear-gradient(180deg, rgba(236,235,230,0.78) 0%, rgba(236,235,230,0.62) 40%, rgba(236,235,230,0.18) 68%, rgba(236,235,230,0.05) 100%)'
        : 'linear-gradient(180deg, rgba(236,235,230,0.82) 0%, rgba(236,235,230,0.7) 45%, rgba(236,235,230,0.3) 72%, rgba(236,235,230,0.12) 100%)' }} />}
      {!drawn && mode === 'duotone' && !darkColor && <AbsoluteFill style={{ background: color, mixBlendMode: 'multiply', opacity: 0.92 }} />}
      {!drawn && mode === 'duotone' && <AbsoluteFill style={{ background: color, opacity: darkColor ? 0.72 : 0.35 }} />}
    </AbsoluteFill>
  );
};

/** 사진 배경을 쓸 수 있는 장면인가 (이미지·챕터 장면은 제외) */
export const hasBg = (v: any) => !!(v && v.bgSrc && v.type !== 'image' && v.type !== 'chapter');
