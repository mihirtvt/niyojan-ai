# Renders the continuous camera flight between the page's places:
#   blender -b --factory-startup -P flight.py -- <out_dir with step exports> <assets_dir> <reel_dir> <width> <samples> [frame,frame|all] 
# Camera moves like the live scene did (azimuth, elevation, distance, target blended together); light, sky, room glow,
# threads and the opened-up floors blend with it. Writes <frame>.png, <frame>_depth.png and <frame>.json (camera, depth range).
import os, sys
ARGS = sys.argv[sys.argv.index('--') + 1:]
OUT_DIR, ASSETS, REEL, W_, S_, ONLY = (ARGS + ['all'])[:6]
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = open(os.path.join(HERE, 'render.py'), encoding='utf-8').read().split('if INTERIOR:  # rooms are photographed')[0]
sys.argv = ['x', '--', 'flow', OUT_DIR, ASSETS, W_, S_]
exec(SRC, globals())
from mathutils import Quaternion
import time

M = {s: json.load(open(os.path.join(OUT_DIR, s + '.json'))) for s in
     'hero drift shift flow team t0630 t1115 t0800 t1400 t1700 t2330 hood robotics future'.split()}
TY = dict(hero=7, drift=6.4, shift=0.5, flow=8.4, t1400=0.4, t1700=0.6, t2330=6.6, hood=10 + 4.2, robotics=None, t0800=None, future=8)
AZEL = dict(hero=(.62, .12), drift=(.95, .05), shift=(.35, .2), flow=(.9, .22), t0800=(.8, .08), t1400=(.3, .62), t1700=(1.6, .85),
            t2330=(.7, .12), hood=(.6, .18), robotics=(1.08, .05), future=(.6, .18))

def pose(step):
    """Orbit pose in three.js space: target point, azimuth, elevation, distance."""
    m = M[step]['camera']['matrix']; pos = Vector(m[12:15]); back = Vector(m[8:11]); az, el = AZEL[step]
    base = Vector(M[step]['sun']['target'])
    d = math.hypot(pos.x - base.x, pos.z - base.z) / math.cos(el)
    return dict(t=pos - back * d, az=az, el=el, d=d)

def state(step):
    m = M[step]; s = m['sun']; n = 1.0 if m['sunI'] < 1 else 0.0
    return dict(night=n, sky=srgb(m['sky']), dir=(Vector(s['pos']) - Vector(s['target'])).normalized(), suncol=Vector(s['color']),
                sun=s['intensity'] * (0.9 if n else 1.25), lines=m['lines'], explode=m['explode'],
                rooms={r['n']: [c * (1.6 if n else 1) for c in r['col']] for r in m['lit']})

ROOMS = {r['n']: Vector(r['c']) for r in M['flow']['lit']}
ROOMS_OPEN = {r['n']: Vector(r['c']) for r in M['hood']['lit']}
CORE, CORE_OPEN = Vector(M['flow']['core']), Vector(M['hood']['core'])
r316 = ROOMS[316]
# Windows the camera flies through: (place behind it, centre, azimuth, height in view)
WINDOWS = {'g_lobby': ('team', Vector((-2.45, 1.05, 3.87)), 0.0, 1.35), 'g_kitchen': ('t0630', Vector((3.87, 1.05, 0.6)), math.pi / 2, 1.5),
           'g_316': ('t1115', Vector((r316.x, r316.y, 0)), 0.0, 0.8)}
# Room 316 is too small to furnish: its own picture sits behind the glass, sized so that it exactly fills the frame when
# the camera reaches the gate. The lobby and the kitchen are really there (see furnish), so the camera flies on into them.
PORTALS = {'g_316': 1.2}   # mesh width
INSIDE = {'team': dict(t=Vector((-1.9, 0.86, 0.1)), az=-0.135, el=0.04, d=3.55, fov=44), 't0630': dict(t=Vector((0.9, 0.8, -1.3)), az=0.983, el=0.05, d=3.25, fov=44)}
GLASS_Z = float(os.environ.get('GLASS_Z', '3.975'))
WINDOWS['g_316'][1].z = GLASS_Z
T16 = math.tan(math.radians(16)); CX = 0.5 + 184 / 1600
def gate(name):
    _, c, az, h = WINDOWS[name]; right = Vector((math.cos(az), 0, -math.sin(az)))
    return dict(t=c + right * ((CX - 0.5) * h * 16 / 9), az=az, el=0.0, d=h / (2 * T16))
