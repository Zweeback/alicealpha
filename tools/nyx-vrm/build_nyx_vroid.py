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
            outfit=dict(top=(0.40, 0.40, 0.45), seam=(0.12, 0.12, 0.14), legs="pants", jacket=False), hairfx=None, makeup="ring", smirk=1, face={"Fcl_EYE_Surprised": 0.10, "Fcl_BRW_Angry": 0.12, "Fcl_MTH_Smirk": 0.35},
            base_title="Sendagaya Shibu (β Ver AvatarSample_1)", base_url="https://vroid.pixiv.help/hc/en-us/articles/360012381793"),
  "B": dict(name="Nyx-B", hair=((0.004, 0.003, 0.008), (0.14, 0.11, 0.18)), top=((0.01, 0.01, 0.015), (0.10, 0.09, 0.12)),
            bottom=((0.01, 0.01, 0.015), (0.09, 0.08, 0.11)), acc=[], streaks=[],
            outfit=dict(top=(0.045, 0.045, 0.055), seam=(0.22, 0.22, 0.26), legs="pants", jacket=True), hairfx="messy",
            makeup="wing", smirk=-1,
            face={"Fcl_BRW_Angry": 0.75, "Fcl_EYE_Angry": 0.20, "Fcl_EYE_Surprised": 0.14, "Fcl_MTH_Smirk": 0.65},
            base_title="Sendagaya Shino", base_url="https://vroid.pixiv.help/hc/en-us/articles/360013482714"),
  "C": dict(name="Nyx-C", hair=((0.22, 0.01, 0.03), (0.90, 0.12, 0.16)), top=((0.01, 0.01, 0.015), (0.10, 0.09, 0.12)),
            bottom=((0.01, 0.01, 0.015), (0.09, 0.08, 0.11)), acc=["horns"], streaks=[],
            outfit=dict(top=(0.045, 0.045, 0.055), seam=(0.22, 0.22, 0.26), legs="shorts", jacket=False), hairfx="wavy",
            makeup="smoke", smirk=1,
            face={"Fcl_BRW_Fun": 0.50, "Fcl_BRW_Angry": 0.12, "Fcl_EYE_Surprised": 0.18, "Fcl_MTH_Smirk": 0.55},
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
def flat_mtoon(obj, key, png, shade, em=(0, 0, 0), outline=0.0008, rim=(0.15, 0.06, 0.3), rim_power=2.5, img=None):
    from bl_ext.user_default.vrm.editor.mtoon1.property_group import convert_material_to_mtoon1
    mname = f"{NAME}_{key}"; mat = bpy.data.materials.get(mname)
    if not mat:
        img = img or bpy.data.images.load(os.path.join(SW, png), check_existing=True)
        mat = bpy.data.materials.new(mname); mat.use_nodes = True
        nt = mat.node_tree; tn = nt.nodes.new("ShaderNodeTexImage"); tn.image = img
        nt.links.new(tn.outputs["Color"], nt.nodes["Principled BSDF"].inputs["Base Color"])
        convert_material_to_mtoon1(mat)
        g = mat.vrm_addon_extension.mtoon1; g.enabled = True; mt = g.extensions.vrmc_materials_mtoon
        g.pbr_metallic_roughness.base_color_texture.index.source = img; mt.shade_multiply_texture.index.source = img
        mt.shade_color_factor = shade; mt.shading_toony_factor = 0.8; mt.shading_shift_factor = -0.1
        g.emissive_factor = em; g.extensions.khr_materials_emissive_strength.emissive_strength = 1.0
        mt.parametric_rim_color_factor = rim; mt.parametric_rim_fresnel_power_factor = rim_power; mt.parametric_rim_lift_factor = 0.0; mt.rim_lighting_mix_factor = 1.0
        if outline:
            mt.outline_width_mode = "worldCoordinates"; mt.outline_width_factor = outline; mt.outline_color_factor = (0.03, 0.01, 0.05)
        g.double_sided = True
    obj.data.materials.clear(); obj.data.materials.append(mat)

# ---------------------------------------------------------------- v5: closer to the reference (brows, hair strands, eyes, skin normal, eye scale)
V5 = {"A": dict(brow=((0.20, 0.19, 0.24), (0.58, 0.56, 0.64)), strand=(0.92, 0.91, 0.97), iris_scale=0.84, strands=14),
      "B": dict(brow=((0.01, 0.008, 0.015), (0.16, 0.13, 0.20)), strand=(0.10, 0.08, 0.13), iris_scale=0.86, strands=10),
      "C": dict(brow=((0.45, 0.04, 0.07), (0.88, 0.12, 0.16)), strand=(0.75, 0.08, 0.12), iris_scale=0.86, strands=10)}[VAR]

def v5_brows():
    for m in mats_with(["FaceBrow"]):
        a = img_np(tex_of(m)); out = gradient(a, *V5["brow"], gamma=1.0); set_tex(m, save_np(out, "brow"))
    log("v5 brows recoloured to hair tone")

def v5_hair_strands():
    rng = np.random.default_rng(7); done = {}
    for m in mats_with(["_HAIR"]):
        src = tex_of(m)
        if not src or src.name in done: 
            if src: set_tex(m, done[src.name])
            continue
        a = img_np(src); H, W = a.shape[:2]
        col = np.interp(np.arange(W), np.arange(0, W, 1), rng.random(W))                  # 1px strands
        col2 = np_box(rng.random((1, W // 3 + 2)), 1)[0]; col2 = np.interp(np.arange(W), np.linspace(0, W - 1, col2.size), col2)
        yv = np_box(rng.random((H // 64 + 2, W)), 1); yv = yv[np.clip((np.arange(H) * (yv.shape[0] - 1) / H).astype(int), 0, yv.shape[0] - 1)]
        s = 0.45 * col[None, :] + 0.35 * col2[None, :] + 0.20 * yv
        s = np_box(s, 1) * 0.0 + s                                                          # keep crisp
        f = 0.80 + 0.34 * s                                                                  # dark gaps between strands + bright strands
        hi = (col[None, :] > 0.93) * (0.5 + 0.5 * yv) * 0.18                                 # sparse bright single hairs
        a[..., :3] = np.clip(a[..., :3] * f[..., None] + hi[..., None], 0, 1)
        img = save_np(a, src.name + "_v5"); done[src.name] = img; set_tex(m, img)
    log("v5 hair strand texture", list(done))

def v5_iris():
    for m in mats_with(["EyeIris"]):
        a = img_np(tex_of(m)); H, W = a.shape[:2]; alpha = a[..., 3]
        rgb = np.zeros((H, W, 3), np.float32); em = np.zeros((H, W, 3), np.float32)
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); rng = np.random.default_rng(3)
        for x0, x1 in ((0, W // 2), (W // 2, W)):
            msk = alpha[:, x0:x1] > 0.3
            if not msk.any(): continue
            ys, xs = np.nonzero(msk); xs = xs + x0
            cx, cy = xs.mean(), ys.mean(); rx, ry = (xs.max() - xs.min()) / 2 + 1, (ys.max() - ys.min()) / 2 + 1
            sl = (slice(None), slice(x0, x1))
            dx, dy = (xx[sl] - cx) / rx, (yy[sl] - cy) / ry; r = np.hypot(dx, dy); th = np.arctan2(dy, dx)
            bins = np_box(rng.random((1, 360)), 1)[0]; fine = rng.random(1440)
            fib = 0.6 * np.interp(th, np.linspace(-np.pi, np.pi, 360), bins) + 0.4 * np.interp(th, np.linspace(-np.pi, np.pi, 1440), fine)
            fib = 0.70 + 0.6 * fib * (0.6 + 0.4 * np.sin(r * 30 + th * 3))
            t = np.clip((r - 0.25) / 0.65, 0, 1)[..., None]
            inner, outer = np.array((0.62, 0.30, 0.95)), np.array((0.22, 0.05, 0.50))
            c = (inner * (1 - t) + outer * t) * fib[..., None]
            c = np.where((r > 0.86)[..., None], c * np.clip(1 - (r[..., None] - 0.86) * 5, 0.15, 1), c)       # dark limbal ring
            c = np.where((r < 0.25)[..., None], np.array((0.03, 0.0, 0.06)), c)                              # pupil
            ring = np.exp(-((r - 0.33) / 0.07) ** 2)[..., None] * np.array((0.16, 0.06, 0.22))                # bright pupil edge
            c = c + ring
            cl = 0.9 * np.exp(-(((dx + 0.28) ** 2 + (dy - 0.36) ** 2) / 0.006)) + 0.4 * np.exp(-(((dx - 0.24) ** 2 + (dy + 0.28) ** 2) / 0.0015))
            c = np.clip(c + cl[..., None], 0, 1)
            e = c * 0.55 * fib[..., None] * np.clip(t * 1.3, 0.3, 1)                                     # glow strongest in the outer iris
            e = e + np.exp(-((r - 0.80) / 0.05) ** 2)[..., None] * np.array((0.30, 0.10, 0.60))             # emissive rim
            e = np.where((r < 0.25)[..., None], 0.0, e) + 0.5 * cl[..., None]
            rgb[sl] = c; em[sl] = np.clip(e, 0, 1)
        out = a.copy(); out[..., :3] = rgb; ei = a.copy(); ei[..., :3] = em
        im = save_np(out, "iris_v5"); set_tex(m, im); g = m.vrm_addon_extension.mtoon1
        g.emissive_texture.index.source = save_np(ei, "iris_em_v5"); g.emissive_factor = (1.0, 1.0, 1.0)
    log("v5 iris: fibres, limbal ring, pupil ring, catchlight, emissive rim")

def v5_skin_normals():
    rng = np.random.default_rng(11); done = {}
    for m in mats_with(["_SKIN"]):
        src = tex_of(m); key = (src.size[0], src.size[1])
        if key not in done:
            W, H = min(key[0], 1024), min(key[1], 1024); n0 = rng.random((H, W)).astype(np.float32)
            pores = (n0 > 0.985).astype(np.float32); pores = np_box(pores, 1)
            h = 0.35 * np_box(rng.random((H, W)).astype(np.float32), 2) + 0.45 * np_box(rng.random((H, W)).astype(np.float32), 6) - 0.9 * np_box(pores, 1)
            gx = np.roll(h, -1, 1) - np.roll(h, 1, 1); gy = np.roll(h, -1, 0) - np.roll(h, 1, 0); k = 2.2
            nz = np.ones_like(h); nx, ny = -gx * k, -gy * k; ln = np.sqrt(nx * nx + ny * ny + 1)
            px = np.stack([nx / ln * 0.5 + 0.5, ny / ln * 0.5 + 0.5, nz / ln * 0.5 + 0.5, np.ones_like(h)], -1)
            im = save_np(px, f"skin_normal_{W}"); im.colorspace_settings.name = "Non-Color"; done[key] = im
        g = m.vrm_addon_extension.mtoon1; g.normal_texture.index.source = done[key]; g.normal_texture.scale = 0.3
        mt = g.extensions.vrmc_materials_mtoon; mt.shade_color_factor = (0.62, 0.40, 0.50)     # warmer, SSS-like shadow tint
    log("v5 skin normal maps", [str(k) for k in done])

def v5_eye_scale(face):
    """Smaller iris + highlight (more visible sclera, less anime) - scaled around each eye's iris centre in every shape key."""
    me = face.data; s = V5["iris_scale"]
    idx = {i for i, mm in enumerate(me.materials) if mm and ("EyeIris" in mm.name or "EyeHighlight" in mm.name)}
    vs = sorted({v for p in me.polygons if p.material_index in idx for v in p.vertices})
    if not vs: return
    kb = me.shape_keys.key_blocks; base = kb["Basis"]
    side = {v: (base.data[v].co.x > 0) for v in vs}
    cen = {}
    for sd in (True, False):
        pts = [base.data[v].co for v in vs if side[v] == sd]
        if pts: cen[sd] = sum(pts, Vector()) / len(pts)
    for k in kb:
        for v in vs:
            c = cen[side[v]]; co = k.data[v].co
            k.data[v].co = Vector((c.x + (co.x - c.x) * s, co.y, c.z + (co.z - c.z) * s))
    for v in vs: me.vertices[v].co = base.data[v].co.copy()
    me.update(); log("v5 iris scale", s, "verts", len(vs))

def v5_loose_strands(rig, hairs, head, eye, FWD):
    hv = hair_pts(hairs); rng = np.random.default_rng(5); parts = []
    front = lambda x, z: min((p.y for p in hv if abs(p.x - x) < 0.006 and abs(p.z - z) < 0.006), key=lambda y: y * FWD, default=None)
    n = V5["strands"]
    for i in range(n):
        sd = 1 if i % 2 else -1
        x0 = sd * (0.012 + 0.045 * rng.random()); z0 = eye.z + 0.035 + 0.05 * rng.random()
        y0 = front(x0, z0)
        if y0 is None: continue
        y0 += FWD * 0.004
        ln = 0.06 + 0.07 * rng.random(); drift = sd * (0.008 + 0.025 * rng.random())
        path = []
        for j in range(12):
            t = j / 11
            path.append(Vector((x0 + drift * t ** 1.3 + 0.003 * math.sin(t * 7 + i), y0 + FWD * (0.006 * math.sin(t * math.pi) + 0.004 * t), z0 - ln * t)))
        if abs(path[-1].x) < 0.028 and path[-1].z < eye.z + 0.01: continue        # keep the eyes clear
        parts.append(tube(path, [0.00075 * (1 - 0.7 * t) for t in np.linspace(0, 1, 12)], seg=5))
    if not parts: return []
    a = np.ones((4, 4, 4), np.float32); a[..., :3] = V5["strand"]
    o = new_mesh("loose_strands", *merge(*parts), rig, "J_Bip_C_Head")
    flat_mtoon(o, "strand", None, tuple(c * 0.6 for c in V5["strand"]), outline=0, img=save_np(a, "strand"))
    log("v5 loose strands", len(parts)); return [o]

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
    recolor(["Shoes"], gradient, dark=CFG["bottom"][0], light=CFG["bottom"][1])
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
        a[..., :3] = (a[..., :3] * 0.6 + l * 0.4) * np.array((0.80, 0.66, 0.74))
        m["_nyx_np"] = 1; m.vrm_addon_extension.mtoon1.extensions.vrmc_materials_mtoon.shade_color_factor = (0.50, 0.40, 0.60)
        mt = m.vrm_addon_extension.mtoon1.extensions.vrmc_materials_mtoon; mt.parametric_rim_color_factor = (0.20, 0.15, 0.28); mt.parametric_rim_fresnel_power_factor = 4.5; mt.parametric_rim_lift_factor = 0.0
        set_tex(m, save_np(a, src.name))
    # dark lipstick (mouth texture: darken the lip colour band)
    for m in mats_with(["FaceMouth"]):
        a = img_np(tex_of(m)); sat = a[..., :3].max(-1) - a[..., :3].min(-1)
        lip = ((a[..., 0] > a[..., 2] + 0.08) & (sat > 0.12))[..., None]
        a[..., :3] = np.where(lip, np.array((0.07, 0.03, 0.09)) * (0.6 + lum(a)[..., None]), a[..., :3])
        set_tex(m, save_np(a, "mouth"))

    v5_brows(); v5_hair_strands(); v5_iris()
    paint_streaks(face, eyeL, eyeR, FWD)
    clean_forehead(face, rig, eyeL, FWD)
    v5_skin_normals()
    SMIRK = add_smirk(face, CFG["smirk"]); globals()["SMIRK_KEY"] = SMIRK
    bake_face(face, CFG["face"])
    v5_eye_scale(face)
    if CFG["hairfx"]: deform_hair(hairs, head, eyeL, CFG["hairfx"])
    paint_tattoos(body, rig, FWD)
    extra = build_outfit(rig, body, FWD)
    if "headphones" in CFG["acc"]: extra += add_headphones(rig, hairs, head, eyeL, FWD)
    if "horns" in CFG["acc"]: extra += add_horns(rig, hairs, head, eyeL, FWD)
    extra += add_choker(rig, body, FWD)
    extra += v5_loose_strands(rig, hairs, head, eyeL, FWD)
    log('objects', sorted(o.name for o in bpy.data.objects if o.type == 'MESH'))
    setup_vrm1(rig, face, eyeL, eyeR)
    set_active(rig)
    res = bpy.ops.export_scene.vrm(filepath=OUT, armature_object_name=rig.name, ignore_warning=True)
    log("export", res, os.path.getsize(OUT) if os.path.exists(OUT) else "MISSING")

def np_dilate(mask, it):
    for _ in range(it):
        m = mask.copy()
        m[1:, :] |= mask[:-1, :]; m[:-1, :] |= mask[1:, :]; m[:, 1:] |= mask[:, :-1]; m[:, :-1] |= mask[:, 1:]
        mask = m
    return mask

def np_box(a, r):
    """Separable box blur (edge-padded), 2 passes ~ gaussian."""
    for _ in range(2):
        c = np.cumsum(np.pad(a, ((r + 1, r), (0, 0)), mode="edge"), axis=0); a = (c[2 * r + 1:] - c[:-2 * r - 1]) / (2 * r + 1)
        c = np.cumsum(np.pad(a, ((0, 0), (r + 1, r)), mode="edge"), axis=1); a = (c[:, 2 * r + 1:] - c[:, :-2 * r - 1]) / (2 * r + 1)
    return a

def clean_forehead(face, rig, eye, FWD):
    """Remove the random grime blotches / freckles / scuff strokes from the forehead (above the brows) so it is clean skin.
    Keeps the painted make-up around the eyes (those UVs are below the brow line)."""
    me = face.data; me.calc_loop_triangles(); mw = face.matrix_world
    skin_idx = [i for i, m in enumerate(me.materials) if m and m.name.endswith("Face_00_SKIN")]
    if not skin_idx: log("clean_forehead: no face skin"); return
    mat = me.materials[skin_idx[0]]; img = tex_of(mat); px = img_np(img).copy(); H, W = px.shape[:2]
    uvl = me.uv_layers.active.data
    # rasterise skin triangles into UV space, storing world z and front-ness of each texel
    zbuf = np.full((H, W), np.nan, np.float32); fbuf = np.zeros((H, W), bool)
    for t in me.loop_triangles:
        if t.material_index not in skin_idx: continue
        P = [mw @ me.vertices[k].co for k in t.vertices]; UV = [uvl[l].uv for l in t.loops]
        xs = [u.x * W for u in UV]; ys = [u.y * H for u in UV]
        x0, x1 = max(0, int(min(xs)) - 1), min(W, int(max(xs)) + 2); y0, y1 = max(0, int(min(ys)) - 1), min(H, int(max(ys)) + 2)
        if x1 <= x0 or y1 <= y0: continue
        (ax, ay), (bx, by), (cx, cy) = zip(xs, ys); den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 1e-9: continue
        yy, xx = np.mgrid[y0:y1, x0:x1]; xx = xx + 0.5; yy = yy + 0.5
        w0 = ((by - cy) * (xx - cx) + (cx - bx) * (yy - cy)) / den; w1 = ((cy - ay) * (xx - cx) + (ax - cx) * (yy - cy)) / den; w2 = 1 - w0 - w1
        inside = (w0 >= -0.002) & (w1 >= -0.002) & (w2 >= -0.002)
        z = w0 * P[0].z + w1 * P[1].z + w2 * P[2].z; fy = w0 * P[0].y + w1 * P[1].y + w2 * P[2].y
        zbuf[y0:y1, x0:x1][inside] = z[inside]; fbuf[y0:y1, x0:x1][inside] = ((fy - eye.y) * FWD > 0.0)[inside]
    region = (~np.isnan(zbuf)) & fbuf & (zbuf > eye.z + 0.022)
    region = np_dilate(region, 2)
    # reference = smooth version of the texture (median) -> keeps gradients, removes blotches/strokes
    # robust smooth skin: iterative "bright-biased" blur (dark blotches are ignored when averaging)
    w = region.astype(np.float32); ref = px[..., :3].copy()
    for _ in range(60):
        num = np.stack([np_box(ref[..., c] * w, 10) for c in range(3)], -1); den = np_box(w, 10)[..., None]
        avg = num / np.maximum(den, 1e-4)
        dark = (avg.mean(-1) - ref.mean(-1)) > 0.004
        w = np.where(region & ~dark, 1.0, np.where(region, 0.05, 0.0)).astype(np.float32)
        ref = np.where(region[..., None], avg, ref)
    soft = np.clip(np_box(region.astype(np.float32), 6), 0, 1)[..., None]
    px[..., :3] = px[..., :3] * (1 - soft) + ref * soft
    set_tex(mat, save_np(px, "face_clean"))
    log("clean_forehead region", int(region.sum()))

def paint_tattoos(body, rig, FWD):
    from mathutils.bvhtree import BVHTree
    from mathutils.geometry import barycentric_transform
    me = body.data; me.calc_loop_triangles(); mw = body.matrix_world
    si = [i for i, m in enumerate(me.materials) if m and "SKIN" in m.name]
    if not si: log("no body skin"); return
    mat = me.materials[si[0]]; img = tex_of(mat); px = img_np(img); H, W = px.shape[:2]
    V = [mw @ v.co for v in me.vertices]; uvl = me.uv_layers.active.data
    tris = [t for t in me.loop_triangles if t.material_index in si]
    bvh = BVHTree.FromPolygons(V, [tuple(t.vertices) for t in tris])
    def uv_at(o, d):
        hit, nn, i, dd = bvh.ray_cast(o, d, 0.2)
        if hit is None: return None
        t = tris[i]; a, b, c = (V[k] for k in t.vertices); ua, ub, uc = (Vector((*uvl[l].uv, 0)) for l in t.loops)
        return barycentric_transform(hit, a, b, c, ua, ub, uc)
    def stamp(uv, r, col=(0.05, 0.02, 0.07), alpha=0.9):
        cx, cy = uv.x * W, uv.y * H; R = int(r) + 2
        x0, x1, y0, y1 = max(0, int(cx) - R), min(W, int(cx) + R + 1), max(0, int(cy) - R), min(H, int(cy) + R + 1)
        if x0 >= x1 or y0 >= y1: return
        yy, xx = np.mgrid[y0:y1, x0:x1]; d = np.hypot(xx - cx, yy - cy)
        al = (np.clip((r - d) / max(r * 0.4, 1.0), 0, 1) * alpha)[..., None]
        px[y0:y1, x0:x1, :3] = px[y0:y1, x0:x1, :3] * (1 - al) + np.array(col) * al
    B = lambda n: rig.matrix_world @ rig.data.bones[n].head_local
    n = 0
    def cyl(p0, p1, t, th, R=0.09):
        ax = (p1 - p0).normalized(); u = ax.cross(Vector((1, 0, 0))).normalized(); v = ax.cross(u)
        c = p0.lerp(p1, t); d = u * math.cos(th) + v * math.sin(th)
        return uv_at(c + d * R, -d)
    for S in ("L", "R"):
        e, w = B(f"J_Bip_{S}_LowerArm"), B(f"J_Bip_{S}_Hand")
        a0 = cyl(e, w, 0.5, 0.0); a1 = cyl(e, w, 0.6, 0.0)
        ppm = ((a1 - a0).length * H / ((w - e).length * 0.1)) if (a0 and a1) else 3000
        for tb in (0.16, 0.22, 0.86):           # bands
            for k in range(72):
                uv = cyl(e, w, tb, 2 * math.pi * k / 72)
                if uv: stamp(uv, 0.0016 * ppm); n += 1
        for k in range(140):                    # thorn vine around the forearm
            t = 0.28 + 0.52 * k / 139; th = 9.0 * t * math.pi
            uv = cyl(e, w, t, th)
            if uv: stamp(uv, 0.0012 * ppm); n += 1
            if k % 9 == 4:
                for q in range(5):
                    uv = cyl(e, w, t + 0.004 * q, th + 0.12 * q)
                    if uv: stamp(uv, (0.0016 - 0.0003 * q) * ppm); n += 1
        for k in range(10):                     # cyber glyph dashes
            for q in range(4):
                uv = cyl(e, w, 0.3 + k * 0.05 + q * 0.008, math.pi * (0.5 if S == "L" else 1.5))
                if uv and k % 3 != 1: stamp(uv, 0.0011 * ppm); n += 1
    nk, hd = B("J_Bip_C_Neck"), B("J_Bip_C_Head")
    a0 = cyl(nk, hd, 0.3, 0.0, 0.12); a1 = cyl(nk, hd, 0.4, 0.0, 0.12)
    ppm = ((a1 - a0).length * H / ((hd - nk).length * 0.1)) if (a0 and a1) else 3000
    for s in (1, -1):                           # side-of-neck sigils
        for k in range(40):
            t = 0.05 + 0.75 * k / 39; th = s * (1.9 + 0.25 * math.sin(t * 14))
            uv = cyl(nk, hd, t, th, 0.12)
            if uv: stamp(uv, 0.0011 * ppm); n += 1
        for q in range(6):
            uv = cyl(nk, hd, 0.55, s * (1.7 + 0.09 * q), 0.12)
            if uv: stamp(uv, 0.0013 * ppm); n += 1
    grime_np(px, 5, 1.1); set_tex(mat, save_np(px, "body_tattoo"))
    log("tattoo stamps", n)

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
        mk = CFG["makeup"]
        if mk == "smoke":          # red-violet smoky eye
            for k in range(130):
                a = 2 * math.pi * k / 130
                for rr, al, rad, col in ((0.0118, 0.16, 0.0030, (0.45, 0.04, 0.30)), (0.0098, 0.45, 0.0015, (0.10, 0.01, 0.09))):   # v5: tight lid shadow + crisp liner (no smear)
                    if math.sin(a) < 0.15: continue   # upper lid only (a full ring read as a drawn circle)
                    up = 1.35 if math.sin(a) > 0 else 0.8
                    p = Vector((E.x + side * math.cos(a) * rr * 1.1, E.y, E.z + 0.001 + math.sin(a) * rr * up)); uv = uv_at(p)
                    if uv: stamp(uv, rad * ppm, col, al); n += 1
        elif mk == "wing":         # crisp black wing liner + lash line
            for k in range(60):
                a = math.pi * (0.06 + 0.88 * k / 59); p = Vector((E.x + side * math.cos(a) * 0.0104, E.y, E.z + 0.0012 + math.sin(a) * 0.0090)); uv = uv_at(p)
                if uv: stamp(uv, 0.0015 * ppm, (0.008, 0.004, 0.012), 0.95); n += 1
            for i in range(36):
                t = i / 35; p = Vector((E.x + side * (0.0100 + 0.0230 * t), E.y, E.z + 0.0030 + 0.0125 * t)); uv = uv_at(p)
                if uv: stamp(uv, (0.0019 * (1 - t) + 0.0005) * ppm, (0.008, 0.004, 0.012), 0.97); n += 1
            for k in range(30):
                a = -math.pi * (0.12 + 0.76 * k / 29); p = Vector((E.x + side * math.cos(a) * 0.0102, E.y, E.z + 0.0012 + math.sin(a) * 0.0085)); uv = uv_at(p)
                pass   # v5: lower lash line removed (read as a scribble under the eye)
            # v5: soft 4 mm halo removed (read as a smear)
        else:
            for k in range(90):
                a = math.pi * (0.05 + 0.9 * k / 89) if k % 2 else -math.pi * (0.15 + 0.7 * k / 89)
                for rr, al, rad in ((0.0105, 0.16, 0.0042), (0.0125, 0.10, 0.0055)):
                    p = Vector((E.x + side * math.cos(a) * rr * 1.05, E.y, E.z + 0.001 + math.sin(a) * rr * 0.8)); uv = uv_at(p)
                    if uv: stamp(uv, rad * ppm, (0.035, 0.008, 0.05), al); n += 1
        for j, (ox, ln) in enumerate(CFG["streaks"]):
            for i in range(60):
                t = i / 59; p = Vector((E.x + side * ox + 0.0010 * math.sin(t * 9 + j), E.y, z0 - 0.002 - ln * t))
                uv = uv_at(p)
                if uv: stamp(uv, (0.0007 * (1 - t) + 0.00030) * ppm, (0.05, 0.01, 0.07), 0.70 * (1 - 0.55 * t)); n += 1
    grime_np(px, 9, 0.6, freckles=True); set_tex(mat, save_np(px, "face_paint"))
    log("streaks", n, "ppm", round(ppm))


# ---------------------------------------------------------------- v3: face, hair, outfit
def add_smirk(face, side):
    """New shape key Fcl_MTH_Smirk = VRoid MTH_Fun, but strong only on one side of the mouth (one corner up)."""
    kb = face.data.shape_keys.key_blocks; n = len(face.data.vertices)
    B0 = np.empty(n * 3, np.float32); kb["Basis"].data.foreach_get("co", B0)
    k = next(x for x in kb if x.name.endswith("Fcl_MTH_Fun")); K = np.empty(n * 3, np.float32); k.data.foreach_get("co", K)
    mw = face.matrix_world; xs = np.array([(mw @ v.co).x for v in face.data.vertices], np.float32)
    t = np.clip(xs * side / 0.014 + 0.5, 0, 1); m = 0.10 + 0.90 * (t * t * (3 - 2 * t))
    nk = face.shape_key_add(name=k.name.replace("Fcl_MTH_Fun", "Fcl_MTH_Smirk"), from_mix=False)
    nk.data.foreach_set("co", B0 + (K - B0) * np.repeat(m, 3)); face.data.update()
    log("smirk key", nk.name, "side", side)
    return nk.name

def bake_face(face, mix):
    """Permanently blend a little of some VRoid face keys into the neutral (and every key) -> distinct resting faces."""
    kb = face.data.shape_keys.key_blocks if face.data.shape_keys else None
    if not kb or not mix: return
    base = kb["Basis"]; n = len(face.data.vertices)
    B0 = np.empty(n * 3, np.float32); base.data.foreach_get("co", B0)
    delta = np.zeros_like(B0)
    for short, w in mix.items():
        k = next((x for x in kb if x.name.endswith(short)), None)
        if not k or not w: continue
        K = np.empty(n * 3, np.float32); k.data.foreach_get("co", K); delta += (K - B0) * w
    for k in kb:
        K = np.empty(n * 3, np.float32); k.data.foreach_get("co", K); k.data.foreach_set("co", K + delta)
    face.data.vertices.foreach_set("co", B0 + delta); face.data.update()
    log("face baked", mix)

def deform_hair(hairs, head, eye, mode):
    from mathutils import noise
    top = eye.z; n = 0
    for o in hairs:
        mw = o.matrix_world; inv = mw.inverted()
        for v in o.data.vertices:
            p = mw @ v.co; drop = top - p.z
            if drop <= 0: continue
            f = min(1.0, drop / 0.10)
            r = Vector((p.x - head.x, p.y - head.y, 0));
            if r.length < 1e-4: continue
            r.normalize(); ang = math.atan2(r.y, r.x)
            if mode == "wavy":
                off = r * (0.013 * f * math.sin(drop * 2 * math.pi / 0.075 + ang * 3.0)) + Vector((-r.y, r.x, 0)) * (0.006 * f * math.cos(drop * 2 * math.pi / 0.075 + ang * 3.0))
            else:
                nv = noise.noise_vector(p * 18.0); off = Vector((nv.x, nv.y, nv.z * 0.4)) * (0.016 * f) + r * (0.006 * f * (noise.noise(p * 40.0) + 0.3))
            v.co = inv @ (p + off); n += 1
        o.data.update()
    log("hair", mode, "verts moved", n)

def bone_class(n):
    if any(k in n for k in ("Hand", "Index", "Thumb", "Middle", "Ring", "Little")): return "hand"
    if "Arm" in n or "Shoulder" in n: return "arm"
    if any(k in n for k in ("Spine", "Chest", "Bust")): return "torso"
    if "Hips" in n: return "hips"
    if "Leg" in n or "Skirt" in n: return "leg"
    if "Neck" in n: return "neck"
    if "Foot" in n or "Toe" in n: return "foot"
    return "other"

def dominant(o):
    """Per vertex: class of the bone with the biggest weight (twist/secondary J_Sec_* bones count with their limb)."""
    gi = {g.index: g.name for g in o.vertex_groups}; out = []
    for v in o.data.vertices:
        gs = [(x.weight, gi[x.group]) for x in v.groups if x.weight > 0]
        out.append(bone_class(max(gs)[1]) if gs else "")
    return out

def garment(body, name, pick, offset, thick=0.0, smooth=None, hem_z=None, post=None):
    """Copy the body skin faces chosen by pick(center, bones) and push them out along the normals (keeps UVs + skin weights)."""
    o = body.copy(); o.data = body.data.copy(); o.name = name; bpy.context.collection.objects.link(o)
    dom = dominant(o); mw = o.matrix_world; me = o.data
    b = bmesh.new(); b.from_mesh(me); b.faces.ensure_lookup_table()
    kill = [f for f in b.faces if not ("SKIN" in me.materials[f.material_index].name and pick(mw @ f.calc_center_median(), {dom[v.index] for v in f.verts}))]
    bmesh.ops.delete(b, geom=kill, context="FACES")
    for v in b.verts: v.co += v.normal * offset
    if smooth:                       # soften the crotch / seat area with a smooth falloff (no hard selection edge -> no V seam)
        z0, z1, cx = smooth
        zc, zh, cxx = (z0 + z1) / 2, (z1 - z0) / 2, cx
        def wgt(p):
            wx = 1 - min(1.0, max(0.0, (abs(p.x) - cxx * 0.55) / (cxx * 1.45))); wz = 1 - min(1.0, max(0.0, (abs(p.z - zc) - zh * 0.5) / (zh * 1.1)))
            wx, wz = wx * wx * (3 - 2 * wx), wz * wz * (3 - 2 * wz); return wx * wz
        sel = [v for v in b.verts if wgt(mw @ v.co) > 0.0]; W = {v.index: wgt(mw @ v.co) for v in sel}; orig = {v.index: v.co.copy() for v in sel}
        for _ in range(24): bmesh.ops.smooth_vert(b, verts=sel, factor=0.8, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        for v in sel:
            w = W[v.index]; v.co = orig[v.index].lerp(v.co, w) + v.normal * 0.006 * w
    if hem_z is not None:            # straighten the lower hem
        for v in b.verts:
            if v.is_boundary and (mw @ v.co).z < hem_z and (mw @ v.co).z > hem_z - 0.06: v.co.z += hem_z - (mw @ v.co).z
    if post: post(b, mw)
    if thick: bmesh.ops.solidify(b, geom=list(b.faces), thickness=thick)
    b.to_mesh(me); b.free(); me.update()
    log("garment", name, len(me.polygons))
    return o

def grime_np(px, seed, amount=1.0, tone=(0.20, 0.13, 0.10), freckles=False):
    """Dirt smudges / dust blotches (+ optional freckles) multiplied into a texture array (H,W,4). No gore: dirt only."""
    rng = np.random.default_rng(seed); H, W = px.shape[:2]
    for _ in range(int(220 * amount)):
        cx, cy, r = rng.random() * W, rng.random() * H, (6 + rng.random() ** 2 * 46) * W / 1024
        R = int(r * 1.6) + 1; x0, x1, y0, y1 = max(0, int(cx) - R), min(W, int(cx) + R), max(0, int(cy) - R), min(H, int(cy) + R)
        if x0 >= x1 or y0 >= y1: continue
        yy, xx = np.mgrid[y0:y1, x0:x1]; d = np.hypot((xx - cx) * (0.6 + rng.random()), yy - cy) / r
        al = (np.clip(1 - d, 0, 1) ** 1.5 * (0.05 + 0.20 * rng.random()))[..., None]
        px[y0:y1, x0:x1, :3] = px[y0:y1, x0:x1, :3] * (1 - al) + np.array(tone) * al
    for _ in range(int(40 * amount)):             # thin scuff lines
        cx, cy = rng.random() * W, rng.random() * H; ang = rng.random() * 6.28; ln = 20 + rng.random() * 90
        for t in np.linspace(0, 1, int(ln)):
            x, y = int(cx + math.cos(ang) * ln * t), int(cy + math.sin(ang) * ln * t)
            if 1 <= x < W - 1 and 1 <= y < H - 1: px[y, x, :3] = px[y, x, :3] * 0.8 + np.array(tone) * 0.2
    if freckles:
        for _ in range(260):
            x, y = int(rng.random() * W), int(rng.random() * H); r = 1 + int(rng.random() * 2)
            px[max(0, y - r):y + r, max(0, x - r):x + r, :3] = px[max(0, y - r):y + r, max(0, x - r):x + r, :3] * 0.72 + np.array((0.30, 0.12, 0.10)) * 0.28
    return px

def painter(obj, W=1024, H=1024, base=(0.1, 0.1, 0.1)):
    from mathutils.bvhtree import BVHTree
    from mathutils.geometry import barycentric_transform
    me = obj.data; me.calc_loop_triangles(); mw = obj.matrix_world
    V = [mw @ v.co for v in me.vertices]; uvl = me.uv_layers.active.data; T = list(me.loop_triangles)
    bvh = BVHTree.FromPolygons(V, [tuple(t.vertices) for t in T])
    px = np.ones((H, W, 4), np.float32); px[..., :3] = base
    def uv_ray(o, d):
        hit, n, i, dist = bvh.ray_cast(o, d, 1.0)
        if hit is None: return None
        t = T[i]; a, b, c = (V[k] for k in t.vertices); ua, ub, uc = (Vector((*uvl[l].uv, 0)) for l in t.loops)
        return barycentric_transform(hit, a, b, c, ua, ub, uc)
    def stamp(uv, r, col, alpha=1.0):
        cx, cy = uv.x * W, uv.y * H; R = int(r) + 2
        x0, x1, y0, y1 = max(0, int(cx) - R), min(W, int(cx) + R + 1), max(0, int(cy) - R), min(H, int(cy) + R + 1)
        if x0 >= x1 or y0 >= y1: return
        yy, xx = np.mgrid[y0:y1, x0:x1]; d = np.hypot(xx - cx, yy - cy)
        al = (np.clip((r - d) / max(r * 0.4, 0.8), 0, 1) * alpha)[..., None]
        px[y0:y1, x0:x1, :3] = px[y0:y1, x0:x1, :3] * (1 - al) + np.array(col) * al
    return px, uv_ray, stamp

def fabric_texture(obj, key, base, seam, rig, FWD, label=False, panels=True):
    """Base colour + painted seams (front/back panels, sleeve seams) + an optional chest label."""
    px, uv_ray, stamp = painter(obj, base=base)
    # a bit of subtle fabric noise
    px[..., :3] *= (0.92 + 0.08 * np.random.default_rng(1).random(px.shape[:2]))[..., None]
    B = lambda n: rig.matrix_world @ rig.data.bones[n].head_local
    hip, chest, sh = B("J_Bip_C_Hips"), B("J_Bip_C_Chest"), B("J_Bip_L_UpperArm")
    fwd = Vector((0, FWD, 0)); n = 0
    for sgn in ((1, -1) if panels else ()):
        for side in (1, -1):            # front / back vertical panel seams
            d = fwd * side
            for i in range(90):
                z = hip.z - 0.05 + (sh.z + 0.03 - hip.z + 0.05) * i / 89
                uv = uv_ray(Vector((sgn * 0.045, hip.y, z)) + d * 0.5, -d)
                if uv: stamp(uv, 1.6, seam); n += 1
        for i in range(120):               # sleeve seam along the top of the arm
            t = i / 119; a = B("J_Bip_L_UpperArm" if sgn > 0 else "J_Bip_R_UpperArm"); h = B("J_Bip_L_Hand" if sgn > 0 else "J_Bip_R_Hand")
            p = a.lerp(h, t)
            uv = uv_ray(p + Vector((0, 0, 0.3)), Vector((0, 0, -1)))
            if uv: stamp(uv, 1.4, seam); n += 1
    for z in ((chest.z + 0.06,) if panels else ()):            # yoke seam across the chest / back
        for side in (1, -1):
            d = fwd * side
            for i in range(80):
                x = -0.12 + 0.24 * i / 79
                uv = uv_ray(Vector((x, hip.y, z)) + d * 0.5, -d)
                if uv: stamp(uv, 1.4, seam); n += 1
    if label:                               # small tech label on the left sleeve + barcode
        a = B("J_Bip_R_UpperArm"); e = B("J_Bip_R_LowerArm")
        for i in range(36):
            for j in range(14):
                p = a.lerp(e, 0.35 + 0.25 * i / 35) + Vector((0, 0, -0.004 + 0.0016 * (j - 7)))
                uv = uv_ray(p + fwd * 0.4, -fwd)
                if uv:
                    bar = (i % 4 < 2) and 2 < j < 11 and i > 4
                    stamp(uv, 1.2, (0.05, 0.05, 0.06) if bar else (0.78, 0.78, 0.82))
    grime_np(px, hash(key) % 1000, 1.0, (0.10, 0.08, 0.07))
    img = save_np(px, key)
    log("fabric", key, "seam samples", n)
    return img

def ribbon(name, rig, bvh, kd, src, pts_dirs, width, off, closed=False, zmin=-9.0):
    hits = []
    for o, d in pts_dirs:
        h, nrm, i, dist = bvh.ray_cast(o, d, 2.0)
        if h is not None and h.z >= zmin: hits.append((h, nrm))
    if len(hits) < 3: return None
    P = [h for h, _ in hits]; N = [nn for _, nn in hits]
    for _ in range(2):
        P = [P[i] if (not closed and i in (0, len(P) - 1)) else (P[i - 1] + P[i] * 2 + P[(i + 1) % len(P)]) / 4 for i in range(len(P))]
    verts, faces = [], []; n = len(P)
    for i in range(n):
        t = ((P[(i + 1) % n] - P[i - 1]) if closed else (P[min(i + 1, n - 1)] - P[max(i - 1, 0)])).normalized()
        nn = N[i].normalized(); sd = t.cross(nn).normalized(); c = P[i] + nn * off
        verts += [c - sd * width / 2, c + sd * width / 2, c + sd * width / 2 - nn * off * 0.6, c - sd * width / 2 - nn * off * 0.6]
    for i in range(n if closed else n - 1):
        j = (i + 1) % n; a, b = i * 4, j * 4
        faces += [(a, a + 1, b + 1, b), (a + 1, a + 2, b + 2, b + 1), (a + 2, a + 3, b + 3, b + 2), (a + 3, a, b, b + 3)]
    if not closed: faces += [(0, 3, 2, 1), ((n - 1) * 4, (n - 1) * 4 + 1, (n - 1) * 4 + 2, (n - 1) * 4 + 3)]
    o = new_mesh(name, verts, faces, rig, "J_Bip_C_Chest"); o.vertex_groups.clear()
    gi = {g.index: g.name for g in src.vertex_groups}; groups = {}
    for vi, p in enumerate(verts):
        _, si, _ = kd.find(p)
        for x in src.data.vertices[si].groups:
            nm = gi[x.group]
            if x.weight > 0:
                g = groups.get(nm) or o.vertex_groups.new(name=nm); groups[nm] = g; g.add([vi], x.weight, "REPLACE")
    return o, P, N

def weights_like(o, src, kd):
    o.vertex_groups.clear(); gi = {g.index: g.name for g in src.vertex_groups}; groups = {}
    mw = o.matrix_world
    for v in o.data.vertices:
        _, si, _ = kd.find(mw @ v.co)
        for x in src.data.vertices[si].groups:
            if x.weight > 0:
                nm = gi[x.group]; g = groups.get(nm) or o.vertex_groups.new(name=nm); groups[nm] = g; g.add([v.index], x.weight, "REPLACE")

def build_outfit(rig, body, FWD):
    from mathutils.bvhtree import BVHTree
    from mathutils.kdtree import KDTree
    O = CFG["outfit"]; B = lambda n: rig.matrix_world @ rig.data.bones[n].head_local
    hip, spine, chest, uch, neck = B("J_Bip_C_Hips"), B("J_Bip_C_Spine"), B("J_Bip_C_Chest"), B("J_Bip_C_UpperChest"), B("J_Bip_C_Neck")
    foot = B("J_Bip_L_Foot"); knee = B("J_Bip_L_LowerLeg"); thigh = B("J_Bip_L_UpperLeg")
    # 1) remove the school uniform (vest/shirt, bow tie, pleated skirt)
    me = body.data; b = bmesh.new(); b.from_mesh(me)
    kill = [f for f in b.faces if any(k in me.materials[f.material_index].name for k in ("Tops", "Accessory", "Bottoms", "Onepice"))]
    bmesh.ops.delete(b, geom=kill, context="FACES"); b.to_mesh(me); b.free(); me.update()
    log("uniform faces removed", len(kill))
    zw = spine.z + 0.01
    ARM = {}
    for S, sg in (("L", 1), ("R", -1)):
        e_, h_ = B(f"J_Bip_{S}_LowerArm"), B(f"J_Bip_{S}_Hand"); ARM[sg] = (e_, (h_ - e_).normalized(), h_)
    sleeve_cut = lambda c, bs: ("arm" in bs) and abs(c.x) > 0.06 and (c - ARM[1 if c.x > 0 else -1][0]).dot(ARM[1 if c.x > 0 else -1][1]) > 0.02
    wrist_cut = lambda c, bs: ("arm" in bs) and abs(c.x) > 0.06 and (c - ARM[1 if c.x > 0 else -1][2]).dot(ARM[1 if c.x > 0 else -1][1]) > -0.035
    def clamp_sleeves(b, mw, which):
        ring = {1: [], -1: []}
        for v in b.verts:
            p = mw @ v.co
            if abs(p.x) < 0.1: continue
            sg = 1 if p.x > 0 else -1; o, ax, hd = ARM[sg]; org = o + ax * 0.02 if which == "elbow" else hd + ax * -0.035
            d = (p - org).dot(ax)
            if v.is_boundary and abs(d) < 0.03: v.co = mw.inverted() @ (p - ax * d); ring[sg].append(mw @ v.co)
        return ring
    top_pick = lambda c, bs: not (bs & {"hand", "foot"}) and not sleeve_cut(c, bs) and ((bs & {"torso", "arm"}) and not (bs & {"leg"}) or ("hips" in bs and c.z > zw - 0.03) or ("neck" in bs and c.z < neck.z + 0.012))
    pants_pick = lambda c, bs: not (bs & {"hand", "arm", "torso", "foot"}) and bool(bs & {"hips", "leg"}) and c.z <= zw + 0.01 and c.z > foot.z + 0.05
    shorts_pick = lambda c, bs: not (bs & {"hand", "arm", "torso"}) and bool(bs & {"hips", "leg"}) and c.z <= zw + 0.01 and c.z > thigh.z - 0.12
    tights_pick = lambda c, bs: not (bs & {"hand", "arm", "torso", "foot"}) and bool(bs & {"hips", "leg"}) and c.z < zw and c.z > foot.z + 0.03
    out = []
    cuffs = {}
    top = garment(body, "top", top_pick, 0.0035, post=lambda b, mw: cuffs.update(clamp_sleeves(b, mw, "elbow"))); out.append(top)
    flat_mtoon(top, "top", None, tuple(c * 0.6 for c in O["top"]), img=fabric_texture(top, "top", O["top"], O["seam"], rig, FWD, label=True), rim=(0.12, 0.05, 0.24))
    if O["legs"] == "pants":
        lg = garment(body, "pants", pants_pick, 0.004, smooth=(thigh.z - 0.16, zw - 0.02, 0.09), hem_z=foot.z + 0.06); out.append(lg)
        flat_mtoon(lg, "pants", None, (0.02, 0.02, 0.025), img=fabric_texture(lg, "pants", (0.05, 0.05, 0.06), (0.18, 0.18, 0.21), rig, FWD, panels=False), rim=(0.12, 0.05, 0.24))
    else:
        ti = garment(body, "tights", tights_pick, 0.0018, smooth=(thigh.z - 0.16, zw - 0.02, 0.09), hem_z=foot.z + 0.04); out.append(ti)
        flat_mtoon(ti, "tights", "black.png", (0.02, 0.015, 0.03), rim=(0.30, 0.10, 0.60), rim_power=3.2, outline=0)
        ti.data.materials[0].vrm_addon_extension.mtoon1.pbr_metallic_roughness.base_color_factor = (0.20, 0.12, 0.30, 1.0)
        ti.data.materials[0].vrm_addon_extension.mtoon1.extensions.vrmc_materials_mtoon.shade_color_factor = (0.07, 0.04, 0.11)
        sh = garment(body, "shorts", shorts_pick, 0.0065, smooth=(thigh.z - 0.16, zw - 0.02, 0.09), hem_z=thigh.z - 0.115); out.append(sh)
        flat_mtoon(sh, "shorts", None, (0.16, 0.15, 0.20), img=fabric_texture(sh, "shorts", (0.34, 0.33, 0.40), (0.70, 0.62, 0.90), rig, FWD, panels=False), rim=(0.35, 0.14, 0.7), rim_power=3.5)
    # 2) harness ribbons on the top (torso faces only)
    tdom = dominant(top); tmw = top.matrix_world; top.data.calc_loop_triangles()
    TV = [tmw @ v.co for v in top.data.vertices]
    torso = {"torso", "hips", "neck"}
    tris = [tuple(t.vertices) for t in top.data.loop_triangles if all(tdom[k] in torso for k in t.vertices)]
    bvh = BVHTree.FromPolygons(TV, tris); kd = KDTree(len(TV))
    for i, p in enumerate(TV): kd.insert(p, i)
    kd.balance()
    straps = []; metal = []; rings = []
    zb = chest.z + 0.025; zbelt = spine.z - 0.005; yc = chest.y
    for nm, z, w in (("band", zb, 0.020), ("belt", zbelt, 0.028)):
        pd = [(Vector((0, yc, z)) + Vector((math.sin(a), math.cos(a), 0)) * 0.5, -Vector((math.sin(a), math.cos(a), 0))) for a in [2 * math.pi * k / 72 for k in range(72)]]
        r = ribbon(nm, rig, bvh, kd, top, pd, w, 0.004, closed=True)
        if r: straps.append(r[0])
    zc = (zb + B("J_Bip_L_Shoulder").z) / 2
    for sgn in (1, -1):
        pd = []
        for k in range(61):
            th = math.radians(-70 + 320 * k / 60); d = Vector((0, FWD * math.cos(th), math.sin(th)))
            pd.append((Vector((sgn * 0.05, yc, zc)) + d * 0.5, -d))
        r = ribbon(f"strap{sgn}", rig, bvh, kd, top, pd, 0.019, 0.005, zmin=zbelt - 0.01)
        if not r: continue
        straps.append(r[0]); P, N = r[1], r[2]
        for i in range(3, len(P), 5): metal.append(tube([P[i] + N[i] * 0.004, P[i] + N[i] * 0.0075], [0.0034, 0.002], seg=8))
        for i in range(len(P)):          # O-ring where the strap meets the chest band (front)
            if abs(P[i].z - zb) < 0.01 and (P[i].y - yc) * FWD > 0:
                c = P[i] + N[i] * 0.008; sd = Vector((1, 0, 0)); up = N[i].cross(sd).normalized()
                rings.append(tube([c + (sd * math.cos(2 * math.pi * k / 24) + up * math.sin(2 * math.pi * k / 24)) * 0.009 for k in range(24)], [0.0018] * 24, seg=8, closed=True)); break
        for i in range(len(P)):          # buckle on the belt
            if abs(P[i].z - zbelt) < 0.012 and (P[i].y - yc) * FWD > 0:
                c = P[i] + N[i] * 0.008; sd = Vector((1, 0, 0)); up = N[i].cross(sd).normalized()
                pts = [c + sd * 0.016 * a + up * 0.013 * bb for a, bb in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                path = [pts[k].lerp(pts[(k + 1) % 4], t / 6) for k in range(4) for t in range(6)]
                metal.append(tube(path, [0.0017] * len(path), seg=6, closed=True)); break
    h, nrm, i, dist = bvh.ray_cast(Vector((0, yc + FWD * 0.5, zbelt)), Vector((0, -FWD, 0)), 1.0)
    if h is not None:
        c = h + nrm * 0.009; sd = Vector((1, 0, 0)); up = nrm.cross(sd).normalized()
        pts = [c + sd * 0.02 * a + up * 0.016 * bb for a, bb in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        metal.append(tube([pts[k].lerp(pts[(k + 1) % 4], t / 6) for k in range(4) for t in range(6)], [0.0022] * 24, seg=6, closed=True))
        metal.append(tube([c + up * 0.016 * (t / 4 * 2 - 1) for t in range(5)], [0.0016] * 5, seg=6))
    zp = []
    for k in range(26):
        z = neck.z + 0.008 - (neck.z + 0.008 - zb) * k / 25
        h2, n2, _, _ = bvh.ray_cast(Vector((0, yc + FWD * 0.5, z)), Vector((0, -FWD, 0)), 1.0)
        if h2 is not None: zp.append(h2 + n2 * 0.0042)
    if len(zp) > 3:
        metal.append(tube(zp, [0.0022] * len(zp), seg=6))
        c = zp[1]; metal.append(tube([c, c + Vector((0, 0, -0.018))], [0.0035, 0.003], seg=6))
    # centre O-ring below the choker line, connecting the shoulder straps (like the concept)
    if straps:
        set_active(straps[0])
        for o in straps[1:]: o.select_set(True)
        bpy.ops.object.join(); hz = bpy.context.object; hz.name = "harness"
        flat_mtoon(hz, "leather", "leather.png", (0.01, 0.006, 0.016), rim=(0.25, 0.1, 0.5), rim_power=3.0); out.append(hz)
    if metal or rings:
        mo = new_mesh("buckles", *merge(*metal, *rings), rig, "J_Bip_C_Chest"); weights_like(mo, top, kd)
        flat_mtoon(mo, "metal", "metal.png", (0.25, 0.22, 0.3), outline=0); out.append(mo)
    cv = []
    for sg in (1, -1):                      # leather cuffs hide the sleeve hem
        P = cuffs.get(sg, [])
        if len(P) < 6: continue
        o_, ax, hd = ARM[sg]; cen = sum(P, Vector()) / len(P); rr = sum(((q - cen) - ax * (q - cen).dot(ax)).length for q in P) / len(P)
        u = ax.cross(Vector((0, 1, 0))).normalized(); w2 = ax.cross(u)
        cv.append(tube([cen + (u * math.cos(2 * math.pi * k / 28) + w2 * math.sin(2 * math.pi * k / 28)) * (rr + 0.0035) for k in range(28)], [0.0042] * 28, seg=8, closed=True))
        cv.append(tube([cen + ax * 0.008 + (u * math.cos(2 * math.pi * k / 28) + w2 * math.sin(2 * math.pi * k / 28)) * (rr + 0.0025) for k in range(28)], [0.0022] * 28, seg=8, closed=True))
    if cv:
        co2 = new_mesh("cuffs", *merge(*cv), rig, "J_Bip_C_Chest"); weights_like(co2, top, kd)
        flat_mtoon(co2, "cuff", "leather.png", (0.01, 0.006, 0.016), rim=(0.3, 0.12, 0.6), rim_power=2.6); out.append(co2)
    if O["legs"] == "shorts":                # contrasting waist belt on the shorts
        sh.data.calc_loop_triangles(); SV = [sh.matrix_world @ v.co for v in sh.data.vertices]
        sbvh = BVHTree.FromPolygons(SV, [tuple(t.vertices) for t in sh.data.loop_triangles]); skd = KDTree(len(SV))
        for i, q in enumerate(SV): skd.insert(q, i)
        skd.balance(); zb2 = zw - 0.060
        pd = [(Vector((0, yc, zb2)) + Vector((math.sin(a), math.cos(a), 0)) * 0.5, -Vector((math.sin(a), math.cos(a), 0))) for a in [2 * math.pi * k / 72 for k in range(72)]]
        r = ribbon("shorts_belt", rig, sbvh, skd, sh, pd, 0.022, 0.004, closed=True)
        if r:
            flat_mtoon(r[0], "beltband", "metal.png", (0.30, 0.26, 0.40), rim=(0.5, 0.25, 0.9), outline=0); out.append(r[0])
            h2, n2, _, _ = sbvh.ray_cast(Vector((0, yc + FWD * 0.5, zb2)), Vector((0, -FWD, 0)), 1.0)
            if h2 is not None:
                c = h2 + n2 * 0.007; sd = Vector((1, 0, 0)); up = n2.cross(sd).normalized()
                pts = [c + sd * 0.017 * a_ + up * 0.012 * b_ for a_, b_ in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                bo = new_mesh("shorts_buckle", *merge(tube([pts[k].lerp(pts[(k + 1) % 4], t / 6) for k in range(4) for t in range(6)], [0.0026] * 24, seg=6, closed=True)), rig, "J_Bip_C_Chest"); weights_like(bo, sh, skd)
                flat_mtoon(bo, "metal", "metal.png", (0.5, 0.45, 0.6), outline=0); out.append(bo)
    log("harness straps", len(straps), "buckles", len(metal), "rings", len(rings))
    # 3) leather jacket for Nyx-B: looser shell over torso+arms, open at the front
    if O["jacket"]:
        jp = lambda c, bs: (top_pick(c, bs) or ("arm" in bs and not (bs & {"hand", "leg"}) and not wrist_cut(c, bs)) or ("hips" in bs and c.z > hip.z - 0.06 and not (bs & {"hand"}))) and not (abs(c.x) < 0.055 and (c.y - yc) * FWD > 0.0 and c.z < uch.z + 0.05) and not ("neck" in bs)
        zipp = {1: [], -1: []}
        def jpost(b, mw):
            clamp_sleeves(b, mw, "wrist")
            hz = hip.z - 0.055
            for v in b.verts:
                if not v.is_boundary: continue
                p = mw @ v.co
                if abs(p.x) < 0.14 and p.z < hz + 0.02: v.co.z += hz - p.z if p.z < hz else 0
                if abs(p.x) < 0.095 and (p.y - yc) * FWD > 0 and p.z > hz + 0.01:
                    sg = 1 if p.x > 0 else -1; v.co.x = sg * 0.052; zipp[sg].append(mw @ v.co)
        jk = garment(body, "jacket", jp, 0.016, thick=0.003, post=jpost)
        flat_mtoon(jk, "jacket", None, (0.012, 0.01, 0.018), img=fabric_texture(jk, "jacket", (0.025, 0.022, 0.03), (0.12, 0.11, 0.14), rig, FWD), rim=(0.14, 0.06, 0.28), rim_power=3.0)
        out.append(jk)
        jv = [jk.matrix_world @ v.co for v in jk.data.vertices]; jkd = KDTree(len(jv))
        for i, pnt in enumerate(jv): jkd.insert(pnt, i)
        jkd.balance()
        zv, zf = [], []
        for sg in (1, -1):
            pts = sorted(zipp[sg], key=lambda q: -q.z)
            if len(pts) < 3: continue
            sm = [pts[0]] + [pts[i] for i in range(1, len(pts)) if abs(pts[i].z - pts[i - 1].z) > 0.004]
            sm = [Vector((sg * 0.052, q.y + FWD * 0.004, q.z)) for q in sm]
            zv.append(tube(sm, [0.0024] * len(sm), seg=6))
            for q in sm[::2]: zv.append(tube([q + Vector((-sg * 0.004, 0, 0)), q + Vector((sg * 0.004, 0, 0))], [0.0021, 0.0021], seg=6))
        if zv:
            zo = new_mesh("jacket_zip", *merge(*zv), rig, "J_Bip_C_Chest"); weights_like(zo, jk, jkd)
            flat_mtoon(zo, "zip", "metal.png", (0.3, 0.28, 0.36), outline=0); out.append(zo)
        # stand-up collar around the neck, open at the front
        nv = [tmw @ v.co for v in top.data.vertices if (tmw @ v.co).z > neck.z - 0.02]
        if nv:
            cx_, cy_ = sum(q.x for q in nv) / len(nv), sum(q.y for q in nv) / len(nv); r_ = sum(math.hypot(q.x - cx_, q.y - cy_) for q in nv) / len(nv); zt = max(q.z for q in nv)
            ang = [0.55 + (2 * math.pi - 1.1) * k / 28 for k in range(29)]
            rows = [(zt - 0.030, r_ + 0.010), (zt + 0.005, r_ + 0.020), (zt + 0.034, r_ + 0.034)]
            cv, cf = [], []
            for layer in (0.0, -0.0035):
                for (zz, rr) in rows:
                    for th in ang: cv.append(Vector((cx_ + (rr + layer) * math.sin(th), cy_ + FWD * (rr + layer) * math.cos(th), zz)))
            nA = len(ang); nR = len(rows)
            for layer in (0, 1):
                for rI in range(nR - 1):
                    for k in range(nA - 1):
                        a0 = layer * nR * nA + rI * nA + k; q = (a0, a0 + 1, a0 + nA + 1, a0 + nA); cf.append(q if layer == 0 else q[::-1])
            for rI in range(nR - 1):
                for k in (0, nA - 2):
                    a0 = rI * nA + k + (1 if k else 0); b0 = nR * nA + rI * nA + k + (1 if k else 0); cf.append((a0, a0 + nA, b0 + nA, b0))
            co = new_mesh("collar", cv, cf, rig, "J_Bip_C_Neck"); weights_like(co, top, kd)
            flat_mtoon(co, "collar", "leather.png", (0.012, 0.01, 0.018), rim=(0.30, 0.12, 0.62), rim_power=2.6); out.append(co)
            log("collar", round(r_, 3), round(zt, 3))
    # hide the body skin under the garments (no poke-through, nothing shows through the softened seat area)
    bdom = dominant(body); bmw = body.matrix_world; me = body.data
    legs = pants_pick if O["legs"] == "pants" else (lambda c, bs: tights_pick(c, bs) or shorts_pick(c, bs))
    bb = bmesh.new(); bb.from_mesh(me); bb.faces.ensure_lookup_table()
    hide = [f for f in bb.faces if "SKIN" in me.materials[f.material_index].name and (lambda c, bs: top_pick(c, bs) or legs(c, bs))(bmw @ f.calc_center_median(), {bdom[v.index] for v in f.verts})]
    bmesh.ops.delete(bb, geom=hide, context="FACES"); bb.to_mesh(me); bb.free(); me.update()
    log("body faces hidden under clothes", len(hide))
    return out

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
    o = new_mesh("horns", *merge(*parts), rig, "J_Bip_C_Head"); flat_mtoon(o, "horn", "black.png", (0.0, 0.0, 0.0), rim=(0.55, 0.2, 1.0), rim_power=4.0)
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
    o = new_mesh("choker", v, f, rig, "J_Bip_C_Neck"); flat_mtoon(o, "choker", "black.png", (0.0, 0.0, 0.0), rim=(0.05, 0.02, 0.1))
    front = min(path, key=lambda p: p.y * -FWD * -1) if FWD > 0 else min(path, key=lambda p: p.y)
    ctr = front + Vector((0, FWD * 0.005, -0.014))
    ring = [ctr + Vector((0.008 * math.cos(2 * math.pi * k / 32), 0, 0.008 * math.sin(2 * math.pi * k / 32))) for k in range(32)]
    r = new_mesh("choker_ring", *tube(ring, [0.0017] * 32, seg=8, closed=True), rig, "J_Bip_C_Neck"); flat_mtoon(r, "neon_ring", "violet.png", VIOLET, em=VIOLET, outline=0)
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
    fk = lambda short: "Face.M_F00_000_00_Fcl_" + short
    CONF = {"angry": [("BRW_Angry", 1.0), ("MTH_Smirk", 0.85), ("EYE_Surprised", 0.30)],
            "happy": [("MTH_Smirk", 1.0), ("BRW_Fun", 0.55), ("EYE_Surprised", 0.22)],
            "relaxed": [("MTH_Smirk", 0.55), ("BRW_Fun", 0.2), ("EYE_Surprised", 0.1)]}
    for key, binds in CONF.items():
        e = getattr(ex, key)
        while len(e.morph_target_binds): e.morph_target_binds.remove(0)
        for nm, w in binds:
            nb = e.morph_target_binds.add(); nb.node.mesh_object_name = "Face"; nb.index = fk(nm); nb.weight = w
        e.override_blink = "blend"
    log("expressions", done, "confident angry/happy/relaxed (no lid closing)")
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
