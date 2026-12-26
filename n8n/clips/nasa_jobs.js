// 로켓·우주 장면은 NASA 영상 라이브러리도 찾는다 (키 필요 없음, 출처 표시 필요). 다른 장면은 Pixabay만
const SPACE = /\b(rockets?|spacecraft|astronauts?|satellites?|orbit(al|ing)?|moon|lunar|mars|nasa|liftoff|spacewalk|nebula|galaxy|rover|artemis|space (station|shuttle|capsule|launch|telescope)|outer space|from space)\b/;
// NASA 검색은 모든 낱말이 맞는 것만 찾아서 길면 결과가 거의 없다 → 핵심 낱말 2개만
const KEY = /^(rockets?|spacecraft|astronauts?|satellites?|orbit|moon|lunar|mars|nasa|liftoff|launch|spacewalk|nebula|galaxy|rover|artemis|space|station|shuttle|capsule|telescope|earth|surface|landing|engine)$/;
const short = q => q.split(' ').filter(w => KEY.test(w)).slice(0, 2).join(' ') || q;
const jobs = $('Prepare Footage Jobs').all().map(i => i.json).filter(j => !j.skip && SPACE.test(j.q)).slice(0, 20);
console.log('NASA 검색 ' + jobs.length + '건: ' + jobs.map(j => short(j.q)).join(' / '));
return jobs.length ? jobs.map(j => ({ json: { sceneIndex: j.sceneIndex, q: short(j.q) } })) : [{ json: { skip: true, q: 'rocket launch' } }];
