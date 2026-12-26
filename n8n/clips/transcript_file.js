// 위키미디어 영상을 새로 받아썼으면 낱말과 시각만 추려 드라이브에 저장한다 (다시 실행해도 영상을 또 받지 않게)
if (!$('Commons Check').isExecuted) return [];
const names = $('Commons Check').all().map(i => i.json);
return $input.all().map((it, k) => {
  const j = it.json, words = (j.words || []).filter(w => w && w.type !== 'spacing').map(w => ({ text: w.text, start: w.start, end: w.end, type: w.type, speaker_id: w.speaker_id }));
  if (!names[k] || words.length < 3) return null;
  const text = JSON.stringify({ language_code: j.language_code || '', source: names[k].page, license: names[k].license, artist: names[k].artist, words });
  return { json: { name: names[k].transcriptName }, binary: { data: { data: Buffer.from(text, 'utf8').toString('base64'), mimeType: 'application/json', fileName: names[k].transcriptName } } };
}).filter(Boolean);
