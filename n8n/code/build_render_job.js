// ===== 설정 =====
// 렌더용 GitHub 저장소 "아이디/저장소이름"
const GITHUB_REPO = 'dycorea7/N8N_remotion';
const GITHUB_BRANCH = 'main';
const MUSIC_VOLUME = 0.16;
// 영상 스타일: 'classic' = 기존 카드형 / 'glyph' = 글자로 그린 이미지·글자 바닥·네온 타이포 (참고 영상 스타일)
// 'hud' = 에디토리얼 HUD (추적 상자·태그 카드·플랩 숫자) / 'pop' = 원색 블록·초대형 타이포·도형 모핑 / 'keynote' = 애플 키노트풍 (오프화이트·검은 UI·리퀘드 글래스·커서)
// 'editorial' = 다큐 설명 영상풍 종이 콜라주 (크림 종이·큰 빨간 원·테이프 붙인 사진·빨간 마커·스톱모션)
// 'bank' = 모바일 은행 앱·영수증 (잔액 카운터·소비 분석 막대·자동이체 토글·영수증 출력·이체 완료 화면). 돈 주제 전용
const STYLE_BY_CATEGORY = { wealth: 'bank' };
// ================

// 영상 스타일
//  - 카테고리 고정: STYLE_BY_CATEGORY (돈·경제 = bank)
//  - 설교·성경: 항상 classic
//  - 나머지: Claude가 주제에 맞다고 고른 스타일(hud / classic / pop / keynote / editorial). 'either'면 다섯 가지를 날마다 돌아가며 쓴다
// 2026-11-13: 새 스킨 추가 — 'whiteboard' = 흰 보드·손글씨·흔들리는 선 / 'flat' = 크림 배경 플랫 일러스트 / 'ai' = AI 일러스트(신카이풍) 배경
const ROTATION = ['classic', 'hud', 'pop', 'keynote', 'editorial', 'whiteboard', 'flat', 'ai'];
// Claude가 고른 스타일 원문 (Parse Script JSON은 옛 목록만 알아서 새 스타일을 either로 바꾼다 → 여기서 응답을 직접 읽는다)
function rawStyle() {
  try {
    const c = $('Claude - Script & Motion Design').first().json.content;
    const t = (Array.isArray(c) ? c : []).map(x => x && x.text || '').join('');
    const m = t.match(/"style"\s*:\s*"([a-z]+)"/i);
    return m ? m[1].toLowerCase() : '';
  } catch (e) { return ''; }
}
function pickStyle(p) {
  if (STYLE_BY_CATEGORY[p.category]) return STYLE_BY_CATEGORY[p.category];
  if (p.format === 'sermon' || p.category === 'bible') return 'classic';
  const raw = rawStyle();
  if (ROTATION.includes(raw)) return raw;
  if (ROTATION.includes(p.styleFit)) return p.styleFit;
  return ROTATION[Math.floor(Date.now() / 86400000) % ROTATION.length];
}

if (!GITHUB_REPO) throw new Error('Build Render Job 노드의 GITHUB_REPO에 저장소 이름(아이디/저장소)을 입력하세요');

const p = $('Parse Script JSON').first().json;
// v3 감정 표시([playful] 등)는 음성 연기에만 쓰고 자막·장면 타이밍에서는 뺀다 → 남은 글자가 장면 narration을 줄바꿈으로 이은 것과 정확히 같아진다
function stripTags(al) {
  const c = al.characters || [], st = al.character_start_times_seconds || [], en = al.character_end_times_seconds || [];
  const C = [], S = [], E = [];
  let inTag = false, skipSpace = false;
  for (let i = 0; i < c.length; i++) {
    const ch = c[i];
    if (ch === '[') { inTag = true; continue; }
    if (inTag) { if (ch === ']') { inTag = false; skipSpace = true; } continue; }
    if (skipSpace && ch === ' ') { skipSpace = false; continue; }
    skipSpace = false;
    C.push(ch); S.push(st[i]); E.push(en[i]);
  }
  return { characters: C, character_start_times_seconds: S, character_end_times_seconds: E };
}
const tts = $('ElevenLabs TTS (timestamps)').first().json;
if (!tts.audio_base64 || !tts.alignment) throw new Error('ElevenLabs 응답에 audio_base64/alignment가 없습니다: ' + JSON.stringify(tts).slice(0, 300));
const alignment = stripTags(tts.alignment);

