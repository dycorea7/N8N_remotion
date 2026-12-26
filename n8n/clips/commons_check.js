// 라이선스를 확인하고(CC BY·CC0·퍼블릭 도메인만), 받아쓰기용 작은 변환본과 렌더용 원본 주소를 정한다
const OK = /^(CC BY \d(\.\d)?|CC0.*|Public domain.*|PD.*)$/i;   // BY-SA·NC·ND는 쓰지 않는다
return $input.all().map((it, k) => {
  const p = Object.values(((it.json.query || {}).pages) || {})[0] || {}, f = (p.imageinfo || p.videoinfo || [])[0];
  const want = $('Commons Titles').all()[k].json.title;
  if (!f) throw new Error('위키미디어에서 영상을 찾지 못했습니다: ' + want);
  const m = f.extmetadata || {}, t = x => String((m[x] || {}).value || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const license = t('LicenseShortName');
  if (!OK.test(license)) throw new Error('자유롭게 쓸 수 있는 라이선스가 아닙니다 (' + (license || '표시 없음') + '): ' + want);
  if (!/^video\//.test(f.mime || '')) throw new Error('영상 파일이 아닙니다: ' + want);
  const clean = u => String(u || '').split('?')[0].replace(/^\/\//, 'https://');
  const url = clean(f.url);
  if (!/^https:\/\/upload\.wikimedia\.org\//.test(url)) throw new Error('위키미디어 파일 주소가 아닙니다: ' + url);
  // 받아쓰기에는 소리만 필요하다 → 가장 작은 webm 변환본
  const small = (f.derivatives || []).filter(d => d.src && /webm/.test(d.type || '') && d.height).sort((a, b) => a.height - b.height || (a.bandwidth || 0) - (b.bandwidth || 0))[0];
  if (!small && f.size > 90e6) throw new Error('받아쓰기용 작은 변환본이 없습니다: ' + want);
  const date = t('DateTimeOriginal').slice(0, 10), title = want.replace(/^File:/, '').replace(/\.\w+$/, '');
  console.log(title + ' | ' + license + ' | ' + t('Artist') + ' | ' + Math.round(f.duration || 0) + '초 | 변환본 ' + (small ? small.height + 'p' : '원본'));
  // 받아쓴 결과는 드라이브에 저장해 두고 같은 영상을 다시 쓸 때 재사용한다
  const transcriptName = 'transcript_' + title.replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 120) + '.json';
  return { json: { transcriptName, url, audioUrl: small ? clean(small.src) : url, license, licenseUrl: t('LicenseUrl'), artist: t('Artist').slice(0, 60), title, date, page: f.descriptionurl || '', duration: f.duration } };
});