GATES = {k: gate(k) for k in WINDOWS}
LIGHT = {'g_lobby': 'team', 'g_kitchen': 't0630', 'g_316': 't1115'}   # by the glass the light is already that of the room behind it
GATES['w_corner'] = dict(t=Vector((1.0, 2.6, 1.5)), az=0.78, el=0.16, d=19)   # round the corner from the lobby to the kitchen
LIGHT['w_corner'] = 'hero'
# from, to, frames in between; the camera goes into a room at each g_ window and comes back out of it
LEGS = [('hero', 'drift', 4), ('drift', 'shift', 7), ('shift', 'flow', 7), ('flow', 'g_lobby', 8), ('g_lobby', 'team', 5), ('g_lobby', 'w_corner', 6), ('w_corner', 'g_kitchen', 6), ('g_kitchen', 't0630', 5),
        ('g_kitchen', 't0800', 8), ('t0800', 'g_316', 8), ('g_316', 't1400', 8), ('t1400', 't1700', 8), ('t1700', 't2330', 8),
        ('t2330', 'hood', 5), ('hood', 'robotics', 7), ('robotics', 'future', 6)]
# closer frames where neighbours differ most: the light going into and out of the night, the swing round the hotel, and the rooms seen past the window bars
EXTRA = {('hero', 'drift'): tuple(i + 0.5 for i in range(5)), ('drift', 'shift'): tuple(i + 0.5 for i in range(8)), ('shift', 'flow'): tuple(i + 0.5 for i in range(8)),
         ('flow', 'g_lobby'): (0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.25, 7.5, 7.75, 8.25, 8.5), ('g_lobby', 'w_corner'): (0.5, 0.75, 1.25, 1.5, 1.75, 2.25, 2.5, 2.75, 3.5, 4.5, 5.5, 6.5), ('w_corner', 'g_kitchen'): tuple(i + 0.5 for i in range(7)), ('g_kitchen', 't0800'): tuple(i + 0.5 for i in range(9)),
         ('t1400', 't1700'): tuple(i + 0.5 for i in range(9)), ('t1700', 't2330'): (8.4, 8.75), ('robotics', 'future'): (0.15, 0.35, 0.6, 1.5)}
DENSE = int(os.environ.get('DENSE', '0'))   # pictures per step of every leg, evenly spaced, in place of the hand-placed ones: 5 gives about 600
def between(a, b, n):
    if not DENSE: return sorted((*range(1, n + 1), *EXTRA.get((a, b), ())))
    return [k // DENSE if k % DENSE == 0 else round(k / DENSE, 2) for k in range(1, (n + 1) * DENSE)]
mix = lambda a, b, u: a + (b - a) * u

def blend_pose(a, b, u):
    d = math.exp(mix(math.log(a['d']), math.log(b['d']), u))             # distance in even ratios, so the approach feels steady
    k = u if abs(math.log(a['d'] / b['d'])) < 0.7 else (a['d'] - d) / (a['d'] - b['d'])   # on long approaches aim travels with the distance
    return dict(t=a['t'].lerp(b['t'], k), az=mix(a['az'], b['az'], u), el=mix(a['el'], b['el'], u), d=d, fov=mix(a.get('fov', 32), b.get('fov', 32), u))

def blend_state(a, b, u):
    ids = set(a['rooms']) | set(b['rooms']); z = [0, 0, 0]
    return dict(night=mix(a['night'], b['night'], u), sky=[mix(x, y, u) for x, y in zip(a['sky'], b['sky'])], dir=a['dir'].lerp(b['dir'], u).normalized(),
                suncol=a['suncol'].lerp(b['suncol'], u), sun=mix(a['sun'], b['sun'], u), lines=mix(a['lines'], b['lines'], u), explode=mix(a['explode'], b['explode'], u),
                rooms={n: [mix(x, y, u) for x, y in zip(a['rooms'].get(n, z), b['rooms'].get(n, z))] for n in ids})

def frames():
    seen = set()
    for a, b, n in LEGS:
        pa, pb = (GATES.get(x) or INSIDE.get(x) or pose(x) for x in (a, b))
        sa, sb = state(LIGHT.get(a, a)), state(LIGHT.get(b, b))
        for i in (0, *between(a, b, n), n + 1):
            end = a if i == 0 else b if i == n + 1 else None
            name = end or f'{a}-{b}-{i}'
            if name in seen: continue
            seen.add(name); u = i / (n + 1)
            yield name, blend_pose(pa, pb, u), blend_state(sa, sb, u)

# ---------- One scene for every exterior frame ----------
OFFSET = {}   # how far each part lifts when the floors open up
def measure_open():
    for o in bpy.data.objects:   # flatten the hierarchy so every part can be placed on its own
        if o.parent: w = o.matrix_world.copy(); o.parent = None; o.matrix_world = w
    bpy.context.view_layer.update()
    here = {o.name: o.matrix_world.translation.copy() for o in bpy.data.objects}
    keep = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(OUT_DIR, 'hood.glb'))
    new = [o for o in bpy.data.objects if o not in keep]; bpy.context.view_layer.update()
    moved = {}
    for o in new:
        base = o.name.rsplit('.', 1)[0] if o.name not in here and o.name[-4:-3] == '.' else o.name
        moved.setdefault(base, []).append(o.matrix_world.translation.z)
    old = {}
    for n, p in here.items():
        base = n.rsplit('.', 1)[0] if n[-4:-3] == '.' else n
        old.setdefault(base, []).append((n, p.z))
    report = 0
    for base, items in old.items():
        got = moved.get(base)
        if got and len(got) == len(items):
            for (n, z), z2 in zip(items, got):
                if abs(z2 - z) > 0.01: OFFSET[n] = z2 - z; report += 1
    bpy.data.batch_remove(new)
    print('OPEN parts', report, 'of', len(here))

