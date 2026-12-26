// [롱폼] image 장면마다 fal.ai 요청 1건 + 썸네일 1건(sceneIndex -1). 16:9.
const p = $('Parse Longform Script').first().json;
// 실사 영상(Pixabay)이 통과한 장면은 AI 그림을 만들지 않는다. AI 그림 최대 장수 (썸네일 제외)
const MAX_AI = 100;
let footage = {};
try { footage = $('Pick Footage').first().json.picks || {}; } catch (e) {}

// 화풍은 카테고리로 정한다 (v2와 같은 톤). 프롬프트에는 장면 내용만 있고, 여기서 화풍을 붙인다.
// 애니풍은 인물이 어려 보이기 쉬워서 성인임을 분명히 적는다. 교복류는 금지.
// 주의: 이미지 모델은 '~없이'라는 부정어를 잘 못 알아듣고 단어 자체를 그린다 (예: "no school uniform" → 교복을 그림).
// 그래서 금지할 옷·사람을 문구에 적지 않고, 사람이 나오는 장면에만 '어떤 사람인지'를 긍정형으로 적는다.
const BASE_SAFETY = 'wholesome, modest, clean image without any written words or logos';
const PERSON_RE = /\b(person|people|man|men|woman|women|figure|adult|someone|lady|gentleman|couple|family|parent|mother|father|worker|hands?|face)\b/i;
const NO_PEOPLE_RE = /\b(no (people|person|humans?|figures?)|empty|unoccupied|nobody)\b/i;
function safetyFor(scene) {
  if (NO_PEOPLE_RE.test(scene) || !PERSON_RE.test(scene)) return 'empty scene with no human figures, ' + BASE_SAFETY;
  return 'the person is a mature adult in their forties or older, wearing an everyday knit sweater or plain casual shirt, ' + BASE_SAFETY;
}
const FRAME = 'upright wide cinematic 16:9 landscape composition with a level horizon, clear focal subject, calm uncluttered area near the bottom';
const THUMB_FRAME = 'wide 16:9 landscape composition, one striking subject on the right half, simple darker background on the left half, high contrast, vivid';
const SHINKAI = {
  prefix: 'An anime style illustration inspired by Makoto Shinkai',
  suffix: 'rich hyper-detailed background true to the described place and time of day, cinematic lighting, vivid natural colour, emotional atmosphere, masterpiece'
};
const STYLES = {
  bible: {
    prefix: 'A sacred devotional illustration with luminous painterly light',
    suffix: 'golden light breaking through clouds, soft radiant glow, classical oil painting texture, warm ochre and amber palette, reverent peaceful atmosphere, hyper-detailed'
  },
  health: {
    prefix: 'A photorealistic cinematic photograph',
    suffix: 'shot on 50mm lens at f1.8, shallow depth of field, bright natural daylight, clean crisp detail, fresh airy colour grade, subtle film grain'
  },
  quote: SHINKAI, wealth: SHINKAI, other: SHINKAI
};

