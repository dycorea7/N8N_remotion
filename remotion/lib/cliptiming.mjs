// 드라마 쇼츠(no_voice): 장면 길이를 실제 클립 길이에 맞춘다.
// Flow 클립은 5초·8초 등 길이가 섞일 수 있다. 장면을 고정 길이로 잡으면
// 짧은 클립은 끝난 뒤 마지막 프레임이 멈춰 보이고, 긴 클립은 잘린다.
import { spawnSync } from 'node:child_process';

export const DEFAULT_SCENE_SEC = 7.75; // 클립이 없는 장면(글자 화면)
const SAFETY_SEC = 0.25;               // 장면 전환 겹침(5프레임 ≈ 0.17초) + 여유

export function probeDuration(file) {
  try {
    const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file], { encoding: 'utf8' });
    const d = parseFloat(String(r.stdout || '').trim());
    return Number.isFinite(d) && d > 0 ? d : null;
  } catch (e) { return null; }
}

// 클립 길이 → 장면 길이 (겹침만큼 짧게, 2~12초)
export function sceneDurations(clipSecs) {
  return clipSecs.map(c => (c ? Math.max(2, Math.min(12, c - SAFETY_SEC)) : DEFAULT_SCENE_SEC));
}

// 장면 길이에 맞춘 자막 정렬. prepare()는 장면 경계를 "첫 글자 시작 - 0.15초"로,
// 영상 끝을 "마지막 글자 끝 + 0.9초"로 잡으므로 거기에 맞춰 글자 시각을 놓는다.
export function clipAlignment(narrations, durations) {
  const C = [], S = [], E = [];
  let t0 = 0;
  narrations.forEach((n, i) => {
    const d = durations[i];
    const chars = Array.from(n);
    const a = t0 + 0.15;
    const b = Math.max(a + 0.3, t0 + d - 0.6);
    const step = (b - a) / Math.max(1, chars.length);
    chars.forEach((ch, k) => { C.push(ch); S.push(a + k * step); E.push(a + (k + 1) * step); });
    if (i < narrations.length - 1) { C.push('\n'); S.push(t0 + d - 0.05); E.push(t0 + d); }
    t0 += d;
  });
  if (E.length) E[E.length - 1] = Math.max(S[S.length - 1] + 0.01, t0 - 0.95);
  return { characters: C, character_start_times_seconds: S, character_end_times_seconds: E, total: t0 };
}