def add_portals():
    parts = {}
    for name, width in PORTALS.items():
        pic, c, az, h = WINDOWS[name]; right = Vector((math.cos(az), 0, -math.sin(az))); w = h * 16 / 9
        xs, ys = (-width / 2, width / 2), (-h / 2 - 0.05, h / 2 + 0.05)
        pts = [(xs[0], ys[0]), (xs[1], ys[0]), (xs[1], ys[1]), (xs[0], ys[1])]
        me = bpy.data.meshes.new(name); me.from_pydata([to_b(c + right * x + Vector((0, y, 0))) for x, y in pts], [], [(0, 1, 2, 3)])
        uv = me.uv_layers.new()
        for l, (x, y) in zip(uv.data, pts): l.uv = (0.5 + x / w, 0.5 + y / h)
        m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
        tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = bpy.data.images.load(os.path.join(HERE, 'final', pic + '.png')); tex.extension = 'MIRROR'
        em = nt.nodes.new('ShaderNodeEmission'); em.inputs['Strength'].default_value = 1.25; o = nt.nodes.new('ShaderNodeOutputMaterial')
        nt.links.new(tex.outputs['Color'], em.inputs['Color']); nt.links.new(em.outputs[0], o.inputs['Surface']); me.materials.append(m)
        parts[name] = bpy.data.objects.new(name, me); scene.collection.objects.link(parts[name])
    return parts

# ---------- The ground floor: the lobby and kitchen models, at half size, inside the hotel ----------
FLOOR_Z, CEIL_Z, WALL_X, WALL_Y, BACK_Y = 0.2, 1.69, 0.24, -1.45, 0.15   # kitchen back wall, wall between kitchen and lobby, lobby back wall
def take_models():
    """Copies of the two room models (which float above the city) with their colours, before the scene is cleaned up."""
    got = {'lobby': [], 'kitchen': []}
    for o in bpy.data.objects:
        if o.type != 'MESH' or not o.data.polygons: continue
        x = sum((o.matrix_world @ Vector(c)).x for c in o.bound_box) / 8; z = min((o.matrix_world @ Vector(c)).z for c in o.bound_box)
        if z < 60 or x > 30: continue
        me = o.data.copy(); me.transform(Matrix.Translation((70 if x < -30 else 0, 0, -100)) @ o.matrix_world)
        h, b = hexof(o.active_material)
        got['lobby' if x < -30 else 'kitchen'].append((me, h, {k: b.inputs[k].default_value for k in ('Roughness', 'Metallic', 'Emission Strength')}, tuple(b.inputs['Emission Color'].default_value)))
    return got

