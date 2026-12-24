// 사실적인 3D 인물: Microsoft Rocketbox(MIT) 캐릭터 + 모션 캡처 동작 + 표정. AI 모델을 쓰지 않는다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type Clip = { n: number; q: Int16Array; o: Int16Array; p: number[][] };
export type ClipSet = { fps: number; bones: string[]; clips: Record<string, Clip> };
const b64 = (s: string) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Int16Array(u.buffer); };
const clipCache = new Map<string, Promise<ClipSet>>();
export function loadClips(url: string): Promise<ClipSet> {
  if (!clipCache.has(url)) clipCache.set(url, fetch(url).then(r => r.json()).then(j => { for (const k of Object.keys(j.clips)) { const c = j.clips[k]; c.q = b64(c.q); c.o = b64(c.o); } return j; }));
  return clipCache.get(url)!;
}
export type Look = { hair?: string; hairMix?: number };
export class Human {
  root = new THREE.Group(); mesh!: THREE.SkinnedMesh; meshes: THREE.SkinnedMesh[] = []; arm!: THREE.Object3D; bones: Record<string, THREE.Object3D> = {}; hipH = 0.9;
  constructor(public clips: ClipSet, scene: THREE.Group) {
    this.root.add(scene);
    scene.traverse(o => { const n = o.name.replace(/_/g, ' ').replace(/^Bip01\s*/, ''); if (/^Bip01/.test(o.name)) { if (!n) this.arm = o; else this.bones[n] = o; } if ((o as any).isSkinnedMesh) this.meshes.push(o as any); });
    this.hipH = this.arm.position.y;
    for (const m of this.meshes) {
      m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true;
      const mat = m.material as THREE.MeshStandardMaterial; mat.envMapIntensity = 1;
      if (mat.map) mat.map.anisotropy = 8;
      if (mat.name === 'opacity') { mat.transparent = false; mat.alphaTest = 0.42; mat.side = THREE.DoubleSide; mat.roughness = 0.82; mat.envMapIntensity = 0.55; }
      if (mat.name === 'head') { mat.roughness = 0.56; mat.normalScale.set(0.8, 0.8); mat.color.setRGB(1.3, 1.31, 1.35); skin(mat); }
      if (mat.name === 'body') { mat.roughness = 0.78; }
    }
  }
  /** t초의 자세. 여러 동작을 잇지 않고 한 동작을 재생한다 (끝까지 가면 거꾸로 되돌아온다, 걷기는 반복) */
  pose(name: string, t: number, loop = false) {
    const S = this.clips, c = S.clips[name] || S.clips.stand, nb = S.bones.length; let f = Math.max(0, t * S.fps), cyc = 0;
    if (loop) { cyc = Math.floor(f / c.n); f = f % c.n; } else { const L = 2 * (c.n - 1); f = f % L; if (f > c.n - 1) f = L - f; }
    const i = Math.min(c.n - 1, Math.floor(f)), j = loop ? (i + 1) % c.n : Math.min(c.n - 1, i + 1), u = f - i, A = qa, B = qb;
    for (let k = 0; k < nb; k++) {
      const b = this.bones[S.bones[k]]; if (!b) continue;
      A.fromArray(c.q as any, (i * nb + k) * 4).normalize(); B.fromArray(c.q as any, (j * nb + k) * 4).normalize(); A.slerp(B, u);
      if (S.bones[k] === 'Pelvis') A.premultiply(YUP); b.quaternion.copy(A);
    }
    A.fromArray(c.o as any, i * 4).normalize(); B.fromArray(c.o as any, j * 4).normalize(); A.slerp(B, u); this.arm.quaternion.set(A.x, A.z, -A.y, A.w);
    const p = c.p[i], q = c.p[j], h0 = S.clips.stand.p[0][2], k = this.hipH / h0, step = c.p[c.n - 1][1] * c.n / (c.n - 1);
    const lin = (v: number[], ii: number) => v[1] - (loop ? step * ii / c.n : 0);
    this.arm.position.set(THREE.MathUtils.lerp(p[0], q[0], u), THREE.MathUtils.lerp(p[2], q[2], u) * k, -THREE.MathUtils.lerp(lin(p, i), lin(q, j), u));
    return loop ? { stride: -step * (cyc + f / c.n) * k } : { stride: 0 };
  }
  /** 고개를 조금 더 돌리거나 숙인다 (라디안) */
  nod(yaw: number, pitch: number) { const n = this.bones['Neck'], h = this.bones['Head']; if (!h) return; e.set(0, 0, 0); for (const b of [n, h]) { q1.setFromAxisAngle(Xa, yaw / 2); q2.setFromAxisAngle(Za, pitch / 2); b.quaternion.multiply(q1).multiply(q2); } }
  /** 흰머리: 얼굴 앞면(눈썹·눈)을 뺀 어두운 부분을 회색으로 */
  greyHair() {
    this.root.updateMatrixWorld(true); const e = new THREE.Vector3(), l = new THREE.Vector3(); this.bones['LEye']?.getWorldPosition(e); this.bones['REye']?.getWorldPosition(l); e.lerp(l, 0.5);
    for (const m of this.meshes) { const mat = m.material as THREE.MeshStandardMaterial; if (!['head', 'opacity'].includes(mat.name)) continue;
      const P = m.geometry.getAttribute('position'), a = new Float32Array(P.count), v = new THREE.Vector3(); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P as any, i); const dx = Math.abs(v.x), dy = v.y - e.y; a[i] = mat.name === 'head' ? (v.z > e.z - 0.05 && dy < 0.03 && dx < 0.064 ? 0 : 1) : (v.z > e.z - 0.02 && Math.abs(dy) < 0.022 && dx < 0.06 ? 0 : 1); }
      m.geometry = m.geometry.clone(); m.geometry.setAttribute('hw', new THREE.BufferAttribute(a, 1)); const old = mat.onBeforeCompile; mat.customProgramCacheKey = () => 'grey' + mat.name;
      mat.onBeforeCompile = (s, r) => { old?.call(mat, s, r); s.vertexShader = 'attribute float hw; varying float vHw;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vHw = hw;'); s.fragmentShader = 'varying float vHw;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n { float l = dot(diffuseColor.rgb, vec3(.3, .6, .1)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.30, .29, .28) + l * 2.2, vHw * smoothstep(.075, .03, l)); }'); };
    }
  }
  face(v: Record<string, number>) { for (const m of this.meshes) { const d = m.morphTargetDictionary, a = m.morphTargetInfluences; if (!d || !a) continue; for (const k of Object.keys(d)) a[d[k]] = v[k] || 0; } }
}
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e = new THREE.Euler(), Xa = new THREE.Vector3(1, 0, 0), Za = new THREE.Vector3(0, 0, 1);
const YUP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
/** 피부: 빛이 살을 살짝 통과하는 느낌 (그늘 경계가 붉고 부드럽게) */
function skin(mat: THREE.MeshStandardMaterial) {
  mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    #if NUM_DIR_LIGHTS > 0
      float ndl = dot(normal, directionalLights[0].direction); float wrap = clamp((ndl + 0.45) / 1.45, 0.0, 1.0) - clamp(ndl, 0.0, 1.0);
      reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(0.30, 0.10, 0.06) * wrap;
    #endif`); };
}
const L = new GLTFLoader();
export const loadHuman = async (url: string, clips: ClipSet) => { const g = await L.loadAsync(url); return new Human(clips, g.scene as any); };
const S = Math.sin;
/** 표정 + 눈 깜빡임 + 말하기 */
export function expression(mood: string, t: number, seed: number, talk: boolean): Record<string, number> {
  const p = (t + seed * 0.77) % 3.3, bl = p < 0.16 ? S(p / 0.16 * Math.PI) : 0, v: Record<string, number> = {}, br = 0.5 + 0.5 * S(t * 0.9 + seed);
  const set = (o: Record<string, number>) => Object.assign(v, o);
  if (mood === 'happy') set({ smL: 0.62 + 0.1 * br, smR: 0.6 + 0.1 * br, ckL: 0.45, ckR: 0.45, esL: 0.2, esR: 0.2, boL: 0.15, boR: 0.15 });
  else if (mood === 'sad') set({ frL: 0.65, frR: 0.65, biu: 0.75, blL: 0.2, blR: 0.2 });
  else if (mood === 'worry') set({ frL: 0.35, frR: 0.35, biu: 0.65, bdL: 0.3, bdR: 0.3, esL: 0.15, esR: 0.15 });
  else if (mood === 'angry') set({ bdL: 0.85, bdR: 0.85, frL: 0.45, frR: 0.45, esL: 0.35, esR: 0.35 });
  else if (mood === 'surprise') set({ ewL: 0.8, ewR: 0.8, biu: 0.7, boL: 0.7, boR: 0.7, jaw: 0.28 });
  else if (mood === 'tired') set({ blL: 0.42, blR: 0.42, biu: 0.35, frL: 0.25, frR: 0.25 });
  else set({ smL: 0.12, smR: 0.12 });
  if (talk) { const a = Math.max(0, S(t * 11.3 + seed) * 0.55 + S(t * 7.1) * 0.45), o = Math.max(0, S(t * 6.3 + 1)); v.aa = 0.75 * a; v.oh = 0.4 * o * (1 - a); v.ee = 0.25 * Math.max(0, S(t * 9.1 + 2)); }
  v.blL = Math.min(1, Math.max(v.blL || 0, bl)); v.blR = Math.min(1, Math.max(v.blR || 0, bl));
  return v;
}
