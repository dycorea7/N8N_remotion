import React from 'react';
import { AbsoluteFill, interpolate, OffthreadVideo, Sequence, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { resolveSrc } from './assets';
import { SANS_FONT } from './theme';
import { Interview, Scene } from './types';

const TAIL = 8; // 프레임

/** 인터뷰 클립 동안 배경음악을 거의 안 들리게 줄인다 (앞뒤로 부드럽게) */
export function duck(scenes: Scene[], t: number) {
  let k = 1;
  for (const s of scenes) if (s.interview) k = Math.min(k, interpolate(t, [s.start - 0.5, s.start, s.end, s.end + 0.7], [1, 0.06, 0.06, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }));
  return k;
}

/** 모든 스타일 위에 얹는 층: 인터뷰 클립(화면 가득 + 이름표 + 한글 자막)과 실사 영상 출처 표시 */
export const InterviewLayer: React.FC<{ scenes: Scene[] }> = ({ scenes }) => {
  const { fps } = useVideoConfig();
  return (
    <>
      {scenes.map((s, i) => {
        const from = Math.round(s.start * fps), dur = Math.max(1, Math.round(s.end * fps) - from);
        // 다음 장면이 자리를 잡는 동안 클립 화면을 조금 더 두었다가 서서히 걷는다 (밑에 깔린 장면이 번쩍 보이지 않게)
        if (s.interview) return <Sequence key={i} from={from} durationInFrames={dur + TAIL} name={`${i}:interview`}><InterviewView iv={s.interview} dur={dur} /></Sequence>;
        if (s.credit) return <Sequence key={i} from={from} durationInFrames={dur} name={`${i}:credit`}><Credit text={s.credit} /></Sequence>;
        return null;
      })}
    </>
  );
};

const Credit: React.FC<{ text: string }> = ({ text }) => {
  const { width, height } = useVideoConfig();
  const u = Math.min(width, height) / 1080;
  return <div style={{ position: 'absolute', right: 28 * u, bottom: 20 * u, fontFamily: SANS_FONT, fontWeight: 600, fontSize: 22 * u, color: 'rgba(255,255,255,0.92)', background: 'rgba(0,0,0,0.5)', padding: `${5 * u}px ${13 * u}px`, borderRadius: 7 * u }}>{text}</div>;
};

const InterviewView: React.FC<{ iv: Interview; dur: number }> = ({ iv, dur }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const land = width > height, t = frame / fps;
  const show = interpolate(frame, [0, 5, dur + 2, dur + TAIL], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const plate = spring({ frame: frame - Math.round(fps * 0.35), fps, config: { damping: 18, stiffness: 140 } });
  const line = iv.lines.find(l => t >= l.start - 0.05 && t < l.end);
  const len = line ? line.text.length : 0;
  const size = land ? (len > 44 ? 46 : 54) : 58;
  const lineOp = line ? interpolate(t - line.start, [-0.05, 0.1], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 0;
  return (
    <AbsoluteFill style={{ background: '#000', opacity: show }}>
      <OffthreadVideo src={resolveSrc(iv.video)!} muted style={{ width: '100%', height: '100%', objectFit: land ? 'cover' : 'contain' }} />
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.35) 0%, rgba(0,0,0,0) 20%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.82) 100%)' }} />
      {iv.source && <div style={{ position: 'absolute', right: 36, top: land ? 36 : 210, maxWidth: '62%', fontFamily: SANS_FONT, fontWeight: 600, fontSize: land ? 25 : 28, color: 'rgba(255,255,255,0.95)', background: 'rgba(0,0,0,0.55)', padding: '7px 16px', borderRadius: 8, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>출처: {iv.source}</div>}
      {iv.name && (
        <div style={{ position: 'absolute', left: land ? 72 : 56, bottom: land ? 252 : 700, opacity: plate, transform: `translateX(${(1 - plate) * -50}px)`, display: 'flex', alignItems: 'stretch', fontFamily: SANS_FONT }}>
          <div style={{ width: 9, background: '#ffcf4a', borderRadius: 4, marginRight: 18 }} />
          <div style={{ textShadow: '0 2px 12px rgba(0,0,0,0.9)' }}>
            <div style={{ fontWeight: 900, fontSize: land ? 48 : 54, color: '#fff', lineHeight: 1.15 }}>{iv.name}</div>
            {iv.role && <div style={{ fontWeight: 600, fontSize: land ? 29 : 34, color: 'rgba(255,255,255,0.92)', marginTop: 3 }}>{iv.role}</div>}
          </div>
        </div>
      )}
      {line && (
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: land ? 66 : 480, height: land ? 160 : 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: land ? '0 160px' : '0 70px', opacity: lineOp }}>
          <div style={{ textAlign: 'center', fontFamily: SANS_FONT, fontWeight: 800, fontSize: size, lineHeight: 1.3, letterSpacing: -0.5, color: '#fff', wordBreak: 'keep-all', textWrap: 'balance' as any, WebkitTextStroke: '7px rgba(0,0,0,0.85)', paintOrder: 'stroke fill' }}>{line.text}</div>
        </div>
      )}
    </AbsoluteFill>
  );
};
