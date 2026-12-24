# 사물 3D 모형 → glb. python3 objects3d.py <출력폴더> [이름…]   크기 ±0.5 안, 정면은 -Y.
# 움직임은 이름으로 정한다: grow_*(아래에서 자람) spin_*(제자리 회전) swing_*(흔들) beat_*(두근) flick_*(불꽃) hand_m/hand_h/hand_s(시곗바늘)
import sys, os, json
from lib import *
import bmesh
from mathutils import noise as MN
FONT = '/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc'
_p = {}
def pm(col, rough=.45, metal=0, coat=0, em=0, alpha=1, emcol=None):
    k = (col, rough, metal, coat, em, alpha)
    if k not in _p:
        m, nt, b = nodes('p%d' % len(_p)); b.inputs['Base Color'].default_value = hexc(col); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .08
        if em: b.inputs['Emission Color'].default_value = hexc(emcol or col); b.inputs['Emission Strength'].default_value = em
        if alpha < 1: b.inputs['Alpha'].default_value = alpha; m.surface_render_method = 'BLENDED'
        _p[k] = m
    return _p[k]
def nm(o, n): o.name = n; return o
def B(x, y, z, sx, sy, sz, m, r=.02, rot=(0, 0, 0), name=None):
    o = box(x, y, z-sz/2, sx, sy, sz, m, r, rot, 4); return nm(o, name) if name else o        # 중심 좌표
def C(x, y, z, r, h, m, ax='z', n=48, r2=None, bev=.006, name=None):
    o = cyl(x, y, z-h/2, r, h, m, r2, {'z': (0, 0, 0), 'y': (math.pi/2, 0, 0), 'x': (0, math.pi/2, 0)}[ax] if isinstance(ax, str) else ax, n, bev); return nm(o, name) if name else o
def S(x, y, z, r, m, sc=(1, 1, 1), sub=4, name=None): o = sph(x, y, z, r, m, sc, sub); return nm(o, name) if name else o
def smooth(o):
    for p in o.data.polygons: p.use_smooth = True
    return o
def mesh(V, F, m, sm=True):
    me = bpy.data.meshes.new('q'); me.from_pydata(V, [], F); [me.materials.append(x) for x in (m if isinstance(m, list) else [m])]; o = link(bpy.data.objects.new('q', me)); return smooth(o) if sm else o
def lathe(pts, m, x=0, y=0, z=0, n=48, rot=(0, 0, 0)):
    """pts [(반지름, 높이)] 를 부드럽게 이어 돌린다"""
    P = []; q = [pts[0]]+pts+[pts[-1]]
    for i in range(1, len(q)-2):
        for k in range(6): t = k/6; P.append(tuple(.5*((2*q[i][j])+(-q[i-1][j]+q[i+1][j])*t+(2*q[i-1][j]-5*q[i][j]+4*q[i+1][j]-q[i+2][j])*t*t+(-q[i-1][j]+3*q[i][j]-3*q[i+1][j]+q[i+2][j])*t**3) for j in (0, 1)))
    P.append(pts[-1]); V = [(max(0, r)*math.cos(a), max(0, r)*math.sin(a), h) for r, h in P for a in [i*math.tau/n for i in range(n)]]; F = [(j*n+i, j*n+(i+1) % n, (j+1)*n+(i+1) % n, (j+1)*n+i) for j in range(len(P)-1) for i in range(n)]
    o = mesh(V, F, m); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); o.location = (x, y, z); o.rotation_euler = rot; return smooth(o)
def ext(pts, d, m, x=0, y=0, z=0, bev=.02, rot=(0, 0, 0), holes=(), name=None, seg=4):
    """2D 윤곽(x,z)을 두께 d로. 앞면이 -Y"""
    cu = bpy.data.curves.new('e', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
    for ring in (pts, *holes): s = cu.splines.new('POLY'); s.points.add(len(ring)-1); s.use_cyclic_u = True; [setattr(p, 'co', (a, b, 0, 1)) for p, (a, b) in zip(s.points, ring)]
    cu.extrude = max(.001, d/2-bev); cu.bevel_depth = bev; cu.bevel_resolution = seg; cu.offset = -bev; cu.materials.append(m); o = link(bpy.data.objects.new(name or 'e', cu)); o.rotation_euler = (math.pi/2, 0, 0); o.location = (x, y, z)
    if any(rot): o.rotation_euler = (Euler(rot).to_matrix()@Euler((math.pi/2, 0, 0)).to_matrix()).to_euler()
    return o
def T(t, size, d, m, x=0, y=0, z=0, bev=.004, rot=(0, 0, 0)):
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = t; cu.font = F_; cu.size = size*1.55; cu.extrude = d/2; cu.bevel_depth = bev; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.resolution_u = 4; cu.materials.append(m); o = link(bpy.data.objects.new('t', cu)); o.rotation_euler = (Euler(rot).to_matrix()@Euler((math.pi/2, 0, 0)).to_matrix()).to_euler(); o.location = (x, y, z); return o
def torus(x, y, z, R_, r, m, rot=(0, 0, 0), sc=(1, 1, 1)): bpy.ops.mesh.primitive_torus_add(location=(x, y, z), rotation=rot, major_radius=R_, minor_radius=r, major_segments=64, minor_segments=16); o = bpy.context.object; o.data.materials.append(m); o.scale = sc; return smooth(o)
def rrect(w, h, r, n=8): return [(sx*(w/2-r)+r*math.cos(a), sy*(h/2-r)+r*math.sin(a)) for sx, sy, a0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)) for a in [(a0+i/n)*math.pi/2 for i in range(n+1)]]
def circ(r, n=48, x=0, y=0): return [(x+r*math.cos(i*math.tau/n), y+r*math.sin(i*math.tau/n)) for i in range(n)]
def poly(n, r, a0=math.pi/2, r2=None): k = 2*n if r2 else n; return [((r2 if r2 and i % 2 else r)*math.cos(a0+i*math.tau/k), (r2 if r2 and i % 2 else r)*math.sin(a0+i*math.tau/k)) for i in range(k)]
def rnd(P, r=.04, n=6):
    """모서리 둥글리기"""
    o = []; N = len(P)
    for i in range(N):
        a, b, c = Vector(P[i-1]), Vector(P[i]), Vector(P[(i+1) % N]); u, v = (a-b), (c-b); q = min(r, u.length*.45, v.length*.45); s, e = b+u.normalized()*q, b+v.normalized()*q; o += [tuple(s*(1-t)**2+b*2*t*(1-t)+e*t*t) for t in [k/n for k in range(n+1)]]
    return o
def leaf(x, y, z, L, w, a, tilt, m):
    V, F = [], []
    for k in range(11): u = k/10; W = w*math.sin(min(1, u*.97+.03)*math.pi)**.75; r = L*u; zz = L*(tilt*u-.75*u*u*tilt*.6); cx, cy = x+math.cos(a)*r*.85, y+math.sin(a)*r*.85; V += [(cx-math.sin(a)*W, cy+math.cos(a)*W, z+zz+W*.3), (cx, cy, z+zz), (cx+math.sin(a)*W, cy-math.cos(a)*W, z+zz+W*.3)]
    for k in range(10): b = k*3; F += [(b, b+1, b+4, b+3), (b+1, b+2, b+5, b+4)]
    return mesh(V, F, m)
def disp(r, f, m, sub=5, sc=(1, 1, 1), loc=(0, 0, 0), matf=None):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1); 
    if matf:
        for q in bm.faces: q.material_index = matf(q.calc_center_median().normalized())
    for v in bm.verts: d = v.co.normalized(); k = r*(1+f(d)); v.co = Vector((d.x*k*sc[0], d.y*k*sc[1], d.z*k*sc[2]))
    me = bpy.data.meshes.new('d'); bm.to_mesh(me); bm.free(); [me.materials.append(x) for x in (m if isinstance(m, list) else [m])]; o = link(bpy.data.objects.new('d', me)); o.location = loc; return smooth(o)
def group(name, fn, loc=(0, 0, 0), rot=(0, 0, 0), s=1):
    a = set(bpy.data.objects.keys()); fn(); bpy.context.view_layer.update(); e = link(bpy.data.objects.new(name, None)); e.location = loc; e.rotation_euler = rot; e.scale = (s, s, s)
    for o in [o for o in bpy.data.objects if o.name not in a and o != e and o.parent is None]: o.parent = e
    return e
GOLD = lambda r=.24: pm('#f2b632', r, 1); STEEL = lambda r=.25: pm('#c9d0d8', r, 1); DARK = lambda r=.4: pm('#1c1f26', r, .2); RED = '#d8362f'; GRN = '#22a565'; BLU = '#2f6fd6'; CREAM = '#f4ead8'
def screen(w, h, y, z, hue=0):
    B(0, y, z, w, .004, h, pm('#0f1b33', .15, 0, 0, .55, 1, '#17305e'), .001)
