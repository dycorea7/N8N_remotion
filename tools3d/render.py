# python3 render.py <장소> <시간> <출력폴더> [폭=1400] [샘플=96]
#  → <장소>_<시간>.jpg (배경), .json (깊이·빛 정보), .hdr (사람을 비추는 주변 빛)
import sys, os, json, base64, time as T
import numpy as np
from lib import *; import lib
from places import PLACES
name, tm, out = sys.argv[1:4]; WID = int(sys.argv[4]) if len(sys.argv) > 4 else 1400; SPP = int(sys.argv[5]) if len(sys.argv) > 5 else 96
os.makedirs(out, exist_ok=True); t0 = T.time(); reset(sum(map(ord, name))); PLACES[name](tm); sc = bpy.context.scene
# 카메라: 렌즈 이동(shift)으로 위쪽을 넓게 담는다. 화면 좌표는 tan 값: x ±.46, y -.58 ~ +.90
TX, TY0, TY1 = .46, -.58, .90; D = 4.2; CZ = 1.35; HEI = int(round(WID*(TY1-TY0)/(2*TX)))
cam = bpy.data.cameras.new('c'); co = link(bpy.data.objects.new('c', cam)); co.location = (0, -D, CZ); co.rotation_euler = (math.pi/2, 0, 0); cam.sensor_fit = 'HORIZONTAL'; cam.sensor_width = 36; cam.lens = 36/(2*TX); cam.shift_x = 0; cam.shift_y = (TY0+TY1)/2/(2*TX); cam.dof.use_dof = True; cam.dof.focus_distance = D; cam.dof.aperture_fstop = 1.5 if name not in ('space', 'abstract') else 2.8; cam.clip_end = 3000; sc.camera = co
sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .03; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.max_bounces = 7; cy.diffuse_bounces = 3; cy.glossy_bounces = 3; cy.transparent_max_bounces = 8; cy.caustics_reflective = cy.caustics_refractive = False; cy.sample_clamp_indirect = 6; cy.blur_glossy = 1
sc.render.image_settings.file_format = 'OPEN_EXR'; sc.view_settings.view_transform = 'AgX'
def shoot(path, w, h, spp):
    cy.samples = spp; sc.render.resolution_x, sc.render.resolution_y = w, h; sc.render.resolution_percentage = 100; sc.render.filepath = path; bpy.ops.render.render(write_still=True)
def load(path):
    im = bpy.data.images.load(path); w, h = im.size; a = np.empty(w*h*4, np.float32); im.pixels.foreach_get(a); return a.reshape(h, w, 4)[..., :3]
# 노출: 작은 그림으로 밝기를 재서 시간대에 맞는 밝기로
shoot('/tmp/p.exr', 140, int(140*HEI/WID), 48); a = load('/tmp/p.exr'); lum = a@np.array([.2126, .7152, .0722]); g = float(np.exp(np.mean(np.log(np.maximum(lum, 1e-4))))); target = {'day': .30, 'evening': .21, 'night': .12}[tm]*{'stage': .6, 'space': .6, 'forest': .62}.get(name, 1.0); hi = float(np.percentile(lum, 97)); ex = float(np.clip(np.log2(target/g), -5, 6)); ex = min(ex, float(np.log2(9/max(hi, 1e-3)))); print('밝기', g, hi, '노출', ex, '장면', round(T.time()-t0), '초')
# 화이트밸런스: 실내 조명의 누런 기를 덜어 낸다 (해질녘 바깥은 조금만)
mean = np.minimum(a, np.percentile(lum, 98)*1.2).reshape(-1, 3).mean(0); ST = .6 if name in ('office', 'room', 'bedroom', 'kitchen', 'cafe', 'library', 'gym', 'hospital', 'store', 'subway') else .45 if name in ('rooftop', 'street') and tm == 'night' else .15 if name in ('street', 'rooftop', 'park') and tm == 'evening' else 0
wb = np.clip((mean.mean()/np.maximum(mean, 1e-5))**ST, .55, 1.9); wb = wb/float(wb@np.array([.2126, .7152, .0722])); sc.view_settings.use_curve_mapping = True; sc.view_settings.curve_mapping.white_level = [float(1/x) for x in wb]; sc.view_settings.curve_mapping.update(); print('화이트밸런스', wb.round(2))
sc.view_settings.exposure = ex; sc.view_settings.look = 'AgX - Medium High Contrast' if 'AgX - Medium High Contrast' in [i.name for i in sc.view_settings.bl_rna.properties['look'].enum_items] else 'None'
sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 90; shoot(f'{out}/{name}_{tm}.jpg', WID, HEI, SPP)
# 깊이: 격자로 광선을 쏴 카메라 앞 거리(+Y)를 잰다
dg = bpy.context.evaluated_depsgraph_get(); NX, NY = 90, 135; Z = np.zeros((NY, NX), np.float32); o = co.location
for j in range(NY):
    for i in range(NX):
        v = Vector((-TX+2*TX*i/(NX-1), 1, TY1+(TY0-TY1)*j/(NY-1))); ok, loc, *_ = sc.ray_cast(dg, o, v.normalized(), distance=3000); Z[j, i] = min(400, loc.y+D) if ok else 400
inv = np.clip(np.round(65535*(1.0/np.maximum(Z, .5))/2), 1, 65535).astype('<u2')
# 사람 자리에서 본 주변 빛 (창·조명 포함, 해는 따로)
S = next((q for q in bpy.data.objects if q.type == 'LIGHT' and q.data.type == 'SUN'), None); info = None
if S: d = S.rotation_euler.to_matrix()@Vector((0, 0, 1)); hit = sc.ray_cast(dg, Vector((0, 0, 1.2)), d, distance=500)[0]; info = dict(dir=[d.x, d.z, -d.y], color=list(S.data.color), energy=S.data.energy, blocked=bool(hit)); S.hide_render = True
for q in bpy.data.objects:
    if q.type == 'LIGHT' and q.data.type == 'AREA': q.visible_camera = True
pc = bpy.data.cameras.new('p'); po = link(bpy.data.objects.new('p', pc)); po.location = (0, 0, 1.25); po.rotation_euler = (math.pi/2, 0, 0); pc.type = 'PANO'
try: pc.panorama_type = 'EQUIRECTANGULAR'
except Exception: pc.cycles.panorama_type = 'EQUIRECTANGULAR'
sc.camera = po; sc.render.image_settings.file_format = 'HDR'; cy.sample_clamp_indirect = 3; cy.sample_clamp_direct = 60; shoot(f'{out}/{name}_{tm}.hdr', 128, 64, 256)
json.dump(dict(tx=TX, ty0=TY0, ty1=TY1, d=D, cz=CZ, exposure=ex, wb=[float(x) for x in wb], nx=NX, ny=NY, inv=base64.b64encode(inv.tobytes()).decode(), sun=info), open(f'{out}/{name}_{tm}.json', 'w'), separators=(',', ':')); print('완료', name, tm, round(T.time()-t0), '초')
