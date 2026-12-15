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
# Windows the camera flies through. The room's own picture sits behind the glass, sized so that it exactly fills the
# frame when the camera reaches the gate: (picture, centre, azimuth, height, mesh width)
PORTALS = {'g_lobby': ('team', Vector((-2.45, 1.05, 3.87)), 0.0, 1.35, 0), 'g_kitchen': ('t0630', Vector((3.87, 1.05, 0.6)), math.pi / 2, 1.5, 0),
           'g_316': ('t1115', Vector((r316.x, r316.y, 0)), 0.0, 0.8, 1.2)}
GLASS_Z = float(os.environ.get('GLASS_Z', '3.975'))
PORTALS['g_316'][1].z = GLASS_Z
T16 = math.tan(math.radians(16)); CX = 0.5 + 184 / 1600
def gate(name):
    _, c, az, h, _w = PORTALS[name]; right = Vector((math.cos(az), 0, -math.sin(az)))
    return dict(t=c + right * ((CX - 0.5) * h * 16 / 9), az=az, el=0.0, d=h / (2 * T16))
GATES = {k: gate(k) for k in PORTALS}
LIGHT = {'g_lobby': 'team', 'g_kitchen': 't0630', 'g_316': 't1115'}   # by the glass the light is already that of the room behind it
GATES['w_corner'] = dict(t=Vector((1.0, 2.6, 1.5)), az=0.78, el=0.16, d=19)   # round the corner from the lobby to the kitchen
LIGHT['w_corner'] = 'hero'
# from, to, frames in between; the camera goes into a room at each g_ window and comes back out of it
LEGS = [('hero', 'drift', 4), ('drift', 'shift', 7), ('shift', 'flow', 7), ('flow', 'g_lobby', 8), ('g_lobby', 'w_corner', 6), ('w_corner', 'g_kitchen', 6),
        ('g_kitchen', 't0800', 8), ('t0800', 'g_316', 8), ('g_316', 't1400', 8), ('t1400', 't1700', 8), ('t1700', 't2330', 8),
        ('t2330', 'hood', 5), ('hood', 'robotics', 7), ('robotics', 'future', 6)]
# closer frames where neighbours differ most: the light going into and out of the night, and the swing round the hotel
EXTRA = {('t1400', 't1700'): tuple(i + 0.5 for i in range(9)), ('t1700', 't2330'): (8.4, 8.75), ('robotics', 'future'): (0.15, 0.35, 0.6, 1.5)}
between = lambda a, b, n: sorted((*range(1, n + 1), *EXTRA.get((a, b), ())))
mix = lambda a, b, u: a + (b - a) * u

def blend_pose(a, b, u):
    d = math.exp(mix(math.log(a['d']), math.log(b['d']), u))             # distance in even ratios, so the approach feels steady
    k = u if abs(math.log(a['d'] / b['d'])) < 0.7 else (a['d'] - d) / (a['d'] - b['d'])   # on long approaches aim travels with the distance
    return dict(t=a['t'].lerp(b['t'], k), az=mix(a['az'], b['az'], u), el=mix(a['el'], b['el'], u), d=d)

def blend_state(a, b, u):
    ids = set(a['rooms']) | set(b['rooms']); z = [0, 0, 0]
    return dict(night=mix(a['night'], b['night'], u), sky=[mix(x, y, u) for x, y in zip(a['sky'], b['sky'])], dir=a['dir'].lerp(b['dir'], u).normalized(),
                suncol=a['suncol'].lerp(b['suncol'], u), sun=mix(a['sun'], b['sun'], u), lines=mix(a['lines'], b['lines'], u), explode=mix(a['explode'], b['explode'], u),
                rooms={n: [mix(x, y, u) for x, y in zip(a['rooms'].get(n, z), b['rooms'].get(n, z))] for n in ids})

