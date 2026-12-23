// 장면 설명 글 → 그림 설정. 대본을 쓰는 Claude가 아래처럼 적어 보낸다 (순서·빠진 항목은 상관없음).
//   place=office; time=night; weather=rain; who=woman 30s think worry; obj=laptop, clock; shot=wide
//   두 사람은 + 로: who=old man talk happy + woman talk
// 형식을 안 지킨 자유로운 영어 문장이 와도 낱말을 찾아 가장 가까운 그림을 고른다.
import { ALIAS, OBJECTS, objName } from './objects';
import { PLACES, PLACE_ALIAS, placeName } from './places';
export type WhoSpec = { kind: 'man' | 'woman' | 'robot'; age: number; pose: string; mood: string; suit: boolean };
export type DrawSpec = { place: string; time: string; weather: string; who: WhoSpec[]; obj: string[]; shot: string };

const POSES = ['stand', 'walk', 'run', 'think', 'worry', 'sad', 'phone', 'point', 'cheer', 'explain', 'arms', 'reach', 'stretch', 'carry', 'read', 'sit', 'work', 'tired', 'meditate', 'talk'];
const POSE_ALIAS: Record<string, string> = { standing: 'stand', walking: 'walk', strolling: 'walk', running: 'run', jogging: 'run', thinking: 'think', wondering: 'think', worried: 'worry', stressed: 'worry', panic: 'worry', headache: 'worry', scrolling: 'phone', texting: 'phone', smartphone: 'phone', pointing: 'point', cheering: 'cheer', celebrating: 'cheer', jumping: 'cheer', explaining: 'explain', presenting: 'explain', gesture: 'explain', crossed: 'arms', confident: 'arms', reaching: 'reach', stretching: 'stretch', yoga: 'stretch', exercising: 'stretch', carrying: 'carry', holding: 'carry', reading: 'read', studying: 'read', sitting: 'sit', seated: 'sit', resting: 'sit', working: 'work', typing: 'work', exhausted: 'tired', slumped: 'tired', meditating: 'meditate', breathing: 'meditate', talking: 'talk', speaking: 'talk', chatting: 'talk', crying: 'sad', lonely: 'sad' };
const MOODS = ['calm', 'happy', 'sad', 'worry', 'angry', 'surprise', 'tired'];
const MOOD_ALIAS: Record<string, string> = { smiling: 'happy', smile: 'happy', joyful: 'happy', proud: 'happy', relieved: 'happy', excited: 'happy', worried: 'worry', anxious: 'worry', nervous: 'worry', stressed: 'worry', frustrated: 'angry', serious: 'calm', focused: 'calm', surprised: 'surprise', shocked: 'surprise', exhausted: 'tired', sleepy: 'tired', depressed: 'sad', lonely: 'sad', crying: 'sad', peaceful: 'calm', content: 'happy' };
const TIMES: Record<string, string> = { night: 'night', midnight: 'night', late: 'night', dark: 'night', moonlit: 'night', evening: 'evening', sunset: 'evening', dusk: 'evening', golden: 'evening', dawn: 'dawn', sunrise: 'dawn', morning: 'dawn', early: 'dawn', day: 'day', daytime: 'day', daylight: 'day', noon: 'day', afternoon: 'day', sunny: 'day', bright: 'day', gray: 'gray', grey: 'gray', cloudy: 'gray', overcast: 'gray', gloomy: 'gray' };
const WX: Record<string, string> = { rain: 'rain', rainy: 'rain', raining: 'rain', drizzle: 'rain', snow: 'snow', snowy: 'snow', snowing: 'snow', leaves: 'leaves', autumn: 'leaves', petals: 'petals', spring: 'petals', blossom: 'petals', fog: 'fog', foggy: 'fog', misty: 'fog', sparkle: 'sparkle', confetti: 'confetti', embers: 'embers' };
const words = (s: string) => String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const poseOf = (w: string[]) => { for (const x of w) { if (POSES.includes(x)) return x; if (POSE_ALIAS[x]) return POSE_ALIAS[x]; } return ''; };
const moodOf = (w: string[]) => { for (const x of w) { if (MOODS.includes(x)) return x; if (MOOD_ALIAS[x]) return MOOD_ALIAS[x]; } return ''; };
const DEFAULT_MOOD: Record<string, string> = { cheer: 'happy', worry: 'worry', sad: 'sad', tired: 'tired', stretch: 'happy', meditate: 'calm' };