OB = {}
def ob(f): OB[f.__name__.rstrip('_')] = f; return f
@ob
def phone():
    ext(rrect(.47, .96, .075), .06, pm('#2a2d34', .25, .9), bev=.018); ext(rrect(.435, .925, .06), .006, pm('#0b1022', .08, 0, 1, .9, 1, '#15264f'), y=-.031, bev=.001); C(0, -.036, .42, .012, .004, DARK(.1), 'y', bev=0)
    cols = ['#ff5a4f', '#ffb52e', '#35c46a', '#3f8cff', '#a35cf0', '#ff7ab0', '#21c3d6', '#f4f6fa']
    for i in range(16): ext(rrect(.075, .075, .02), .006, pm(cols[(i*5+i//4) % 8], .35, 0, 0, .7), -.15+(i % 4)*.1, -.036, .24-(i//4)*.115, .0015)
    ext(rrect(.37, .1, .03), .006, pm('#ffffff', .3, 0, 0, .35, 1), 0, -.036, -.37, .0015); ext(rrect(.36, .07, .02), .006, pm('#ffffff', .3, 0, 0, .8, 1), 0, -.036, .35, .0015)
@ob
def bell():
    g = lambda: (lathe([(.0, .36), (.07, .355), (.15, .3), (.2, .18), (.225, .0), (.26, -.14), (.33, -.23), (.36, -.27), (.34, -.29), (.29, -.27), (.0, -.24)], GOLD(.2)), torus(0, 0, .39, .05, .018, GOLD(.2), (math.pi/2, 0, 0)), S(0, 0, -.31, .075, pm('#c98a1c', .25, 1))); group('swing_bell', g)
@ob
def laptop():
    al = pm('#c4c9d0', .3, .9); B(0, -.08, -.3, .98, .62, .035, al, .014); B(0, -.03, -.281, .84, .3, .004, pm('#2a2d33', .6), .002)
    for r in range(4):
        for c in range(12): B(-.374+c*.068, .07-r*.068, -.277, .056, .056, .008, pm('#17191e', .55), .003)
    B(0, -.29, -.281, .26, .15, .003, pm('#aeb4bc', .25, .8), .002)
    def s():
        B(0, 0, .31, .98, .024, .63, al, .012); B(0, -.0125, .315, .93, .004, .57, pm('#0e1730', .12, 0, 1, .8, 1, '#16305f'), .001)
        for i, h in enumerate((.12, .19, .15, .27, .34)): B(-.3+i*.1, -.017, .12+h/2, .06, .006, h, pm(['#3f8cff', '#35c46a', '#ffb52e', '#ff5a4f', '#a35cf0'][i], .4, 0, 0, .9), .002)
        for i in range(5): B(.31, -.017, .47-i*.075, [.2, .24, .16, .22, .12][i], .006, .025, pm('#dfe8ff', .4, 0, 0, .7), .002)
    group('g', s, (0, .22, -.285), (-.28, 0, 0))
@ob
def clock():
    torus(0, 0, 0, .43, .045, pm('#b8743a', .3, .1, .8), (math.pi/2, 0, 0)); C(0, .01, 0, .43, .06, pm('#fbf8f0', .5), 'y'); 
    for i in range(12): a = i*math.tau/12; q = .33; B(q*math.sin(a), -.024, q*math.cos(a), .016 if i % 3 else .028, .008, .05 if i % 3 else .085, DARK(), .003, (0, a, 0))
    def h(L, w, m, y): return lambda: B(0, y, L*.42, w, .012, L, m, .005)
    group('hand_h', h(.22, .032, DARK(), -.034)); group('hand_m', h(.32, .022, DARK(), -.046)); group('hand_s', h(.34, .009, pm(RED, .4), -.056)); C(0, -.06, 0, .026, .02, GOLD(), 'y')
@ob
def hourglass():
    w = pm('#8a4f28', .35, 0, .5); [C(0, 0, s*.45, .31, .065, w) for s in (-1, 1)]; [C(.25*math.cos(a), .25*math.sin(a), 0, .02, .84, GOLD(.3)) for a in (.8, 2.4, 3.9, 5.5)]
    lathe([(.2, .41), (.215, .3), (.19, .17), (.09, .06), (.022, 0), (.09, -.06), (.19, -.17), (.215, -.3), (.2, -.41)], pm('#dcefff', .03, 0, 1, 0, .22)); sd = pm('#f0b04a', .85, 0, 0, .12); lathe([(0, .16), (.17, .175), (.16, .15), (.07, .055), (.012, 0)], sd); lathe([(0, -.2), (.09, -.27), (.19, -.37), (.195, -.41), (0, -.41)], sd); C(0, 0, -.1, .007, .22, sd, bev=0, n=10)
def coin(x, y, z, r=.2, rot=(0, 0, 0), s='₩'):
    def g(): C(0, 0, 0, r, r*.2, GOLD(.22), 'y'); torus(0, -r*.1, 0, r*.9, r*.05, GOLD(.18), (math.pi/2, 0, 0)); torus(0, r*.1, 0, r*.9, r*.05, GOLD(.18), (math.pi/2, 0, 0)); T(s, r*1.7, r*.06, pm('#e09a1c', .25, 1), 0, -r*.11, 0)
    return group('c', g, (x, y, z), rot)
@ob
def coins():
    r = random.Random(2)
    for x, y, n in ((-.29, .05, 5), (.02, .1, 9), (.32, .04, 7)):
        for i in range(n): xx, yy = x+r.uniform(-.012, .012), y+r.uniform(-.012, .012); C(xx, yy, -.46+i*.052, .15, .046, GOLD(.22), bev=.01); torus(xx, yy, -.437+i*.052, .128, .006, GOLD(.16))
    coin(-.27, -.14, -.02, .17, (.12, 0, .3)); coin(.2, -.22, -.29, .17, (-.1, 0, -.35))
def note(m, m2): B(0, 0, 0, .86, .4, .007, m, .003); B(0, 0, .0042, .8, .35, .001, m2, 0); C(-.22, 0, .005, .11, .002, m, bev=0); T('₩', .16, .002, m, -.22, 0, .0065, 0, (-math.pi/2, 0, 0)); T('10000', .12, .002, m, .17, -.06, .0065, 0, (-math.pi/2, 0, 0)); [B(.17, .06+i*.035, .005, .34, .012, .002, m, 0) for i in (0, 1)]
@ob
def money():
    a, b = pm('#3f8f62', .7), pm('#c8e2cb', .75); r = random.Random(4)
    def st():
        for i in range(13): group('n', lambda: note(a, b), (r.uniform(-.012, .012), r.uniform(-.012, .012), -.09+i*.0135), (0, 0, r.uniform(-.03, .03)))
        B(0, 0, .0, .13, .42, .19, pm('#f6efe0', .6), .008)
    group('g', st, (0, .02, -.1), (.55, 0, .1)); group('g', lambda: note(a, b), (.1, -.12, .3), (.95, .12, -.28)); group('g', lambda: note(a, b), (-.12, .1, .33), (.8, -.15, .35), .9)
@ob
def wallet():
    l = pm('#6e3a20', .55, 0, .15); cush(0, .04, -.33, .9, .12, .62, l, puff=.15); cush(0, -.05, -.36, .92, .1, .6, pm('#7d4526', .55, 0, .15), puff=.2); [B(-.05+i*.05, .03-i*.012, .29+i*.02, .74, .006, .2, pm(['#c8e2cb', '#3f8f62', '#dbe9c8'][i], .75), .002, (0, i*.04-.04, 0)) for i in range(3)]; cush(.36, -.1, -.13, .24, .07, .16, l, puff=.3); C(.32, -.145, -.05, .026, .02, GOLD(), 'y')
    for i in range(26): B(-.42+i*.0336, -.102, .2, .02, .006, .005, pm('#d9a06a', .7), .002)
@ob
def card():
    def g():
        ext(rrect(.96, .6, .05), .018, pm('#1f3f8f', .28, .1, 1), bev=.006); ext([(-.48, -.02), (.1, -.3), (.43, -.3), (.48, -.25), (.48, .12)], .004, pm('#3f7fe0', .3, .1, 1), y=-.0095, bev=.001); ext(rrect(.13, .1, .02), .006, GOLD(.25), -.32, -.011, .07, .002); [B(-.32, -.0145, .045+i*.025, .13, .002, .003, pm('#9a6a14', .4, .8), 0) for i in range(3)]
        for i in range(16): B(-.37+i*.042+(i//4)*.03, -.012, -.08, .026, .004, .045, pm('#e9eef7', .3, .6), .003)
        B(-.25, -.012, -.2, .3, .003, .028, pm('#e9eef7', .4), .002); C(.32, -.012, -.19, .07, .004, pm('#ff5a3a', .4), 'y', bev=0); C(.39, -.0125, -.19, .07, .004, pm('#ffb02e', .4), 'y', bev=0)
    group('g', g, rot=(0, -.18, .12))
@ob
def house():
    w = pm(CREAM, .8); B(0, 0, -.2, .74, .56, .5, w, .01); ext([(-.37, .05), (.37, .05), (0, .38)], .555, w, y=0, bev=.002); rf = pm('#b8412f', .55, 0, .2)
    for s in (-1, 1): B(s*.22, 0, .235, .6, .72, .045, rf, .012, (0, s*.727, 0)); [B(s*(.05+i*.075), 0, .405-i*.067, .012, .73, .02, pm('#96301f', .6), .004, (0, s*.727, 0)) for i in range(6)]
    B(.23, .1, .36, .1, .1, .22, pm('#9a5a44', .8), .008); B(0, -.285, -.27, .16, .02, .33, pm('#6b3f24', .45, 0, .3), .008); S(.055, -.3, -.28, .014, GOLD()); wn = pm('#ffd98a', .2, 0, 0, 1.6)
    for x in (-.24, .24): B(x, -.283, -.16, .17, .012, .17, wn, .003); [B(x+a, -.29, -.16+b, c, .014, d, pm('#ffffff', .5), .003) for a, b, c, d in ((0, 0, .012, .18), (0, 0, .18, .012), (0, .092, .2, .016), (0, -.092, .22, .02), (.092, 0, .016, .2), (-.092, 0, .016, .2))]
    C(0, -.283, .2, .06, .012, wn, 'y'); B(0, 0, -.47, 1.0, .84, .05, pm('#5f8f3e', .95), .02); B(0, -.36, -.443, .18, .14, .012, pm('#b9b2a4', .9), .005)
    for x in (-.4, .4): disp(.09, lambda d: .12*MN.noise(d*5), pm('#3f7a35', .9), 4, loc=(x, -.3, -.39))
@ob
def car():
    def g():
        p = pm('#d8362f', .22, .3, 1); cush(0, 0, -.2, .5, 1.12, .2, p, puff=.12); cush(0, .06, -.04, .44, .62, .2, pm('#141a22', .05, .1, 1), puff=.35); cush(0, .07, .1, .4, .42, .045, p, puff=.5)
        for x in (-.23, .23):
            for y in (-.35, .36): C(x, y, -.19, .11, .09, pm('#17181b', .8), 'x'); C(x*1.12, y, -.19, .065, .06, STEEL(.2), 'x')
        for x in (-.17, .17): S(x, -.545, -.08, .045, pm('#fff6d8', .1, 0, 1, 1.5), (1.2, .4, .75)); S(x, .55, -.07, .04, pm('#ff2a1a', .2, 0, 1, .8), (1.3, .35, .7))
        B(0, -.555, -.15, .2, .015, .05, DARK(), .006); B(0, -.56, -.19, .13, .01, .032, pm('#ffffff', .5), .003)
    group('g', g, (0, 0, .06), (0, 0, .75), .92)
@ob
def book():
    def bk(c, w=.6, h=.8, d=.13): B(0, 0, 0, w-.03, d-.03, h-.03, pm('#f3ead6', .9), .004); [B(0, s*(d/2-.006), 0, w, .014, h, pm(c, .5, 0, .25), .005) for s in (-1, 1)]; C(-w/2+.004, 0, 0, d/2, h, pm(c, .5, 0, .25), n=32); B(.02, -d/2-.003, .16, .34, .006, .05, GOLD(.3), .003); B(.02, -d/2-.003, .07, .22, .006, .022, GOLD(.3), .003); torus(.02, -d/2, -.17, .08, .008, GOLD(.3), (math.pi/2, 0, 0))
    group('g', lambda: bk('#1f4f8a'), (-.03, 0, .02), (-.08, .08, .5)); 
@ob
def brain():
    f = lambda d: -.085*(1-min(1, abs(MN.noise(Vector((d.x*3.1+4, d.y*3.1, d.z*3.1))+Vector((MN.noise(d*3), MN.noise(d*3+Vector((5, 0, 0))), MN.noise(d*3+Vector((0, 7, 0)))))*.7))*5.5))
    for s in (-1, 1): disp(.33, f, pm('#e88a92', .38, 0, .5), 6, (.72, 1.28, 1.0), (s*.17, 0, .06))
    disp(.17, lambda d: .06*math.sin(d.z*34), pm('#d4727c', .45, 0, .4), 5, (1.35, .9, .75), (0, .26, -.23)); lathe([(.07, 0), (.075, -.12), (.05, -.27), (0, -.28)], pm('#e0949a', .45, 0, .4), 0, .1, -.17); bpy.context.view_layer.update(); objs = [o for o in bpy.data.objects if not o.parent]; e = link(bpy.data.objects.new('beat_b', None)); [setattr(o, 'parent', e) for o in objs]; e.rotation_euler = (0, 0, .9)
@ob
def heart():
    V, F = [], []; n, k = 72, 14
    for j in range(k+1):
        ph = -math.pi/2+math.pi*j/k; q = max(.0, math.cos(ph))**.72
        for i in range(n): a = i*math.tau/n; x = 16*math.sin(a)**3; y = 13*math.cos(a)-5*math.cos(2*a)-2*math.cos(3*a)-math.cos(4*a); V.append((x/34*q, math.sin(ph)*.2, (y+2.5)/34*q))
    F = [(j*n+i, j*n+(i+1) % n, (j+1)*n+(i+1) % n, (j+1)*n+i) for j in range(k) for i in range(n)]; nm(mesh(V, F, pm('#e0243a', .16, 0, 1)), 'beat_h')
@ob
def bulb():
    lathe([(0, .46), (.13, .44), (.25, .33), (.29, .18), (.24, .02), (.14, -.12), (.115, -.2)], pm('#fff0bf', .04, 0, 1, .25, .38)); st = STEEL(.3); [torus(0, 0, -.235-i*.042, .105, .022, st) for i in range(4)]; C(0, 0, -.29, .1, .2, st); lathe([(.1, -.38), (.06, -.43), (0, -.45)], DARK()); fl = pm('#ffb52e', .3, 0, 0, 9); tube([(-.05, 0, -.18), (-.07, 0, .06), (-.05, 0, .16), (-.025, 0, .1), (0, 0, .17), (.025, 0, .1), (.05, 0, .16), (.07, 0, .06), (.05, 0, -.18)], .009, fl); S(0, 0, .1, .11, pm('#ffd060', .5, 0, 0, 2.4, .35), sub=3)
def batt(n, c):
    C(0, 0, -.04, .25, .8, pm('#e6ebf2', .06, .1, 1, 0, .28)); [C(0, 0, z, .265, .07, STEEL(.25)) for z in (.36, -.45)]; C(0, 0, .43, .1, .08, STEEL(.25)); [C(0, 0, -.335+i*.175, .215, .145, pm(c, .3, 0, .6, 1.1), name='grow_%d' % i, bev=.02) for i in range(n)]
@ob
def battery(): batt(1, '#ff3b30')
@ob
def charge(): batt(4, '#2ecc71'); ext([(.05, .27), (-.13, -.03), (-.01, -.03), (-.05, -.27), (.14, .06), (.02, .06)], .05, pm('#ffd23e', .25, 0, .8, .7), y=-.27, z=-.02, bev=.012)
@ob
def lock():
    ext(rrect(.66, .54, .09), .26, GOLD(.27), z=-.2, bev=.04); tube([(-.21, 0, .03), (-.21, 0, .24), (-.2, 0, .44), (0, 0, .5), (.2, 0, .44), (.21, 0, .24), (.21, 0, .03)], .05, STEEL(.18), 10); C(0, -.132, -.16, .06, .012, DARK(), 'y'); ext([(-.024, 0), (.024, 0), (.045, -.15), (-.045, -.15)], .012, DARK(), y=-.132, z=-.17, bev=.002)
@ob
def key():
    def g():
        m = GOLD(.22); torus(0, 0, .3, .13, .042, m, (math.pi/2, 0, 0)); C(0, 0, -.13, .032, .62, m); torus(0, 0, .14, .04, .018, m); [B(.075, 0, z, .13, .045, .06, m, .01) for z in (-.38, -.27)]; S(0, 0, -.44, .034, m)
    group('g', g, rot=(0, .55, 0))
@ob
def scale():
    m = GOLD(.24); lathe([(.24, -.47), (.23, -.43), (.1, -.4), (.035, -.34), (.028, .3), (.05, .36), (0, .42)], m)
    def beam():
        tube([(-.4, 0, -.01), (0, 0, .03), (.4, 0, -.01)], .018, m)
        for s in (-1, 1): [tube([(s*.4, 0, -.01), (s*.4+.15*math.cos(a), .15*math.sin(a), -.38)], .004, m, 2) for a in (.5, 2.6, 4.7)]; lathe([(0, -.45), (.09, -.435), (.155, -.38), (.165, -.375), (.1, -.42), (0, -.43)], m, s*.4)
        coin(-.4, -.02, -.33, .08, (math.pi/2-.3, 0, 0)); S(.4, 0, -.34, .075, pm('#e0243a', .2, 0, 1))
    group('swing_s', beam, (0, 0, .33))
@ob
def target():
    for i, (r, c) in enumerate(((.47, '#f7f7f5'), (.4, RED), (.3, '#f7f7f5'), (.2, RED), (.09, '#f7f7f5'))): C(0, .06-i*.012, 0, r, .06, pm(c, .4, 0, .4), 'y')
    def a(): C(0, 0, .3, .013, .56, pm('#e9b04a', .4)); C(0, 0, .015, .001, .06, STEEL(), r2=.018); [B(math.cos(q)*.035, math.sin(q)*.035, .52, .07, .008, .15, pm('#2f6fd6', .5), .003, (0, 0, q)) for q in (0, 2.09, 4.19)]
    group('g', a, (0, -.03, 0), (1.05, .5, 0))
@ob
def trophy():
    m = GOLD(.18); lathe([(0, .06), (.05, -.04), (.13, .02), (.22, .14), (.26, .3), (.27, .45), (.285, .46), (.25, .44), (.2, .2), (0, .12)], m); lathe([(.05, 0), (.035, -.08), (.03, -.16), (.07, -.22), (.12, -.25), (.12, -.27), (0, -.27)], m); [tube([(s*.25, 0, .37), (s*.38, 0, .39), (s*.42, 0, .24), (s*.33, 0, .1), (s*.17, 0, .08)], .022, m, 8) for s in (-1, 1)]; B(0, 0, -.35, .34, .34, .17, pm('#4a2a18', .3, 0, .7), .015); B(0, -.173, -.35, .2, .006, .08, m, .003); ext(poly(5, .09, r2=.04), .03, pm('#fff0b0', .2, 1), y=-.265, z=.29, bev=.006)
def puffstar(r1, r2, d, m, x=0, y=0, z=0):
    P = rnd(poly(5, r1, r2=r2), .05, 5); n = len(P); V = []; F = []; K = 8
    for j in range(2*K+1): t = j/(2*K)*math.pi-math.pi/2; q = math.cos(t)**.7 if abs(t) < math.pi/2-1e-6 else 0; V += [(x+a*q, y+d*math.sin(t), z+b*q) for a, b in P]
    F = [(j*n+i, j*n+(i+1) % n, (j+1)*n+(i+1) % n, (j+1)*n+i) for j in range(2*K) for i in range(n)]; return mesh(V, F, m)
@ob
def star(): nm(puffstar(.5, .27, .17, pm('#ffc21f', .18, .45, 1)), 'beat_s')
@ob
def rocket():
    def g():
        w = pm('#f5f6f8', .25, .05, 1); r = pm(RED, .3, 0, .8); lathe([(.0, .46), (.06, .4), (.12, .3), (.155, .2)], r); lathe([(.155, .2), (.185, .05), (.175, -.12), (.12, -.27), (0, -.27)], w); C(0, 0, -.29, .09, .05, STEEL()); [mesh([(0, 0, .02), (.0, 0, -.16), (.17, 0, -.3), (.18, 0, -.18)], [(0, 1, 2, 3)], r) and None for _ in ()]
        for a in (0, 2.09, 4.19): o = ext(rnd([(.13, .0), (.13, -.18), (.3, -.32), (.3, -.18)], .03), .03, r, bev=.01); o.rotation_euler = (Matrix.Rotation(a+math.pi/2+.6, 3, 'Z')@Euler((math.pi/2, 0, 0)).to_matrix()).to_euler()
        torus(0, -.172, .06, .066, .018, STEEL(.2), (math.pi/2, 0, 0)); C(0, -.165, .06, .06, .02, pm('#5ac8ff', .05, 0, 1, .5), 'y')
        group('flick_a', lambda: (lathe([(0, 0), (.075, -.03), (.06, -.13), (0, -.27)], pm('#ff8a1f', .6, 0, 0, 4, .8)), lathe([(0, 0), (.045, -.02), (.035, -.09), (0, -.17)], pm('#fff1a8', .6, 0, 0, 8))), (0, 0, -.3))
    group('g', g, (.02, 0, .06), (0, .45, 0), .95)
def cog(r, n, d, m, hole=.38):
    P = []
    for i in range(n):
        for a, q in ((0, .82), (.22, .84), (.32, 1), (.62, 1), (.72, .84)): t = (i+a)/n*math.tau; P.append((r*q*math.cos(t), r*q*math.sin(t)))
    return lambda: (ext(P, d, m, bev=.012, holes=[circ(r*hole)]), torus(0, 0, 0, r*.55, .012, m, (math.pi/2, 0, 0), (1, 1, 2.4)))
@ob
def gear(): group('spin_a', cog(.33, 12, .13, STEEL(.3)), (-.12, 0, .1)); group('spinr_b', cog(.21, 8, .13, GOLD(.3)), (.3, -.01, -.24))
@ob
def chat():
    def bub(w, h, m, s): ext(rnd([(-w/2, -h/2), (s*w*.3-.05, -h/2), (s*w*.42, -h/2-.13), (s*w*.3+.09, -h/2), (w/2, -h/2), (w/2, h/2), (-w/2, h/2)] if s > 0 else [(-w/2, -h/2), (s*w*.3-.09, -h/2), (s*w*.42, -h/2-.13), (s*w*.3+.05, -h/2), (w/2, -h/2), (w/2, h/2), (-w/2, h/2)], .07), .09, m, bev=.03)
    group('g', lambda: (bub(.66, .4, pm('#2f7df0', .25, 0, 1), -1), [S(-.16+i*.16, -.05, 0, .043, pm('#ffffff', .4), (1, .5, 1), 3) for i in range(3)]), (-.13, .06, .2)); group('g', lambda: (bub(.6, .34, pm('#f6f7fa', .3, 0, .8), 1), [B(-.03 if i else 0, -.048, .05-i*.09, .32 if i else .4, .01, .034, pm('#8b95a8', .5), .005) for i in range(2)]), (.17, -.08, -.18))
@ob
def calendar():
    B(0, .02, -.04, .84, .1, .82, pm('#fbfaf6', .6), .02); ext(rrect(.86, .22, .035), .13, pm(RED, .35, 0, .5), y=.01, z=.31, bev=.015); [torus(x, -.02, .43, .04, .013, STEEL(.2), (0, math.pi/2, 0)) for x in (-.25, 0, .25)]
    for r in range(4):
        for c in range(6): hot = (r, c) == (2, 3); B(-.315+c*.126, -.034, .11-r*.135, .09, .012, .09, pm(RED if hot else ['#dfe4ec', '#cfd8e6'][(r+c) % 2], .5, 0, 0, .3 if hot else 0), .012)
    tube([(.028, -.055, -.165), (.06, -.055, -.2), (.115, -.055, -.115)], .012, pm('#ffffff', .4))
def bars(hs, c, arrow, ac):
    for i, h in enumerate(hs): B(-.36+i*.18, 0, -.45+h/2, .125, .125, h, pm(c[i], .28, 0, .8), .014, name='grow_%d' % i)
    B(-.0, 0, -.47, .98, .3, .035, pm('#e9edf3', .4), .012); tube([(*p[:1], -.12, p[1]) for p in arrow], .02, pm(ac, .3, 0, .6), 8); (a, b), (x, z) = arrow[-2], arrow[-1]; t = math.atan2(x-a, z-b); C(x+math.sin(t)*.045, -.12, z+math.cos(t)*.045, .06, .11, pm(ac, .3, 0, .6), (0, t, 0), r2=.001, bev=0)
@ob
def chart(): bars([.2, .32, .45, .6, .78], ['#5aa0ff', '#4a90f5', '#3a80ea', '#2f6fd6', '#2560c0'], [(-.4, -.1), (-.2, -.02), (-.05, .1), (.12, .2), (.34, .42)], '#ff9f1f')
@ob
def chartdown(): bars([.78, .62, .46, .32, .18], ['#ff8a7a', '#f97262', '#ee5a4c', '#e0443a', '#cc332c'], [(-.34, .43), (-.15, .3), (0, .15), (.14, .08), (.4, -.17)], '#39404d')
@ob
def arrowup(): ext(rnd([(-.14, -.48), (.14, -.48), (.14, .02), (.36, .02), (0, .48), (-.36, .02), (-.14, .02)], .015, 3), .2, pm('#1fb866', .22, 0, 1), bev=.022)
def steam(): [nm(tube([(x, 0, .14), (x+.03, 0, .22), (x-.03, 0, .32), (x+.02, 0, .44)], .012, pm('#ffffff', .9, 0, 0, .3, .28)), 'swing_%d' % i) for i, x in enumerate((-.1, .02, .13))]
@ob
def coffee(): lathe([(0, -.36), (.17, -.36), (.21, -.3), (.245, -.05), (.25, .1), (.235, .105), (.22, -.05), (.18, -.28), (0, -.3)], pm('#f4f1ea', .18, 0, 1)); torus(.29, 0, -.11, .1, .028, pm('#f4f1ea', .18, 0, 1), (math.pi/2, 0, 0)); C(0, 0, .05, .225, .01, pm('#4a2412', .15, 0, .8), bev=0); C(0, 0, .056, .12, .004, pm('#c98f5a', .5), bev=0); lathe([(0, -.4), (.2, -.4), (.36, -.35), (.38, -.335), (.2, -.375), (0, -.375)], pm('#f4f1ea', .18, 0, 1)); steam()
@ob
def bowl():
    lathe([(0, -.36), (.14, -.36), (.15, -.32), (.28, -.2), (.37, .0), (.36, .015), (.26, -.17), (0, -.25)], pm('#2f5f8a', .2, 0, 1)); disp(.32, lambda d: .05*MN.noise(d*14), pm('#fbfaf4', .7), 5, (1, 1, .55), (0, 0, .0)); r = random.Random(5)
    for i in range(90): a, u = r.random()*math.tau, r.random()**.5; S(.29*u*math.cos(a), .29*u*math.sin(a), .165*math.sqrt(max(0, 1-u*u*.86))+.01, .022, pm('#ffffff', .5), (1.5, .8, .8), 2)
    [C(.13+i*.05, -.05, .14, .012, .8, pm('#6b2f1a', .35, 0, .5), (.25, 1.0, 0), r2=.007) for i in (0, 1)]; [S(-.12+i*.09, -.13+i*.05, .15, .035, pm(c, .4), sub=3) for i, c in enumerate(('#e8542f', '#4a9a3a', '#f2c230'))]; steam()
@ob
def apple(): lathe([(0, .24), (.06, .3), (.18, .34), (.33, .24), (.37, .05), (.31, -.2), (.2, -.36), (.09, -.38), (0, -.33)], pm('#c9202a', .2, 0, 1)); tube([(0, 0, .24), (.01, 0, .36), (.05, 0, .47)], .016, pm('#5a3a20', .8)); leaf(.02, 0, .36, .26, .07, -.2, .7, pm('#4a9a3a', .45, 0, .3))
@ob
def water(): lathe([(0, -.44), (.18, -.44), (.2, -.4), (.24, .4), (.235, .42), (.225, .4), (.19, -.37), (0, -.38)], pm('#e8f6ff', .03, 0, 1, 0, .26)); lathe([(0, .2), (.216, .2), (.19, -.36), (0, -.37)], pm('#6cc4f5', .05, 0, 1, .1, .55)); [cush(x, y, z, .12, .12, .12, pm('#f2fbff', .05, 0, 1, .1, .6), (a, a, a), .1) for x, y, z, a in ((-.06, -.05, .1, .4), (.07, .02, .13, .9), (0, .08, .02, .2))]
@ob
def moon():
    P = [(.44*math.cos(a), .44*math.sin(a)) for a in [math.radians(72+i*5) for i in range(51)]]; Q = [(.19+.36*math.cos(a), .06+.36*math.sin(a)) for a in [math.radians(296-i*4) for i in range(50)]]; ext(P+Q, .16, pm('#ffd866', .35, 0, .5, .35), bev=.035, seg=6); [puffstar(r, r*.45, r*.35, pm('#fff3b8', .3, 0, .5, .9), x, -.05, z) for x, z, r in ((.26, .24, .1), (.38, -.04, .06))]
@ob
def sun(): S(0, 0, 0, .27, pm('#ffb81f', .4, 0, .5, 1.3), sub=5); group('spin_r', lambda: [C(.4*math.cos(a), 0, .4*math.sin(a), .045, .15, pm('#ff9a1f', .4, 0, .4, 1.0), (0, math.pi/2-a, 0), r2=.004) for a in [i*math.tau/12 for i in range(12)]])
@ob
def plant():
    lathe([(0, -.46), (.17, -.46), (.24, -.12), (.26, -.11), (.26, -.06), (.22, -.06), (.2, -.12), (0, -.12)], pm('#d9784a', .7)); C(0, 0, -.11, .21, .03, pm('#3a271a', .95)); tube([(0, 0, -.1), (.02, 0, .08), (0, 0, .24)], .018, pm('#5fa83f', .5)); g = pm('#4fae3c', .38, 0, .4); [leaf(0, 0, z, L, w, a, .9, g) for z, L, w, a in ((.22, .34, .1, .1), (.22, .34, .1, 3.0), (.1, .28, .08, -.9), (.06, .26, .08, 3.9), (.24, .24, .07, 1.5), (.24, .2, .06, -1.6))]
@ob
def tree():
    m = pm('#4f9a3a', .55); w = pm('#6b4a30', .9); m.use_backface_culling = False; r = random.Random(4); C(0, 0, -.48, .22, .04, pm('#7a9a4a', .95)); tube([(0, 0, -.48, 1.3), (.01, 0, -.25, 1), (-.01, 0, 0, .7), (0, 0, .2, .3)], .035, w, 4); K = [(0, 0, .3, .2), (-.2, .02, .12, .17), (.21, -.02, .14, .17), (.05, -.15, .12, .16), (-.05, .16, .1, .16), (-.1, -.05, .33, .14), (.13, .05, .32, .14)]
    [tube([(0, 0, -.12, 1), (x*.5, y*.5, z*.45-.03, .7), (x, y, z, .3)], .016, w, 3) for x, y, z, q in K[1:]]; V, F = [], []
    for _ in range(3200):
        x, y, z, q = r.choice(K); d = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))).normalized()*q*r.random()**.28; e = Euler((r.random()*6.3, r.random()*6.3, r.random()*6.3)); s = r.uniform(.022, .04); b = len(V)
        for p in ((0, -s, 0), (s*.55, 0, s*.15), (0, s*1.1, 0), (-s*.55, 0, s*.15)): v = Vector(p); v.rotate(e); V.append(tuple(v+d+Vector((x, y, z))))
        F.append((b, b+1, b+2, b+3))
    mesh(V, F, m, False)
def flame(r, h, m, ph, name):
    n, K = 28, 18; V = []
    for j in range(K+1): u = j/K; q = r*(math.sin(min(1, u*1.02)**.62*math.pi)**.8 if u < 1 else 0)*(1-.25*u); V += [(q*math.cos(i*math.tau/n)*(1+.12*math.sin(3*i*math.tau/n+u*5+ph))+.06*math.sin(u*4.2+ph)*u, q*math.sin(i*math.tau/n)*.9, h*u) for i in range(n)]
    o = mesh(V, [(j*n+i, j*n+(i+1) % n, (j+1)*n+(i+1) % n, (j+1)*n+i) for j in range(K) for i in range(n)], m); o.location = (0, 0, -.45); return nm(o, name)
@ob
def fire(): flame(.33, .98, pm('#ff4a14', .6, 0, 0, 1.8, .82), 0, 'flick_0'); flame(.23, .68, pm('#ff9a1f', .6, 0, 0, 3.0, .9), 1.3, 'flick_1').location.y = -.12; flame(.13, .4, pm('#fff0a0', .6, 0, 0, 5), 2.2, 'flick_2').location.y = -.2
@ob
def ice(): m = pm('#bfe6ff', .06, 0, 1, .05, .62); [cush(x, y, z, s, s, s, m, (a, b, c), .06) for x, y, z, s, a, b, c in ((-.17, .02, -.45, .48, 0, 0, .5), (.24, -.03, -.45, .42, 0, 0, -.35), (.03, 0, -.02, .42, .12, .1, .15))]; [S(x, y, z, .03, pm('#ffffff', .05, 0, 1, .2, .7), sub=3) for x, y, z in ((-.2, -.1, -.2), (.2, -.1, -.2), (.05, -.1, .2))]
@ob
def magnet():
    def g(): tube([(-.27, 0, -.22), (-.27, 0, .1), (-.24, 0, .34), (0, 0, .42), (.24, 0, .34), (.27, 0, .1), (.27, 0, -.22)], .1, pm(RED, .25, 0, 1), 12); [C(s*.27, 0, -.31, .101, .2, STEEL(.2)) for s in (-1, 1)]
    group('g', g, rot=(0, .3, 0)); 
@ob
def door():
    w = pm('#f5f1e8', .5); [B(s*.29, 0, -.0, .06, .12, .96, w, .008) for s in (-1, 1)]; B(0, 0, .46, .64, .12, .06, w, .008); B(0, .05, 0, .54, .01, .9, pm('#fff2c8', .5, 0, 0, 2.2), 0); B(0, 0, -.485, .7, .3, .03, pm('#b9a68a', .8), .005)
    def d(): m = pm('#9a5a30', .4, 0, .5); B(.255, 0, 0, .51, .035, .88, m, .006); [B(.255, -.02, z, .34, .012, h, pm('#8a4e28', .4, 0, .5), .01) for z, h in ((.2, .3), (-.2, .34))]; S(.46, -.045, 0, .026, GOLD())
    group('g', d, (-.26, -.04, 0), (0, 0, -1.0))
@ob
def stairs(): m = pm('#e9edf3', .5, 0, .2); [B(-.36+i*.18, 0, -.46+(i+1)*.075, .18, .5, (i+1)*.15, pm(['#cfe0ff', '#a9c8ff', '#7fabff', '#5590f5', '#2f6fd6'][i], .35, 0, .5), .008) for i in range(5)]; C(.36, 0, .43, .01, .28, STEEL()); ext([(0, .0), (.17, -.055), (0, -.11)], .012, pm(RED, .5), .365, 0, .56, .003)
@ob
def mountain():
    n = 90; V = []; r = lambda x, y: math.hypot(x, y)
    for j in range(n+1):
        for i in range(n+1): x, y = -.5+i/n, -.5+j/n; h = max(0, 1-r(x, y*1.25)/.5); h2 = max(0, 1-r(x-.24, y*1.3+.05)/.27)*.55; q = max(h**1.15, h2); V.append((x, y, -.46+.86*q*(1+.5*MN.fractal(Vector((x*5, y*5, 1)), 1, 2, 6)*min(1, 4*(1-q)))))
    F = [(j*(n+1)+i, j*(n+1)+i+1, (j+1)*(n+1)+i+1, (j+1)*(n+1)+i) for j in range(n) for i in range(n)]; o = mesh(V, F, [pm('#5f7a4a', .95), pm('#7d7a76', .9), pm('#f6f9fd', .6)])
    for p in o.data.polygons: z = p.center.z+.05*MN.noise(p.center*14); p.material_index = 2 if z > .12 else 1 if z > -.22 else 0
    C(0, 0, .5, .007, .2, STEEL()); ext([(0, 0), (.13, -.045), (0, -.09)], .01, pm(RED, .5), .004, 0, .6, .002)
@ob
def gift(): m = pm('#d8362f', .35, 0, .5); r = pm('#ffd45a', .3, .5, .5); B(0, 0, -.18, .64, .64, .5, m, .015); B(0, 0, .12, .7, .7, .13, m, .015); [B(0, 0, -.12, *s, .625, r, .004) for s in ((.11, .71), (.71, .11))]; [torus(s*.13, 0, .25, .1, .032, r, (math.pi/2, 0, 0), (1.25, .8, 1.6)) for s in (-1, 1)]; S(0, 0, .22, .05, r)
@ob
def mail(): ext(rrect(.96, .64, .03), .05, pm('#fbf7ee', .6), bev=.012); ext([(-.46, .3), (.46, .3), (0, -.06)], .012, pm('#efe6d3', .6), y=-.032, bev=.004); tube([(-.46, -.03, -.29), (-.08, -.03, .02)], .003, pm('#d8ccb4', .7), 3); tube([(.46, -.03, -.29), (.08, -.03, .02)], .003, pm('#d8ccb4', .7), 3); C(0, -.045, -.04, .075, .025, pm('#b3202a', .35, 0, .6), 'y'); nm(puffstar(.035, .016, .012, pm('#d8404a', .35, 0, .6), 0, -.06, -.04), 'q')
@ob
def magnifier():
    def g(): torus(0, 0, .15, .28, .038, STEEL(.18), (math.pi/2, 0, 0)); C(0, 0, .15, .27, .02, pm('#cfeaff', .02, 0, 1, .05, .3), 'y'); C(0, 0, -.18, .03, .1, STEEL(.18)); C(0, 0, -.38, .05, .34, pm('#5a2f1a', .35, 0, .7), bev=.02)
    group('g', g, rot=(0, -.65, 0))
@ob
def shield():
    P = [(0, .47), (.14, .41), (.36, .37), (.38, .12), (.33, -.14), (.2, -.34), (0, -.48), (-.2, -.34), (-.33, -.14), (-.38, .12), (-.36, .37), (-.14, .41)]; ext(rnd(P, .05), .12, STEEL(.22), bev=.03); ext(rnd([(x*.84, z*.84) for x, z in P], .05), .1, pm('#2f6fd6', .22, .2, 1), y=-.03, bev=.03); ck(.0, -.09, .0, .9, '#ffffff')
def ck(x, y, z, k, c): ext(rnd([(x+a*k, z+b*k) for a, b in ((-.21, .0), (-.14, .07), (-.05, -.03), (.15, .19), (.22, .12), (-.05, -.17))], .015, 3), .05, pm(c, .35, 0, .5), y=y, bev=.01)
def disc(c, P=None): ext(P or circ(.46, 64), .14, pm(c, .24, 0, 1), bev=.04)
@ob
def check(): disc('#1fae5f'); ck(0, -.08, 0, 1.25, '#ffffff')
@ob
def cross(): disc('#e0352c'); [B(0, -.08, 0, .52, .05, .11, pm('#ffffff', .35, 0, .5), .015, (0, a, 0)) for a in (.785, -.785)]
@ob
def stop(): P = [(.48*math.cos(a), .48*math.sin(a)) for a in [math.pi/8+i*math.pi/4 for i in range(8)]]; ext(rnd(P, .03), .08, pm('#f7f7f5', .3, 0, .8), bev=.02); ext(rnd([(x*.9, z*.9) for x, z in P], .03), .07, pm('#d3281f', .3, 0, .8), y=-.02, bev=.02); T('STOP', .27, .03, pm('#ffffff', .4), 0, -.07, 0)
@ob
def warning(): P = [(-.5, -.4), (.5, -.4), (0, .46)]; ext(rnd(P, .12), .12, pm('#1c1d20', .35, 0, .6), bev=.03); ext(rnd([(x*.86, z*.86-.008) for x, z in P], .1), .1, pm('#ffc21f', .28, 0, 1), y=-.025, bev=.03); B(0, -.09, .02, .085, .04, .3, pm('#1c1d20', .4), .02); C(0, -.09, -.23, .05, .04, pm('#1c1d20', .4), 'y')
@ob
def question(): T('?', .8*1.6, .2, pm('#6a4af0', .2, 0, 1), 0, 0, 0, .03)
@ob
def puzzle():
    def pc(l, r, t, b, c, x, z):
        s = .21; P = []
        def edge(a, bb, k):
            a, bb = Vector(a), Vector(bb); d = bb-a; n = Vector((d.y, -d.x)); P.append(tuple(a))
            if k: P.extend([tuple(a+d*(.5+.17*math.cos(q))+n*k*(.13+.16*math.sin(q))) for q in [math.radians(215-i*250/14) for i in range(15)]])
        edge((-s, -s), (s, -s), b); edge((s, -s), (s, s), r); edge((s, s), (-s, s), t); edge((-s, s), (-s, -s), l); ext(P, .11, pm(c, .28, 0, .9), x, 0, z, .02)
    pc(0, 1, -1, 0, '#2f7df0', -.215, .0-.215); pc(-1, 0, 1, 0, '#ffb52e', .215, -.215); pc(0, -1, 0, 1, '#22b566', -.215, .215); pc(1, 0, 0, -1, '#f0503f', .27, .27)
@ob
def bag(): l = pm('#7a4524', .45, 0, .3); d = pm('#5a3018', .5, 0, .3); cush(0, 0, -.42, .94, .26, .66, l, puff=.1); cush(0, -.05, -.12, .95, .22, .38, d, puff=.12); tube([(-.17, 0, .2), (-.16, 0, .36), (0, 0, .4), (.16, 0, .36), (.17, 0, .2)], .028, d, 8); [(B(s*.25, -.165, -.08, .08, .03, .12, GOLD(.25), .01), B(s*.25, -.15, .06, .07, .03, .34, l, .008)) for s in (-1, 1)]
@ob
def shoe():
    def g():
        P = [(-.46, -.1), (.35, -.12), (.47, -.06), (.46, .0), (.3, .02), (-.44, .04)]; ext(rnd(P, .05), .33, pm('#ffffff', .5), z=-.16, bev=.05); U = [(-.42, -.0), (.42, -.02), (.43, .05), (.33, .12), (.12, .19), (-.02, .33), (-.1, .36), (-.2, .3), (-.34, .31), (-.42, .36), (-.44, .2)]; ext(rnd(U, .06), .28, pm('#2f6fd6', .6), z=-.14, bev=.1, seg=6); ext(rnd([(-.4, .05), (-.05, .05), (.12, .14), (.2, .08), (-.02, -.0), (-.38, .0)], .03), .3, pm('#ffffff', .5), z=-.12, bev=.02)
        for i in range(4): B(-.02+i*.055, 0, .13-i*.035, .02, .17, .02, pm('#ffffff', .6), .006, (0, .65, 0))
    group('g', g, rot=(0, 0, -.35), loc=(0, 0, .05))
@ob
def dumbbell():
    def g():
        C(0, 0, 0, .035, .5, STEEL(.22), 'x'); [[C(s*(.29+i*.1), 0, 0, r, .09, pm('#23262c', .45, .3), 'x', n=6, bev=.02) for i, r in enumerate((.26, .22))] for s in (-1, 1)]; [C(s*.45, 0, 0, .06, .05, STEEL(.2), 'x') for s in (-1, 1)]
    group('g', g, rot=(0, -.35, .35))
@ob
def bed():
    def g(): w = pm('#7a4a2a', .4, 0, .4); B(0, .5, .0, .84, .06, .5, w, .02); B(0, 0, -.2, .8, 1.02, .12, w, .02); cush(0, -.0, -.17, .76, .98, .16, pm('#f7f4ee', .8), puff=.15); cush(0, -.13, -.1, .82, .74, .13, pm('#5f82c8', .85), puff=.3); [cush(x, .35, -.02, .32, .2, .1, pm('#ffffff', .8), (.35, 0, 0), .9) for x in (-.18, .18)]
    group('g', g, (0, 0, .03), (.12, 0, .6), .82)
@ob
def globe():
    J = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'land-110m.json'))); sc, tr = J['transform']['scale'], J['transform']['translate']; A = []
    for a in J['arcs']:
        x = y = 0; q = []
        for d in a: x += d[0]; y += d[1]; q.append((x*sc[0]+tr[0], y*sc[1]+tr[1]))
        A.append(q)
    rings = []
    for g in J['objects']['land']['geometries']:
        for po in (g['arcs'] if g['type'] == 'MultiPolygon' else [g['arcs']]): r = []; [r.extend(A[i] if i >= 0 else A[~i][::-1]) for i in po[0]]; rings.append((r, min(p[0] for p in r), max(p[0] for p in r), min(p[1] for p in r), max(p[1] for p in r)))
    def land(d):
        lo, la = math.degrees(math.atan2(d.y, d.x)), math.degrees(math.asin(d.z)); c = False
        for r, a, b, e, f in rings:
            if a <= lo <= b and e <= la <= f:
                for i in range(len(r)): (x1, y1), (x2, y2) = r[i-1], r[i]; c ^= ((y1 > la) != (y2 > la)) and lo < (x2-x1)*(la-y1)/(y2-y1)+x1
        return c
    L = {}
    def mf(d): return (2 if abs(d.z) > .92 or (d.z < -.88) else 1) if land(d) else 0
    group('spin_g', lambda: disp(.4, lambda d: 0, [pm('#1f6fc0', .2, 0, 1), pm('#5fae4a', .7), pm('#f4f8fb', .7)], 6, matf=mf), rot=(0, 0, math.radians(-127-90))); torus(0, 0, 0, .45, .014, GOLD(.25), (math.pi/2, 0, 0)); lathe([(.2, -.5), (.18, -.47), (.03, -.45)], pm('#6b3f24', .4, 0, .5))