def furnish(models):
    import bmesh
    half = lambda c, rough, wall=False, size=(0.6, 0.6), grout='aaa69f': (lambda m, b: tiles(m, c, size, rough, wall=wall, grout=grout))
    looks = {**TABLE, **INTERIOR_TABLE, 'cdc7bd': half('c4c5c5', 0.16, grout='a3a4a4'), 'e7e4de': lambda m, b: (flat(b, 'd9dadb', 0.9), noise_bump(m, 120, 0.04)), 'a9adb2': half('8f9396', 0.35, size=(0.3, 0.3), grout='6f7275'),
             'f2f2ef': half('f1f1ee', 0.12, True, (0.1, 0.05)), 'b9d3dc': lambda m, b: flat(b, 'dfe8ee', 0.05, coat=1, emit='dce8f2', strength=1.1)}
    made = {}
    def material(h, vals, glow):
        if h not in made:
            m = made[h] = bpy.data.materials.new('In_' + h); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
            if h in looks: looks[h](m, b)
            else:
                flat(b, h)
                for k, v in vals.items(): b.inputs[k].default_value = v
                b.inputs['Emission Color'].default_value = glow
        return made[h]
    def put(kind, at, scale, turn=0, left=-99, right=99, front=-99, shell=True):
        for me, h, vals, glow in models[kind]:
            if h in ('cdc7bd', 'a9adb2') and kind == 'lobby': continue     # the floor is laid below, wall to wall
            bm = bmesh.new(); bm.from_mesh(me)
            for co, no in (((left, 0, 0), (-1, 0, 0)), ((right, 0, 0), (1, 0, 0)), ((0, front, 0), (0, -1, 0))):
                bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, clear_outer=True)
            if not shell: bmesh.ops.delete(bm, geom=[f for f in bm.faces if max(f.calc_perimeter() / 4, 0) > 1.6 and f.calc_area() > 1.5 and h == 'e7e4de'], context='FACES')
            new = bpy.data.meshes.new('In'); bm.to_mesh(new); bm.free()
            if not new.polygons: continue
            new.materials.clear(); new.materials.append(material(h, vals, glow))
            for f in new.polygons: f.material_index = 0
            o = bpy.data.objects.new('In_' + kind, new); scene.collection.objects.link(o)
            o.matrix_world = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Scale(scale, 4)
    put('lobby', (-3.85 + 2.5, BACK_Y - 2, FLOOR_Z), 0.5, right=0.6)                                  # desk, slat wall, side windows
    put('lobby', (-0.65 - 1.3, BACK_Y - 2, FLOOR_Z), 0.5, left=0.62, right=4.0, front=-1, shell=False)   # lounge beside it
    put('lobby', (2.2 - 1.3, WALL_Y - 0.28 - 2, FLOOR_Z), 0.5, left=0.62, front=-1, shell=False)                # and another in the corner
    put('kitchen', (WALL_X + 3.5 * 0.515, WALL_Y + 5 * 0.515, FLOOR_Z + 0.004), 0.515, turn=math.pi / 2)
    def slab(x0, x1, y0, y1, z0, z1, m):
        bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); o = bpy.context.object; o.scale = (x1 - x0, y1 - y0, z1 - z0); o.data.materials.append(m)
    none = ({}, (0, 0, 0, 1)); paint = material('e7e4de', *none); white = bpy.data.materials.new('In_ceiling'); white.use_nodes = True; flat(white.node_tree.nodes['Principled BSDF'], 'f0efec', 0.9)
    slab(-3.86, 3.86, -3.86, BACK_Y, FLOOR_Z - 0.03, FLOOR_Z, material('cdc7bd', *none))
    slab(-3.86, 3.86, -3.86, 3.86, CEIL_Z, CEIL_Z + 0.02, white)
    slab(-1.1, WALL_X - 0.02, BACK_Y, BACK_Y + 0.06, FLOOR_Z, CEIL_Z, paint)                           # lobby back wall, carried on to the kitchen
    slab(WALL_X - 0.14, WALL_X - 0.02, WALL_Y - 0.13, BACK_Y + 0.06, FLOOR_Z, CEIL_Z, paint)           # lobby side of the kitchen walls
    slab(WALL_X - 0.14, 3.80, WALL_Y - 0.15, WALL_Y - 0.02, FLOOR_Z, CEIL_Z, paint)
    slab(3.80, 3.865, WALL_Y - 0.15, WALL_Y + 0.004, FLOOR_Z, CEIL_Z, paint)                            # and its end at the glass
    slab(WALL_X - 0.1, 3.80, 3.72, 3.80, FLOOR_Z, CEIL_Z, paint)                                       # far end of the kitchen
    glow = bpy.data.materials.new('Downlight'); glow.use_nodes = True; flat(glow.node_tree.nodes['Principled BSDF'], 'ffffff', 0.5, emit='ffe9cf', strength=14)
    spots = [(x, y) for x in (-3.2, -2.0, -0.7) for y in (-0.6, -1.9, -3.2)] + [(x, y) for x in (0.8, 2.0, 3.2) for y in (-2.1, -3.2)] + [(x, y) for x in (1.2, 2.9) for y in (-0.8, 0.5, 1.8, 3.1)]
    for x, y in spots:
        bpy.ops.mesh.primitive_cylinder_add(radius=0.035, depth=0.006, location=(x, y, CEIL_Z - 0.003)); bpy.context.object.data.materials.append(glow)
    glow.cycles.emission_sampling = 'NONE'
    for m in made.values(): m.cycles.emission_sampling = 'NONE'       # lamps that only glow; three broad ceiling lights do the work, so the sun keeps its share of the samples
    for x0, x1, y0, y1, watt in ((-3.6, 0, -3.6, 0, 70), (0.4, 3.6, -3.6, -1.8, 45), (0.6, 3.6, -1.2, 3.5, 150)):
        L = bpy.data.lights.new('Down', 'AREA'); L.shape = 'RECTANGLE'; L.size = x1 - x0; L.size_y = y1 - y0; L.energy = watt * IN_LIGHT; L.color = (1, 0.96, 0.91)
        o = bpy.data.objects.new('Down', L); o.location = ((x0 + x1) / 2, (y0 + y1) / 2, CEIL_Z - 0.02); o.visible_camera = o.visible_glossy = False; scene.collection.objects.link(o)
    clear = bpy.data.materials.new('ClearGlass'); clear.use_nodes = True; nt = clear.node_tree; nt.nodes.clear()   # thin panes: daylight and the view pass straight through
    out = nt.nodes.new('ShaderNodeOutputMaterial'); mx = nt.nodes.new('ShaderNodeMixShader'); fr = nt.nodes.new('ShaderNodeFresnel'); fr.inputs['IOR'].default_value = 1.35
    tr = nt.nodes.new('ShaderNodeBsdfTransparent'); tr.inputs['Color'].default_value = (0.94, 0.97, 0.96, 1); gl = nt.nodes.new('ShaderNodeEmission'); gl.name = 'Sheen'; gl.inputs['Color'].default_value = (0.8, 0.88, 1, 1)   # a plain sheen of sky: real reflections only add noise here
    clear.cycles.emission_sampling = 'NONE'
    nt.links.new(fr.outputs[0], mx.inputs[0]); nt.links.new(tr.outputs[0], mx.inputs[1]); nt.links.new(gl.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], out.inputs['Surface'])
    panes = []
    for o in bpy.data.objects:
        base = o.name.split('.')[0]
        if base in ('Mesh_16', 'Mesh_17'): o.data = o.data.copy(); o.data.materials.clear(); o.data.materials.append(clear); panes.append(o)
        if base == 'Lobby_1':   # the solid block and the old desk inside the ground floor make room
            bm = bmesh.new(); bm.from_mesh(o.data)
            core = [v for v in bm.verts if -4.06 < (p := o.matrix_world @ v.co).x < 3.2 and -3.2 < p.y < 4.06 and 0.06 < p.z < 1.975
                    or max(abs(p.x), abs(p.y)) < 3.64 and 0.1 < p.z < 1.3]
            bmesh.ops.delete(bm, geom=core, context='VERTS'); bm.to_mesh(o.data); bm.free()
        if base == 'Lobby_2':   # and so do its planters
            bm = bmesh.new(); bm.from_mesh(o.data)
            bmesh.ops.delete(bm, geom=[v for v in bm.verts if (p := o.matrix_world @ v.co).x < 3.8 and p.y > -3.8], context='VERTS'); bm.to_mesh(o.data); bm.free()
        if base in ('Mesh_15', 'Lobby_3', 'Lobby_4', 'Lobby_5'): o.hide_render = True
    return panes, gl