function sanitizePrompt(text) {
  let out = String(text || '');
  const rules = [
    [/\b(nude|naked|topless|lingerie|bikini|swimsuit|shirtless|undressed|underwear|cleavage|thighs?|curvy|busty|seductive|sensual|sexy|erotic|provocative|revealing|skimpy|tight[- ]fitting|wet clothes|wet shirt)\b/gi, ''],
    [/\b(sultry|flirt\w*|intimate|caress\w*|lying on a bed)\b/gi, ''],
    // 미성년 묘사는 성인으로 바꾼다. 이 규칙은 완화하지 않는다.
    [/\b(a |an |the )?(young|little|small|teenage|teen|adolescent|high[- ]school|middle[- ]school|school[- ]age)\s+(girl|boy|child|kid|student|schoolgirl|schoolboy)s?\b/gi, 'a young adult'],
    [/\b(teenagers?|teens?|adolescents?|schoolchildren|schoolgirls?|schoolboys?|minors?)\b/gi, 'young adults'],
    [/\b(girls|boys|children|kids|toddlers?|babies|baby)\b/gi, 'young adults'],
    [/\b(girl|boy|child|kid)\b/gi, 'young adult'],
    // 위에서 내려다본 구도는 세로 화면에서 그림이 옆으로 누워 나오기 쉽다 → 눈높이 구도로
    [/\b(top[- ]down|overhead|bird'?s[- ]eye|flat[- ]lay|from above)( view| shot| angle| perspective)?\b/gi, 'eye-level close view'],
    [/\b(school uniforms?|sailor (uniform|collar)|schoolbag|school bag|classroom|high school)\b/gi, 'adult casual clothes'],
    [/\byoung adults?\b/gi, 'adult in their thirties'],
    [/\b(young|youthful|cute)\s+(woman|man|person|lady|guy)\b/gi, 'adult $2 in their thirties'],
    [/\ba adult\b/gi, 'an adult'],
    [/\b(blood|bloody|bleeding|wound|wounds|gore|gory|corpse|cadaver)\b/gi, ''],
    [/,?\s*(9:16( aspect ratio)?|--ar\s*\d+:\d+|anime style|Makoto Shinkai style|photorealistic|oil painting|8k|masterpiece|no text|no logos)\b/gi, ''],
    [/\s{2,}/g, ' '], [/\s+,/g, ','], [/,\s*,+/g, ','], [/^[\s,.]+|[\s,.]+$/g, '']
  ];
  for (const [re, rep] of rules) out = out.replace(re, rep);
  return out;
}

// 'ai' 스타일 롱폼: 배경 그림이 없는 그래픽 장면에도 AI 일러스트 배경을 깐다 (가장 가까운 장면의 그림 설명을 빌려 와 구도만 바꾼다)
// 스타일 고르는 규칙은 Build Render Job과 같아야 한다
const STYLE_BY_CATEGORY = { wealth: 'bank' };
const ROTATION = ['editorial', 'whiteboard', 'ai', 'flat'];
const FORCE_STYLE = '';
function pickStyle() {
  if (STYLE_BY_CATEGORY[p.category]) return STYLE_BY_CATEGORY[p.category];
  if (FORCE_STYLE) return FORCE_STYLE;
  if (p.format === 'sermon' || p.category === 'bible') return 'classic';
  let n = 0;
  try { n = $('Read Longform Log').all().filter(i => i.json && Object.keys(i.json).length).length; } catch (e) {}
  return ROTATION[n % ROTATION.length];
}
const style = STYLES[p.category] || SHINKAI;
const jobs = [];
(p.scenes || []).forEach((s, i) => {
  const v = s.visual;
  if (!v || v.type !== 'image' || footage[i] || jobs.length >= MAX_AI) return;
  const scene = sanitizePrompt(v.prompt);
  if (scene.replace(/[^a-z]/gi, '').length < 15) return;
  jobs.push({ json: {
    sceneIndex: i,
    body: {
      prompt: style.prefix + '. ' + scene + ', ' + style.suffix + ', ' + FRAME + ', ' + safetyFor(scene),
      image_size: { width: 1920, height: 1080 },
      num_images: 1,
      enable_safety_checker: true
    }
  } });
});

// 그래픽 장면 뒤 사진 배경(bg): 글자·그래픽이 올라가므로 단순하고 차분한 구도로
const BG_FRAME = 'simple uncluttered composition with soft calm areas, gentle depth of field, works as a background behind on-screen graphics';
// editorial·화이트보드·플랫 스타일은 그래픽 장면을 스타일 배경(종이·보드·크림) 위 애니메이션으로 둔다 → 그래픽 뒤 AI 사진은 만들지 않는다 (실사 영상 배경은 그대로)
const GRAPHIC_BG_AI = !['editorial', 'whiteboard', 'flat'].includes(pickStyle());
(p.scenes || []).forEach((s, i) => {
  const v = s.visual;
  if (!GRAPHIC_BG_AI || !v || v.type === 'image' || !v.bg || footage[i] || jobs.length >= MAX_AI) return;
  const scene = sanitizePrompt(v.bg);
  if (scene.replace(/[^a-z]/gi, '').length < 15) return;
  jobs.push({ json: {
    sceneIndex: i, kind: 'bg',
    body: {
      prompt: style.prefix + '. ' + scene + ', ' + style.suffix + ', ' + FRAME + ', ' + BG_FRAME + ', ' + safetyFor(scene),
      image_size: { width: 1920, height: 1080 },
      num_images: 1,
      enable_safety_checker: true
    }
  } });
});

if (pickStyle() === 'ai') {
  const sc = p.scenes || [];
  const has = new Set(jobs.map(j => j.json.sceneIndex));
  const VIEWS = ['a wider establishing view of the same place', 'a quiet detail of the same setting', 'the same place from a different angle', 'the same atmosphere at a slightly different moment'];
  sc.forEach((s, i) => {
    const v = s.visual;
    if (!v || ['image', 'chapter', 'outro'].includes(v.type) || has.has(i) || footage[i] || jobs.length >= MAX_AI) return;
    let src = '';
    for (let d = 1; d < sc.length && !src; d++) for (const j of [i - d, i + d]) { const w = sc[j] && sc[j].visual; if (!src && w && (w.prompt || w.bg)) src = w.prompt || w.bg; }
    const scene = sanitizePrompt(src);
    if (scene.replace(/[^a-z]/gi, '').length < 15) return;
    jobs.push({ json: { sceneIndex: i, kind: 'bg', body: { prompt: SHINKAI.prefix + '. ' + scene + ', ' + VIEWS[i % VIEWS.length] + ', ' + SHINKAI.suffix + ', ' + FRAME + ', ' + BG_FRAME + ', ' + safetyFor(scene), image_size: { width: 1920, height: 1080 }, num_images: 1, enable_safety_checker: true } } });
  });
  console.log("'ai' 스타일: 그래픽 장면 배경 그림 추가 → 요청 " + jobs.length + '건');
}

const tp = sanitizePrompt(p.thumbnail && p.thumbnail.prompt);
if (tp.replace(/[^a-z]/gi, '').length >= 15) {
  jobs.push({ json: { sceneIndex: -1, body: { prompt: style.prefix + '. ' + tp + ', ' + style.suffix + ', ' + THUMB_FRAME + ', ' + safetyFor(tp), image_size: { width: 1920, height: 1080 }, num_images: 1, enable_safety_checker: true } } });
}
console.log('AI 그림 요청 ' + jobs.length + '건 (' + p.category + ', 썸네일 포함) | 실사 영상 장면 ' + Object.keys(footage).length + '개');
return jobs.length ? jobs : [{ json: { skip: true } }];
