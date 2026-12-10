"""Nyx trio v2: anime faces. Base = CC0 VRoid sample models (pixiv Inc., CC0 1.0), converted VRM 0.x -> VRM 1.0,
recoloured (hair, glowing violet iris, dark outfit, horror make-up streaks) + procedural headphones / horns / choker.
Usage: blender -b --factory-startup --python build_nyx_vroid.py -- <A|B|C> <base.vrm> <swatch_tex_dir> <work_dir> <out.vrm>"""
import sys, os, math, json, traceback
import addon_utils, bpy, bmesh
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
VAR, BASE, SW, WORK, OUT = argv[0], os.path.abspath(argv[1]), os.path.abspath(argv[2]), os.path.abspath(argv[3]), os.path.abspath(argv[4])
os.makedirs(WORK, exist_ok=True)
addon_utils.enable("bl_ext.user_default.vrm", default_set=True)
LOG = []
def log(*a):
    s = " ".join(str(x) for x in a); print("[nyx]", s, flush=True); LOG.append(s)

VIOLET = (0.42, 0.16, 1.0)
CFG = {
  "A": dict(name="Nyx-A", hair=((0.50, 0.50, 0.60), (0.97, 0.96, 1.0)), top=((0.16, 0.16, 0.19), (0.55, 0.55, 0.60)),
            bottom=((0.01, 0.01, 0.015), (0.10, 0.09, 0.12)), acc=["headphones"], streaks=[(-0.004, 0.024), (0.004, 0.018)],
            base_title="Sendagaya Shibu (β Ver AvatarSample_1)", base_url="https://vroid.pixiv.help/hc/en-us/articles/360012381793"),
  "B": dict(name="Nyx-B", hair=((0.004, 0.003, 0.008), (0.14, 0.11, 0.18)), top=((0.01, 0.01, 0.015), (0.10, 0.09, 0.12)),
            bottom=((0.01, 0.01, 0.015), (0.09, 0.08, 0.11)), acc=[], streaks=[(-0.006, 0.026), (0.0, 0.034), (0.006, 0.022)],
            base_title="Sendagaya Shino", base_url="https://vroid.pixiv.help/hc/en-us/articles/360013482714"),
  "C": dict(name="Nyx-C", hair=((0.22, 0.01, 0.03), (0.90, 0.12, 0.16)), top=((0.01, 0.01, 0.015), (0.10, 0.09, 0.12)),
            bottom=((0.01, 0.01, 0.015), (0.09, 0.08, 0.11)), acc=["horns"], streaks=[(-0.004, 0.026), (0.004, 0.032)],
            base_title="Sendagaya Shino", base_url="https://vroid.pixiv.help/hc/en-us/articles/360013482714"),
}[VAR]
NAME = CFG["name"]

# ---------------------------------------------------------------- image helpers
def img_np(img):
    W, H = img.size; a = np.empty(W * H * 4, np.float32); img.pixels.foreach_get(a); return a.reshape(H, W, 4)
def save_np(a, fn):
    H, W = a.shape[:2]; p = os.path.join(WORK, f"{VAR}_{fn}.png")
    im = bpy.data.images.new(f"{VAR}_{fn}", W, H, alpha=True); im.pixels.foreach_set(np.clip(a, 0, 1).ravel())
    im.filepath_raw = p; im.file_format = "PNG"; im.save(); bpy.data.images.remove(im)
    return bpy.data.images.load(p, check_existing=False)
def lum(a): return 0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]
def gradient(a, dark, light, gamma=1.0):
    m = a[..., 3] > 0.3; l = lum(a)
    lo, hi = (np.percentile(l[m], 2), np.percentile(l[m], 98)) if m.any() else (0, 1)
    l = np.clip((l - lo) / max(hi - lo, 1e-3), 0, 1) ** gamma
    out = a.copy(); out[..., :3] = np.array(dark) * (1 - l[..., None]) + np.array(light) * l[..., None]; return out