IN_LIGHT = float(os.environ.get('IN_LIGHT', '1'))

def orbit(p):
    az, el, d = p['az'], p['el'], p['d']
    return p['t'] + Vector((math.sin(az) * math.cos(el), math.sin(el), math.cos(az) * math.cos(el))) * d

def clear_the_way():
    """Takes out the street trees and lamps that stand between the camera and the window it is flying to."""
    views = [(to_b(orbit(p)).to_2d(), to_b(p['t']).to_2d()) for name, p, _ in frames() if 'g_' in name and p['d'] < 22]
    def blocks(at, reach):
        if max(abs(at.x), abs(at.y)) < 6.5: return False   # the hotel itself and its entrance
        for a, b in views:
            u = max(0, min(1, (at - a).dot(b - a) / (b - a).length_squared))
            if (a.lerp(b, u) - at).length < reach: return True
        return False
    for o in list(bpy.data.objects):
        if o.name.startswith('Tree') and o.instance_type == 'COLLECTION': at, reach = o.location.to_2d(), 2.2
        elif o.type == 'MESH' and max(o.dimensions.x, o.dimensions.y) < 2 and scene.collection.all_objects.get(o.name):
            box = [o.matrix_world @ Vector(c) for c in o.bound_box]; at, reach = (sum(box, Vector()) / 8).to_2d(), 1.2
            if max(c.z for c in box) < 1.5: continue
        else: continue
        if blocks(at, reach): print('OUT', o.name, [round(x, 1) for x in at], [round(x, 1) for x in o.dimensions]); bpy.data.objects.remove(o)

