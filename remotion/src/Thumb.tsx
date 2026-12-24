import React from 'react';
import { AbsoluteFill, Img } from 'remotion';
import { ThumbProps } from './types';
import { themeFor, SANS_FONT } from './theme';
import { resolveSrc } from './assets';
import { loadFonts } from './fonts';

loadFonts();

// 띄어쓰기로 나누되 "148만 원"처럼 숫자와 단위는 한 덩어리로 (줄이 갈리지 않게)
const splitWords = (text?: string) => String(text || '').split(/\s+/).filter(Boolean).reduce<string[]>((a, w) => {
  if (a.length && /\d(천|백|만|억|조)*$/.test(a[a.length - 1]) && /^(원|달러|명|배|년|개월|개|일|시간|분)/.test(w)) a[a.length - 1] += '\u00a0' + w; else a.push(w);
  return a;
}, []);

// 롱폼 썸네일 1280×720: 왼쪽에 큰 문구(강조 단어 색), 오른쪽은 AI 이미지
export const Thumb: React.FC<ThumbProps> = ({ category, lang, text, highlight = [], src, badge }) => {
  const theme = themeFor(category);
  const words = splitWords(text);
  const hl = highlight.map(h => h.replace(/\s+/g, ''));
  const len = String(text || '').replace(/\s/g, '').length;
  const size = lang === 'ko' ? (len > 20 ? 82 : len > 14 ? 94 : len > 10 ? 108 : 128) : (len > 26 ? 80 : 96);
  return (
    <AbsoluteFill style={{ background: `linear-gradient(135deg, ${theme.bg1}, ${theme.bg2})` }}>
      {src && (
        <AbsoluteFill style={{ left: 420 }}>
          <Img src={resolveSrc(src)!} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </AbsoluteFill>
      )}
      <AbsoluteFill style={{ background: `linear-gradient(90deg, ${theme.bg1} 0%, ${theme.bg1} 34%, rgba(0,0,0,0.55) 58%, rgba(0,0,0,0) 80%)` }} />
      <AbsoluteFill style={{ padding: '0 0 0 64px', justifyContent: 'center', width: 900 }}>
        {badge && <div style={{ alignSelf: 'flex-start', padding: '10px 24px', borderRadius: 14, background: theme.accent, color: theme.bg1, fontFamily: SANS_FONT, fontWeight: 900, fontSize: 34, marginBottom: 26 }}>{badge}</div>}
        <div style={{ fontFamily: SANS_FONT, fontWeight: 900, fontSize: size, lineHeight: 1.12, letterSpacing: lang === 'ko' ? -3 : -1, color: '#fff', wordBreak: 'keep-all' }}>
          {words.map((w, i) => {
            const isHl = hl.some(h => h && (w.replace(/\s+/g, '').includes(h) || (h.includes(w.replace(/[^\p{L}\p{N}]/gu, '')) && w.length > 1)));
            return <span key={i} style={{ color: isHl ? theme.accent : '#fff', WebkitTextStroke: '6px rgba(0,0,0,0.9)', paintOrder: 'stroke fill', textShadow: '0 8px 30px rgba(0,0,0,0.6)', marginRight: size * 0.22, display: 'inline-block' }}>{w}</span>;
          })}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// 쇼츠 썸네일 1080×1920: 사진을 화면 가득, 가운데 위쪽(검색·채널 화면에서 잘리지 않는 영역)에 큰 문구
export const ShortThumbInner: React.FC<ThumbProps> = ({ category, lang, text, highlight = [], src, badge }) => {
  const theme = themeFor(category);
  const words = splitWords(text);
  const hl = highlight.map(h => h.replace(/\s+/g, ''));
  const len = String(text || '').replace(/\s/g, '').length;
  const size = lang === 'ko' ? (len > 20 ? 114 : len > 14 ? 128 : len > 9 ? 150 : 176) : (len > 24 ? 104 : 128);
  return (
    <AbsoluteFill style={{ background: `linear-gradient(160deg, ${theme.bg1}, ${theme.bg2})` }}>
      {src && <Img src={resolveSrc(src)!} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
      <AbsoluteFill style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.15) 0%, rgba(0,0,0,0.55) 28%, rgba(0,0,0,0.6) 52%, rgba(0,0,0,0.1) 75%, rgba(0,0,0,0) 100%)' }} />
      <AbsoluteFill style={{ top: 420, height: 720, padding: '0 70px', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
        {badge && <div style={{ padding: '14px 34px', borderRadius: 18, background: theme.accent, color: theme.bg1, fontFamily: SANS_FONT, fontWeight: 900, fontSize: 52, marginBottom: 34 }}>{badge}</div>}
        <div style={{ fontFamily: SANS_FONT, fontWeight: 900, fontSize: size, lineHeight: 1.1, letterSpacing: lang === 'ko' ? -4 : -1, color: '#fff', wordBreak: 'keep-all' }}>
          {words.map((w, i) => {
            const isHl = hl.some(h => h && (w.replace(/\s+/g, '').includes(h) || (h.includes(w.replace(/[^\p{L}\p{N}]/gu, '')) && w.length > 1)));
            return <span key={i} style={{ color: isHl ? theme.accent : '#fff', WebkitTextStroke: '8px rgba(0,0,0,0.92)', paintOrder: 'stroke fill', textShadow: '0 10px 36px rgba(0,0,0,0.7)', marginRight: size * 0.2, display: 'inline-block' }}>{w}</span>;
          })}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
export const ThumbShort = ShortThumbInner;