function whoOf(txt: string, i: number): WhoSpec | null {
  const w = words(txt); if (!w.length || w[0] === 'none') return null;
  const pose = poseOf(w) || 'stand';
  const age = w.map(x => parseInt(x, 10)).find(n => n >= 18 && n < 100) || (w.some(x => ['old', 'elderly', 'senior', 'grandmother', 'grandfather', 'elder'].includes(x)) ? 66 : w.some(x => ['middle', 'middleaged'].includes(x)) ? 48 : 32);
  const kind = w.some(x => ['robot', 'ai', 'android', 'bot'].includes(x)) ? 'robot' : w.some(x => ['woman', 'female', 'lady', 'mother', 'wife', 'grandmother', 'she', 'her'].includes(x)) ? 'woman' : w.some(x => ['man', 'male', 'gentleman', 'father', 'husband', 'grandfather', 'he', 'his'].includes(x)) ? 'man' : i % 2 ? 'woman' : 'man';
  return { kind, age: Math.max(22, age), pose, mood: moodOf(w.filter(x => x !== pose)) || DEFAULT_MOOD[pose] || 'calm', suit: w.some(x => ['suit', 'boss', 'manager', 'ceo', 'businessman', 'executive', 'businesswoman'].includes(x)) };
}
const HUMAN = /\b(person|people|man|woman|adult|worker|someone|figure|lady|gentleman|couple|employee|manager|robot|boss)\b/i;

export function parseSpec(text: string, i = 0): DrawSpec {
  const src = String(text || ''), f: Record<string, string> = {};
  src.split(/[;\n]/).forEach(p => { const m = p.match(/^\s*([a-z]+)\s*[=:]\s*(.+?)\s*$/i); if (m) f[m[1].toLowerCase()] = m[2]; });
  const w = words(src);
  const scanPlace = () => { for (const x of w) { const k = PLACES[x] ? x : PLACE_ALIAS[x]; if (k && !['inside', 'none', 'desk'].includes(x)) return k; } return w.includes('desk') ? 'office' : ''; };
  const time = TIMES[words(f.time || '')[0]] || w.map(x => TIMES[x]).find(Boolean) || ['day', 'evening', 'dawn', 'night'][i % 4];
  const weather = WX[words(f.weather || '')[0]] || (f.weather ? '' : w.map(x => WX[x]).find(Boolean) || '');
  let who: WhoSpec[] = [];
  if (f.who != null) who = f.who.split(/\+|&|\band\b|\bwith\b/).map(whoOf).filter(Boolean).slice(0, 2) as WhoSpec[];
  else if (!Object.keys(f).length && HUMAN.test(src) && !/\b(no (people|person)|nobody|empty)\b/i.test(src)) { const a = whoOf(src, i); if (a) who = [a]; if (a && /\b(couple|two people|colleagues)\b/i.test(src)) who.push(whoOf('woman talk', 1)!); }
  const raw = f.obj != null ? f.obj.split(/,|\+|\band\b/).map(objName) : Object.keys(f).length ? [] : w.filter(x => (OBJECTS[x] || ALIAS[x]) && !['up', 'down', 'x', 'time', 'night', 'home', 'house', 'people', 'person', 'rain', 'sun', 'work', 'walk', 'tree', 'light', 'lamp', 'love', 'stop', 'self', 'world', 'glass'].includes(x)).map(objName);
  const obj = Array.from(new Set(raw.filter(Boolean))).slice(0, 3);
  const place = placeName(f.place || '') || scanPlace() || (who.length ? ['room', 'street', 'park', 'office'][i % 4] : 'abstract');
  const shot = ['wide', 'mid', 'close'].find(s => (f.shot || '').toLowerCase().includes(s)) || (i % 3 === 1 ? 'mid' : 'wide');
  return { place, time: ['space', 'subway'].includes(place) && time === 'day' ? 'evening' : time, weather, who, obj, shot };
}
