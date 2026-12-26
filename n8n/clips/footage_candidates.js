// 실사 영상 2/4: 장면마다 Pixabay 결과에서 후보를 최대 2개 고르고, Claude가 썸네일을 직접 보고 검수하도록 요청을 만든다
//  - 1차로 태그로 걸러낸다: 아이·미성년, 노출, 술·담배·무기·폭력, 정치(시위·국기·경찰), 로고·글자
//  - 가로 영상, 5초 이상, 폭 1280 이상만. 같은 영상은 한 장면에만
const NL = String.fromCharCode(10);
const MAX_PER_SCENE = 2, MAX_IMAGES = 90;   // 롱폼은 장면이 많아 장면당 후보 2개
const jobs = $('Prepare Footage Jobs').all().map(function (i) { return i.json; });
const res = $('Pixabay Search').all().map(function (i) { return i.json; });
const p = $('Parse Longform Script').first().json;
const BANNED = ['child','children','kid','kids','baby','babies','girl','girls','boy','boys','toddler','teen','teens','teenager','school','student','students','infant','daughter','son',
  'bikini','swimsuit','sexy','lingerie','nude','blood','gun','weapon','war','soldier','police','protest','flag','smoking','cigarette','beer','wine','whiskey','alcohol','cocktail','drunk','christmas','halloween','logo','brand','text','watermark','slaughter',
  'gambling','casino','drugs','pills','syringe','surgery','hospital bed','funeral','coffin','skull','explosion','fire','riot','crash'];