@ob
def network():
    P = [(0, 0, 0), (-.36, .05, .27), (.33, -.08, .33), (.4, .06, -.13), (.1, -.1, -.4), (-.33, -.05, -.24), (-.04, .12, .43)]; C_ = ['#ffb52e', '#2f7df0', '#22b566', '#f0503f', '#a35cf0', '#21c3d6', '#ff7ab0']; [S(*p, .13 if i == 0 else .078, pm(C_[i], .2, 0, 1, .25), sub=4) for i, p in enumerate(P)]; [tube([P[a], P[b]], .012, pm('#dfe6f2', .3, .6), 6) for a, b in ((0, 1), (0, 2), (0, 3), (0, 4), (0, 5), (0, 6), (1, 6), (2, 6), (2, 3), (3, 4), (4, 5), (5, 1))]
@ob
def chip():
    B(0, 0, 0, .7, .09, .7, pm('#17191f', .35, .1, .4), .02); B(0, -.05, 0, .46, .02, .46, pm('#2a2f3b', .3, .6), .01); [B(*((-.27+i*.09, 0, s*.41) if q else (s*.41, 0, -.27+i*.09)), *((.04, .03, .13) if q else (.13, .03, .04)), GOLD(.22), .006) for i in range(7) for s in (-1, 1) for q in (0, 1)]; T('AI', .3, .015, pm('#5ae0ff', .3, 0, 0, 3.0), 0, -.067, 0)
