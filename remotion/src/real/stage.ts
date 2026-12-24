// 실사풍 장면: 미리 렌더한 공간(tools3d) + 3D 인물(모션 캡처) + 3D 사물을 한 화면에 합성한다. AI 모델을 쓰지 않는다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { clamp, ease, H, lerp, rng, spring, W } from '../draw/util';
import type { DrawSpec, WhoSpec } from '../draw/spec';
import { ClipSet, expression, Human, loadClips, loadHuman } from './human';
const S = Math.sin, C = Math.cos;
const VIG = (w: number, h: number) => `float vig() { vec2 p = ( gl_FragCoord.xy / vec2( ${w.toFixed(1)}, ${h.toFixed(1)} ) - vec2( .5, .49 ) ) * vec2( 1080., 1920. ); return 1. - .34 * smoothstep( 640., 1330., length( p ) ); }\n`;
const CHUNK = (w: number, h: number) => {
(THREE.ShaderChunk as any).tonemapping_pars_fragment = ORIG.replace(/vec3 CustomToneMapping\( vec3 color \) \{[^}]*\}/, `${VIG(w, h)}vec3 CustomToneMapping( vec3 color ) { vec3 c = pow( max( AgXToneMapping( color ), vec3( 0. ) ), vec3( .4545 ) ); c = c + ( c - .5 ) * .16 * ( 1. - abs( 2. * c - 1. ) ) * 2.; float l = dot( c, vec3( .2126, .7152, .0722 ) ); c = clamp( mix( vec3( l ), c, 1.22 ), 0., 1. ) * vig(); return pow( c, vec3( 2.2 ) ); }`);
};
const ORIG = THREE.ShaderChunk.tonemapping_pars_fragment;
type Meta = { tx: number; ty0: number; ty1: number; d: number; cz: number; exposure: number; wb?: number[]; nx: number; ny: number; inv: string; sun: { dir: number[]; color: number[]; energy: number; blocked: boolean } | null };
type Plate = { mesh: THREE.Mesh; env: THREE.Texture; key: THREE.Vector3; keyCol: THREE.Color; keyI: number; meta: Meta; gain: number };
/** 걸어 나올 수 있는 앞뒤 거리(m) */
const DEPTH: Record<string, number> = { street: 3.8, park: 3.8, road: 4.2, forest: 1.6, hill: 3.6, sea: 2.2, office: 2.4, hospital: 2.8, library: 2.8, store: 3.6, cafe: 2.2, stage: 3.0, rooftop: 2.2, gym: 2.2, room: 1.2, bedroom: 1.2, kitchen: 2.2, subway: 1.2, space: 3.2, abstract: 1.2 };
export const INDOOR = ['office', 'room', 'bedroom', 'kitchen', 'cafe', 'library', 'gym', 'hospital', 'store', 'subway', 'stage'];
/** 시간대 → 미리 렌더한 배경 (새벽·흐림은 색만 바꾼다) */
export const plateTime = (t: string) => t === 'dawn' ? 'evening' : t === 'gray' ? 'day' : t;
export const GRADE: Record<string, string> = { dawn: 'saturate(.72) brightness(1.16) hue-rotate(-12deg)', gray: 'saturate(.55) brightness(.9) contrast(.96)' };
const CLIP: Record<string, string[]> = { stand: ['stand', 'stand2'], walk: ['walk'], run: ['run'], think: ['think', 'scratch'], worry: ['worry', 'scratch'], sad: ['sad'], phone: ['phone'], point: ['point', 'point2'], cheer: ['cheer', 'cheer2'], explain: ['explain', 'explain2'], arms: ['arms'], reach: ['reach'], stretch: ['stretch'], carry: ['stand2'], read: ['phone'], sit: ['sit', 'sit2'], work: ['worksit'], tired: ['tired', 'tired2'], meditate: ['sit2'], talk: ['talk', 'talk2'] };
/** 동작이 가장 또렷한 부분부터 보여 준다: [여자, 남자] 시작 초 */
const START: Record<string, [number, number]> = { think: [1.8, 1.4], scratch: [0.2, 0.8], worry: [4.8, 4.2], worry2: [4.4, 1.6], sad: [4.4, 3.4], phone: [1.6, 4.2], point: [2.6, 2.2], point2: [3.2, 4.8], cheer: [1.8, 2.8], cheer2: [1, 0.8], explain: [2.6, 3.8], explain2: [4.8, 4.8], arms: [3.4, 4.4], reach: [0.9, 0.2], stretch: [1.4, 1.1], tired: [1.8, 2.6], tired2: [1.9, 1.6], talk: [4.6, 4.8], talk2: [1.4, 1.9], sit: [4.6, 4.6], sit2: [4.6, 4.2], worksit: [4.4, 3.6] };
const SEATED = ['sit', 'sit2', 'sitthink', 'worksit', 'tired', 'tired2'];
export type Actor = { root: THREE.Group; parts: Human[]; clip: string; loop: boolean; spec: WhoSpec; seed: number; h: number; robot?: Record<string, THREE.Object3D>; x: number; yaw: number; feet: THREE.Mesh[]; held?: THREE.Object3D };
type Prop = { root: THREE.Group; parts: THREE.Object3D[]; x: number; y: number; z: number; s: number; at: number; hero: boolean; name: string; blob: THREE.Mesh };
export type Shot = { key: string; plate: Plate; scene: THREE.Scene; actors: Actor[]; props: Prop[]; dir: THREE.DirectionalLight; fill: THREE.DirectionalLight; seat: THREE.Object3D[]; S: number; G: number; pan: number; push: number; depth: number };