def mats_with(prefix_parts):
    return [m for m in bpy.data.materials if m.vrm_addon_extension.mtoon1.enabled and any(p in m.name for p in prefix_parts)]
def tex_of(m): return m.vrm_addon_extension.mtoon1.pbr_metallic_roughness.base_color_texture.index.source
def set_tex(m, img):
    g = m.vrm_addon_extension.mtoon1
    g.pbr_metallic_roughness.base_color_texture.index.source = img
    g.extensions.vrmc_materials_mtoon.shade_multiply_texture.index.source = img
def recolor(parts, fn, **kw):
    done = {}
    for m in mats_with(parts):
        src = tex_of(m)
        if not src: continue
        if src.name not in done: done[src.name] = save_np(fn(img_np(src), **kw), f"{src.name}")
        set_tex(m, done[src.name])
        g = m.vrm_addon_extension.mtoon1; mt = g.extensions.vrmc_materials_mtoon
        g.pbr_metallic_roughness.base_color_factor = (1.0, 1.0, 1.0, g.pbr_metallic_roughness.base_color_factor[3])   # VRoid tints hair via factor
        mt.shade_color_factor = tuple(min(1.0, c * 0.55) for c in kw.get("light", (0.5, 0.5, 0.5)))
    log("recolor", parts, list(done))

# ---------------------------------------------------------------- geometry helpers
def tube(path, radii, seg=14, closed=False, cap0=True, cap1=True):
    n = len(path); verts = []; faces = []; a = None
    for i, p in enumerate(path):
        t = ((path[(i + 1) % n] - path[i - 1]) if closed else (path[min(i + 1, n - 1)] - path[max(i - 1, 0)])).normalized()
        a = t.orthogonal().normalized() if a is None else (a - t * a.dot(t)).normalized(); b = t.cross(a)
        for k in range(seg):
            ang = 2 * math.pi * k / seg; verts.append(p + (a * math.cos(ang) + b * math.sin(ang)) * radii[i])
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        for k in range(seg): k2 = (k + 1) % seg; faces.append((i * seg + k, i * seg + k2, j * seg + k2, j * seg + k))
    if not closed:
        if cap0: verts.append(path[0]); c = len(verts) - 1; faces += [(c, (k + 1) % seg, k) for k in range(seg)]
        if cap1: verts.append(path[-1]); c = len(verts) - 1; o = (n - 1) * seg; faces += [(c, o + k, o + (k + 1) % seg) for k in range(seg)]
    return verts, faces
def merge(*parts):
    V, F = [], []
    for v, f in parts: o = len(V); V += v; F += [tuple(i + o for i in x) for x in f]
    return V, F
def new_mesh(name, verts, faces, rig, bone):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update(); me.uv_layers.new(name="UVMap")
    for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    vg = o.vertex_groups.new(name=bone); vg.add(list(range(len(verts))), 1.0, "REPLACE")
    o.parent = rig; o.matrix_parent_inverse = rig.matrix_world.inverted()
    m = o.modifiers.new("Armature", "ARMATURE"); m.object = rig
    return o
def flat_mtoon(obj, key, png, shade, em=(0, 0, 0), outline=0.0008, rim=(0.15, 0.06, 0.3)):
    from bl_ext.user_default.vrm.editor.mtoon1.property_group import convert_material_to_mtoon1
    mname = f"{NAME}_{key}"; mat = bpy.data.materials.get(mname)
    if not mat:
        img = bpy.data.images.load(os.path.join(SW, png), check_existing=True)
        mat = bpy.data.materials.new(mname); mat.use_nodes = True
        nt = mat.node_tree; tn = nt.nodes.new("ShaderNodeTexImage"); tn.image = img
        nt.links.new(tn.outputs["Color"], nt.nodes["Principled BSDF"].inputs["Base Color"])
        convert_material_to_mtoon1(mat)
        g = mat.vrm_addon_extension.mtoon1; g.enabled = True; mt = g.extensions.vrmc_materials_mtoon
        g.pbr_metallic_roughness.base_color_texture.index.source = img; mt.shade_multiply_texture.index.source = img
        mt.shade_color_factor = shade; mt.shading_toony_factor = 0.8; mt.shading_shift_factor = -0.1
        g.emissive_factor = em; g.extensions.khr_materials_emissive_strength.emissive_strength = 1.0
        mt.parametric_rim_color_factor = rim; mt.parametric_rim_fresnel_power_factor = 2.5; mt.rim_lighting_mix_factor = 1.0
        if outline:
            mt.outline_width_mode = "worldCoordinates"; mt.outline_width_factor = outline; mt.outline_color_factor = (0.03, 0.01, 0.05)
        g.double_sided = True
    obj.data.materials.clear(); obj.data.materials.append(mat)

