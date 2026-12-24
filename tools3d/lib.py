# 배경 만들기 공통 도구 (Blender bpy). 사람은 (0,0,0)에 서서 -Y(카메라)를 본다. 단위 m.
import bpy, math, random, colorsys
from mathutils import Vector, Matrix, Euler
R = random.Random(1)
def hexc(h, a=1.0):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16)/255 for i in (0, 2, 4)]
    return tuple((x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4) for x in c) + (a,)
_m = {}
def reset(seed):
    bpy.ops.wm.read_factory_settings(use_empty=True); _m.clear(); R.seed(seed); _mesh.clear()
def nodes(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; return m, nt, nt.nodes.get('Principled BSDF') or next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
def coord(nt, scale=1, obj=True):
    t = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (scale,)*3 if isinstance(scale, (int, float)) else scale
    nt.links.new(t.outputs['Object' if obj else 'Generated'], mp.inputs[0]); return mp.outputs[0]
def ramp(nt, fac, stops):
    r = nt.nodes.new('ShaderNodeValToRGB'); e = r.color_ramp.elements
    while len(e) < len(stops): e.new(.5)
    for i, (p, c) in enumerate(stops): e[i].position = p; e[i].color = hexc(c) if isinstance(c, str) else c
    nt.links.new(fac, r.inputs[0]); return r.outputs[0]
def bump(nt, b, h, s=.2, d=.01):
    n = nt.nodes.new('ShaderNodeBump'); n.inputs['Strength'].default_value = s; n.inputs['Distance'].default_value = d; nt.links.new(h, n.inputs['Height']); nt.links.new(n.outputs[0], b.inputs['Normal'])
def noise(nt, vec, scale, detail=6, rough=.55):
    n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough; nt.links.new(vec, n.inputs['Vector']); return n.outputs[0]
def mat(col, rough=.6, metal=0, var=.12, bumps=.15, nscale=14, coat=0, sheen=0, trans=0, em=0, emcol=None, alpha=1):
    k = (col, rough, metal, var, bumps, nscale, coat, sheen, trans, em, emcol, alpha)
    if k in _m: return _m[k]
    m, nt, b = nodes('m%d' % len(_m)); v = coord(nt); n = noise(nt, v, nscale)
    base = hexc(col); lo = tuple(x*(1-var) for x in base[:3])+(1,); hi = tuple(min(1, x*(1+var)) for x in base[:3])+(1,)
    nt.links.new(ramp(nt, n, [(.3, lo), (.7, hi)]), b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if bumps: bump(nt, b, noise(nt, v, nscale*6, 4), bumps, .004)
    if coat: b.inputs['Coat Weight'].default_value = coat
    if sheen: b.inputs['Sheen Weight'].default_value = sheen
    if trans: b.inputs['Transmission Weight'].default_value = trans
    if em: b.inputs['Emission Color'].default_value = hexc(emcol or col); b.inputs['Emission Strength'].default_value = em
    if alpha < 1: b.inputs['Alpha'].default_value = alpha
    _m[k] = m; return m
def glow(col, s, lamp=True):
    k = ('glow', col, s, lamp)
    if k not in _m:
        m = bpy.data.materials.new('g'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = hexc(col); e.inputs[1].default_value = s; o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(e.outputs[0], o.inputs[0]); _m[k] = m
        if not lamp: m.cycles.emission_sampling = 'NONE'
    return _m[k]
def wood(c1='#6b4427', c2='#a9743f', rough=.42, plank=0, along='y', sc=1.0):
    k = ('wood', c1, c2, rough, plank, along, sc)
    if k in _m: return _m[k]
    m, nt, b = nodes('wood'); s = (14, 1.1, 14) if along == 'y' else (1.1, 14, 14) if along == 'x' else (14, 14, 1.1); v = coord(nt, tuple(q*sc for q in s)); n = noise(nt, v, 1.6, 9, .62); col = ramp(nt, n, [(.28, c1), (.52, c2), (.75, c1)])
    if plank:
        br = nt.nodes.new('ShaderNodeTexBrick'); vv = coord(nt); rot = vv.node; rot.inputs['Rotation'].default_value = (0, 0, math.pi/2 if along == 'y' else 0); nt.links.new(vv, br.inputs['Vector'])
        br.inputs['Scale'].default_value = 1; br.inputs['Brick Width'].default_value = 1.9; br.inputs['Row Height'].default_value = plank; br.inputs['Mortar Size'].default_value = .0025; br.offset = .37
        br.inputs['Color1'].default_value = (.62, .62, .62, 1); br.inputs['Color2'].default_value = (1.12, 1.12, 1.12, 1); br.inputs['Mortar'].default_value = (.12, .1, .08, 1)
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; nt.links.new(col, mx.inputs[6]); nt.links.new(br.outputs[0], mx.inputs[7]); col = mx.outputs[2]
    nt.links.new(col, b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough; b.inputs['Coat Weight'].default_value = .12 if plank else 0; bump(nt, b, n, .12, .002); _m[k] = m; return m
def tiles(c='#d8d4cc', grout='#8d8880', w=.6, h=.6, rough=.25, var=.06, gap=.004, offset=0):
    k = ('tile', c, grout, w, h, rough, offset)
    if k in _m: return _m[k]
    m, nt, b = nodes('tile'); v = coord(nt); br = nt.nodes.new('ShaderNodeTexBrick'); nt.links.new(v, br.inputs['Vector']); x = hexc(c); br.inputs['Scale'].default_value = 1; br.inputs['Brick Width'].default_value = w; br.inputs['Row Height'].default_value = h; br.inputs['Mortar Size'].default_value = gap; br.offset = offset
    br.inputs['Color1'].default_value = tuple(q*(1-var) for q in x[:3])+(1,); br.inputs['Color2'].default_value = tuple(min(1, q*(1+var)) for q in x[:3])+(1,); br.inputs['Mortar'].default_value = hexc(grout)
    nt.links.new(br.outputs[0], b.inputs['Base Color']); n = noise(nt, v, 3); rr = nt.nodes.new('ShaderNodeMapRange'); rr.inputs[3].default_value = rough*.7; rr.inputs[4].default_value = rough*1.5; nt.links.new(n, rr.inputs[0]); nt.links.new(rr.outputs[0], b.inputs['Roughness']); bump(nt, b, br.outputs[1], -.3, .003); _m[k] = m; return m
def ground(cols, scale=2.0, rough=.9, bs=.5, bd=.02):
    k = ('ground', tuple(cols), scale, rough)
    if k in _m: return _m[k]
    m, nt, b = nodes('ground'); v = coord(nt); n = noise(nt, v, scale, 12, .65); nt.links.new(ramp(nt, n, [(.25+.5*i/(len(cols)-1), c) for i, c in enumerate(cols)]), b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough; bump(nt, b, noise(nt, v, scale*22, 8, .7), bs, bd); _m[k] = m; return m
def brick(c1='#8a4a36', c2='#a35f45', mortar='#b9aea0'):
    k = ('brick', c1)
    if k in _m: return _m[k]
    m, nt, b = nodes('brick'); t = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); cb = nt.nodes.new('ShaderNodeCombineXYZ'); nt.links.new(t.outputs['Object'], sp.inputs[0]); ad = nt.nodes.new('ShaderNodeMath'); nt.links.new(sp.outputs[0], ad.inputs[0]); nt.links.new(sp.outputs[1], ad.inputs[1]); nt.links.new(ad.outputs[0], cb.inputs[0]); nt.links.new(sp.outputs[2], cb.inputs[1])
    br = nt.nodes.new('ShaderNodeTexBrick'); nt.links.new(cb.outputs[0], br.inputs['Vector']); br.inputs['Scale'].default_value = 1; br.inputs['Brick Width'].default_value = .22; br.inputs['Row Height'].default_value = .075; br.inputs['Mortar Size'].default_value = .008
    br.inputs['Color1'].default_value = hexc(c1); br.inputs['Color2'].default_value = hexc(c2); br.inputs['Mortar'].default_value = hexc(mortar); nt.links.new(br.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .85; bump(nt, b, br.outputs[1], -.6, .01); _m[k] = m; return m
def link(o): bpy.context.scene.collection.objects.link(o); return o
_mesh = {}
def box(x, y, z, sx, sy, sz, m, bev=.01, rot=(0, 0, 0), seg=3):
    """중심 (x,y), 바닥 z"""
    me = bpy.data.meshes.new('b'); a, b, c = sx/2, sy/2, sz/2
    v = [(-a, -b, -c), (a, -b, -c), (a, b, -c), (-a, b, -c), (-a, -b, c), (a, -b, c), (a, b, c), (-a, b, c)]; me.from_pydata(v, [], [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]); o = link(bpy.data.objects.new('b', me)); o.location = (x, y, z+c); o.rotation_euler = rot; me.materials.append(m)
    if bev and min(sx, sy, sz) > .004:
        q = o.modifiers.new('bv', 'BEVEL'); q.width = min(bev, min(sx, sy, sz)*.48); q.segments = seg
        for p in me.polygons: p.use_smooth = True
    return o
def cush(x, y, z, sx, sy, sz, m, rot=(0, 0, 0), puff=.35):
    """푹신한 쿠션"""
    import bmesh
    me = bpy.data.meshes.new('c'); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=9, use_grid_fill=True)
    for v in bm.verts:
        p = v.co*2; r = 6.0; l = (abs(p.x)**r+abs(p.y)**r+abs(p.z)**r)**(1/r); e = p/max(l, 1e-6); bul = 1+puff*(1-abs(e.x)**3)*(1-abs(e.y)**3)*(abs(e.z) > .5)*.5
        v.co = Vector((e.x*sx/2, e.y*sy/2, e.z*sz/2*bul))
    bm.to_mesh(me); bm.free(); o = link(bpy.data.objects.new('c', me)); o.location = (x, y, z+sz/2); o.rotation_euler = rot; me.materials.append(m)
    for p in me.polygons: p.use_smooth = True
    return o
def cyl(x, y, z, r, h, m, r2=None, rot=(0, 0, 0), n=32, bev=.004):
    import bmesh
    me = bpy.data.meshes.new('y'); bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h); bm.to_mesh(me); bm.free(); o = link(bpy.data.objects.new('y', me)); o.location = (x, y, z+h/2); o.rotation_euler = rot; me.materials.append(m)
    for p in me.polygons: p.use_smooth = len(p.vertices) == 4
    if bev: q = o.modifiers.new('bv', 'BEVEL'); q.width = min(bev, h*.3, r*.3); q.segments = 2; q.limit_method = 'ANGLE'
    return o
def sph(x, y, z, r, m, sc=(1, 1, 1), sub=4):
    import bmesh
    me = bpy.data.meshes.new('s'); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r); bm.to_mesh(me); bm.free(); o = link(bpy.data.objects.new('s', me)); o.location = (x, y, z); o.scale = sc; me.materials.append(m)
    for p in me.polygons: p.use_smooth = True
    return o
def tube(pts, r, m, res=6):
    cu = bpy.data.curves.new('t', 'CURVE'); cu.dimensions = '3D'; s = cu.splines.new('NURBS' if len(pts) > 2 else 'POLY'); s.points.add(len(pts)-1); s.use_endpoint_u = True; s.order_u = min(4, len(pts))
    for p, q in zip(s.points, pts): p.co = (*q[:3], 1); p.radius = q[3] if len(q) > 3 else 1
    cu.bevel_depth = r; cu.bevel_resolution = res; cu.materials.append(m); return link(bpy.data.objects.new('t', cu))
def plane(x, y, z, sx, sy, m, rot=(0, 0, 0)):
    me = bpy.data.meshes.new('p'); me.from_pydata([(-sx/2, -sy/2, 0), (sx/2, -sy/2, 0), (sx/2, sy/2, 0), (-sx/2, sy/2, 0)], [], [(0, 1, 2, 3)]); o = link(bpy.data.objects.new('p', me)); o.location = (x, y, z); o.rotation_euler = rot; me.materials.append(m); return o
def area(x, y, z, sx, sy, e, col='#fff2dc', rot=(0, 0, 0), vis=False):
    l = bpy.data.lights.new('a', 'AREA'); l.shape = 'RECTANGLE'; l.size = sx; l.size_y = sy; l.energy = e; l.color = hexc(col)[:3]; o = link(bpy.data.objects.new('a', l)); o.location = (x, y, z); o.rotation_euler = rot; o.visible_camera = vis; return o
def point(x, y, z, e, col='#ffc98a', r=.05):
    l = bpy.data.lights.new('q', 'POINT'); l.energy = e; l.color = hexc(col)[:3]; l.shadow_soft_size = r; o = link(bpy.data.objects.new('q', l)); o.location = (x, y, z); return o
def spot(x, y, z, tx, ty, tz, e, col='#fff0d8', ang=40, blend=.6):
    l = bpy.data.lights.new('sp', 'SPOT'); l.energy = e; l.color = hexc(col)[:3]; l.spot_size = math.radians(ang); l.spot_blend = blend; l.shadow_soft_size = .15; o = link(bpy.data.objects.new('sp', l)); o.location = (x, y, z); o.rotation_euler = (Vector((tx, ty, tz))-Vector((x, y, z))).to_track_quat('-Z', 'Y').to_euler(); return o
def sun(elev, az, e, col, soft=.02):
    """az: 0 = 카메라 뒤(-Y)에서 비춤, + = 화면 오른쪽에서"""
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = e; l.color = hexc(col)[:3]; l.angle = soft; o = link(bpy.data.objects.new('sun', l)); el, a = math.radians(elev), math.radians(az); d = Vector((math.sin(a)*math.cos(el), -math.cos(a)*math.cos(el), math.sin(el))); o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); return d
def world(stops, strength=1.0, stars=0, clouds=0, cloudcol='#ffffff'):
    """수평선(0)→천정(1) 색. 구름은 노이즈"""
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; nt = w.node_tree; bg = next(n for n in nt.nodes if n.type == 'BACKGROUND'); t = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(t.outputs['Generated'], sp.inputs[0]); c = ramp(nt, sp.outputs[2], stops)
    if clouds:
        dv = nt.nodes.new('ShaderNodeVectorMath'); dv.operation = 'DIVIDE'; ad = nt.nodes.new('ShaderNodeMath'); ad.inputs[1].default_value = .12; nt.links.new(sp.outputs[2], ad.inputs[0]); cb = nt.nodes.new('ShaderNodeCombineXYZ'); [nt.links.new(ad.outputs[0], cb.inputs[i]) for i in range(3)]; nt.links.new(t.outputs['Generated'], dv.inputs[0]); nt.links.new(cb.outputs[0], dv.inputs[1])
        n = noise(nt, dv.outputs[0], .95, 14, .58); f = ramp(nt, n, [(.62-clouds*.22, (0, 0, 0, 1)), (.80-clouds*.12, (1, 1, 1, 1))]); hz = ramp(nt, sp.outputs[2], [(.02, (0, 0, 0, 1)), (.14, (1, 1, 1, 1))]); mu = nt.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; nt.links.new(f, mu.inputs[0]); nt.links.new(hz, mu.inputs[1]); mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; nt.links.new(mu.outputs[0], mx.inputs[0]); nt.links.new(c, mx.inputs[6]); mx.inputs[7].default_value = hexc(cloudcol); c = mx.outputs[2]
    if stars:
        vo = nt.nodes.new('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value = 260; nt.links.new(t.outputs['Generated'], vo.inputs['Vector']); s = ramp(nt, vo.outputs[0], [(0, (stars, stars, stars, 1)), (.035, (0, 0, 0, 1))]); ad = nt.nodes.new('ShaderNodeMix'); ad.data_type = 'RGBA'; ad.blend_type = 'ADD'; ad.inputs[0].default_value = 1; nt.links.new(c, ad.inputs[6]); nt.links.new(s, ad.inputs[7]); c = ad.outputs[2]
    nt.links.new(c, bg.inputs[0]); bg.inputs[1].default_value = strength
SKY = {
    'day': dict(stops=[(0, '#cfe3f2'), (.25, '#8fbfe8'), (.7, '#3f7fc4'), (1, '#2b62a8')], strength=1.15, clouds=.55, cloudcol='#ffffff'),
    'evening': dict(stops=[(0, '#ffb066'), (.12, '#f2895f'), (.35, '#b0628a'), (.7, '#4d4a86'), (1, '#2a2f62')], strength=.62, clouds=.45, cloudcol='#f0a38a'),
    'night': dict(stops=[(0, '#3a3a5c'), (.2, '#1b2146'), (.6, '#0c1130'), (1, '#070a20')], strength=.16, stars=9, clouds=.2, cloudcol='#2a2f52'),
}
SUN = {'day': (42, 48, 3.4, '#fff1dc'), 'evening': (11, 118, 2.6, '#ff9d5c'), 'night': (38, 60, .05, '#a9bcff')}
def sky(time, s=1.0, sunk=1.0, az=None):
    k = dict(SKY[time]); k['strength'] *= s; world(**k); e, a, p, c = SUN[time]; a = a if az is None else az
    return sun(e, a, p*sunk, c, .02 if time != 'day' else .015)
# ── 반복 배치(인스턴스) ──
def inst(src, places):
    for (x, y, z, rz, s) in places: o = bpy.data.objects.new('i', src.data); link(o); o.location = (x, y, z); o.rotation_euler = (0, 0, rz); o.scale = (s, s, s) if isinstance(s, (int, float)) else s
def join(objs):
    dg = bpy.context.evaluated_depsgraph_get(); import bmesh
    bm = bmesh.new(); mats = []
    for o in objs:
        dg.update(); ev = o.evaluated_get(dg); me = bpy.data.meshes.new_from_object(ev); me.transform(o.matrix_world if o.matrix_world != Matrix() else Matrix.LocRotScale(o.location, o.rotation_euler, o.scale)); idx = []
        for m in me.materials:
            if m not in mats: mats.append(m)
            idx.append(mats.index(m))
        for p in me.polygons: p.material_index = idx[p.material_index] if idx else 0
        bm.from_mesh(me)
    me = bpy.data.meshes.new('j'); bm.to_mesh(me); bm.free(); [me.materials.append(m) for m in mats]
    for o in objs: bpy.data.objects.remove(o, do_unlink=True)
    return link(bpy.data.objects.new('j', me))
def tree(h=6, leaf='#4f7a35', seed=0, dens=1.0, leafs=.11, bark='#4a3a2c', crown=1.0):
    k = ('tree', h, leaf, seed, dens)
    if k in _mesh: return _mesh[k]
    r = random.Random(seed+5); V, F, MI = [], [], []; tips = []
    def seg(p, q, r0, r1, n=7):
        d = (q-p); 
        if d.length < 1e-4: return
        t = d.normalized(); u = t.orthogonal().normalized(); w = t.cross(u); b = len(V)
        for c, rr in ((p, r0), (q, r1)):
            for i in range(n): a = i/n*math.tau; V.append(tuple(c+(u*math.cos(a)+w*math.sin(a))*rr))
        for i in range(n): F.append((b+i, b+(i+1) % n, b+n+(i+1) % n, b+n+i)); MI.append(0)
    def grow(p, d, L, rad, lv):
        n = 4; q = p
        for i in range(n):
            d = (d+Vector((r.gauss(0, .05 if lv == 0 else .13), r.gauss(0, .05 if lv == 0 else .13), r.gauss(.05, .08)))).normalized(); e = q+d*L/n; seg(q, e, rad*(1-i/n*.35), rad*(1-(i+1)/n*.35)); q = e
            if lv >= 2: tips.append(q)
            if lv < 4 and i >= (2 if lv == 0 else 0):
                for _ in range(2 if lv < 3 else 1):
                    a = r.random()*math.tau; t = d.orthogonal().normalized(); t.rotate(Matrix.Rotation(a, 3, d)); grow(q, (d*.55+t*r.uniform(.6, 1.0)+Vector((0, 0, .15))).normalized(), L*r.uniform(.5, .68)*crown, rad*.52, lv+1)
    grow(Vector((0, 0, 0)), Vector((0, 0, 1)), h*.55, h*.022, 0)
    N = int(min(38000, len(tips)*24)*dens)
    for _ in range(N):
        t = r.choice(tips); c = t+Vector((r.uniform(-1, 1)*r.random()*h*.06, r.uniform(-1, 1)*r.random()*h*.06, r.uniform(-1, 1)*r.random()*h*.05)); e = Euler((r.random()*6.3, r.random()*6.3, r.random()*6.3)); s = leafs*r.uniform(.6, 1.3)*h/6; b = len(V)
        for x, y in ((0, -.5), (.3, 0), (0, .6), (-.3, 0)): vv = Vector((x*s, y*s, 0)); vv.rotate(e); V.append(tuple(c+vv))
        F.append((b, b+1, b+2, b+3)); MI.append(1)
    me = bpy.data.meshes.new('tree'); me.from_pydata(V, [], F); m, nt, b = nodes('leaf'); v = coord(nt); base = hexc(leaf); nt.links.new(ramp(nt, noise(nt, v, 1.3, 3), [(.3, tuple(x*.6 for x in base[:3])+(1,)), (.7, tuple(min(1, x*1.3) for x in base[:3])+(1,))]), b.inputs['Base Color']); b.inputs['Roughness'].default_value = .5
    tr = nt.nodes.new('ShaderNodeBsdfTranslucent'); tr.inputs[0].default_value = tuple(min(1, x*1.45) for x in base[:3])+(1,); ms = nt.nodes.new('ShaderNodeMixShader'); ms.inputs[0].default_value = .35; out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); nt.links.new(b.outputs[0], ms.inputs[1]); nt.links.new(tr.outputs[0], ms.inputs[2]); nt.links.new(ms.outputs[0], out.inputs[0])
    me.materials.append(mat(bark, .9, bumps=.8, nscale=5)); me.materials.append(m); me.polygons.foreach_set('material_index', MI); me.update(); o = bpy.data.objects.new('tree', me); _mesh[k] = o; return o
def grassfield(x0, x1, y0, y1, n, h=.09, col='#5d8a36', keep=None, zf=None):
    r = random.Random(3); V, F = [], []
    for _ in range(n):
        x = r.uniform(x0, x1); u = r.random()**1.7; y = y0+(y1-y0)*u
        if keep and not keep(x, y): continue
        z = zf(x, y) if zf else 0; a = r.random()*math.tau; hh = h*r.uniform(.5, 1.4); w = .0045*(1+u*3); bx, by = r.gauss(0, .35)*hh, r.gauss(0, .35)*hh; dx, dy = math.cos(a)*w, math.sin(a)*w; b = len(V)
        V += [(x-dx, y-dy, z), (x+dx, y+dy, z), (x+dx*.6+bx*.4, y+dy*.6+by*.4, z+hh*.6), (x-dx*.6+bx*.4, y-dy*.6+by*.4, z+hh*.6), (x+bx, y+by, z+hh)]; F += [(b, b+1, b+2, b+3), (b+3, b+2, b+4)]
    me = bpy.data.meshes.new('g'); me.from_pydata(V, [], F); base = hexc(col); m, nt, b = nodes('grass'); nt.links.new(ramp(nt, noise(nt, coord(nt), .8, 5), [(.3, tuple(x*.62 for x in base[:3])+(1,)), (.7, tuple(min(1, x*1.4) for x in base[:3])+(1,))]), b.inputs['Base Color']); b.inputs['Roughness'].default_value = .55; me.materials.append(m); return link(bpy.data.objects.new('g', me))
def terrain(x0, x1, y0, y1, nx, ny, zf, m):
    V = [(x0+(x1-x0)*i/nx, y0+(y1-y0)*j/ny, zf(x0+(x1-x0)*i/nx, y0+(y1-y0)*j/ny)) for j in range(ny+1) for i in range(nx+1)]; F = [(j*(nx+1)+i, j*(nx+1)+i+1, (j+1)*(nx+1)+i+1, (j+1)*(nx+1)+i) for j in range(ny) for i in range(nx)]
    me = bpy.data.meshes.new('t'); me.from_pydata(V, [], F); me.materials.append(m)
    for p in me.polygons: p.use_smooth = True
    return link(bpy.data.objects.new('t', me))
def facade(x, y, w, d, h, time, col, lit=.45, floor=3.2, bay=2.2, rot=0, shop=False, z=0):
    """창문이 있는 건물 한 채. 정면은 -Y"""
    r = R; objs = []; wall = mat(col, .8, var=.08, bumps=.3, nscale=2); glass = mat('#1c2a38' if time != 'day' else '#3d566b', .06, .6, 0, 0); body = box(0, 0, 0, w, d, h, wall, 0); body.location = (x, y, z+h/2); body.rotation_euler = (0, 0, rot)
    fl = max(1, int((h-(4 if shop else .8))/floor)); nb = max(1, int(w/bay)); on = {'day': 0, 'evening': lit*.45, 'night': lit*.55}[time]; G = {}; warm = ['#ffcf8a', '#ffe0b0', '#fff1d6', '#ffd9a0', '#d8e6ff']
    def quad(g, cx, cz, sx, sz, side, off):
        V, F = G.setdefault(g, ([], [])); b = len(V)
        if side == 0: P = [(cx-sx/2, -d/2-off, cz-sz/2), (cx+sx/2, -d/2-off, cz-sz/2), (cx+sx/2, -d/2-off, cz+sz/2), (cx-sx/2, -d/2-off, cz+sz/2)]
        else: s = side; P = [(s*(w/2+off), cx-sx/2, cz-sz/2), (s*(w/2+off), cx+sx/2, cz-sz/2), (s*(w/2+off), cx+sx/2, cz+sz/2), (s*(w/2+off), cx-sx/2, cz+sz/2)]
        V += P; F.append((b, b+1, b+2, b+3))
    for side, W, n in ((0, w, nb), (-1, d, max(1, int(d/bay))), (1, d, max(1, int(d/bay)))):
        for f in range(fl):
            for i in range(n):
                cx = -W/2+(i+.5)*W/n; cz = (4 if shop else .8)+f*floor+floor*.5; g = r.choice(warm) if r.random() < on else 'glass'; quad(g if g == 'glass' else g+'|%d' % r.choice([0, 0, 1, 1, 2]), cx, cz, W/n*.62, floor*.58, side, .02)
    for g, (V, F) in G.items():
        me = bpy.data.meshes.new('w'); me.from_pydata(V, [], F); 
        if g == 'glass': me.materials.append(glass)
        else: c, l = g.split('|'); me.materials.append(glow(c, [.35, .8, 1.7][int(l)]*(1 if time == 'night' else 1.3), False))
        o = link(bpy.data.objects.new('w', me)); o.location = (x, y, z); o.rotation_euler = (0, 0, rot)
def city(time, y0=60, n=46, spread=150, z=-30, lit=.42, hmin=25, hmax=95):
    cols = ['#8d8a86', '#a39b8f', '#6f7780', '#b3aca2', '#7d6f66', '#8f99a3', '#5b636d']
    for i in range(n):
        x = R.uniform(-spread, spread); y = y0+R.random()**.8*170; h = R.uniform(hmin, hmax)*(1+.5*(y-y0)/170); facade(x, y, R.uniform(14, 30), R.uniform(14, 26), h, time, R.choice(cols), lit, 3.4, R.choice([1.9, 2.4, 3.0]), R.uniform(-.35, .35), z=z)
    plane(0, 200, z, 900, 600, mat('#3b3f42', .9))