export class Stage {
  r: THREE.WebGLRenderer; pm: THREE.PMREMGenerator; cam = new THREE.Camera(); gl = new GLTFLoader(); cache = new Map<string, Promise<any>>(); shots = new Map<string, Promise<Shot>>(); blobTex: THREE.Texture;
  constructor(public canvas: HTMLCanvasElement, public url: (p: string) => string, public q = 0.9, aa = false) {
    CHUNK(Math.round(W * q), Math.round(H * q));
    this.r = new THREE.WebGLRenderer({ canvas, antialias: aa, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); this.r.setPixelRatio(1); this.r.setSize(Math.round(W * q), Math.round(H * q), false);
    this.r.toneMapping = THREE.CustomToneMapping; this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap; this.r.autoClear = false; this.pm = new THREE.PMREMGenerator(this.r);
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!, g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.35, 'rgba(0,0,0,.62)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); this.blobTex = new THREE.CanvasTexture(c);
  }
  fx?: { tex: THREE.FramebufferTexture; scene: THREE.Scene; cam: THREE.OrthographicCamera };
  /** 사람·사물이 있는 자리만 계단 현상을 없앤다 (FXAA). 화면 전체에 MSAA를 쓰면 두 배 느리다 */
  smooth(o: Shot, px: number, G: number, wx: number) {
    const w = this.canvas.width, h = this.canvas.height, q = this.q; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const add = (x: number, y: number, r: number) => { x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); };
    o.actors.forEach(a => { const sx = W / 2 + (a.root.position.x - wx) * px, wide = (SEATED.includes(a.clip) ? 1.05 : 0.95) * px; add(sx, G - 0.5 * px, wide * 0.75); add(sx, G - 1.35 * px, wide * 0.8); }); o.props.forEach(p => add(W / 2 + (p.root.position.x - wx) * px, G - p.root.position.y * px, p.s * px * 0.72)); if (x1 < x0) return;
    if (!this.fx) { const tex = new THREE.FramebufferTexture(w, h); tex.minFilter = tex.magFilter = THREE.LinearFilter; const scene = new THREE.Scene(); scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: tex } }, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `uniform sampler2D t; const vec2 r = vec2(1. / ${w.toFixed(1)}, 1. / ${h.toFixed(1)}); float L(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
      void main(){ vec2 u = gl_FragCoord.xy * r; vec3 m = texture2D(t, u).rgb; float a = L(texture2D(t, u + vec2(-1., -1.) * r).rgb), b = L(texture2D(t, u + vec2(1., -1.) * r).rgb), c = L(texture2D(t, u + vec2(-1., 1.) * r).rgb), d = L(texture2D(t, u + r).rgb), e = L(m), lo = min(e, min(min(a, b), min(c, d))), hi = max(e, max(max(a, b), max(c, d))); if (hi - lo < max(.035, hi * .09)) { gl_FragColor = vec4(m, 1.); return; }
        vec2 g = vec2(-((a + b) - (c + d)), (a + c) - (b + d)); float k = max((a + b + c + d) * .03125, .0078125), n = 1. / (min(abs(g.x), abs(g.y)) + k); g = clamp(g * n, -8., 8.) * r; vec3 A = .5 * (texture2D(t, u + g * -.16667).rgb + texture2D(t, u + g * .16667).rgb), B = A * .5 + .25 * (texture2D(t, u + g * -.5).rgb + texture2D(t, u + g * .5).rgb); float z = L(B); gl_FragColor = vec4(z < lo || z > hi ? A : B, 1.); }` }))); this.fx = { tex, scene, cam: new THREE.OrthographicCamera() }; (scene.children[0] as THREE.Mesh).frustumCulled = false; }
    const X = clamp(Math.floor(x0 * q), 0, w), Y = clamp(Math.floor(h - y1 * q), 0, h), X1 = clamp(Math.ceil(x1 * q), 0, w), Y1 = clamp(Math.ceil(h - y0 * q), 0, h); if (X1 <= X || Y1 <= Y) return;
    this.r.copyFramebufferToTexture(this.fx.tex); this.r.setScissorTest(true); this.r.setScissor(X, Y, X1 - X, Y1 - Y); this.r.render(this.fx.scene, this.fx.cam); this.r.setScissorTest(false);
  }
  /** 앞서 보낸 그리기가 끝날 때까지 기다린다 */
  sync() { const g = this.r.getContext(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, this.px); }
  px = new Uint8Array(4);
  once<T>(k: string, f: () => Promise<T>): Promise<T> { if (!this.cache.has(k)) { const p = f(); p.catch(() => this.cache.delete(k)); this.cache.set(k, p); } return this.cache.get(k)!; }
  clips(g: 'f' | 'm') { return loadClips(this.url(`real/anim_${g}.json`)); }
  glb(n: string): Promise<THREE.Group> { return this.once('o' + n, async () => (await this.gl.loadAsync(this.url(`real/obj/${n}.glb`))).scene as any); }
  async human(id: string): Promise<Human> { const cl = await this.clips(id[0] === 'm' ? 'm' : 'f'); return loadHuman(this.url(`real/people/${id}.glb`), cl); }

  plate(place: string, time: string): Promise<Plate> {
    return this.once(`p${place}_${time}`, async () => {
      const b = this.url(`real/place/${place}_${time}`), [meta, img, hdr] = await Promise.all([fetch(b + '.json').then(r => r.json()) as Promise<Meta>, new THREE.TextureLoader().loadAsync(b + '.jpg'), new HDRLoader().setDataType(THREE.FloatType).loadAsync(b + '.hdr')]);
      const { nx, ny, tx, ty0, ty1, d, cz } = meta, dep = softDepth(atob(meta.inv), nx, ny), pos = new Float32Array(nx * ny * 3), uv = new Float32Array(nx * ny * 2), idx: number[] = [];
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, inv = dep[k], z = Math.min(400, 1 / Math.max(inv, 1e-4)), u = i / (nx - 1), v = 1 - j / (ny - 1); pos.set([lerp(-tx, tx, u) * z, cz + lerp(ty0, ty1, v) * z, d - z], k * 3); uv.set([u, v], k * 2); if (i < nx - 1 && j < ny - 1) idx.push(k, k + nx, k + 1, k + 1, k + nx, k + nx + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
      img.colorSpace = THREE.NoColorSpace; img.generateMipmaps = false; img.minFilter = THREE.LinearFilter;
      const m = new THREE.ShaderMaterial({ uniforms: { map: { value: img }, t: { value: 0 }, sea: { value: place === 'sea' ? 1 : 0 } }, depthWrite: false, depthTest: false, toneMapped: false, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `${VIG(Math.round(W * this.q), Math.round(H * this.q))} varying vec2 v; uniform sampler2D map; uniform float t, sea; void main(){ vec2 u = v; if (sea > .5) { float m = smoothstep(.345, .33, v.y) * smoothstep(.235, .262, v.y); u += m * vec2(sin(v.y * 420. - t * 2.2), sin(v.x * 26. + v.y * 300. + t * 1.7)) * vec2(.0016, .0009) * smoothstep(.345, .25, v.y) * 2.; } gl_FragColor = vec4(texture2D(map, u).rgb * vig(), 1.); }` });
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = -10;
      // 주변 빛: 가장 밝은 쪽을 찾아 방향광(그림자)으로 떼어 낸다
      const { width: w, height: h, data } = hdr.image as any as { width: number; height: number; data: Float32Array }, wb = meta.wb || [1, 1, 1], ch = data.length / (w * h), D = new THREE.Vector3(), col = [0, 0, 0]; let E = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (y * w + x) * ch; for (let c = 0; c < 3; c++) data[k + c] = Math.min(data[k + c] * wb[c], 400); const th = (y + 0.5) / h * Math.PI, ph = (x + 0.5) / w * 2 * Math.PI, om = S(th) * (Math.PI / h) * (2 * Math.PI / w), l = data[k] * 0.2126 + data[k + 1] * 0.7152 + data[k + 2] * 0.0722, dx = -S(th) * S(ph), dy = C(th), dz = S(th) * C(ph); E += l * om * 0.25; if (dy > -0.05) { D.x += dx * l * om; D.y += dy * l * om; D.z += dz * l * om; for (let c = 0; c < 3; c++) col[c] += data[k + c] * om; } }
      const roll = data.slice(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < ch; c++) data[(y * w + x) * ch + c] = roll[(y * w + (x + w / 4) % w) * ch + c];
      hdr.mapping = THREE.EquirectangularReflectionMapping; hdr.needsUpdate = true; const env = this.pm.fromEquirectangular(hdr).texture; hdr.dispose();
      const mx = Math.max(...col, 1e-6); return { mesh, env, key: D.clone().normalize(), keyCol: new THREE.Color(col[0] / mx, col[1] / mx, col[2] / mx), keyI: D.length(), meta, gain: E };
    });
  }
  async cast(q: WhoSpec, i: number, cast: number, first?: WhoSpec): Promise<{ parts: Human[] }> {
    const twin = !!first && i > 0 && first.kind === q.kind && (first.age >= 58) === (q.age >= 58), alt = (cast + (twin ? 1 : 0)) % 2, old = q.age >= 58;
    const [head, body] = q.kind === 'woman' ? (old ? ['w2', 'w3'] : q.suit ? ['w2', 'w2'] : alt ? ['w1', 'w4'] : ['w1', 'w4']) : (old ? ['mo', 'mo'] : q.suit ? ['m2', 'm2'] : alt ? ['m1', 'm3'] : ['m2', 'm3']);
    if (twin) return { parts: [await this.human(q.kind === 'woman' ? 'w2' : 'm1')] };
    const grey = (h: Human) => { if (old && q.kind === 'woman') h.greyHair(); return h; }; if (head === body) return { parts: [grey(await this.human(head))] };
    const [b, h] = await Promise.all([this.human(body), this.human(head)]);
    b.meshes.filter(m => (m.material as any).name !== 'body').forEach(m => { m.visible = false; }); h.meshes.filter(m => (m.material as any).name === 'body').forEach(m => { m.visible = false; });
    return { parts: [b, grey(h)] };
  }
  blob(r: number, a: number) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * r, 2 * r), new THREE.MeshBasicMaterial({ map: this.blobTex, transparent: true, opacity: a, depthWrite: false, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = -5; return m; }

  /** low: 글씨 카드가 있는 장면이면 머리 꼭대기가 올 화면 높이(px), 아니면 0 */
  shot(s: DrawSpec, seed: number, cast: number, low: number): Promise<Shot> {
    const key = JSON.stringify(s) + seed + '/' + cast + low; if (this.shots.has(key)) return this.shots.get(key)!;
    const p = this.build(s, seed, cast, low, key); p.catch(() => this.shots.delete(key)); this.shots.set(key, p);
    while (this.shots.size > 2) { const k = this.shots.keys().next().value as string; this.shots.get(k)!.then(o => this.free(o)).catch(() => {}); this.shots.delete(k); }
    return p;
  }
  free(o: Shot) { o.scene.traverse(x => { const m = x as THREE.SkinnedMesh; if (m.isSkinnedMesh) { m.geometry.dispose(); m.skeleton.dispose(); const mt = m.material as THREE.MeshStandardMaterial; mt.map?.dispose(); mt.normalMap?.dispose(); mt.dispose(); } }); o.dir.shadow.map?.dispose(); const used = Array.from(this.shots.keys()); void used; }
  async build(s: DrawSpec, seed: number, cast: number, low: number, key: string): Promise<Shot> {
    const pt = plateTime(s.time), time = pt === 'day' && ['space', 'subway'].includes(s.place) ? 'evening' : pt, r = rng(seed * 7919 + 13), plate = await this.plate(s.place, time), scene = new THREE.Scene(), two = s.who.length === 2, has = s.obj.length > 0;
    const ex = Math.pow(2, plate.meta.exposure), sun = plate.meta.sun, lit = !!sun && !sun.blocked && sun.energy > 0.3;
    scene.environment = plate.env; scene.environmentIntensity = lit ? 1 : 0.72;
    const dir = new THREE.DirectionalLight(); dir.castShadow = true; dir.shadow.mapSize.set(1024, 1024); dir.shadow.radius = lit ? 2.5 : 7; dir.shadow.blurSamples = 12; dir.shadow.bias = -0.0006; dir.shadow.normalBias = 0.015; const sc = dir.shadow.camera; sc.left = -2.4; sc.right = 2.4; sc.top = 2.4; sc.bottom = -2; sc.near = 0.5; sc.far = 14;
    if (lit) { dir.color.setRGB(sun!.color[0] * (plate.meta.wb?.[0] ?? 1), sun!.color[1] * (plate.meta.wb?.[1] ?? 1), sun!.color[2] * (plate.meta.wb?.[2] ?? 1)); dir.intensity = sun!.energy; dir.position.set(sun!.dir[0], Math.max(sun!.dir[1], 0.32), sun!.dir[2]).normalize().multiplyScalar(6); }
    else { const k = plate.key.clone(); k.y = Math.max(k.y, 0.75); k.z += 0.55; k.x += (seed % 2 ? 0.5 : -0.5); dir.color.copy(plate.keyCol); dir.intensity = plate.keyI * 0.55; dir.position.copy(k.normalize().multiplyScalar(6)); }
    scene.add(dir, dir.target);
    // 사람이 받는 빛의 양을 시간대에 맞춘다: 넘치면 줄이고, 모자라면 카메라 쪽 보조광(사진 찍을 때의 반사판)으로 채운다
    const goal = time === 'night' ? 2.5 : time === 'evening' ? 2.9 : 3.4, envI = plate.gain * Math.PI * scene.environmentIntensity * ex * 0.75, dirI = dir.intensity * ex * 0.6, over = Math.max(1, (envI + dirI) / (goal * 0.86));
    scene.environmentIntensity /= over; dir.intensity /= over; const fill = new THREE.DirectionalLight(plate.keyCol.clone().lerp(new THREE.Color(1, 0.96, 0.92), s.place === 'stage' ? 0.9 : 0.65), Math.max(goal * 0.2, goal - (envI + dirI) / over) / 0.8 / ex); fill.position.set(seed % 2 ? -2.2 : 2.2, 3, 5); scene.add(fill);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(6, 8), new THREE.ShadowMaterial({ opacity: lit ? 0.5 : 0.3 })); fl.rotation.x = -Math.PI / 2; fl.position.z = -1.4; fl.receiveShadow = true; fl.renderOrder = -6; scene.add(fl);
    // 인물
    const seat: THREE.Object3D[] = [], actors = await Promise.all(s.who.map(async (q, i): Promise<Actor> => {
      const list = CLIP[q.pose] || CLIP.stand; let clip = list[(seed + i) % list.length]; if (q.pose === 'stand' && q.mood === 'worry') clip = 'worry'; if (q.pose === 'talk' && i === 1 && s.who[0].pose === 'talk') clip = 'listen';
      const side = seed % 2 ? 1 : -1, root = new THREE.Group(), x = two ? (i ? 0.5 : -0.5) : has ? -side * 0.34 : 0, yaw = two ? (i ? -0.55 : 0.55) : has ? side * 0.3 : side * 0.16;
      root.position.x = x; scene.add(root); const feet = [this.blob(0.2, 0.55), this.blob(0.2, 0.55)]; feet.forEach(f => scene.add(f));
      if (q.kind === 'robot') { const g = skClone((await this.glb('f_robot')) as any) as THREE.Group; g.traverse(o => { o.castShadow = true; o.receiveShadow = true; }); root.add(g); const n: Record<string, THREE.Object3D> = {}; g.traverse(o => { if (/^(head|armL|armR)$/.test(o.name)) n[o.name] = o; }); return { root, parts: [], clip, loop: false, spec: q, seed: seed + i, h: 1.6, robot: n, x, yaw, feet }; }
      const { parts } = await this.cast(q, i, cast, s.who[0]); parts.forEach(p => root.add(p.root));
      const add = async (n: string, f: (o: THREE.Group) => void, to: THREE.Object3D = root) => { const o = (await this.glb(n)).clone(true); o.traverse(m => { m.castShadow = true; m.receiveShadow = true; }); f(o as any); to.add(o); return o; };
      if (SEATED.includes(clip)) { if (clip === 'worksit') { seat.push(await add('f_office', o => { o.position.set(0, 0, -0.02); })); await add('f_desk', o => { o.position.set(0.08, 0, 0.44); }); await add('f_laptop', o => { o.position.set(0.04, 0.738, 0.29); }); } else await add(['park', 'street', 'hill', 'forest', 'sea', 'road', 'rooftop'].includes(s.place) ? 'f_bench' : s.place === 'subway' ? 'f_seat' : ['office', 'hospital', 'library'].includes(s.place) ? 'f_office' : 'f_armchair', o => { o.position.set(0, 0.03, -0.02); }); }
      const held = q.pose === 'phone' || (clip === 'phone' && q.pose !== 'read') ? await add('f_phone', () => {}) : q.pose === 'read' ? await add('f_book', o => o.scale.setScalar(0.95)) : q.pose === 'carry' ? await add('bag', o => o.scale.setScalar(0.42)) : undefined;
      return { root, parts, clip, loop: clip === 'walk' || clip === 'run', spec: q, seed: seed + i, h: 1.7, x, yaw, feet, held };
    }));
    // 화면 잡기: 글씨 카드(위쪽 2/3)와 자막에 얼굴이 가리지 않게 머리 위치부터 정한다
    const w0 = s.who[0], sit = !two && !!w0 && SEATED.includes(actors[0].clip), close = !low && s.shot === 'close' && s.who.length === 1 && w0.kind !== 'robot', hv = new THREE.Vector3();
    const top = Math.max(0.5, ...actors.map(q => { if (q.robot) return 1.56; const h = q.parts[q.parts.length - 1]; h.pose(q.clip, q.loop ? 0.3 : (START[q.clip]?.[q.spec.kind === 'man' ? 1 : 0] ?? 0.9) + 1.4, q.loop); h.root.updateMatrixWorld(true); h.bones['Head'].getWorldPosition(hv); return hv.y + 0.2; }));
    const px = !w0 ? (low ? 430 : 470) : low ? (two ? 440 : sit ? 540 : 500) : close ? 1120 : two ? 500 : sit ? 630 : s.shot === 'mid' ? 620 : 560, under = low > 1350, headY = low ? low : close ? 760 : sit ? 900 : s.shot === 'mid' ? 800 : 860, G = w0 ? headY + top * px : low ? 1890 : 1560, hw = W / 2 / px, Y = (v: number) => (G - v) / px;
    if (low && w0 && !two && s.obj.length > 1 && !sit) { actors[0].x = 0; actors[0].root.position.x = 0; }
    // 사물
    const side = seed % 2 ? 1 : -1, props = await Promise.all(s.obj.map(async (n, i): Promise<Prop> => {
      const root = new THREE.Group(), g = (await this.glb(n === 'foot' ? 'shoe' : n)).clone(true); g.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { const mt = m.material as THREE.MeshPhysicalMaterial; m.castShadow = !mt.transparent; m.receiveShadow = !mt.transparent; if (mt.transparent) mt.depthWrite = false; } }); const parts: THREE.Object3D[] = []; g.traverse(o => { if (/^(grow|spinr?|swing|beat|flick|hand)_/.test(o.name)) { o.userData.q = o.quaternion.clone(); o.userData.p = o.position.clone(); parts.push(o); } }); root.add(g); scene.add(root); const blob = this.blob(0.5, 0.4); scene.add(blob);
      const n2 = s.obj.length > 1; let x = 0, y = 1.1, z = 0, k = 1;
      if (low) { // 카드 아래 좁은 자리: 화면 위치(px)로 놓는다
        if (!w0) [x, y, k] = i === 0 ? [n2 ? -0.52 : 0, Y(1690), (n2 ? 390 : 440) / px] : i === 1 ? [0.55, Y(1690), 330 / px] : [0, Y(1400), 150 / px];
        else if (two) [x, y, z, k] = i === 0 ? [0, Y(1745), 0.1, 220 / px] : [0, Y(under ? 1520 : 1350), 0, 150 / px];
        else if (sit) [x, y, z, k] = [i ? -side * 9 : side * 9, Y(under ? 1530 : 1385), 0, (i ? 160 : 200) / px];
        else [x, y, z, k] = i === 0 ? [side * (n2 ? 0.74 : 0.58), Y(under ? 1735 : 1705), 0.12, (n2 ? 265 : 310) / px] : i === 1 ? [-side * 0.74, Y(under ? 1735 : 1705), 0.1, 250 / px] : [side * 9, Y(1370), 0, 150 / px]; }
      else if (!w0) [x, y, k] = i === 0 ? [n2 ? -0.12 : 0, 1.0, n2 ? 1.25 : 1.5] : i === 1 ? [0.6, 1.82, 0.7] : [-0.62, 1.86, 0.62];
      else if (two) [x, y, z, k] = i === 0 ? [0, 1.9, 0.0, 0.52] : [0, 0.72, 0.1, 0.4];
      else [x, y, z, k] = i === 0 ? [side * (sit ? 0.62 : 0.55), sit ? 1.36 : 1.2, 0.12, n2 ? 0.56 : 0.66] : i === 1 ? [side * 0.6, sit ? 1.85 : 1.76, 0, 0.44] : [-side * 0.72, 1.8, 0, 0.38];
      return { root, parts, x, y, z, s: k, at: i * 0.35 + (w0 ? 0.15 : 0), hero: i === 0, name: n, blob };
    }));
    props.forEach(p => { const lim = Math.max(0.1, hw - 0.56 * p.s - 0.02); if (w0 || p.x) p.x = Math.sign(p.x || 1) * Math.min(Math.abs(p.x), lim) * (p.x ? 1 : 0); });
    const shot: Shot = { key, plate, scene, actors, props, dir, fill, seat, S: px, G, pan: (seed % 2 ? 1 : -1) * (close ? 0.4 : 1), push: seed % 3 === 2 ? -1 : 1, depth: Math.min(DEPTH[s.place] ?? 2, low ? 1.5 : 9) };
    if (close) (shot as any).fx = 0;
    void ease; void r; return shot;
  }
  pose(o: Shot, t: number, dur: number, s: DrawSpec) {
    const v = new THREE.Vector3(), u2 = new THREE.Vector3();
    o.actors.forEach((a, i) => {
      const talk = ['talk', 'explain'].includes(a.spec.pose) && a.clip !== 'listen', sit = SEATED.includes(a.clip); let yaw = a.yaw * (sit ? 1.5 : 1), z = 0, tt = t + (START[a.clip]?.[a.spec.kind === 'man' ? 1 : 0] ?? 0.9);
      if (a.robot) { const R = a.robot, k = S(t * 2.1 + a.seed); a.root.position.y = 0.0; if (R.head) R.head.rotation.set(0.06 * S(t * 1.3), 0.28 * S(t * 0.8 + 1), 0.05 * k); const up = ['cheer', 'point', 'explain', 'talk', 'reach', 'stand'].includes(a.spec.pose); if (R.armR) R.armR.rotation.set(up ? -1.15 + 0.22 * k : 0.12 * k, 0, up ? -0.35 : -0.1); if (R.armL) R.armL.rotation.set(a.spec.pose === 'cheer' ? -2.4 + 0.25 * k : a.spec.pose === 'work' ? -1.1 : -0.12 * k, 0, 0.1); a.root.rotation.y = yaw; a.feet.forEach((f, j) => f.position.set(a.x + (j ? 0.1 : -0.1), 0.006 + j * 0.001, 0.04)); return; }
      if (a.loop) { // 화면 안쪽에서 카메라 쪽으로 걸어 나온다
        const sp = a.clip === 'run' ? 0.72 : 0.92, st = a.parts[0].pose(a.clip, 1, true).stride, need = st * dur * sp, k = Math.min(1, Math.max(o.depth * (a.clip === 'run' ? 1.7 : 1), 0.4) / Math.max(need, 0.01)), rate = sp * Math.max(k, 0.62); tt = 0.3 + t * rate; const dist = a.parts[0].pose(a.clip, tt, true).stride - a.parts[0].pose(a.clip, 0.3, true).stride, all = a.parts[0].pose(a.clip, 0.3 + dur * rate, true).stride - a.parts[0].pose(a.clip, 0.3, true).stride; z = dist - all + 0.25; yaw *= 0.35; }
      const L = a.parts[0].clips.clips[a.clip]; void L;
      for (const p of a.parts) { p.pose(a.clip, tt, a.loop); if (!a.loop) p.nod(0.05 * S(t * 0.7 + a.seed), 0.03 * S(t * 1.1) + (['sad', 'tired'].includes(a.spec.mood) || a.spec.pose === 'sad' ? 0.18 : 0)); { const f = expression(a.spec.mood, t, a.seed, talk); if (a.spec.pose === 'meditate') f.blL = f.blR = 1; p.face(f); } }
      a.root.rotation.y = yaw; a.root.position.set(a.x * (a.loop ? 1 : 1), 0, z); a.root.updateMatrixWorld(true);
      if (a.parts.length > 1) { const [b, h] = a.parts; h.root.position.set(0, 0, 0); h.root.updateMatrixWorld(true); b.bones['Neck'].getWorldPosition(v); h.bones['Neck'].getWorldPosition(u2); a.root.worldToLocal(v); a.root.worldToLocal(u2); h.root.position.copy(v.sub(u2)); }
      if (a.held) { const B = a.parts[0].bones, hd = B['R Hand'], fg = B['R Finger2'] || hd; hd.getWorldPosition(v); fg.getWorldPosition(u2); a.root.worldToLocal(v); a.root.worldToLocal(u2);
        if (a.spec.pose === 'carry') { a.held.position.set(u2.x - 0.02, u2.y - 0.2, u2.z); a.held.rotation.set(0, Math.PI / 2, 0.03 * S(t * 1.6)); }
        else { const bk = a.spec.pose === 'read'; a.held.position.copy(u2).lerp(v, 0.15); a.held.position.y += bk ? 0.07 : 0.05; a.held.position.z += 0.015; B['Head'].getWorldPosition(v); a.root.worldToLocal(v); a.held.lookAt(a.root.localToWorld(a.held.position.clone().multiplyScalar(2).sub(v))); } }
      ['L Toe0', 'R Toe0'].forEach((n, j) => { const b = a.parts[0].bones[n] || a.parts[0].bones[n.replace('Toe0', 'Foot')], f = a.feet[j]; if (!b) return; b.getWorldPosition(v); f.position.set(v.x, 0.006 + j * 0.001, v.z - 0.05); (f.material as THREE.MeshBasicMaterial).opacity = 0.6 * clamp(1 - (v.y - 0.02) * 5); });
    });
    o.props.forEach((p, i) => {
      const a = spring((t - p.at) / 0.75), q = Math.max(0, t - p.at), y = p.y + S(t * 1.5 + i * 2) * 0.022; p.root.visible = t >= p.at; p.root.scale.setScalar(Math.max(0.001, p.s * a)); p.root.position.set(p.x, y, p.z);
      p.root.rotation.set(0.1 + 0.05 * S(t * 0.9 + i), (o.actors.length ? -Math.sign(p.x || 1) * 0.28 : 0.1) + 0.32 * S(t * 0.75 + i * 1.7 + 0.6), 0.03 * S(t * 0.9 + i));
      p.blob.position.set(p.x, 0.008 + i * 0.001, p.z); p.blob.scale.setScalar(p.s * 0.9); (p.blob.material as THREE.MeshBasicMaterial).opacity = 0.34 * clamp(a);
      for (const m of p.parts) { const [k, id] = m.name.split('_'), Q = m.userData.q as THREE.Quaternion, P = m.userData.p as THREE.Vector3;
        if (k === 'grow') { const n = +id || 0, g = Math.max(0.02, ease((q - 0.25 - n * 0.16) / 0.6)), bb = (m as THREE.Mesh).geometry; if (!bb.boundingBox) bb.computeBoundingBox(); m.scale.y = g; m.position.y = P.y + bb.boundingBox!.min.y * (1 - g); }
        else if (k === 'spin' || k === 'spinr') { const flat = ['a', 'b', 'r'].includes(id); m.quaternion.copy(Q).multiply(tq.setFromAxisAngle(flat ? ZA : YA, (k === 'spinr' ? -1.55 : 1) * t * (flat ? 0.7 : 0.6))); }
        else if (k === 'swing') m.quaternion.copy(Q).multiply(tq.setFromAxisAngle(ZA, S(t * 3) * 0.13));
        else if (k === 'beat') { const w = (t * 1.25) % 1; m.scale.setScalar(1 + 0.09 * Math.exp(-Math.pow((w - 0.12) / 0.07, 2)) + 0.05 * Math.exp(-Math.pow((w - 0.36) / 0.07, 2))); }
        else if (k === 'flick') m.scale.set(1 + 0.06 * S(t * 11 + i), 1 + 0.1 * S(t * 13 + i * 2 + (+id || 0)), 1);
        else if (k === 'hand') m.quaternion.copy(Q).multiply(tq.setFromAxisAngle(ZA, -(id === 's' ? t * 0.9 : id === 'm' ? 0.9 + t * 0.55 : 5.2 + t * 0.05))); }
    });
    void s;
  }
  render(o: Shot, s: DrawSpec, t: number, dur: number) {
    this.pose(o, t, dur, s); const u = clamp(t / Math.max(0.5, dur)), e = o.push > 0 ? u : 1 - u, { d, cz } = o.plate.meta, px = o.S * (1 + 0.055 * e), fx = (o as any).fx || 0;
    const cx = o.pan * (2 * u - 1) * 0.13 + S(t * 0.8) * 0.006, cy = S(t * 0.65 + 1) * 0.006, z = d, n = 0.1, f = 900, wx = fx * 0.8 + cx * 0.12;
    const Gy = o.G + (px / o.S - 1) * (o.G - 1150), l = wx - W / 2 / px, rr = wx + W / 2 / px, bt = -(H - Gy) / px, tp = Gy / px;
    this.cam.position.set(cx, cz + cy, z); this.cam.updateMatrixWorld(true); this.cam.projectionMatrix.makePerspective((l - cx) / z * n, (rr - cx) / z * n, (tp - cz - cy) / z * n, (bt - cz - cy) / z * n, n, f); this.cam.projectionMatrixInverse.copy(this.cam.projectionMatrix).invert();
    this.r.toneMappingExposure = Math.pow(2, o.plate.meta.exposure); (o.plate.mesh.material as THREE.ShaderMaterial).uniforms.t.value = t; o.scene.add(o.plate.mesh);
    this.r.clear(); this.r.render(o.scene, this.cam); o.scene.remove(o.plate.mesh); this.smooth(o, px, Gy, wx);
  }
}
/** 1/깊이를 부드럽게: 나뭇잎·가장자리에서 배경 그림이 찢어지지 않게 */
function softDepth(bin: string, nx: number, ny: number) {
  let a = new Float32Array(nx * ny); for (let k = 0; k < a.length; k++) a[k] = (bin.charCodeAt(k * 2) + bin.charCodeAt(k * 2 + 1) * 256) / 65535 * 2;
  const at = (q: Float32Array, i: number, j: number) => q[Math.min(ny - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))];
  for (let n = 0; n < 3; n++) for (const [dx, dy] of [[1, 0], [0, 1]]) { const b = new Float32Array(a.length); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let v = 0; for (let k = -3; k <= 3; k++) v += at(a, i + dx * k, j + dy * k); b[j * nx + i] = v / 7; } a = b; }
  return a;
}
const tq = new THREE.Quaternion(), ZA = new THREE.Vector3(0, 0, 1), YA = new THREE.Vector3(0, 1, 0);
export type { ClipSet };