# ---------------------------------------------------------------- main steps
def main():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    log("import", bpy.ops.import_scene.vrm(filepath=BASE))
    rig = [o for o in bpy.data.objects if o.type == "ARMATURE"][0]
    face = bpy.data.objects["Face"]; body = bpy.data.objects["Body"]
    hairs = [o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("Hair")]
    B = lambda n: rig.matrix_world @ rig.data.bones[n].head_local
    head = B("J_Bip_C_Head"); eyeL, eyeR = B("J_Adj_L_FaceEye"), B("J_Adj_R_FaceEye")
    FWD = -1 if eyeL.y < head.y else 1
    log("head", tuple(round(x, 3) for x in head), "eyes", tuple(round(x, 3) for x in eyeL), "facing", FWD)

    # --- recolour
    recolor(["_HAIR"], gradient, dark=CFG["hair"][0], light=CFG["hair"][1], gamma=0.9)
    recolor(["Tops", "Onepice", "Accessory"], gradient, dark=CFG["top"][0], light=CFG["top"][1])
    recolor(["Bottoms", "Shoes"], gradient, dark=CFG["bottom"][0], light=CFG["bottom"][1])
    # glowing violet iris
    for m in mats_with(["EyeIris"]):
        a = img_np(tex_of(m)); out = gradient(a, (0.10, 0.02, 0.24), (0.78, 0.55, 1.0), gamma=0.8)
        im = save_np(out, "iris"); set_tex(m, im)
        g = m.vrm_addon_extension.mtoon1; g.emissive_texture.index.source = im
        g.emissive_factor = (0.50, 0.32, 1.0); g.extensions.khr_materials_emissive_strength.emissive_strength = 1.0
        g.extensions.vrmc_materials_mtoon.shade_color_factor = (0.5, 0.35, 0.8)
    # pale cool skin
    for m in mats_with(["_SKIN"]):
        src = tex_of(m); a = img_np(src); l = lum(a)[..., None]
        a[..., :3] = (a[..., :3] * 0.6 + l * 0.4) * np.array((0.84, 0.82, 0.88))
        m["_nyx_np"] = 1; m.vrm_addon_extension.mtoon1.extensions.vrmc_materials_mtoon.shade_color_factor = (0.72, 0.62, 0.80)
        set_tex(m, save_np(a, src.name))
    # dark lipstick (mouth texture: darken the lip colour band)
    for m in mats_with(["FaceMouth"]):
        a = img_np(tex_of(m)); sat = a[..., :3].max(-1) - a[..., :3].min(-1)
        lip = ((a[..., 0] > a[..., 2] + 0.08) & (sat > 0.12))[..., None]
        a[..., :3] = np.where(lip, np.array((0.07, 0.03, 0.09)) * (0.6 + lum(a)[..., None]), a[..., :3])
        set_tex(m, save_np(a, "mouth"))

    paint_streaks(face, eyeL, eyeR, FWD)
    extra = []
    if "headphones" in CFG["acc"]: extra += add_headphones(rig, hairs, head, eyeL, FWD)
    if "horns" in CFG["acc"]: extra += add_horns(rig, hairs, head, eyeL, FWD)
    extra += add_choker(rig, body, FWD)
    setup_vrm1(rig, face, eyeL, eyeR)
    set_active(rig)
    res = bpy.ops.export_scene.vrm(filepath=OUT, armature_object_name=rig.name, ignore_warning=True)
    log("export", res, os.path.getsize(OUT) if os.path.exists(OUT) else "MISSING")

