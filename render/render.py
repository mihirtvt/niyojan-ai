# Photo-real render of one exported scroll step: blender -b -P render.py -- <step> <out_dir> <assets_dir> <width> <samples>
import bpy, json, math, os, random, sys
import numpy as np
from mathutils import Matrix, Vector

STEP, OUT, A, WIDTH, SAMPLES = sys.argv[sys.argv.index('--') + 1:]
WIDTH, SAMPLES = int(WIDTH), int(SAMPLES)
meta = json.load(open(os.path.join(OUT, STEP + '.json')))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, STEP + '.glb'))

C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))   # three.js Y-up -> Blender Z-up
to_b = lambda v: Vector((v[0], -v[2], v[1]))
NIGHT = meta['sunI'] < 1
INTERIOR = meta['camera']['matrix'][13] > 45   # cutaway rooms float high above the city
srgb = lambda h: [((int(h[i:i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 if int(h[i:i + 2], 16) / 255 > 0.04045 else int(h[i:i + 2], 16) / 255 / 12.92 for i in (1, 3, 5)]

# ---------- Materials ----------
def hexof(m):
    b = m.node_tree.nodes.get('Principled BSDF')
    if not b: return None, None
    c = b.inputs['Base Color'].default_value
    to8 = lambda x: round(255 * (1.055 * x ** (1 / 2.4) - 0.055 if x > 0.0031308 else 12.92 * x))
    return '%02x%02x%02x' % tuple(to8(x) for x in c[:3]), b

def tex_image(m):
    for n in m.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image: return n.image
    return None

def pbr(m, key, scale=1.5, tint=(1, 1, 1), rough=1.0, bump=1.0):
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfPrincipled')
    tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (scale, scale, scale)
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    def img(kind, data):
        n = nt.nodes.new('ShaderNodeTexImage')
        n.image = bpy.data.images.load(os.path.join(A, f'{key}_{kind}.jpg'), check_existing=True)
        if data: n.image.colorspace_settings.name = 'Non-Color'
        n.projection = 'BOX'; n.projection_blend = 0.3
        nt.links.new(mp.outputs['Vector'], n.inputs['Vector'])
        return n
    d = img('diff', False); r = img('rough', True); nm = img('nor', True)
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = 1
    nt.links.new(d.outputs['Color'], mix.inputs['A']); mix.inputs['B'].default_value = (*tint, 1)
    nt.links.new(mix.outputs['Result'], b.inputs['Base Color'])
    mr = nt.nodes.new('ShaderNodeMath'); mr.operation = 'MULTIPLY'; mr.inputs[1].default_value = rough
    nt.links.new(r.outputs['Color'], mr.inputs[0]); nt.links.new(mr.outputs[0], b.inputs['Roughness'])
    nmap = nt.nodes.new('ShaderNodeNormalMap'); nmap.inputs['Strength'].default_value = bump
    nt.links.new(nm.outputs['Color'], nmap.inputs['Color']); nt.links.new(nmap.outputs['Normal'], b.inputs['Normal'])
    nt.links.new(b.outputs['BSDF'], out.inputs['Surface'])

def flat(b, color=None, rough=None, metal=None, sheen=0, coat=0, trans=0, ior=1.45, emit=None, strength=0):
    if color: b.inputs['Base Color'].default_value = (*srgb('#' + color), 1)
    if rough is not None: b.inputs['Roughness'].default_value = rough
    if metal is not None: b.inputs['Metallic'].default_value = metal
    b.inputs['Sheen Weight'].default_value = sheen
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Transmission Weight'].default_value = trans
    b.inputs['IOR'].default_value = ior
    b.inputs['Alpha'].default_value = 1
    if emit:
        b.inputs['Emission Color'].default_value = (*srgb('#' + emit), 1)
        b.inputs['Emission Strength'].default_value = strength

def noise_bump(m, scale=40, strength=0.15):
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = strength
    nt.links.new(n.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])

def water(m):
    b = m.node_tree.nodes['Principled BSDF']
    flat(b, '2a9fb0', 0.03, 0, coat=1)   # opaque turquoise: a lit pool reads by its colour and reflections
    noise_bump(m, 6, 0.2)

GLASS = lambda b: flat(b, 'e8f0f2', 0.02, 0, trans=1, ior=1.5)
SHEEN = lambda c: (lambda m, b: flat(b, c, 0.85, 0, sheen=0.6))
TABLE = {  # source colour (sRGB) -> realistic treatment
    'e9ecf0': lambda m, b: flat(b, 'e9e9e4', 0.55),                             # road markings
    'a9b0b9': lambda m, b: pbr(m, 'concrete_pavement', 1.6, (0.95, 0.95, 0.95)),  # kerbs
    'd0d0ce': lambda m, b: pbr(m, 'asphalt_02', 0.6, (0.9, 0.9, 0.9)),          # far ground
    '8fa3b3': lambda m, b: GLASS(b), 'b9d3dc': lambda m, b: GLASS(b),
    '4fb8c4': lambda m, b: water(m),
    'e7e4de': lambda m, b: pbr(m, 'concrete_pavement', 1.4, (1.05, 1.03, 1.0)),  # stone paving
    'd8d3ca': lambda m, b: pbr(m, 'terrazzo_tiles', 1.2, (1.05, 1.03, 1.0)),     # deck
    'a9adb2': lambda m, b: pbr(m, 'concrete_pavement', 1.4),                    # concrete
    'cdc7bd': lambda m, b: pbr(m, 'terrazzo_tiles', 1.6),                       # terrazzo
    '8a6446': lambda m, b: pbr(m, 'wood_floor_deck', 1.2),                      # wood
    'c49e76': lambda m, b: pbr(m, 'laminate_floor_02', 1.3),                    # oak
    'f2f2ef': lambda m, b: pbr(m, 'anti_skid_tiles', 2.0, (1.1, 1.1, 1.1), 0.7),  # tile
    'fafafa': lambda m, b: pbr(m, 'grey_plaster', 1.0, (1.35, 1.35, 1.33)),     # white walls
    'f4f2ee': SHEEN('f1eee8'), '9aa3ad': SHEEN('8d96a0'), '8c9a85': SHEEN('7f8d78'), 'e9e1d3': SHEEN('e4dccd'),
    'c49a6c': lambda m, b: (flat(b, 'b48a5c', 0.9), noise_bump(m, 25, 0.1)),   # cardboard
    'c9ced4': lambda m, b: flat(b, 'c9ced4', 0.22, 1),                          # steel
    'b8925a': lambda m, b: flat(b, 'c49a5e', 0.3, 1),                           # brass
    '2a2d33': lambda m, b: flat(b, '2a2d33', 0.4, 0.3),                         # dark metal
    '2c2723': lambda m, b: flat(b, 'b8ab98', 0.85),                             # room walls: lit by daylight through the glass
    '1d1a18': lambda m, b: pbr(m, 'laminate_floor_02', 4.0, (0.8, 0.75, 0.7)),   # room floors
    '5f7a52': lambda m, b: (flat(b, '4f6a40', 0.7, sheen=0.4), noise_bump(m, 18, 0.6)),  # shrubs
}

def realistic_materials():
    for m in list(bpy.data.materials):
        if not m.use_nodes: continue
        h, b = hexof(m)
        if not b: continue
        img = tex_image(m)
        if img and img.size[0] > 0 and not m.name.startswith('Stone'):
            px = np.array(img.pixels[:]).reshape(-1, 4)[:, :3].mean(0)
            rough = b.inputs['Roughness'].default_value
            if rough < 0.5: facade(m, True)                # city glass towers
            elif rough < 0.9: facade(m, False)             # city stone towers
            elif px[1] > px[0] * 1.15: pbr(m, 'leafy_grass', 1.0, (0.55, 0.85, 0.45))
            elif px.mean() < 0.35: pbr(m, 'asphalt_02', 0.8)
            else: pbr(m, 'concrete_pavement', 1.4, (0.92, 0.95, 1.0))
            continue
        if h in TABLE: TABLE[h](m, b)
        elif m.name.startswith('Stone'): b.inputs['Roughness'].default_value = 0.7; noise_bump(m, 60, 0.08)

def tiles(m, color, size, rough, wall=False, grout='b9b7b2'):
    """Ceramic or stone tiles with grout joints; on walls the grid runs along the wall and up."""
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfPrincipled')
    geo = nt.nodes.new('ShaderNodeNewGeometry'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); com = nt.nodes.new('ShaderNodeCombineXYZ')
    nt.links.new(geo.outputs['Position'], sep.inputs[0])
    if wall:
        add = nt.nodes.new('ShaderNodeMath'); nt.links.new(sep.outputs['X'], add.inputs[0]); nt.links.new(sep.outputs['Y'], add.inputs[1])
        nt.links.new(add.outputs[0], com.inputs['X']); nt.links.new(sep.outputs['Z'], com.inputs['Y'])
    else:
        nt.links.new(sep.outputs['X'], com.inputs['X']); nt.links.new(sep.outputs['Y'], com.inputs['Y'])
    br = nt.nodes.new('ShaderNodeTexBrick'); br.offset = 0.5 if wall else 0
    for k, v in [('Scale', 1), ('Brick Width', size[0]), ('Row Height', size[1]), ('Mortar Size', 0.004), ('Mortar Smooth', 0.2)]: br.inputs[k].default_value = v
    c = srgb('#' + color)
    br.inputs['Color1'].default_value = (*c, 1); br.inputs['Color2'].default_value = (*[x * 0.93 for x in c], 1); br.inputs['Mortar'].default_value = (*srgb('#' + grout), 1)
    nt.links.new(com.outputs[0], br.inputs['Vector']); nt.links.new(br.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough
    bp = nt.nodes.new('ShaderNodeBump'); bp.invert = True; bp.inputs['Strength'].default_value = 0.4; bp.inputs['Distance'].default_value = 0.003
    nt.links.new(br.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    nt.links.new(b.outputs['BSDF'], out.inputs['Surface'])

INTERIOR_TABLE = {
    'cdc7bd': lambda m, b: tiles(m, 'cfcac2', (1.2, 1.2), 0.16, grout='aaa69f'),      # lobby stone floor
    'a9adb2': lambda m, b: tiles(m, '8f9396', (0.6, 0.6), 0.35, grout='6f7275'),      # kitchen floor
    'f2f2ef': lambda m, b: tiles(m, 'f1f1ee', (0.2, 0.1), 0.12, wall=STEP == 't0630'),  # kitchen wall / bathroom floor tile
    '8a6446': lambda m, b: pbr(m, 'laminate_floor_02', 0.8, (0.5, 0.4, 0.34), 0.8),   # walnut joinery
    'c49e76': lambda m, b: pbr(m, 'laminate_floor_02', 0.5, (0.85, 0.8, 0.76), 0.7),  # oak floor
    'e7e4de': lambda m, b: (flat(b, 'e4e0d9', 0.9), noise_bump(m, 120, 0.04)),        # painted walls
}
if STEP == 't1115': INTERIOR_TABLE['fafafa'] = lambda m, b: (flat(b, 'f4f3f0', 0.95, sheen=0.8), noise_bump(m, 90, 0.25))   # towels, basin
if STEP == 'team': INTERIOR_TABLE['b9d3dc'] = lambda m, b: flat(b, 'dfe8ee', 0.05, coat=1, emit='dce8f2', strength=1.1)    # windows: bright daylight outside
if INTERIOR: TABLE.update(INTERIOR_TABLE)

ROOM = {'team': (-70, 0, 5, 4, 103.4), 't0630': (0, 0, 5, 3.5, 103.2), 't1115': (70, 0, 4.5, 3.5, 103.0)}   # centre x y, half width, half depth, wall top

def interior_set(cam):
    """Photograph the room from inside: eye-level camera in the open front corner, a ceiling, and soft downlights."""
    cx, cy, hw, hd, top = ROOM[STEP]
    cam.location = (cx + hw - 0.15, cy - hd + 0.15, 101.62)
    aim = Vector((cx - hw * 0.30, cy + hd * 0.80, 101.15))
    cam.rotation_euler = (aim - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.sensor_fit = 'HORIZONTAL'; cam.data.angle_x = math.radians(72); cam.data.shift_x = -0.05; cam.data.shift_y = 0
    cam.data.clip_start = 0.05
    import bmesh
    for o in [o for o in bpy.data.objects if o.type == 'MESH' and len(o.data.polygons) > 12]:   # clear props standing right at the lens
        bm = bmesh.new(); bm.from_mesh(o.data)
        near = [f for f in bm.faces if (o.matrix_world @ f.calc_center_median() - cam.location).xy.length < 1.5]
        if near: bmesh.ops.delete(bm, geom=near, context='FACES'); bm.to_mesh(o.data)
        bm.free()
    bpy.ops.mesh.primitive_cube_add(size=1, location=(cx, cy, top + 0.05)); c = bpy.context.object
    c.scale = (hw * 2 + 0.6, hd * 2 + 0.6, 0.1)
    m = bpy.data.materials.new('Ceiling'); m.use_nodes = True; flat(m.node_tree.nodes['Principled BSDF'], 'f0efec', 0.9); c.data.materials.append(m)
    glow = bpy.data.materials.new('Downlight'); glow.use_nodes = True; flat(glow.node_tree.nodes['Principled BSDF'], 'ffffff', 0.5, emit='ffe9cf', strength=14)
    for i in (-0.55, 0, 0.55):
        for j in (-0.45, 0.45):
            x, y = cx + hw * i, cy + hd * j
            bpy.ops.mesh.primitive_cylinder_add(radius=0.07, depth=0.01, location=(x, y, top - 0.005)); bpy.context.object.data.materials.append(glow)
            L = bpy.data.lights.new('Down', 'AREA'); L.shape = 'DISK'; L.size = 0.5; L.energy = 34; L.color = (1, 0.88, 0.74)
            o = bpy.data.objects.new('Down', L); o.location = (x, y, top - 0.03); o.visible_camera = False; scene.collection.objects.link(o)

def facade(m, glass_tower):
    """City towers: a real window grid (one brick = one window bay) of reflective glass in stone or metal frames."""
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    uv = nt.nodes.new('ShaderNodeUVMap'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (8, 16, 1)
    nt.links.new(uv.outputs['UV'], mp.inputs['Vector'])
    br = nt.nodes.new('ShaderNodeTexBrick'); br.offset = 0; br.squash = 1
    for k, v in [('Scale', 1), ('Brick Width', 1), ('Row Height', 1), ('Mortar Size', 0.07 if glass_tower else 0.2), ('Bias', 0)]: br.inputs[k].default_value = v
    br.inputs['Color1'].default_value = (0, 0, 0, 1); br.inputs['Color2'].default_value = (1, 1, 1, 1)
    nt.links.new(mp.outputs['Vector'], br.inputs['Vector'])
    win = nt.nodes.new('ShaderNodeBsdfPrincipled')
    win.inputs['Base Color'].default_value = (0.025, 0.032, 0.04, 1) if glass_tower else (0.03, 0.03, 0.03, 1)
    rr = nt.nodes.new('ShaderNodeMapRange'); rr.inputs['To Min'].default_value = 0.02; rr.inputs['To Max'].default_value = 0.12
    nt.links.new(br.outputs['Color'], rr.inputs['Value']); nt.links.new(rr.outputs['Result'], win.inputs['Roughness'])
    win.inputs['Coat Weight'].default_value = 0.5
    if NIGHT:  # about a third of the windows lit, warm
        th = nt.nodes.new('ShaderNodeMath'); th.operation = 'GREATER_THAN'; th.inputs[1].default_value = 0.84
        nt.links.new(br.outputs['Color'], th.inputs[0])
        win.inputs['Emission Color'].default_value = (1.0, 0.72, 0.42, 1)
        sm = nt.nodes.new('ShaderNodeMath'); sm.operation = 'MULTIPLY'; sm.inputs[1].default_value = 1.4
        nt.links.new(th.outputs[0], sm.inputs[0]); nt.links.new(sm.outputs[0], win.inputs['Emission Strength'])
    frame = nt.nodes.new('ShaderNodeBsdfPrincipled')
    if glass_tower: flat(frame, '3a3f46', 0.35, 0.8)
    else: flat(frame, 'c9c6bf', 0.8)
    mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(br.outputs['Fac'], mix.inputs['Fac']); nt.links.new(win.outputs['BSDF'], mix.inputs[1]); nt.links.new(frame.outputs['BSDF'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])


# ---------- Clean-up: stylised trees out, real ones in ----------
def mat_hex(o):
    m = o.active_material
    return hexof(m)[0] if m and m.use_nodes else None

def plant_trees():
    trunks = [o for o in bpy.data.objects if o.type == 'MESH' and mat_hex(o) == '4a3f36']
    crowns = [o for o in bpy.data.objects if o.type == 'MESH' and mat_hex(o) == '55704a']
    bases = []
    for o in trunks:
        bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
        bases.append(Vector((sum(v.x for v in bb) / 8, sum(v.y for v in bb) / 8, min(v.z for v in bb))))
    for o in trunks + crowns: bpy.data.objects.remove(o)
    if not bases: return
    col = bpy.data.collections.new('TreeSrc')
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(A, 'jacaranda_tree.gltf'))
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        for c in o.users_collection: c.objects.unlink(o)
        col.objects.link(o)
    zs = [(o.matrix_world @ Vector(c)).z for o in new if o.type == 'MESH' for c in o.bound_box]
    height = max(zs) - min(zs)
    random.seed(7)
    for p in bases:
        e = bpy.data.objects.new('Tree', None)
        e.instance_type = 'COLLECTION'; e.instance_collection = col
        e.location = p
        e.scale = [(2.6 + random.random() * 0.9) / height] * 3
        e.rotation_euler.z = random.random() * math.tau
        scene.collection.objects.link(e)

def open_rooms():
    # three.js drew room boxes inside-out (back faces only); Cycles draws both sides, so drop the window-side wall
    done = set()
    for o in bpy.data.objects:
        if o.type != 'MESH' or o.data in done or mat_hex(o) != '2c2723': continue
        done.add(o.data)
        import bmesh
        bm = bmesh.new(); bm.from_mesh(o.data)
        # the window wall faces the room's local -Y (three.js +Z, out of the facade)
        win = [f for f in bm.faces if f.normal.y < -0.9]
        bmesh.ops.delete(bm, geom=win, context='FACES'); bm.to_mesh(o.data); bm.free()

def tube_lines():
    for o in [o for o in bpy.data.objects if o.type == 'MESH' and not o.data.polygons and o.data.edges]:
        bpy.context.view_layer.objects.active = o
        for s in bpy.context.selected_objects: s.select_set(False)
        o.select_set(True)
        bpy.ops.object.convert(target='CURVE')
        o.data.bevel_depth = 0.012
        m = bpy.data.materials.new('Thread'); m.use_nodes = True
        flat(m.node_tree.nodes['Principled BSDF'], '19d3c0', 0.3, emit='19d3c0', strength=4 * max(meta['lines'], 0.3))
        o.data.materials.clear(); o.data.materials.append(m)

# ---------- Light ----------
def lights():
    s = meta['sun']
    sun = bpy.data.lights.new('Sun', 'SUN')
    sun.color = s['color']; sun.angle = math.radians(1.5)
    sun.energy = s['intensity'] * (1.25 if not NIGHT else 0.9)
    o = bpy.data.objects.new('Sun', sun); scene.collection.objects.link(o)
    o.rotation_euler = (to_b(s['target']) - to_b(s['pos'])).to_track_quat('-Z', 'Y').to_euler()
    for r in meta['lit']:
        col = Vector(r['col']); peak = max(col)
        if peak <= 0: continue
        L = bpy.data.lights.new('Room', 'POINT'); L.color = col / peak; L.shadow_soft_size = 0.25
        L.energy = 60 * peak * (1.6 if NIGHT else 1)
        lo = bpy.data.objects.new('Room', L); lo.location = to_b(r['c']); lo.visible_camera = False; lo.visible_glossy = False; lo.visible_transmission = False; scene.collection.objects.link(lo)
    # night: lamp heads and city windows glow
    if NIGHT:
        for m in bpy.data.materials:
            h, b = hexof(m) if m.use_nodes else (None, None)
            if h == 'dfe4ea': flat(b, 'dfe4ea', 0.4, emit='ffe2b0', strength=12)
            if b and any(l.to_socket.name == 'Emission Color' for l in m.node_tree.links): b.inputs['Emission Strength'].default_value = 1.5

def world():
    w = bpy.data.worlds.new('W'); scene.world = w; nt = w.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld'); bg = nt.nodes.new('ShaderNodeBackground')
    backdrop = nt.nodes.new('ShaderNodeBackground'); backdrop.inputs['Color'].default_value = (*srgb(meta['sky']), 1)
    mix = nt.nodes.new('ShaderNodeMixShader'); lp = nt.nodes.new('ShaderNodeLightPath')
    if NIGHT:
        bg.inputs['Color'].default_value = (0.012, 0.016, 0.03, 1); bg.inputs['Strength'].default_value = 1
    else:
        env = nt.nodes.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(os.path.join(A, 'sky_day.hdr'))
        nt.links.new(env.outputs['Color'], bg.inputs['Color']); bg.inputs['Strength'].default_value = 0.9
    nt.links.new(bg.outputs['Background'], mix.inputs[1]); nt.links.new(backdrop.outputs['Background'], mix.inputs[2])
    nt.links.new(lp.outputs['Is Camera Ray'], mix.inputs['Fac'])
    if not (INTERIOR or NIGHT): mix.inputs['Fac'].default_value = 0; nt.links.remove(mix.inputs['Fac'].links[0])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])

def camera():
    c = meta['camera']; M = Matrix([c['matrix'][i::4] for i in range(4)])
    cam = bpy.data.cameras.new('Cam'); cam.sensor_fit = 'VERTICAL'; cam.angle_y = math.radians(c['fov'])
    cam.clip_start = 0.1; cam.clip_end = 900
    v = c.get('view')
    if v and v.get('enabled'):
        cam.shift_x = v['offsetX'] / v['fullWidth']; cam.shift_y = -v['offsetY'] / v['fullWidth']
    o = bpy.data.objects.new('Cam', cam); scene.collection.objects.link(o)
    o.matrix_world = C @ M; scene.camera = o
    return o

def haze():
    scene.view_layers[0].use_pass_mist = True
    w = scene.world; w.mist_settings.start = 18 if not INTERIOR else 400; w.mist_settings.depth = 220; w.mist_settings.falloff = 'QUADRATIC'
    ng = bpy.data.node_groups.new('Haze', 'CompositorNodeTree'); scene.compositing_node_group = ng
    ng.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    rl = ng.nodes.new('CompositorNodeRLayers'); go = ng.nodes.new('NodeGroupOutput')
    mix = ng.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
    k = ng.nodes.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = 0.85
    ng.links.new(rl.outputs['Mist'], k.inputs[0]); ng.links.new(k.outputs[0], mix.inputs['Factor']); ng.links.new(rl.outputs['Image'], mix.inputs['A'])
    mix.inputs['B'].default_value = (*[x * (1.0 if NIGHT else 1.05) for x in srgb(meta['sky'])], 1)
    ng.links.new(mix.outputs['Result'], go.inputs[0])

if INTERIOR:  # rooms are photographed on their own
    for o in [o for o in bpy.data.objects if o.type == 'MESH' and max((o.matrix_world @ Vector(c)).z for c in o.bound_box) < 40]:
        bpy.data.objects.remove(o)
    meta['lit'] = []
open_rooms(); realistic_materials()
if not INTERIOR: plant_trees()
tube_lines(); lights(); world(); cam_obj = camera()
if INTERIOR: interior_set(cam_obj)
try: haze()
except Exception as e: print('HAZE_FAILED', e)
r = scene.render; r.engine = 'CYCLES'; r.resolution_x = WIDTH; r.resolution_y = round(WIDTH * 9 / 16); r.resolution_percentage = 100
scene.cycles.device = 'CPU'; scene.cycles.samples = SAMPLES; scene.cycles.use_adaptive_sampling = True; scene.cycles.adaptive_threshold = 0.03
scene.cycles.use_denoising = True; scene.cycles.max_bounces = 6; scene.cycles.transmission_bounces = 6; scene.cycles.volume_bounces = 0
scene.cycles.caustics_reflective = scene.cycles.caustics_refractive = False; scene.cycles.blur_glossy = 1.0
scene.view_settings.view_transform = 'AgX'; scene.view_settings.look = 'AgX - Medium High Contrast'
r.image_settings.file_format = 'PNG'; r.filepath = os.path.join(OUT, f'{STEP}.png')
if os.environ.get('DEPTH'):
    # Depth map for the page's camera motion: inverse depth, 1 = nearest, 0 = farthest, 8-bit grey
    scene.compositing_node_group = None; scene.view_layers[0].use_pass_z = True
    scene.cycles.samples = 1; scene.cycles.use_denoising = False; scene.cycles.use_adaptive_sampling = False; scene.cycles.max_bounces = 0
    ng = bpy.data.node_groups.new('Z', 'CompositorNodeTree'); scene.compositing_node_group = ng
    ng.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    rl = ng.nodes.new('CompositorNodeRLayers'); go = ng.nodes.new('NodeGroupOutput')
    ng.links.new(rl.outputs['Depth'], go.inputs[0])
    r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '32'; r.filepath = os.path.join(OUT, f'{STEP}_z.exr')
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(r.filepath); w, h = im.size
    z = np.array(im.pixels[:], dtype=np.float64).reshape(h, w, 4)[:, :, 0]
    inv = 1 / np.clip(z, 0.1, 1e4)
    lo, hi = np.percentile(inv, 0.5), np.percentile(inv, 99.5)
    d = np.clip((inv - lo) / (hi - lo), 0, 1)
    out = bpy.data.images.new('d', w, h, alpha=False); out.colorspace_settings.name = 'Non-Color'
    out.pixels = np.dstack([d, d, d, np.ones_like(d)]).astype(np.float32).ravel().tolist()
    out.filepath_raw = os.path.join(OUT, f'{STEP}_depth.png'); out.file_format = 'PNG'; out.save()
    print('DEPTH', STEP, 'z', round(1 / hi, 1), round(1 / lo, 1)); sys.exit(0)
bpy.ops.render.render(write_still=True)
print('RENDERED', r.filepath)