def setup():
    global NIGHT
    models = take_models()
    for o in [o for o in bpy.data.objects if o.type == 'MESH' and min((o.matrix_world @ Vector(c)).z for c in o.bound_box) > 60]: bpy.data.objects.remove(o)
    NIGHT = True    # build the facades with their window lights, dimmed per frame
    open_rooms(); realistic_materials(); plant_trees(); clear_the_way()
    for o in [o for o in bpy.data.objects if o.type == 'MESH' and not o.data.polygons and o.data.edges]: bpy.data.objects.remove(o)
    G = {}
    G['windows'] = [n for m in bpy.data.materials if m.use_nodes for n in m.node_tree.nodes if n.type == 'MATH' and n.operation == 'MULTIPLY'
                    and any(l.to_socket.name == 'Emission Strength' for l in n.outputs[0].links)]
    G['portals'] = add_portals(); G['panes'], G['sheen'] = furnish(models); G['bars'] = [o for o in bpy.data.objects if o.name.split('.')[0] == 'Lobby_2']
    G['lamps'] = []; G['emit'] = []
    for m in bpy.data.materials:
        h, b = hexof(m) if m.use_nodes else (None, None)
        if h == 'dfe4ea': flat(b, 'dfe4ea', 0.4, emit='ffe2b0', strength=0); G['lamps'].append(b)
        elif b and any(l.to_socket.name == 'Emission Color' for l in m.node_tree.links): G['emit'].append((b, b.inputs['Emission Strength'].default_value))
    sun = bpy.data.lights.new('Sun', 'SUN'); sun.angle = math.radians(1.5); G['sun'] = bpy.data.objects.new('Sun', sun); scene.collection.objects.link(G['sun'])
    G['rooms'] = {}
    for n, c in ROOMS.items():
        L = bpy.data.lights.new('Room', 'POINT'); L.shadow_soft_size = 0.25
        o = bpy.data.objects.new('Room', L); o.visible_camera = o.visible_glossy = o.visible_transmission = False
        scene.collection.objects.link(o); G['rooms'][n] = o
    cu = bpy.data.curves.new('Threads', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.012
    for n in ROOMS: cu.splines.new('POLY').points.add(1)
    G['threads'] = bpy.data.objects.new('Threads', cu); scene.collection.objects.link(G['threads'])
    m = bpy.data.materials.new('Thread'); m.use_nodes = True; cu.materials.append(m); G['thread'] = m.node_tree.nodes['Principled BSDF']
    flat(G['thread'], '19d3c0', 0.3, emit='19d3c0', strength=4)
    w = bpy.data.worlds.new('W'); scene.world = w; nt = w.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld'); add = nt.nodes.new('ShaderNodeAddShader'); G['day'] = nt.nodes.new('ShaderNodeBackground'); G['dark'] = nt.nodes.new('ShaderNodeBackground')
    env = nt.nodes.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(os.path.join(A, 'sky_day.hdr'))
    nt.links.new(env.outputs['Color'], G['day'].inputs['Color']); G['dark'].inputs['Color'].default_value = (0.012, 0.016, 0.03, 1)
    nt.links.new(G['day'].outputs[0], add.inputs[0]); nt.links.new(G['dark'].outputs[0], add.inputs[1]); nt.links.new(add.outputs[0], out.inputs['Surface'])
    cam = bpy.data.cameras.new('Cam'); cam.sensor_fit = 'VERTICAL'; cam.angle_y = math.radians(32); cam.clip_start = 0.05; cam.clip_end = 900; cam.shift_x = -184 / 900   # in picture heights, because the lens is fitted to the height
    G['cam'] = bpy.data.objects.new('Cam', cam); scene.collection.objects.link(G['cam']); scene.camera = G['cam']
    haze(); G['haze'] = next(n for n in scene.compositing_node_group.nodes if n.type == 'MIX'); G['color_comp'] = scene.compositing_node_group
    G['base'] = {n: bpy.data.objects[n].matrix_world.copy() for n in OFFSET if n in bpy.data.objects}
    return G

def apply(G, p, s):
    n = s['night']; G['sheen'].inputs['Strength'].default_value = mix(0.7, 0.02, n)
    for x in G['windows']: x.inputs[1].default_value = 1.4 * n
    for b in G['lamps']: b.inputs['Emission Strength'].default_value = 12 * n
    for b, day in G['emit']: b.inputs['Emission Strength'].default_value = mix(day, 1.5, n)
    L = G['sun'].data; L.color = s['suncol']; L.energy = s['sun']
    G['sun'].rotation_euler = (-to_b(s['dir'])).to_track_quat('-Z', 'Y').to_euler()
    G['day'].inputs['Strength'].default_value = 0.9 * (1 - n); G['dark'].inputs['Strength'].default_value = n
    G['haze'].inputs['B'].default_value = (*[x * mix(1.05, 1, n) for x in s['sky']], 1)
    e = s['explode']; core = CORE.lerp(CORE_OPEN, e)
    for (num, o), sp in zip(G['rooms'].items(), G['threads'].data.splines):
        c = ROOMS[num].lerp(ROOMS_OPEN[num], e); o.location = to_b(c); col = [0.42, 0.27, 0.14] if num == 0 else s['rooms'].get(num, [0, 0, 0]); peak = max(col)
        o.data.energy = 60 * peak if num else 0; o.data.color = [x / peak for x in col] if peak > 0 else (1, 1, 1)
        sp.points[0].co = (*to_b(core), 1); sp.points[1].co = (*to_b(c), 1)
    G['threads'].hide_render = s['lines'] < 0.02; G['threads'].data.bevel_depth = 0.012 * min(1, s['lines'] * 4 + 0.15)
    G['thread'].inputs['Emission Strength'].default_value = 4 * max(s['lines'], 0.3)
    for name, b in G['base'].items(): bpy.data.objects[name].matrix_world = Matrix.Translation((0, 0, OFFSET[name] * e)) @ b
    G['portals']['g_316'].location = to_b((ROOMS_OPEN[316] - ROOMS[316]) * e)
    pos = orbit(p)
    look = to_b(p['t']) - to_b(pos); G['cam'].data.angle_y = math.radians(p.get('fov', 32))
    G['cam'].matrix_world = Matrix.Translation(to_b(pos)) @ look.to_track_quat('-Z', 'Y').to_matrix().to_4x4()

def settings(samples):
    r = scene.render; r.engine = 'CYCLES'; r.resolution_x = WIDTH; r.resolution_y = round(WIDTH * 9 / 16); r.resolution_percentage = 100; r.use_persistent_data = True
    c = scene.cycles; c.device = 'CPU'; c.samples = samples; c.use_adaptive_sampling = True; c.adaptive_threshold = 0.05; c.use_denoising = True; c.denoising_quality = 'BALANCED'   # as clean as HIGH here, in half the time
    c.max_bounces = 4; c.transmission_bounces = 4; c.sampling_pattern = 'TABULATED_SOBOL'; c.caustics_reflective = c.caustics_refractive = False; c.blur_glossy = 1.0
    scene.view_settings.view_transform = 'AgX'; scene.view_settings.look = 'AgX - Medium High Contrast'; scene.view_layers[0].use_pass_z = True

def depth_comp():
    ng = bpy.data.node_groups.new('Z', 'CompositorNodeTree'); ng.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    rl = ng.nodes.new('CompositorNodeRLayers'); go = ng.nodes.new('NodeGroupOutput'); ng.links.new(rl.outputs['Depth'], go.inputs[0]); return ng

BASE = os.environ.get('BASE')   # folder with earlier frames: only the ground floor is rendered anew and laid over them
DEPTH = os.environ.get('DEPTH')   # folder with earlier frames of the same flight whose depth maps and cameras still hold
def ground_floor(cam):
    """Where the ground floor's glass is in the picture: (x0, x1, y0, y1), None when out of view, all of it when the camera is close."""
    from bpy_extras.object_utils import world_to_camera_view
    bpy.context.view_layer.update()
    edge = [(-3.95 + 0.4 * i, -3.97) for i in range(20)] + [(3.97, -3.97 + 0.4 * i) for i in range(20)]
    q = [world_to_camera_view(scene, cam, Vector((x, y, z))) for x, y in edge for z in (0.1, 1.75)]
    if any(v.z < 0.6 for v in q): return (0, 1, 0, 1)
    b = [min(v.x for v in q) - 0.015, max(v.x for v in q) + 0.015, min(v.y for v in q) - 0.02, max(v.y for v in q) + 0.02]
    b = [max(0, min(1, v)) for v in b]
    return b if b[1] - b[0] > 0.02 and b[3] - b[2] > 0.02 else None

def lay_over(old, new, b, feather=10):
    """Blends the freshly rendered part into the earlier frame, softly along its border."""
    a, n = (bpy.data.images.load(f) for f in (old, new)); w, h = a.size; px = [np.empty(w * h * 4, dtype=np.float32) for _ in (0, 1)]
    a.pixels.foreach_get(px[0]); n.pixels.foreach_get(px[1])
    ramp = lambda lo, hi, size: np.minimum((np.arange(size) - lo * size if lo > 0 else np.full(size, 1e3)), (hi * size - 1 - np.arange(size) if hi < 1 else np.full(size, 1e3))) / feather
    k = np.clip(np.minimum(ramp(b[0], b[1], w)[None, :], ramp(b[2], b[3], h)[:, None]), 0, 1)[:, :, None]
    both = px[0].reshape(h, w, 4) * (1 - k) + px[1].reshape(h, w, 4) * k; both[:, :, 3] = 1
    n.pixels.foreach_set(both.astype(np.float32).ravel()); n.filepath_raw = new; n.file_format = 'PNG'; n.save()
    for i in (a, n): bpy.data.images.remove(i)

def shoot(name, cam, color, zcomp, lift, panes):
    big = '-' not in name and name not in GATES   # places the page rests on get the full size
    scene.render.resolution_x = max(WIDTH, 1600) if big else WIDTH; scene.render.resolution_y = round(scene.render.resolution_x * 9 / 16)
    r, c = scene.render, scene.cycles; base = os.path.join(REEL, name); t0 = time.time()
    scene.compositing_node_group = color; r.image_settings.file_format = 'PNG'; r.image_settings.color_depth = '8'; r.filepath = base + '.png'
    c.samples = SAMPLES * (3 if big else 1); c.use_denoising = True; c.use_adaptive_sampling = False
    old = BASE and os.path.join(BASE, name + '.png'); old = old if old and os.path.exists(old) else None
    part = ground_floor(cam) if old else (0, 1, 0, 1)
    if part is None:   # the ground floor is out of view: the earlier frame stands
        import shutil
        for end in ('.png', '_depth.png', '.json'): shutil.copy2(os.path.join(BASE, name + end), base + end)
        print(f'FRAME {name} kept', flush=True); return
    if (part[1] - part[0]) * (part[3] - part[2]) > 0.7: part, old = (0, 1, 0, 1), None
    r.use_border = bool(old); r.use_crop_to_border = False; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = part
    bpy.ops.render.render(write_still=True); r.use_border = False
    if old: lay_over(old, base + '.png', part)
    t1 = time.time()
    if DEPTH and os.path.exists(os.path.join(DEPTH, name + '.json')):
        import shutil
        for end in ('_depth.png', '.json'): shutil.copy2(os.path.join(DEPTH, name + end), base + end)
        print(f'FRAME {name} color {t1 - t0:.0f}s', flush=True); return
    for o in panes: o.hide_render = True    # depth looks through the glass
    scene.compositing_node_group = zcomp; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '32'; r.filepath = base + '_z.exr'
    c.samples = 1; c.use_denoising = False; bpy.ops.render.render(write_still=True)
    for o in panes: o.hide_render = False
    im = bpy.data.images.load(r.filepath); w, h = im.size; buf = np.empty(w * h * 4, dtype=np.float32); im.pixels.foreach_get(buf); bpy.data.images.remove(im)
    inv = 1 / np.clip(buf.reshape(h, w, 4)[:, :, 0], 0.05, 1e4); lo, hi = 0.0, float(np.percentile(inv, 99.5))
    d = np.clip(inv / hi, 0, 1).astype(np.float32)
    out = bpy.data.images.new('d', w, h, alpha=False); out.colorspace_settings.name = 'Non-Color'; out.pixels.foreach_set(np.dstack([d, d, d, np.ones_like(d)]).ravel())
    out.filepath_raw = base + '_depth.png'; out.file_format = 'PNG'; out.save(); bpy.data.images.remove(out); os.remove(base + '_z.exr')
    cd = cam.data; aspect = w / h
    f = 0.5 / math.tan((cd.angle_y if cd.sensor_fit == 'VERTICAL' else 2 * math.atan(math.tan(cd.angle_x / 2) / aspect)) / 2)   # focal length in image heights
    json.dump(dict(pos=list(cam.matrix_world.translation), rot=[list(row) for row in cam.matrix_world.to_3x3()], f=f, cx=0.5 - cd.shift_x * 9 / 16, inv=hi, lift=lift),
              open(base + '.json', 'w'))
    print(f'FRAME {name} color {t1 - t0:.0f}s depth {time.time() - t1:.0f}s', flush=True)

def wanted(name): return (ONLY == 'all' or name in ONLY.split(',')) and not os.path.exists(os.path.join(REEL, name + '.json'))

if __name__ == '__main__' and not globals().get('NO_MAIN'):
    os.makedirs(REEL, exist_ok=True)
    print('POSES', {k: [round(x, 2) for x in v['t']] + [round(v['d'], 2)] for k, v in GATES.items()})
    print('REEL', len(list(frames())), '316 at', tuple(round(x, 2) for x in r316))
    order = []
    for a, b, n in LEGS:
        for x in [a] + [f'{a}-{b}-{i}' for i in between(a, b, n)] + [b]:
            if not order or order[-1] != x: order.append(x)
        if b in INSIDE: order += order[-2:-len(between(a, b, n)) - 3:-1]   # back out the way it came
        if b in PORTALS: order += [WINDOWS[b][0], b]
    json.dump(dict(order=order, glass={k: GATES[k]['d'] for k in PORTALS}), open(os.path.join(REEL, 'order.json'), 'w'))
    if ONLY == 'order': sys.exit()
    measure_open()
    G = setup(); settings(SAMPLES); z = depth_comp()
    for name, p, s in frames():
        if not wanted(name): continue
        apply(G, p, s)
        inside = any(name == x or f'-{x}-' in name for x in INSIDE)   # past the glass the window bars are gone: they fade out at the gate instead of brushing the lens
        for o in G['bars']: o.visible_camera = not inside
        shoot(name, G['cam'], G['color_comp'], z, s['explode'], G['panes'])