def set_active(o):
    if bpy.context.object and bpy.context.object.mode != "OBJECT": bpy.ops.object.mode_set(mode="OBJECT")
    for x in bpy.context.view_layer.objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o

def paint_streaks(face, eyeL, eyeR, FWD):
    """Raycast face-skin triangles -> UV -> paint dark drip streaks below each eye into the face skin texture."""
    from mathutils.bvhtree import BVHTree
    from mathutils.geometry import barycentric_transform
    me = face.data; me.calc_loop_triangles(); mw = face.matrix_world
    skin_idx = [i for i, m in enumerate(me.materials) if m and m.name.endswith("Face_00_SKIN")]
    if not skin_idx: log("no face skin"); return
    mat = me.materials[skin_idx[0]]; img = tex_of(mat); px = img_np(img); H, W = px.shape[:2]
    V = [mw @ v.co for v in me.vertices]; uvl = me.uv_layers.active.data
    tris = [t for t in me.loop_triangles if t.material_index in skin_idx]
    bvh = BVHTree.FromPolygons(V, [tuple(t.vertices) for t in tris])
    fwd = Vector((0, -FWD, 0))
    def uv_at(p):
        hit, n, i, d = bvh.ray_cast(p - fwd * 0.2, fwd, 0.4)
        if hit is None: return None
        t = tris[i]; a, b, c = (V[k] for k in t.vertices); ua, ub, uc = (Vector((*uvl[l].uv, 0)) for l in t.loops)
        return barycentric_transform(hit, a, b, c, ua, ub, uc)
    u0, u1 = uv_at(eyeL + Vector((0, 0, -0.03))), uv_at(eyeL + Vector((0, 0, -0.04)))
    ppm = (u1 - u0).length * H / 0.01 * 1.0 if (u0 and u1) else 4000
    def stamp(uv, r, col, alpha):
        cx, cy = uv.x * W, uv.y * H; R = int(r) + 2
        x0, x1, y0, y1 = max(0, int(cx) - R), min(W, int(cx) + R + 1), max(0, int(cy) - R), min(H, int(cy) + R + 1)
        if x0 >= x1 or y0 >= y1: return
        yy, xx = np.mgrid[y0:y1, x0:x1]; d = np.hypot(xx - cx, yy - cy)
        al = (np.clip((r - d) / max(r * 0.5, 1.0), 0, 1) * alpha)[..., None]
        px[y0:y1, x0:x1, :3] = px[y0:y1, x0:x1, :3] * (1 - al) + np.array(col) * al
    # find the lower lid: first point below the eye centre that hits skin close to the front of the face
    n = 0
    for E in (eyeL, eyeR):
        side = 1 if E.x > 0 else -1
        z0 = None
        for k in range(40):
            p = E + Vector((0, 0, -0.008 - k * 0.0008)); uv = uv_at(p)
            if uv: z0 = p.z; break
        if z0 is None: continue
        for j, (ox, ln) in enumerate(CFG["streaks"]):
            for i in range(60):
                t = i / 59; p = Vector((E.x + side * ox + 0.0010 * math.sin(t * 9 + j), E.y, z0 - 0.002 - ln * t))
                uv = uv_at(p)
                if uv: stamp(uv, (0.0011 * (1 - t) + 0.00035) * ppm, (0.05, 0.01, 0.07), 0.85 * (1 - 0.55 * t)); n += 1
    set_tex(mat, save_np(px, "face_paint"))
    log("streaks", n, "ppm", round(ppm))

def hair_pts(hairs): return [o.matrix_world @ v.co for o in hairs for v in o.data.vertices]