def pawn(x, y, z, s, c): lathe([(0, 0), (.17, 0), (.19, .03), (.18, .1), (.13, .24), (.075, .36), (.07, .4)], pm(c, .25, 0, .9), x, y, z).scale = (s, s, s); S(x, y, z+.5*s, .125*s, pm(c, .25, 0, .9))
@ob
def team(): pawn(0, -.1, -.44, 1.35, '#2f7df0'); pawn(-.31, .08, -.44, 1.1, '#ffb52e'); pawn(.31, .08, -.44, 1.1, '#22b566')
@ob
def family(): pawn(-.22, .03, -.44, 1.4, '#2f6fd6'); pawn(.2, .03, -.44, 1.25, '#f0703f'); pawn(.02, -.17, -.44, .78, '#ffc83a')
@ob
def mirror(): torus(0, 0, .06, .3, .035, pm('#b8743a', .3, 0, .7), (math.pi/2, 0, 0), (1, 1.42, 1)); C(0, 0, .06, .3, .02, pm('#e9f2f8', .02, 1), 'y').scale = (1, 1.42, 1); [B(s*.36, .02, -.13, .04, .05, .72, pm('#b8743a', .3, 0, .7), .01) for s in (-1, 1)]; [B(s*.36, .02, -.48, .06, .34, .04, pm('#b8743a', .3, 0, .7), .01) for s in (-1, 1)]
@ob
def mask():
    P = []; V, F = [], []; n = 40
    for j in range(n+1):
        for i in range(n+1): u, v = -1+2*i/n, -1+2*j/n; k = math.sqrt(max(0, 1-.5*v*v))*math.sqrt(max(0, 1-.0*v)); w = .38*(1 if v > 0 else 1+.28*v)*math.sqrt(max(0, 1-abs(v)**3.2)); x = u*w; V.append((x, -.22*math.sqrt(max(0, 1-(u*u)*.95))*math.sqrt(max(0, 1-(v*v)*.8))-(.06*math.exp(-(x/.045)**2-((v-.02)/.2)**2)), v*.47))
    F = [(j*(n+1)+i, j*(n+1)+i+1, (j+1)*(n+1)+i+1, (j+1)*(n+1)+i) for j in range(n) for i in range(n)]; o = mesh(V, F, pm('#f7f3ea', .3, 0, .9)); so = o.modifiers.new('s', 'SOLIDIFY'); so.thickness = -.02
    for s in (-1, 1): S(s*.15, -.205, .1, .07, pm('#15161a', .6), (1.1, .5, .5)); tube([(s*.07, -.215, .2), (s*.16, -.2, .235), (s*.25, -.15, .19)], .012, pm('#c9202a', .4), 5)
    tube([(-.14, -.19, -.14), (-.07, -.225, -.21), (.07, -.225, -.21), (.14, -.19, -.14)], .022, pm('#c9202a', .4), 6); S(0, 0, 0, .001, pm('#15161a', .6))
