// AI 그림 대신 코드 그림: 대본 요청문에서 그림·실사 규칙을 '장면 설명' 규칙으로 바꾼다.
// 장면은 GitHub 렌더러가 실사풍 3D로 합성한다 (remotion/src/real, 실패하면 그림체 src/draw). 쓸 수 있는 낱말을 늘리면 여기 목록에도 추가한다.
const item = $input.first().json;
const body = JSON.parse(JSON.stringify(item.body));
let t = String(body.messages[0].content);

const RULES = `
- image: {"type":"image","prompt":"DRAWING SPEC","text":"optional short overlay keyword, max 12 Korean chars / 4 English words","highlight":["word from text"]}  - a full-screen realistic 3D scene (real-looking people and places in motion) behind the captions. Use it for 3 to 5 scenes where a person, a place or a moment makes the viewer feel the line. Never for numbers, lists or comparisons (use a graphic with bg for those).
- bg (REQUIRED on EVERY non-image scene except the outro): "bg":"DRAWING SPEC" - the realistic 3D scene behind that scene's motion graphic.

=== DRAWING SPEC (every prompt and bg) ===
Pictures are realistic 3D scenes rendered by our own program (motion-captured people in real-looking places), not by an image model. It understands ONLY this one-line format, in English, using words from these lists:
place=PLACE; time=TIME; who=PERSON; obj=OBJECT, OBJECT; weather=WEATHER; shot=SHOT
- PLACE (one): street, office, room, bedroom, kitchen, cafe, library, gym, hospital, store, subway, stage, rooftop, hill, park, forest, sea, road, space, abstract
- TIME (one): dawn, day, evening, night, gray
- PERSON (optional): man | woman | robot, then optionally old or suit, then ONE action: stand, walk, run, think, worry, sad, phone, point, cheer, explain, arms, reach, stretch, carry, read, sit, work, tired, meditate, talk - then optionally ONE feeling: calm, happy, sad, worry, angry, surprise, tired. Two people: join with + (who=man talk + woman think worry). work = typing on a laptop at a desk, phone = looking at a phone, read = reading a book, carry = carrying a bag, arms = standing confidently, walk and run = coming toward the viewer (use outdoors, or in store, hospital, library, office). Adults only.
- OBJECT (optional, 1 or 2): phone, bell, laptop, clock, hourglass, coins, money, wallet, card, house, car, book, brain, heart, bulb, battery (empty), charge (full), lock, key, scale, target, trophy, star, rocket, gear, chat, calendar, chart (rising), chartdown (falling), arrowup, coffee, bowl (meal), apple, water, bread, egg, moon (sleep), sun, plant, tree, fire, ice, magnet, door, stairs, mountain, gift, mail, magnifier, shield, check, cross, warning, stop, question, puzzle, bag, shoe, dumbbell, bed, globe, network, chip (AI), team, family, mirror, mask, umbrella, camera, mic, tv, doc, pencil, crown, dna, pill. Objects float large beside the person and move; with no person the first object is the hero.
- WEATHER (optional): rain, snow, leaves, petals, fog, sparkle, confetti
- SHOT (optional): wide, mid, close (close = face and feeling; one person, no object)
Examples: "place=office; time=night; who=woman work tired; obj=clock" / "place=abstract; time=evening; obj=brain, phone" / "place=street; time=evening; who=man walk sad; weather=rain" / "place=room; time=night; who=man worry; shot=close"
Rules for good pictures:
- Show exactly what THAT line says: the object must be the thing the line talks about, the action and feeling must match the voice. If the line is about an idea, choose the object that stands for it (balance = scale, habit = calendar, attention = target).
- One main character for the whole Short: pick man or woman (and old if it fits) once and keep it in every scene with a single person, so the viewer follows one story. Their place, action and feeling change as the story moves.
- 7 to 9 of the scenes have a person in a real place; 1 to 3 are object-only close-ups on place=abstract. Never put a person on place=abstract. Change place or time from scene to scene; never the same place, action and object twice.
- Scene 1 is the strongest picture: a clear feeling (worry, surprise, tired, cheer) plus the object the hook is about.
- Never write free sentences, style words, camera words or anything outside the lists. Never add footage or bgFootage fields.`;
const PACING = `
- PACING: every scene shows an animated picture - an image scene, or a graphic with bg - except the outro (it reuses scene 1's picture for the loop). Never leave a graphic without bg. Never three image scenes in a row.`;

const cut = (from, to, put) => { const a = t.indexOf(from), b = a < 0 ? -1 : t.indexOf(to, a + 1); if (a < 0 || b < 0) return false; t = t.slice(0, a) + put + t.slice(b); return true; };
const ok1 = cut('\n- image: {"type":"image"', '\n\nDesign rules:', RULES);
const ok2 = cut('\n- PACING:', '\n- Numbers on screen', PACING);
if (!ok1) t = t.replace('\nRespond ONLY with valid JSON', RULES + '\n\nRespond ONLY with valid JSON');   // 요청문 구조가 바뀐 경우에도 규칙은 들어가게
t = t.replace(', plus a few full-screen AI illustrations', ', over realistic 3D scenes rendered by our own program')
  .replace('real footage (image with footage) or a stat counter', 'an image scene or a stat counter')
  .replace('everyday scenes get footage, ', 'everyday scenes get a person in a matching place, ')
  .replace('"bg":"...","bgFootage":"..."', '"bg":"place=...; time=...; who=...; obj=..."');
body.messages[0].content = t;
console.log('코드 그림 규칙 적용: 그림 ' + ok1 + ' / 속도 ' + ok2 + ' | 요청문 ' + t.length + '자');
return [{ json: Object.assign({}, item, { body }) }];