// ── 장면 그림: AI 그림을 만들지 않는다. 대본에 적힌 장면 설명(place=…; who=…; obj=…)을 렌더러가 코드로 그린다 (remotion/src/draw, 비용 0원) ──
const scenes = JSON.parse(JSON.stringify(p.scenes));
const style = pickStyle(p);
// 화이트보드·플랫 스킨은 그래픽 장면을 스킨 배경 위에 그린다 → 그래픽 뒤 그림은 넣지 않는다
const SKIP_GRAPHIC_BG = ['whiteboard', 'flat'].includes(style);
let drawn = 0;
for (const s of scenes) {
  const v = s.visual;
  if (!v) continue;
  const desc = String((v.type === 'image' ? v.prompt : SKIP_GRAPHIC_BG ? '' : v.bg) || '').trim();
  if (desc && v.type !== 'chapter') { v.draw = desc.slice(0, 400); drawn++; }
  delete v.prompt; delete v.bg; delete v.footage; delete v.bgFootage;
}
// 처음-끝 이어짐: 마지막 장면 뒤에 첫 장면 그림을 깔아, 쇼츠가 다시 시작될 때 화면이 끊기지 않고 이어지게 한다
const firstV = scenes[0] && scenes[0].visual, lastV = scenes.length > 1 && scenes[scenes.length - 1].visual;
if (firstV && firstV.draw && lastV && lastV.type !== 'image') { if (!lastV.draw) drawn++; lastV.draw = firstV.draw; }
const textOnly = scenes.filter(s => !(s.visual && s.visual.draw)).length;

// ── 배경음악: 드라이브 라이브러리에서 무드에 맞는 곡 하나 ──
let musicUrl = '', musicName = 'none';
let files = [];
try { files = $('List Music Files').all().map(i => i.json).filter(f => f && f.id && f.name); } catch (e) { /* 폴더 조회 실패 */ }
const lower = f => f.name.toLowerCase();
const MOODS = ['calm_reflective', 'hopeful_uplifting', 'tense_dramatic', 'dark_serious', 'warm_gentle'];
let pool = [];
if (p.format === 'sermon') pool = files.filter(f => lower(f).startsWith('hymn'));
if (!pool.length) pool = files.filter(f => lower(f).startsWith(p.mood));
if (!pool.length) pool = files.filter(f => MOODS.some(m => lower(f).startsWith(m)));
if (pool.length) {
  const pick = pool[Math.floor(Math.random() * pool.length)];
  musicUrl = 'https://drive.google.com/uc?export=download&id=' + pick.id;
  musicName = pick.name;
}

const jobId = 'ms_' + $now.toFormat('yyyyMMdd_HHmmss') + '_' + Math.random().toString(36).slice(2, 7);
const job = {
  job_id: jobId, lang: p.subtitleLang, category: p.category, title: p.title,
  scenes, alignment, audio_base64: tts.audio_base64,
  music_url: musicUrl, music_volume: MUSIC_VOLUME, style
};
const text = JSON.stringify(job);
console.log('job ' + jobId + ' | style ' + job.style + ' (fit ' + (p.styleFit || '-') + ') | ' + Math.round(text.length / 1024) + 'KB | 코드 그림 ' + drawn + '장면 | 그림 없는 장면 ' + textOnly + ' | music: ' + musicName);
console.log(scenes.map((s, i) => (i + 1) + ') ' + (s.visual && s.visual.draw || '-')).join('\n'));

return [{
  json: { jobId, repo: GITHUB_REPO, branch: GITHUB_BRANCH, drawn, textOnly, musicName, sceneTypes: scenes.map(s => s.visual && s.visual.type).join(' → ') },
  binary: { data: { data: Buffer.from(text, 'utf8').toString('base64'), mimeType: 'application/json', fileName: jobId + '.json' } }
}];