def frames():
    seen = set()
    for a, b, n in LEGS:
        pa, pb = (GATES[x] if x in GATES else pose(x) for x in (a, b))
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
    for name, (pic, c, az, h, width) in PORTALS.items():
        right = Vector((math.cos(az), 0, -math.sin(az))); w = h * 16 / 9
        if width: xs, ys = (-width / 2, width / 2), (-h / 2 - 0.05, h / 2 + 0.05)
        else:     # the whole glass front of the ground floor: the picture carries on, mirrored, either side
            along = c.dot(right); xs, ys = (-3.83 - along, 3.83 - along), (0.2 - c.y, 1.9 - c.y)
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
    for o in [o for o in bpy.data.objects if o.type == 'MESH' and min((o.matrix_world @ Vector(c)).z for c in o.bound_box) > 60]: bpy.data.objects.remove(o)
    NIGHT = True    # build the facades with their window lights, dimmed per frame
    open_rooms(); realistic_materials(); plant_trees(); clear_the_way()
    for o in [o for o in bpy.data.objects if o.type == 'MESH' and not o.data.polygons and o.data.edges]: bpy.data.objects.remove(o)
    G = {}
    G['windows'] = [n for m in bpy.data.materials if m.use_nodes for n in m.node_tree.nodes if n.type == 'MATH' and n.operation == 'MULTIPLY'
                    and any(l.to_socket.name == 'Emission Strength' for l in n.outputs[0].links)]
    G['portals'] = add_portals()
    for o in bpy.data.objects:   # the flat glowing hall behind the lobby glass gives way to the pictures
        if o.name.split('.')[0] == 'Mesh_15': o.hide_render = True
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
    n = s['night']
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
        o.data.energy = 60 * peak; o.data.color = [x / peak for x in col] if peak > 0 else (1, 1, 1)
        sp.points[0].co = (*to_b(core), 1); sp.points[1].co = (*to_b(c), 1)
    G['threads'].hide_render = s['lines'] < 0.02; G['threads'].data.bevel_depth = 0.012 * min(1, s['lines'] * 4 + 0.15)
    G['thread'].inputs['Emission Strength'].default_value = 4 * max(s['lines'], 0.3)
    for name, b in G['base'].items(): bpy.data.objects[name].matrix_world = Matrix.Translation((0, 0, OFFSET[name] * e)) @ b
    G['portals']['g_316'].location = to_b((ROOMS_OPEN[316] - ROOMS[316]) * e)
    pos = orbit(p)
    look = to_b(p['t']) - to_b(pos)
    G['cam'].matrix_world = Matrix.Translation(to_b(pos)) @ look.to_track_quat('-Z', 'Y').to_matrix().to_4x4()

def settings(samples):
    r = scene.render; r.engine = 'CYCLES'; r.resolution_x = WIDTH; r.resolution_y = round(WIDTH * 9 / 16); r.resolution_percentage = 100; r.use_persistent_data = True
    c = scene.cycles; c.device = 'CPU'; c.samples = samples; c.use_adaptive_sampling = True; c.adaptive_threshold = 0.05; c.use_denoising = True
    c.max_bounces = 4; c.transmission_bounces = 4; c.caustics_reflective = c.caustics_refractive = False; c.blur_glossy = 1.0
    scene.view_settings.view_transform = 'AgX'; scene.view_settings.look = 'AgX - Medium High Contrast'; scene.view_layers[0].use_pass_z = True

def depth_comp():
    ng = bpy.data.node_groups.new('Z', 'CompositorNodeTree'); ng.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    rl = ng.nodes.new('CompositorNodeRLayers'); go = ng.nodes.new('NodeGroupOutput'); ng.links.new(rl.outputs['Depth'], go.inputs[0]); return ng

def shoot(name, cam, color, zcomp, lift):
    big = '-' not in name and name not in GATES   # places the page rests on get the full size
    scene.render.resolution_x = 1600 if big else WIDTH; scene.render.resolution_y = round(scene.render.resolution_x * 9 / 16)
    r, c = scene.render, scene.cycles; base = os.path.join(REEL, name); t0 = time.time()
    scene.compositing_node_group = color; r.image_settings.file_format = 'PNG'; r.image_settings.color_depth = '8'; r.filepath = base + '.png'
    c.samples = SAMPLES * (3 if big else 1); c.use_denoising = True; c.use_adaptive_sampling = True; bpy.ops.render.render(write_still=True); t1 = time.time()
    scene.compositing_node_group = zcomp; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '32'; r.filepath = base + '_z.exr'
    c.samples = 1; c.use_denoising = False; c.use_adaptive_sampling = False; bpy.ops.render.render(write_still=True)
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
        if b in PORTALS: order += [PORTALS[b][0], b]
    json.dump(dict(order=order, glass={k: GATES[k]['d'] for k in PORTALS}), open(os.path.join(REEL, 'order.json'), 'w'))
    if ONLY == 'order': sys.exit()
    measure_open()
    G = setup(); settings(SAMPLES); z = depth_comp()
    for name, p, s in frames():
        if not wanted(name): continue
        apply(G, p, s); shoot(name, G['cam'], G['color_comp'], z, s['explode'])
