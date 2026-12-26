// 업로드할 설명란: Claude 설명 + 렌더 결과의 챕터 시각(유튜브 챕터) + 원본 쇼츠 링크 + 해시태그
const p = $('Parse Longform Script').first().json;
const r = $('Check Render Result').first().json;
const fmt = function (sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const pad = function (n) { return String(n).padStart(2, '0'); };
  return h ? h + ':' + pad(m) + ':' + pad(s) : pad(m) + ':' + pad(s);
};
// 유튜브 챕터 조건: 00:00 시작, 3개 이상, 각 10초 이상
let chapters = (r.chapters || []).filter(function (c) { return c && c.title && Number.isFinite(Number(c.start)); });
chapters = chapters.filter(function (c, i) { return i === 0 || Number(c.start) - Number(chapters[i - 1].start) >= 10; });
let chapterBlock = '';
if (chapters.length >= 3) {
  chapters[0].start = 0;
  chapterBlock = '\n\n⏱ 목차\n' + chapters.map(function (c) { return fmt(c.start) + ' ' + c.title; }).join('\n');
}
// 출처: 인터뷰 클립(제목·링크·라이선스)과 NASA 영상
const sources = p.clipsUsed.map(function (c) { return '- ' + c.name + ': ' + (c.credit || c.source) + (c.license && !c.credit ? ' (' + c.license + ')' : '') + (c.sourceUrl ? ' ' + c.sourceUrl : ''); }).filter(function (x, i, a) { return a.indexOf(x) === i; });
if (Number(r.nasa) > 0) sources.push('- 우주·로켓 영상: NASA (images.nasa.gov)');
const sourceBlock = '\n\n🎬 영상 출처\n' + sources.join('\n');
const tail = sourceBlock + '\n\n' + (p.hashtags || []).join(' ');
const description = (p.description + chapterBlock).slice(0, Math.max(0, 4900 - tail.length)) + tail;
console.log('챕터 ' + chapters.length + '개 | 설명 ' + description.length + '자');
return [{ json: { title: p.title, description: description, tags: p.tagStr, chapterCount: chapters.length } }];
