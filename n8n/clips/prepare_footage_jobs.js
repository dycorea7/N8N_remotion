// 실사 영상 1/4: Claude가 footage(이미지 장면)·bgFootage(그래픽 뒤 배경) 검색어를 붙인 장면마다 Pixabay 영상 검색 1건 (최대 MAX_SEARCH건)
//  - Pixabay: 상업적 이용 가능·출처 표기 불필요. 검색어가 없으면 skip 1건만 내보내 다음 단계가 계속 돈다
//  - 한 단어 검색어(potato, container…)는 엉뚱한 영상이 걸리므로 3단어 미만이면 검색하지 않는다 (그 장면은 AI 사진)
const MAX_SEARCH = 70;   // Pixabay 한도(분당 100회) 안에서
const p = $('Parse Longform Script').first().json;
const jobs = [];
(p.scenes || []).forEach(function (sc, i) {
  const v = sc.visual;
  if (!v || v.type === 'chapter' || v.type === 'outro') return;
  // 이미지 장면은 footage, 그래픽 장면은 그 뒤에 깔 bgFootage (bg 사진 프롬프트가 있을 때만)
  const kind = v.type === 'image' ? 'image' : 'bg';
  if (kind === 'bg' && !v.bg) return;
  const words = String((kind === 'image' ? v.footage : v.bgFootage) || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(' ').filter(Boolean).slice(0, 5);
  if (words.length < 3 || jobs.length >= MAX_SEARCH) return;
  jobs.push({ json: { sceneIndex: i, kind: kind, q: words.join(' '), narration: String(sc.display || sc.narration || '').slice(0, 140), prompt: String((kind === 'image' ? v.prompt : v.bg) || '').slice(0, 200) } });
});
console.log('실사 영상 검색 ' + jobs.length + '건: ' + jobs.map(function (j) { return j.json.q; }).join(' / '));
return jobs.length ? jobs : [{ json: { skip: true, q: 'nature landscape' } }];