def add_headphones(rig, hairs, head, eye, FWD):
    hv = hair_pts(hairs); ez = eye.z - 0.012; ey = head.y + 0.005
    near = sorted(abs(p.x) for p in hv if abs(p.z - ez) < 0.015 and abs(p.y - ey) < 0.02)
    half = (near[int(len(near) * 0.92)] if near else 0.08) + 0.002
    top = max(p.z for p in hv if abs(p.x) < 0.02 and abs(p.y - ey) < 0.03)
    depth, R = 0.026, 0.040; cups, rings, band = [], [], []
    for s in (1, -1):
        x0, x1 = s * half, s * (half + depth)
        cups.append(tube([Vector((x0, ey, ez)), Vector((x0 + s * depth * 0.5, ey, ez)), Vector((x1, ey, ez))], [R * 0.9, R, R * 0.9], seg=28))
        # neon ring on the outer face + a second ring tilted forward so it reads from the front
        ring = [Vector((x1 + s * 0.002, ey + 0.033 * math.cos(2 * math.pi * k / 48), ez + 0.033 * math.sin(2 * math.pi * k / 48))) for k in range(48)]
        rings.append(tube(ring, [0.0055] * 48, seg=10, closed=True))
        rim = [Vector((x0 + s * depth * 0.5 + s * 0.0, ey + (R + 0.002) * math.cos(2 * math.pi * k / 56), ez + (R + 0.002) * math.sin(2 * math.pi * k / 56))) for k in range(56)]
        rings.append(tube(rim, [0.0035] * 56, seg=8, closed=True))
    A, Bv = half + depth * 0.5, top - ez + 0.012
    arc = [Vector((A * math.cos(math.pi * i / 32), ey + 0.004, ez + 0.02 + (Bv - 0.02) * math.sin(math.pi * i / 32))) for i in range(33)]
    band.append(tube(arc, [0.0075] * 33, seg=12))
    band.append(tube([Vector((half + depth * 0.6, ey + 0.012, ez + R * 0.6)), Vector((half + depth * 0.65, ey + 0.022, ez + R + 0.05))], [0.003, 0.002], seg=8))
    o1 = new_mesh("headphones", *merge(*cups, *band), rig, "J_Bip_C_Head"); flat_mtoon(o1, "leather", "leather.png", (0.01, 0.005, 0.015))
    o2 = new_mesh("headphone_rings", *merge(*rings), rig, "J_Bip_C_Head"); flat_mtoon(o2, "neon", "violet.png", VIOLET, em=VIOLET, outline=0)
    log("headphones half", round(half, 3), "z", round(ez, 3), "top", round(top, 3))
    return [o1, o2]

def add_horns(rig, hairs, head, eye, FWD):
    hv = hair_pts(hairs); f = FWD; parts = []
    for s in (1, -1):
        bx = s * 0.040; by = eye.y - f * 0.0 + 0.02 * -f * -1
        cand = [p for p in hv if abs(p.x - bx) < 0.012 and abs(p.y - (head.y + f * 0.02)) < 0.02]
        bz = (max(p.z for p in cand) if cand else head.z + 0.17) - 0.006
        by = head.y + f * 0.02; path, radii = [], []
        for i in range(18):
            t = i / 17
            path.append(Vector((bx + s * (0.020 * math.sin(math.pi * 0.9 * t) - 0.006 * t ** 3), by - f * (0.030 * t - 0.022 * t ** 3), bz + 0.085 * t - 0.014 * t * t)))
            radii.append(0.013 * (1 - t) ** 0.85 + 0.0007)
        parts.append(tube(path, radii, seg=16, cap1=False))
    o = new_mesh("horns", *merge(*parts), rig, "J_Bip_C_Head"); flat_mtoon(o, "horn", "horn.png", (0.01, 0.005, 0.015))
    log("horns z", round(bz, 3)); return [o]

