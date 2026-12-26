// 드라이브에서 내려받은 저장본(JSON 파일)을 받아쓰기 결과와 같은 모양으로 읽는다
const out = [];
for (let k = 0; k < $input.all().length; k++) {
  const j = JSON.parse((await this.helpers.getBinaryDataBuffer(k, 'data')).toString('utf8'));
  if (!Array.isArray(j.words) || j.words.length < 3) throw new Error('받아쓴 저장본이 비어 있습니다. 드라이브의 transcript 파일을 지우고 다시 실행하세요');
  out.push({ json: j });
}
return out;