const tagsOf = function (h) { return String(h.tags || '').toLowerCase().split(',').map(function (t) { return t.trim(); }).filter(Boolean); };
// 로켓·우주 장면: 엔진 불꽃과 기체에 적힌 글자·국기는 자연스러우니 태그로 거르지 않는다
const SPACE_OK = ['fire', 'explosion', 'flag', 'logo', 'brand', 'text'];
const nasa = {};
try {
  const nj = $('NASA Jobs').all(), nr = $('NASA Search').all();
  nj.forEach(function (x, k) { if (!x.json.skip) nasa[x.json.sceneIndex] = ((((nr[k] || {}).json || {}).collection || {}).items) || []; });
} catch (e) { console.log('NASA 검색 결과 없음'); }
// NASA 영상: 회견·인터뷰·행사와 제3자 저작권 표시가 있는 것은 뺀다
const NASA_SKIP = /briefing|conference|interview|remarks|ceremony|speech|panel|podcast|hearing|this week|town ?hall|q ?& ?a|student|school|kids|children|trailer|music video|media|social|webcast|poll\b|inside ksc|down.to.earth|talks|profile/i;
const NASA_RIGHTS = /copyright|©|courtesy|all rights reserved|getty|shutterstock/i;
const nasaList = function (idx) {
  const out = [];
  (nasa[idx] || []).forEach(function (it) {
    const d = (it.data || [])[0] || {}, id = String(d.nasa_id || '');
    const thumb = encodeURI(decodeURI(String(((it.links || []).filter(function (l) { return /\.(jpe?g|png)$/i.test(l.href || '') && !((l.width || 0) > 2000); }).sort(function (a, b) { return (b.width || 0) - (a.width || 0); })[0] || {}).href || ''))).replace(/^http:/, 'https:');
    if (out.length >= 2 || !id || used['nasa:' + id] || !/^https:.*\.(jpe?g|png)$/i.test(thumb)) return;
    if (NASA_SKIP.test((d.title || '') + ' ' + id.replace(/_/g, ' ')) || NASA_RIGHTS.test((d.title || '') + ' ' + (d.description || '') + ' ' + (d.secondary_creator || ''))) return;
    out.push({ id: 'nasa:' + id, tags: 'NASA: ' + String(d.title || '').slice(0, 100) + ' - ' + String(d.description || '').slice(0, 140), thumb: thumb, video: 'nasa:' + id, poster: thumb, page: 'https://images.nasa.gov/details/' + encodeURIComponent(id), w: 1920, h: 1080, dur: 0, videoStart: 0 });
  });
  return out;
};
const badTag = function (tags, space) {
  if (space) tags = tags.filter(function (t) { return SPACE_OK.indexOf(t) < 0; });
  return tags.some(function (t) { return BANNED.indexOf(t) >= 0 || t.split(' ').some(function (w) { return BANNED.indexOf(w) >= 0; }); });
};
const used = {};
const cands = {};
const content = [];
let images = 0, scenesAsked = 0;
jobs.forEach(function (j, k) {
  if (j.skip) return;
  const hits = Array.isArray((res[k] || {}).hits) ? res[k].hits : [];
  const space = !!nasa[j.sceneIndex];
  const list = nasaList(j.sceneIndex), max = Math.max(MAX_PER_SCENE, list.length + (space ? 1 : 0));
  hits.forEach(function (h) {
    if (list.length >= max || used[h.id] || !(h.duration >= 5)) return;
    const tags = tagsOf(h);
    if (badTag(tags, space)) return;
    const vs = h.videos || {};
    const opts = ['tiny', 'small', 'medium', 'large'].map(function (n) { return Object.assign({ n: n }, vs[n] || {}); }).filter(function (o) { return o.url && o.width && o.height; });
    if (!opts.length || opts[0].width <= opts[0].height) return;
    const sharp = opts.filter(function (o) { return o.width >= 1900 && (o.size || 0) <= 60e6; }).sort(function (a, b) { return (a.size || 0) - (b.size || 0); });
    const best = sharp[0] || opts.slice().sort(function (a, b) { return b.width - a.width; })[0];
    if (best.width < 1280) return;
    const thumb = best.thumbnail || (vs.medium && vs.medium.thumbnail) || (vs.small && vs.small.thumbnail) || (vs.tiny && vs.tiny.thumbnail) || '';
    if (!/^https:/.test(thumb)) return;
    list.push({ id: h.id, tags: tags.join(', '), thumb: thumb, video: best.url, poster: thumb, page: h.pageURL, w: best.width, h: best.height, dur: h.duration,
      videoStart: Math.round(Math.min(2, Math.max(0, (h.duration - 6) / 2)) * 10) / 10 });
  });
  if (!list.length || images + list.length > MAX_IMAGES) return;
  scenesAsked++;
  const sid = 'S' + j.sceneIndex;
  cands[sid] = { sceneIndex: j.sceneIndex, kind: j.kind || 'image', q: j.q, list: list };
  list.forEach(function (c) { used[c.id] = true; });
  content.push({ type: 'text', text: NL + '=== ' + sid + ' ===' + NL + 'Narration (Korean): ' + j.narration + NL + 'What the scene should show' + (j.kind === 'bg' ? ' (background behind on-screen text)' : '') + ': ' + j.prompt + NL + 'Search used: ' + j.q });
  list.forEach(function (c, ci) {
    content.push({ type: 'text', text: sid + '-C' + (ci + 1) + ' (stock tags: ' + c.tags + ')' });
    content.push({ type: 'image', source: { type: 'url', url: c.thumb } });
    images++;
  });
});
if (!scenesAsked) { console.log('검수할 실사 영상 후보 없음 → 모두 AI 사진'); return [{ json: { skip: true, cands: {} } }]; }
const topic = String(p.topic || p.title || '');
const intro = 'You check stock-video clips for a Korean YouTube explainer video. Title: ' + p.title + ' / topic: ' + topic + '.' + NL +
  'For each scene you get the narration, what the picture should show and up to 3 candidate clips (one frame each). Choose the candidate that clearly shows THAT moment, place, object or action, so a viewer instantly sees why it is on screen. A calm general shot that fits literally is fine (coins on a table for saving money, a person walking in a park for exercise, a city at night for modern stress). Reject a candidate if it shows a different subject, children or teenagers, a close-up of an identifiable face as the main subject, text, logos or brands, political symbols, flags or protests, alcohol, smoking, gambling, weapons, violence, hospitals or medical procedures, anything sexual, or anything cheesy, staged-looking or that would confuse a viewer. For rocket and space scenes, engine flames, agency markings and flags painted on a vehicle are fine, but reject title cards, control-room or press-event shots. When unsure, choose none - an AI picture will be used instead, and a wrong clip is much worse than no clip.';
const outro = NL + 'Reply ONLY with JSON, first character the opening brace: {"picks": {"S12": "S12-C2", "S15": null}} with every scene id listed above.';
const body = { model: 'claude-sonnet-4-6', max_tokens: 1500, temperature: 0, messages: [{ role: 'user', content: [{ type: 'text', text: intro }].concat(content).concat([{ type: 'text', text: outro }]) }] };
console.log('실사 영상 검수 요청: 장면 ' + scenesAsked + '개, 후보 썸네일 ' + images + '장');
return [{ json: { skip: false, cands: cands, body: body } }];