def add_choker(rig, body, FWD):
    """Closed leather band around the neck (rays towards the neck axis against the body mesh) + O-ring."""
    from mathutils.bvhtree import BVHTree
    neck = rig.data.bones["J_Bip_C_Neck"]; a = rig.matrix_world @ neck.head_local; b = rig.matrix_world @ neck.tail_local
    c = a.lerp(b, 0.45); mw = body.matrix_world; me = body.data; me.calc_loop_triangles()
    V = [mw @ v.co for v in me.vertices]
    skin = [i for i, m in enumerate(me.materials) if m and "Body_00_SKIN" in m.name]
    T = [tuple(t.vertices) for t in me.loop_triangles if t.material_index in skin and all(abs(V[k].z - c.z) < 0.05 for k in t.vertices)]
    bvh = BVHTree.FromPolygons(V, T); P = []
    for k in range(64):
        ang = 2 * math.pi * k / 64; d = Vector((math.sin(ang), math.cos(ang), 0))
        h, n, i, dist = bvh.ray_cast(Vector((c.x, c.y, c.z)) + d * 0.3, -d, 0.6)
        if h: P.append(h + (h - Vector((c.x, c.y, c.z))).normalized() * 0.003)
    if len(P) < 8: log("choker: few hits", len(P)); return []
    path = P; v, f = [], []
    for i in range(len(path)):
        p = path[i]; out = (p - Vector((c.x, c.y, p.z))).normalized()
        v += [p + Vector((0, 0, -0.009)), p + Vector((0, 0, 0.009)), p + Vector((0, 0, 0.009)) - out * 0.002, p + Vector((0, 0, -0.009)) - out * 0.002]
    n = len(path)
    for i in range(n):
        j = (i + 1) % n; a0, b0 = i * 4, j * 4
        f += [(a0, a0 + 1, b0 + 1, b0), (a0 + 1, a0 + 2, b0 + 2, b0 + 1), (a0 + 2, a0 + 3, b0 + 3, b0 + 2), (a0 + 3, a0, b0, b0 + 3)]
    o = new_mesh("choker", v, f, rig, "J_Bip_C_Neck"); flat_mtoon(o, "leather", "leather.png", (0.01, 0.005, 0.015))
    front = min(path, key=lambda p: p.y * -FWD * -1) if FWD > 0 else min(path, key=lambda p: p.y)
    ctr = front + Vector((0, FWD * 0.005, -0.014))
    ring = [ctr + Vector((0.008 * math.cos(2 * math.pi * k / 32), 0, 0.008 * math.sin(2 * math.pi * k / 32))) for k in range(32)]
    r = new_mesh("choker_ring", *tube(ring, [0.0017] * 32, seg=8, closed=True), rig, "J_Bip_C_Neck"); flat_mtoon(r, "metal", "metal.png", (0.2, 0.18, 0.25))
    log("choker hits", n, "z", round(c.z, 3)); return [o, r]

