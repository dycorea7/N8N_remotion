// 실사 영상 4/4: Claude가 통과시킨 후보만 장면에 붙인다. 검수 응답을 못 읽으면 실사 영상 없이 모두 AI 사진 (엉뚱한 영상보다 낫다)
const BT = String.fromCharCode(96), FENCE = BT + BT + BT;
const prep = $('Footage Candidates').first().json;
const cands = prep.cands || {};
const asked = Object.keys(cands).length;
const picks = {};
let approved = 0, rejected = 0, verdict = null;
if (!prep.skip) {
  const parts = Array.isArray($json.content) ? $json.content : [];
  const raw = parts.filter(function (c) { return c && c.type === 'text'; }).map(function (c) { return c.text || ''; }).join('').split(FENCE + 'json').join('').split(FENCE).join('');
  try { verdict = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)); } catch (e) {}
  if (!verdict || typeof verdict.picks !== 'object') console.log('실사 영상 검수 응답을 읽지 못함 → 실사 영상 없이 AI 사진만 사용: ' + JSON.stringify($json.error || raw.slice(0, 200)));
  else Object.keys(cands).forEach(function (sid) {
    const c = cands[sid];
    const label = String(verdict.picks[sid] || '');
    const n = Number(label.split('-C')[1]);
    const chosen = label.indexOf(sid + '-C') === 0 && n >= 1 ? c.list[n - 1] : null;
    if (!chosen) { rejected++; console.log('  장면 ' + (c.sceneIndex + 1) + ' 「' + c.q + '」 후보 ' + c.list.length + '개 모두 거절 → AI 사진'); return; }
    approved++;
    picks[c.sceneIndex] = { kind: c.kind || 'image', video: chosen.video, poster: chosen.poster, id: chosen.id, page: chosen.page, q: c.q, w: chosen.w, h: chosen.h, dur: chosen.dur, videoStart: chosen.videoStart };
    console.log('  장면 ' + (c.sceneIndex + 1) + ' 「' + c.q + '」 → ' + chosen.page + ' (' + chosen.tags + ')');
  });
}
// 실사 영상은 전체 장면의 20~30%만 (나머지는 애니메이션). 넘치면 이미지 장면을 먼저 남기고 고르게 덜어 낸다
const MAX_SHARE = 0.30;
const eligible = ($('Parse Longform Script').first().json.scenes || []).filter(function (s) { return s.visual && s.visual.type !== 'chapter' && s.visual.type !== 'outro'; }).length;
const cap = Math.max(1, Math.round(eligible * MAX_SHARE));
const keys = Object.keys(picks).map(Number).sort(function (a, b) { return a - b; });
if (keys.length > cap) {
  const img = keys.filter(function (k) { return picks[k].kind === 'image'; }), bg = keys.filter(function (k) { return picks[k].kind !== 'image'; });
  const spread = function (arr, n) { if (n >= arr.length) return arr; const out = []; for (let i = 0; i < n; i++) out.push(arr[Math.floor(i * arr.length / n)]); return out; };
  const keepImg = spread(img, Math.min(img.length, cap));
  const keep = new Set(keepImg.concat(spread(bg, cap - keepImg.length)));
  keys.forEach(function (k) { if (!keep.has(k)) delete picks[k]; });
  console.log('실사 영상 ' + keys.length + '개 → 상한 ' + cap + '개 (장면 ' + eligible + '개의 30%)');
}
approved = Object.keys(picks).length;
console.log('실사 영상 통과 ' + approved + ' / 검수 ' + asked + ' (거절 ' + rejected + ')');
return [{ json: { picks: picks, found: approved, asked: asked, rejected: rejected } }];
