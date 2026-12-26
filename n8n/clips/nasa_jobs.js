// 로켓·우주 장면은 NASA 영상 라이브러리도 찾는다 (키 필요 없음, 출처 표시 필요). 다른 장면은 Pixabay만
const SPACE = /\b(rockets?|spacecraft|astronauts?|satellites?|orbit(al|ing)?|moon|lunar|mars|nasa|liftoff|spacewalk|nebula|galaxy|rover|artemis|space (station|shuttle|capsule|launch|telescope)|outer space|from space)\b/;
const jobs = $('Prepare Footage Jobs').all().map(i => i.json).filter(j => !j.skip && SPACE.test(j.q)).slice(0, 20);
console.log('NASA 검색 ' + jobs.length + '건: ' + jobs.map(j => j.q).join(' / '));
return jobs.length ? jobs.map(j => ({ json: { sceneIndex: j.sceneIndex, q: j.q } })) : [{ json: { skip: true, q: 'rocket launch' } }];