def setup_vrm1(rig, face, eyeL, eyeR):
    ext = rig.data.vrm_addon_extension; v0 = ext.vrm0
    ext.spec_version = "1.0"; set_active(rig)
    log("humanoid", bpy.ops.vrm.assign_vrm1_humanoid_human_bones_automatically(armature_object_name=rig.name))
    hb = ext.vrm1.humanoid.human_bones
    log("bones", {k: getattr(hb, k).node.bone_name for k in ("hips", "head", "left_eye", "right_eye", "left_upper_arm", "left_foot")})
    ext.vrm1.humanoid.pose = "autoPose"
    m = ext.vrm1.meta; m.vrm_name = NAME; m.version = "2.0.0"
    while len(m.authors): m.authors.remove(0)
    m.authors.add().value = "Bentropie"
    m.copyright_information = f"Base model: {CFG['base_title']} by VRoid Project / pixiv Inc., CC0 1.0 ({CFG['base_url']}). Recolours, make-up, headphones, horns, choker: build_nyx_vroid.py."
    m.avatar_permission = "everyone"; m.commercial_usage = "corporation"; m.credit_notation = "required"
    m.allow_redistribution = True; m.modification = "allowModification"
    m.allow_excessively_violent_usage = False; m.allow_excessively_sexual_usage = False
    m.allow_political_or_religious_usage = False; m.allow_antisocial_or_hate_usage = False
    m.other_license_url = "https://creativecommons.org/publicdomain/zero/1.0/"
    while len(m.references): m.references.remove(0)
    m.references.add().value = CFG["base_url"]
    m.third_party_licenses = f"VRoid sample model '{CFG['base_title']}' (pixiv Inc.), CC0 1.0: {CFG['base_url']}"
    # look at
    la = ext.vrm1.look_at; la.type = "bone"
    hw = rig.matrix_world @ rig.data.bones[hb.head.node.bone_name].head_local
    la.offset_from_head_bone = tuple((eyeL + eyeR) / 2 - hw)
    # expressions from VRM0 blend shape groups
    MAP = {"a": "aa", "i": "ih", "u": "ou", "e": "ee", "o": "oh", "blink": "blink", "blink_l": "blink_left", "blink_r": "blink_right",
           "angry": "angry", "fun": "relaxed", "joy": "happy", "sorrow": "sad"}
    ex = ext.vrm1.expressions.preset; done = {}
    for g in v0.blend_shape_master.blend_shape_groups:
        key = MAP.get(g.preset_name) or ("surprised" if g.name.lower() == "surprised" else None)
        if not key: continue
        e = getattr(ex, key)
        while len(e.morph_target_binds): e.morph_target_binds.remove(0)
        for b in g.binds:
            nb = e.morph_target_binds.add(); nb.node.mesh_object_name = b.mesh.mesh_object_name; nb.index = b.index; nb.weight = min(1.0, b.weight)
        e.is_binary = g.is_binary
        if key.startswith("blink"): pass
        elif key in ("happy", "angry", "sad", "relaxed", "surprised"): e.override_blink = "blend"
        done[key] = len(g.binds)
    log("expressions", done)
    # spring bones from VRM0 secondary animation
    sb = ext.spring_bone1; arm = rig.data
    bpy.ops.vrm.add_spring_bone1_collider_group(armature_object_name=rig.name); grp = sb.collider_groups[-1]; grp.vrm_name = "body"
    for bn, r, off in (("J_Bip_C_Head", 0.085, (0, 0.07, 0.0)), ("J_Bip_C_Neck", 0.05, (0, 0.03, 0)), ("J_Bip_C_UpperChest", 0.1, (0, 0.05, 0.02)), ("J_Bip_C_Spine", 0.1, (0, 0.0, 0.0))):
        if bn not in arm.bones: continue
        bpy.ops.vrm.add_spring_bone1_collider(armature_object_name=rig.name)
        c = sb.colliders[-1]; c.node.bone_name = bn; c.shape_type = "Sphere"; c.shape.sphere.radius = r; c.shape.sphere.offset = off
        bpy.ops.vrm.add_spring_bone1_collider_group_collider(armature_object_name=rig.name, collider_group_index=len(sb.collider_groups) - 1)
        grp.colliders[-1].collider_uuid = c.uuid
    nsp = 0
    for bg in v0.secondary_animation.bone_groups:
        for rb in bg.bones:
            root = rb.bone_name
            if root not in arm.bones: continue
            chain = [arm.bones[root]]
            while chain[-1].children: chain.append(chain[-1].children[0])
            bpy.ops.vrm.add_spring_bone1_spring(armature_object_name=rig.name); sp = sb.springs[-1]; sp.vrm_name = root; si = len(sb.springs) - 1
            for bb in chain:
                bpy.ops.vrm.add_spring_bone1_spring_joint(armature_object_name=rig.name, spring_index=si); j = sp.joints[-1]
                j.node.bone_name = bb.name; j.stiffness = bg.stiffiness; j.gravity_power = bg.gravity_power; j.drag_force = bg.drag_force; j.hit_radius = bg.hit_radius
            bpy.ops.vrm.add_spring_bone1_spring_collider_group(armature_object_name=rig.name, spring_index=si); sp.collider_groups[-1].collider_group_uuid = grp.uuid
            nsp += 1
    log("springs", nsp)

try:
    main()
except Exception:
    log("FATAL\n" + traceback.format_exc()); sys.exit(1)
finally:
    open(OUT.replace(".vrm", ".build.log"), "w").write("\n".join(LOG) + "\n")