@ob
def umbrella():
    def g():
        n = 8; V, F = [], []; K = 10
        for j in range(K+1):
            t = j/K; r = .5*math.sin(t*1.45)/math.sin(1.45)
            for i in range(n*6): a = i*math.tau/(n*6); f = 1-.09*abs(math.sin(a*n/2))**.8*t; V.append((r*f*math.cos(a), r*f*math.sin(a), .42-.34*(1-math.cos(t*1.45))-(.03*(1-abs(math.sin(a*n/2)))*t)))
        N = n*6; F = [(j*N+i, (j+1)*N+i, (j+1)*N+(i+1) % N, j*N+(i+1) % N) for j in range(K) for i in range(N)]; o = mesh(V, F, [pm('#d8362f', .5, 0, .2), pm('#f7f3ea', .5, 0, .2)])
        for q, p in enumerate(o.data.polygons): p.material_index = ((q % N)//6) % 2
        C(0, 0, .02, .013, .86, STEEL(.25)); C(0, 0, .46, .012, .08, STEEL(.25), r2=.004); tube([(0, 0, -.38), (0, 0, -.46), (.05, 0, -.5), (.1, 0, -.46), (.1, 0, -.42)], .022, pm('#6b3f24', .35, 0, .6), 8)
    group('g', g, rot=(-.32, .25, 0))
@ob
def camera(): d = pm('#22252b', .5, .1, .1); ext(rrect(.94, .52, .07), .28, d, z=-.06, bev=.03); ext(rrect(.94, .12, .02), .285, STEEL(.3), z=.15, bev=.01); B(0, .02, .25, .3, .2, .13, d, .03); [C(0, y, -.06, r, h, m, 'y') for y, r, h, m in ((-.17, .22, .1, STEEL(.25)), (-.25, .2, .12, d), (-.312, .16, .01, pm('#0b1230', .03, .2, 1)))]; S(0, -.29, -.06, .13, pm('#22305f', .02, .3, 1), (1, .3, 1)); torus(0, -.31, -.06, .175, .014, STEEL(.2), (math.pi/2, 0, 0)); C(.33, 0, .24, .05, .05, pm(RED, .3, 0, .7)); B(.33, -.145, .13, .12, .01, .07, pm('#fff6d8', .2, 0, 1, .6), .01)
@ob
def mic():
    def g(): S(0, 0, .28, .17, pm('#aab2bd', .35, .9), sub=3); w = [o for o in bpy.data.objects if o.type == 'MESH'][-1]; q = w.modifiers.new('w', 'WIREFRAME'); q.thickness = .012; S(0, 0, .28, .155, pm('#3a3f48', .8), sub=4); torus(0, 0, .2, .155, .024, STEEL(.2)); C(0, 0, -.16, .075, .66, pm('#23262c', .35, .4, .3), r2=.12, bev=.01); B(0, -.1, -.02, .035, .03, .08, pm(RED, .4), .008)
    group('g', g, rot=(0, .5, 0))
@ob
def tv(): ext(rrect(1.0, .66, .04), .07, DARK(.3), z=.06, bev=.015); ext(rrect(.94, .6, .02), .006, pm('#17407a', .1, 0, 1, .9), y=-.037, z=.06, bev=.001); ext(rnd([(-.09, -.12), (-.09, .12), (.13, 0)], .03), .015, pm('#ffffff', .3, 0, 0, 1.4), y=-.045, z=.06, bev=.003); [B(s*.28, 0, -.33, .05, .22, .12, DARK(), .01, (0, s*.3, 0)) for s in (-1, 1)]
@ob
def doc():
    [B(.03-i*.015, .03-i*.012, .01-i*.01, .7, .006, .92, pm(['#e6e2d8', '#f1eee6', '#fcfbf7'][i], .7), .003, (0, .05-i*.025, 0)) for i in range(3)]; q = pm('#8c96a6', .6)
    B(-.1, -.0, .33, .36, .006, .055, pm('#2f6fd6', .5), .002); [B(-.02+(-.05 if i % 3 == 2 else 0), -.0, .2-i*.082, .54-(.1 if i % 3 == 2 else 0), .005, .026, q, .002) for i in range(6)]; tube([(.1, -.004, -.33), (.15, -.004, -.28), (.17, -.004, -.36), (.22, -.004, -.29), (.29, -.004, -.33)], .007, pm('#1f3f8f', .5), 4); tube([(-.27, -.02, .4), (-.27, -.02, .52), (-.21, -.02, .52), (-.21, -.02, .36), (-.25, -.02, .36), (-.25, -.02, .48)], .009, STEEL(.2), 6)
@ob
def pencil():
    def g(): C(0, 0, .03, .075, .66, pm('#ffbe2e', .35, 0, .7), n=6, bev=.006); C(0, 0, -.38, .012, .17, pm('#e9c79a', .7), n=24, r2=.075, bev=0); C(0, 0, -.462, .001, .05, DARK(), r2=.018, bev=0); C(0, 0, .39, .078, .07, STEEL(.25)); C(0, 0, .45, .072, .08, pm('#f08a92', .6), bev=.02)
    group('g', g, rot=(0, .6, 0))
@ob
def crown():
    m = GOLD(.18); n = 120; V = []; 
    for z0 in (0, 1):
        for i in range(n): a = i*math.tau/n; V.append((.4*(1+.13*z0*1)*math.cos(a), .4*(1+.13*z0)*math.sin(a), -.27 if z0 == 0 else -.05+.32*(1-abs(((i/n*6) % 1)*2-1))**1.0))
    o = mesh(V, [(i, (i+1) % n, n+(i+1) % n, n+i) for i in range(n)], m); q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = .03; torus(0, 0, -.27, .4, .035, m); torus(0, 0, -.14, .42, .014, m)
    for i in range(6): a = (i+.5)*math.tau/6; S(.455*math.cos(a), .455*math.sin(a), .29, .04, pm('#fff0c0', .2, .6, 1), sub=3); S(.425*math.cos(a), .425*math.sin(a), -.2, .036, pm(['#e0243a', '#2f7df0', '#22b566'][i % 3], .08, 0, 1, .15), sub=3); S(.42*math.cos(a+.52), .42*math.sin(a+.52), -.2, .028, pm('#ffffff', .1, 0, 1), sub=3)
@ob
def dna():
    def g():
        for i in range(34): z = -.48+i*.96/33; a = i*.42; P = [(.21*math.cos(a+k), .21*math.sin(a+k), z) for k in (0, math.pi)]; S(*P[0], .036, pm('#2f7df0', .25, 0, .9), sub=3); S(*P[1], .036, pm('#f0503f', .25, 0, .9), sub=3); i % 2 == 0 and tube([P[0], P[1]], .011, pm('#e9edf3', .4), 5)
    group('spin_v', g, rot=(0, 0, 0))
@ob
def pill():
    def cap(c1, c2): C(0, 0, .12, .115, .24, pm(c1, .15, 0, 1), bev=0); S(0, 0, .24, .115, pm(c1, .15, 0, 1)); C(0, 0, -.12, .112, .24, pm(c2, .15, 0, 1), bev=0); S(0, 0, -.24, .112, pm(c2, .15, 0, 1))
    group('g', lambda: cap('#e0352c', '#fbf8f0'), (-.16, 0, .06), (0, .6, 0)); group('g', lambda: cap('#2f7df0', '#ffd45a'), (.2, -.05, -.02), (0, -.5, .2), .9); C(-.2, -.12, -.35, .13, .08, pm('#ffffff', .5), (.5, 0, 0), bev=.025); C(.12, -.14, -.38, .11, .07, pm('#ffe08a', .5), (.7, .2, 0), bev=.025)
@ob
def bread(): P = rnd([(-.36, -.36), (.36, -.36), (.36, .08), (.44, .2), (.3, .4), (-.3, .4), (-.44, .2), (-.36, .08)], .13); ext(P, .16, pm('#b5702f', .75), bev=.04); ext([(x*.88, z*.88) for x, z in P], .165, pm('#f2d49a', .85), bev=.01); cush(.02, -.12, .0, .2, .05, .16, pm('#ffe07a', .35, 0, .6), (0, .2, 0), .3)
@ob
def egg(): E = [(0, -.34), (.13, -.31), (.22, -.2), (.25, -.05), (.21, .12), (.12, .26), (0, .32)]; [lathe(E, pm(c, .45, 0, .2), x, y, -.1, rot=(0, r, 0)) for x, y, r, c in ((-.22, .02, -.15, '#f3e2cc'), (.22, .04, .18, '#e5bf98'), (.02, -.17, .03, '#f7ecdc'))]
# ── 가구(미터 단위, 바닥 z=0, 앉는 사람은 원점 위) ──
@ob
def f_armchair():
    m = pm('#4f6474', .92); l = pm('#3a2c22', .4, 0, .4); cush(0, .04, .16, .64, .72, .28, m, puff=.25); cush(0, .43, .2, .8, .2, .82, m, (-.12, 0, 0), .3); [cush(s*.4, .1, .14, .16, .8, .5, m, puff=.3) for s in (-1, 1)]; [C(s*.36, y, .08, .02, .16, l, r2=.028) for s in (-1, 1) for y in (-.22, .42)]; cush(.08, .3, .46, .44, .16, .4, pm('#d08a45', .95), (-.2, .1, 0), .8)
@ob
def f_office():
    m = pm('#2f3338', .85); k = pm('#1c1d20', .4, .4); cush(0, .02, .39, .52, .52, .1, m, puff=.3); cush(0, .31, .56, .48, .08, .6, m, (-.1, 0, 0), .4); B(0, .33, .48, .06, .03, .3, k, .01); C(0, .02, .25, .03, .3, k); [B(s*.28, .06, .62, .05, .3, .03, k, .012) for s in (-1, 1)]; [B(s*.28, .12, .5, .03, .04, .24, k, .008) for s in (-1, 1)]
    for i in range(5): a = i*math.tau/5+.3; B(math.cos(a)*.15, .02+math.sin(a)*.15, .08, .3, .045, .035, k, .01, (0, 0, a)); S(math.cos(a)*.29, .02+math.sin(a)*.29, .035, .035, k, sub=3)
@ob
def f_desk():
    w = pm('#b5824f', .4, 0, .3); k = pm('#2a2c30', .4, .6); B(0, 0, .72, 1.3, .62, .035, w, .008); [B(s*.6, t*.26, .35, .045, .045, .7, k, .005) for s in (-1, 1) for t in (-1, 1)]; [B(s*.6, 0, .1, .04, .5, .03, k, .004) for s in (-1, 1)]
@ob
def f_laptop():
    al = pm('#c4c9d0', .3, .9); B(0, 0, .009, .34, .235, .016, al, .006); [B(-.13+c*.0236, -.005+r*.022, .0185, .019, .018, .003, pm('#17191e', .55), .001) for r in range(4) for c in range(12)]; group('g', lambda: (B(0, 0, .11, .34, .008, .225, al, .004), B(0, .0052, .112, .322, .001, .2, pm('#17305e', .15, 0, 1, 1.6), 0), C(0, -.0045, .115, .017, .002, pm('#f4f6f8', .2, .4), 'y')), (0, -.118, .016), (.3, 0, 0))
@ob
def f_bench():
    w = wood_ = pm('#8a5f3c', .6, 0, .1); k = pm('#24272b', .5, .7); [B(0, -.17+i*.115, .435, 1.35, .1, .035, w, .01) for i in range(4)]; [B(0, .27+i*.02, .58+i*.13, 1.35, .03, .1, w, .01, (-.15, 0, 0)) for i in range(3)]; [(B(s*.52, 0, .21, .05, .4, .42, k, .01), B(s*.52, .28, .56, .04, .03, .5, k, .008, (-.15, 0, 0))) for s in (-1, 1)]
@ob
def f_seat():
    m = pm('#2f5f9a', .7); k = pm('#aab0b5', .3, .7); [(cush(x, 0, .39, .46, .46, .1, m, puff=.3), cush(x, .25, .52, .46, .09, .5, m, (-.12, 0, 0), .3)) for x in (-.48, 0, .48)]; B(0, .05, .36, 1.45, .4, .05, k, .015); [B(s*.5, .08, .17, .07, .3, .34, k, .015) for s in (-1, 1)]
@ob
def f_box():
    c = pm('#b98a56', .85); B(0, 0, 0, .4, .3, .28, c, .006); B(0, 0, .141, .4, .06, .002, pm('#d9b98a', .4), 0); B(0, -.151, .08, .06, .002, .12, pm('#d9b98a', .4), 0)
@ob
def f_book():
    group('g', lambda: (B(-.075, 0, 0, .15, .01, .21, pm('#1f4f8a', .5), .003), B(-.073, .008, 0, .14, .012, .2, pm('#f6efe0', .9), .003)), rot=(0, 0, -.25)); group('g', lambda: (B(.075, 0, 0, .15, .01, .21, pm('#1f4f8a', .5), .003), B(.073, .008, 0, .14, .012, .2, pm('#f6efe0', .9), .003)), rot=(0, 0, .25))
@ob
def f_phone():
    ext(rrect(.074, .155, .012), .009, pm('#23262c', .25, .8), bev=.002); ext(rrect(.068, .148, .009), .001, pm('#a9c8ff', .1, 0, 1, 1.4), y=.0052, bev=.0003); [C(.02-.0, -.0055, .055-i*.018, .006, .003, pm('#0a0c10', .05), 'y') for i in (0, 1)]
@ob
def f_robot():
    w = pm('#f1f3f6', .16, .05, 1); d = pm('#15181e', .08, .2, 1); j = pm('#6b7480', .35, .8); e = pm('#5ae6ff', .3, 0, 0, 5)
    lathe([(0, .62), (.13, .63), (.19, .72), (.215, .95), (.2, 1.1), (.12, 1.18), (0, 1.19)], w); S(0, -.185, .98, .035, e, (1, .4, 1)); C(0, 0, 1.21, .05, .07, j); [C(0, 0, .56+i*.03, .1, .025, j) for i in range(3)]
    for s in (-1, 1): C(s*.1, 0, .33, .055, .5, w, r2=.07, bev=.02); C(s*.1, 0, .55, .05, .08, j); cush(s*.1, -.04, .0, .14, .27, .1, w, puff=.4); S(s*.235, 0, 1.08, .062, j)
    group('head', lambda: (cush(0, 0, .0, .4, .34, .32, w, puff=.45), cush(0, -.1, .045, .33, .18, .2, d, puff=.5), [S(s*.075, -.197, .15, .03, e, (1, .35, 1.25)) for s in (-1, 1)], tube([(-.045, -.2, .085), (0, -.205, .072), (.045, -.2, .085)], .006, e, 6), [C(s*.21, 0, .16, .05, .04, j, 'x') for s in (-1, 1)], C(0, 0, .36, .008, .1, j), S(0, 0, .42, .025, e)), (0, 0, 1.24))
    for s, n in ((-1, 'armR'), (1, 'armL')): group(n, lambda: (C(0, 0, -.16, .045, .24, w, bev=.02), S(0, 0, -.3, .045, j), C(0, -.0, -.42, .04, .2, w, r2=.048, bev=.02), S(0, 0, -.56, .055, w), [C(x, -.02, -.62, .014, .07, j) for x in (-.03, 0, .03)]), (s*.26, 0, 1.08), (0, -s*.1, 0))
def export(name, out):
    reset(1); _p.clear(); global F_; F_ = bpy.data.fonts.load(FONT); OB[name](); bpy.context.view_layer.update()
    for o in [o for o in bpy.data.objects if o.type in ('CURVE', 'FONT') or o.modifiers]:
        dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); n = o.name; q = link(bpy.data.objects.new(n+'_', me)); q.matrix_basis = o.matrix_basis.copy(); q.parent = o.parent; q.matrix_parent_inverse = o.matrix_parent_inverse.copy(); [setattr(p, 'use_smooth', True) for p in me.polygons] if o.type != 'MESH' else None
        if o.type != 'MESH' : me.set_sharp_from_angle(angle=math.radians(38))
        bpy.data.objects.remove(o, do_unlink=True); q.name = n
    for o in bpy.data.objects:
        if o.type == 'MESH' and not o.data.materials: print('재질 없음', name, o.name)
    # 움직이지 않는 조각은 부모별로 합쳐 그리기 횟수를 줄인다
    par = {}
    for o in bpy.data.objects:
        if o.type == 'MESH' and not o.name.split('_')[0] in ('grow', 'beat', 'flick', 'swing', 'spin', 'spinr'): par.setdefault(o.parent, []).append(o)
    for p, L in par.items():
        if len(L) > 1:
            bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in L]; [setattr(o, 'data', o.data.copy()) for o in L if o.data.users > 1]; bpy.context.view_layer.objects.active = L[0]; bpy.ops.object.join()
    tri = sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH'); f = f'{out}/{name}.glb'
    bpy.ops.export_scene.gltf(filepath=f, export_format='GLB', export_apply=True, export_yup=True, export_texcoords=False, export_animations=False, export_draco_mesh_compression_enable=False); print('사물', name, tri, '면', os.path.getsize(f)//1024, 'KB')
if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for n in (sys.argv[2:] or list(OB)):
        try: export(n, out)
        except Exception as e: import traceback; print('실패', n, repr(e), traceback.extract_tb(e.__traceback__)[-1].lineno if e.__traceback__ else '')
