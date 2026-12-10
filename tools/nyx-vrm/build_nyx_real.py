"""Build Nyx-A / Nyx-B VRM 1.0 avatars headless.
Usage: blender -b --factory-startup --python build_nyx.py -- <A|B> <tex_dir> <out.vrm>
Base: MakeHuman/MPFB2 base mesh, targets, game_engine rig, CC0 system assets (all CC0)."""
import sys, os, math, json, traceback
import addon_utils, bpy, bmesh
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
VAR, TEX, OUT = argv[0], os.path.abspath(argv[1]), os.path.abspath(argv[2])
addon_utils.enable("bl_ext.user_default.mpfb", default_set=True)
addon_utils.enable("bl_ext.user_default.vrm", default_set=True)
import bl_ext.user_default.mpfb as mpfb
from bl_ext.user_default.mpfb.services import HumanService, AssetService, LocationService, TargetService
UD = LocationService.get_user_data()
TG = os.path.join(os.path.dirname(mpfb.__file__), "data", "targets")
LOG = []
def log(*a):
    s = " ".join(str(x) for x in a); print("[nyx]", s, flush=True); LOG.append(s)

CFGS = {
  "A": dict(name="Nyx-A-real", ref="ref_A",
    macro=dict(gender=0.0, age=0.42, muscle=0.5, weight=0.40, height=0.55, proportions=0.65, cupsize=0.45, firmness=0.6,
               race={"asian": 0.1, "caucasian": 0.9, "african": 0.0}),
    targets={"head/head-oval": 0.6, "head/head-age-decr": 0.5, "head/head-fat-decr": 0.5, "head/head-scale-horiz-decr": 0.15,
             "nose/nose-scale-horiz-decr": 0.35, "nose/nose-point-width-decr": 0.35, "nose/nose-point-up": 0.35, "nose/nose-scale-vert-decr": 0.2, "nose/nose-hump-decr": 0.4,
             "chin/chin-width-decr": 0.5, "chin/chin-bones-decr": 0.3, "chin/chin-prominent-decr": 0.15,
             "cheek/l-cheek-bones-incr": 0.6, "cheek/r-cheek-bones-incr": 0.6, "cheek/l-cheek-volume-decr": 0.35, "cheek/r-cheek-volume-decr": 0.35,
             "mouth/mouth-upperlip-volume-incr": 0.45, "mouth/mouth-lowerlip-volume-incr": 0.55, "mouth/mouth-scale-horiz-incr": 0.15, "mouth/mouth-angles-up": 0.3,
             "eyes/l-eye-scale-incr": 0.3, "eyes/r-eye-scale-incr": 0.3, "eyes/l-eye-height2-incr": 0.3, "eyes/r-eye-height2-incr": 0.3,
             "eyes/l-eye-corner1-up": 0.3, "eyes/r-eye-corner1-up": 0.3, "eyebrows/eyebrows-angle-up": 0.25, "eyebrows/eyebrows-trans-backward": 0.3,
             "forehead/forehead-scale-vert-decr": 0.3, "forehead/forehead-nubian-decr": 0.3},
    hair="hair/long01/long01.mhclo", hairtex="hair_long01.png", bangtex="hair_bangs_soft.png", brow="eyebrows/eyebrow001/eyebrow001.mhclo", browtex="brow.png",
    skintex="skin3_A.png", clothes=["clothes/female_casualsuit01/female_casualsuit01.mhclo", "clothes/shoes05/shoes05.mhclo"],
    tears={"eye_r": ((0.002, 0.040), (-0.004, 0.024)), "eye_l": ((0.001, 0.030),)}, smirk_side=1,
    hair_chains=[("hair_L", 0.06, 0.02), ("hair_R", -0.06, 0.02), ("hair_BL", 0.035, 0.075), ("hair_BR", -0.035, 0.075)], chain_len=3, hair_drop=0.30),
  "B": dict(name="Nyx-B-real", ref="ref_duo (dark-haired)",
    macro=dict(gender=0.0, age=0.45, muscle=0.5, weight=0.45, height=0.52, proportions=0.6, cupsize=0.5, firmness=0.6,
               race={"asian": 0.15, "caucasian": 0.8, "african": 0.05}),
    targets={"head/head-oval": 0.55, "head/head-age-decr": 0.45, "head/head-fat-decr": 0.45, "head/head-scale-horiz-decr": 0.12, "cheek/l-cheek-volume-decr": 0.25, "cheek/r-cheek-volume-decr": 0.25,
             "nose/nose-point-width-decr": 0.25, "nose/nose-point-up": 0.2, "nose/nose-hump-decr": 0.3,
             "chin/chin-width-decr": 0.45, "chin/chin-prominent-decr": 0.2,
             "cheek/l-cheek-bones-incr": 0.4, "cheek/r-cheek-bones-incr": 0.4,
             "mouth/mouth-upperlip-volume-incr": 0.5, "mouth/mouth-lowerlip-volume-incr": 0.6, "mouth/mouth-angles-up": 0.35,
             "eyes/l-eye-corner2-up": 0.4, "eyes/r-eye-corner2-up": 0.4, "eyes/l-eye-scale-incr": 0.2, "eyes/r-eye-scale-incr": 0.2,
             "eyebrows/eyebrows-angle-up": 0.1, "forehead/forehead-scale-vert-decr": 0.2},
    hair="hair/long01/long01.mhclo", hairtex="hair_long01_black.png", bangtex="hair_bangs_black.png", brow="eyebrows/eyebrow002/eyebrow002.mhclo", browtex="brow_dark.png",
    skintex="skin3_B.png", clothes=["clothes/female_casualsuit01/female_casualsuit01.mhclo", "clothes/shoes05/shoes05.mhclo"],
    tears={"eye_l": ((-0.002, 0.036),), "eye_r": ((0.001, 0.022),)}, smirk_side=-1,
    hair_chains=[("hair_L", 0.06, 0.02), ("hair_R", -0.06, 0.02), ("hair_BL", 0.035, 0.075), ("hair_BR", -0.035, 0.075)], chain_len=3, hair_drop=0.32),
}
CFG = CFGS[VAR]
NAME = CFG["name"]

EXPR_UNITS = ["eye-left-closure", "eye-right-closure", "eye-left-slit", "eye-right-slit", "eye-left-opened-up", "eye-right-opened-up",
  "eyebrows-left-down", "eyebrows-right-down", "eyebrows-left-up", "eyebrows-right-up", "eyebrows-left-inner-up", "eyebrows-right-inner-up",
  "mouth-open", "mouth-pursing", "mouth-protusion", "mouth-retraction", "mouth-upward-retraction", "mouth-corner-puller",
  "mouth-depression", "mouth-compression", "mouth-elevation", "mouth-parling", "nose-compression"]
# VRM preset expression -> [(unit, weight)]
EXPR = {
  "aa": [("mouth-open", 0.8)],
  "ih": [("mouth-open", 0.3), ("mouth-retraction", 0.7)],
  "ou": [("mouth-pursing", 0.9), ("mouth-protusion", 0.5), ("mouth-open", 0.15)],
  "ee": [("mouth-retraction", 1.0), ("mouth-open", 0.15), ("mouth-upward-retraction", 0.3)],
  "oh": [("mouth-open", 0.6), ("mouth-pursing", 0.55)],
  "blink": [("eye-left-closure", 1.0), ("eye-right-closure", 1.0)],
  "blink_left": [("eye-left-closure", 1.0)],
  "blink_right": [("eye-right-closure", 1.0)],
  "happy": [("mouth-corner-puller", 1.0), ("eye-left-slit", 0.35), ("eye-right-slit", 0.35), ("eyebrows-left-up", 0.2), ("eyebrows-right-up", 0.2)],
  "angry": [("eyebrows-left-down", 1.0), ("eyebrows-right-down", 1.0), ("mouth-compression", 0.6), ("eye-left-slit", 0.3), ("eye-right-slit", 0.3)],
  "sad": [("eyebrows-left-inner-up", 1.0), ("eyebrows-right-inner-up", 1.0), ("mouth-depression", 0.8)],
  "relaxed": [("mouth-corner-puller", 0.45), ("eye-left-slit", 0.5), ("eye-right-slit", 0.5)],
  "surprised": [("eyebrows-left-up", 1.0), ("eyebrows-right-up", 1.0), ("eye-left-opened-up", 0.8), ("eye-right-opened-up", 0.8), ("mouth-open", 0.55)],
}

def clear():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)

def set_active(o):
    bpy.ops.object.mode_set(mode="OBJECT") if bpy.context.object and bpy.context.object.mode != "OBJECT" else None
    for x in bpy.context.view_layer.objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o

def tex_img(fn):
    p = os.path.join(TEX, fn); img = bpy.data.images.load(p, check_existing=True); return img

def build():
    AssetService.update_all_asset_lists(); clear()
    macro = TargetService.get_default_macro_info_dict(); macro.update(CFG["macro"])
    bm = HumanService.create_human(mask_helpers=True, detailed_helpers=True, extra_vertex_groups=True, feet_on_ground=True, scale=0.1, macro_detail_dict=macro)
    for t, w in CFG["targets"].items():
        p = os.path.join(TG, t + ".target.gz")
        if os.path.isfile(p): TargetService.load_target(bm, p, weight=w, name=t.split("/")[-1])
        else: log("missing target", t)
    rig = HumanService.add_builtin_rig(bm, "game_engine", import_weights=True)
    rig = bm.parent
    log("rig", rig.name, len(rig.data.bones))
    parts = {}
    def add(rel, kind):
        o = HumanService.add_mhclo_asset(os.path.join(UD, rel), bm, asset_type=kind, subdiv_levels=0, material_type="MAKESKIN", set_up_rigging=True)
        return o
    before = set(bpy.data.objects.keys())
    for rel, kind, key in [("eyes/high-poly/high-poly.mhclo", "Eyes", "eyes"), (CFG["brow"], "Eyebrows", "brow"),
                           ("eyelashes/eyelashes01/eyelashes01.mhclo", "Eyelashes", "lashes"), ("teeth/teeth_base/teeth_base.mhclo", "Teeth", "teeth"),
                           (CFG["hair"], "Hair", "hair")] + [(c, "Clothes", "suit" if i == 0 else "shoes") for i, c in enumerate(CFG["clothes"])]:
        add(rel, kind)
        new = [n for n in bpy.data.objects.keys() if n not in before]; before |= set(new)
        parts[key] = bpy.data.objects[new[0]]
        log("added", key, new)
    # bake macro/detail targets
    TargetService.bake_targets(bm)
    # expression units as shape keys (indices refer to full basemesh -> load before deleting verts)
    bm.shape_key_add(name="Basis")
    for u in EXPR_UNITS:
        TargetService.load_target(bm, os.path.join(TG, "expression", "units", "caucasian", u + ".target.gz"), weight=0.0, name=u)
    log("expression keys", len(bm.data.shape_keys.key_blocks))
    # delete helpers + hidden-under-clothes verts
    vg = {g.index: g.name for g in bm.vertex_groups}
    body_idx = bm.vertex_groups["body"].index
    del_idx = {i for i, n in vg.items() if n.startswith("Delete.")}
    kill = []
    for v in bm.data.vertices:
        gs = {g.group for g in v.groups if g.weight > 0.0}
        if body_idx not in gs or (gs & del_idx): kill.append(v.index)
    for m in list(bm.modifiers):
        if m.type == "MASK": bm.modifiers.remove(m)
    set_active(bm); bpy.ops.object.mode_set(mode="EDIT")
    b = bmesh.from_edit_mesh(bm.data); b.verts.ensure_lookup_table()
    ks = set(kill); bmesh.ops.delete(b, geom=[v for v in b.verts if v.index in ks], context="VERTS")
    bmesh.update_edit_mesh(bm.data); bpy.ops.object.mode_set(mode="OBJECT")
    log("deleted verts", len(kill), "remaining", len(bm.data.vertices))
    for g in list(bm.vertex_groups):
        if g.name not in rig.data.bones: bm.vertex_groups.remove(g)
    return bm, rig, parts

def teeth_keys(body, teeth, names):
    """Rigid jaw: lower teeth get the mean chin displacement of each body key (translation only, upper teeth fixed to skull)."""
    kb = body.data.shape_keys.key_blocks
    B0 = np.array([v.co[:] for v in kb["Basis"].data], np.float32)
    T0 = np.array([v.co[:] for v in teeth.data.vertices], np.float32)
    zc = np.median(T0[:, 2]); low = T0[:, 2] < zc
    C = T0[low].mean(0) + np.array((0, -0.012, -0.022), np.float32)
    sel = np.linalg.norm(B0 - C, axis=1) < 0.018
    if not teeth.data.shape_keys: teeth.shape_key_add(name="Basis", from_mix=False)
    for nm in names:
        d = (np.array([v.co[:] for v in kb[nm].data], np.float32)[sel] - B0[sel]).mean(0)
        k = teeth.shape_key_add(name=nm, from_mix=False)
        for i, v in enumerate(k.data):
            if low[i]: v.co = Vector(T0[i] + d)
    log("teeth keys", teeth.name, int(sel.sum()), int(low.sum()), len(names))

def transfer_keys(body, proxy, names):
    """Bind proxy to body with SurfaceDeform and bake selected body shape keys into proxy shape keys."""
    kb = body.data.shape_keys.key_blocks
    for k in kb: k.value = 0.0
    arm = [m for m in proxy.modifiers if m.type == "ARMATURE"]
    for m in arm: m.show_viewport = False
    sd = proxy.modifiers.new("nyx_sd", "SURFACE_DEFORM"); sd.target = body
    set_active(proxy)
    with bpy.context.temp_override(object=proxy, active_object=proxy):
        bpy.ops.object.surfacedeform_bind(modifier=sd.name)
    dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    base = [v.co.copy() for v in proxy.evaluated_get(dg).data.vertices]
    if not proxy.data.shape_keys: proxy.shape_key_add(name="Basis")
    rest = [v.co.copy() for v in proxy.data.vertices]
    made = []
    for n in names:
        kb[n].value = 1.0; dg = bpy.context.evaluated_depsgraph_get(); dg.update()
        cur = [v.co.copy() for v in proxy.evaluated_get(dg).data.vertices]
        kb[n].value = 0.0
        mx = max((c - b0).length for c, b0 in zip(cur, base))
        if mx < 1e-5: continue
        k = proxy.shape_key_add(name=n, from_mix=False)
        for i, (c, b0) in enumerate(zip(cur, base)): k.data[i].co = rest[i] + (c - b0)
        made.append(n)
    proxy.modifiers.remove(sd)
    for m in arm: m.show_viewport = True
    log("transfer", proxy.name, made)
    return made

def add_eye_bones(rig, eyes):
    world = [eyes.matrix_world @ v.co for v in eyes.data.vertices]
    sign = 1 if rig.data.bones["upperarm_l"].head_local.x > 0 else -1
    L = [p for p in world if p.x * sign > 0]; R = [p for p in world if p.x * sign <= 0]
    cl = sum(L, Vector()) / len(L); cr = sum(R, Vector()) / len(R)
    set_active(rig); bpy.ops.object.mode_set(mode="EDIT")
    eb = rig.data.edit_bones; head = eb["head"]
    inv = rig.matrix_world.inverted()
    for nm, c in (("eye_l", cl), ("eye_r", cr)):
        b = eb.new(nm); b.head = inv @ c; b.tail = inv @ (c + Vector((0, -0.02, 0))); b.parent = head; b.use_deform = True
    bpy.ops.object.mode_set(mode="OBJECT")
    gl = eyes.vertex_groups.get("eye_l") or eyes.vertex_groups.new(name="eye_l")
    gr = eyes.vertex_groups.get("eye_r") or eyes.vertex_groups.new(name="eye_r")
    hg = eyes.vertex_groups.get("head")
    for v, p in zip(eyes.data.vertices, world):
        (gl if p.x * sign > 0 else gr).add([v.index], 1.0, "REPLACE")
        if hg: hg.remove([v.index])
    log("eye bones", tuple(round(x, 3) for x in cl), tuple(round(x, 3) for x in cr))
    return (cl + cr) / 2

def add_hair_chains(rig, hair):
    """Simple spring chains: bones hanging from head, hair verts below scalp line blended onto nearest chain bone."""
    hb = rig.data.bones["head"]; hw = rig.matrix_world @ hb.head_local; ht = rig.matrix_world @ hb.tail_local
    hlen = (ht - hw).length
    top = Vector((hw.x, hw.y, hw.z + hlen * 0.55))
    verts = [hair.matrix_world @ v.co for v in hair.data.vertices]
    zmin = min(p.z for p in verts)
    n = CFG["chain_len"]
    set_active(rig); bpy.ops.object.mode_set(mode="EDIT"); eb = rig.data.edit_bones
    inv = rig.matrix_world.inverted(); chains = []
    start_z = hw.z + hlen * 0.15
    for nm, dx, dy in CFG["hair_chains"]:
        # start at side/back of skull, hang down to the lowest hair point
        start = Vector((hw.x + dx * 1.1, hw.y + dy, start_z))
        end = Vector((hw.x + dx * 1.25, hw.y + dy * 1.15, max(zmin + 0.01, start_z - CFG["hair_drop"])))
        parent = eb["head"]; names = []
        for i in range(n):
            a = start.lerp(end, i / n); c = start.lerp(end, (i + 1) / n)
            b = eb.new(f"{nm}_{i+1}"); b.head = inv @ a; b.tail = inv @ c; b.parent = parent; b.use_connect = i > 0; b.use_deform = True
            parent = b; names.append(b.name)
        chains.append(names)
    bpy.ops.object.mode_set(mode="OBJECT")
    segs = []
    for names in chains:
        for nm in names:
            bb = rig.data.bones[nm]; segs.append((nm, rig.matrix_world @ bb.head_local, rig.matrix_world @ bb.tail_local))
    for nm, _, _ in segs: hair.vertex_groups.new(name=nm)
    head_g = hair.vertex_groups.get("head") or hair.vertex_groups.new(name="head")
    def segdist(p, a, b):
        ab = b - a; t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared)); return (p - (a + ab * t)).length
    for v, p in zip(hair.data.vertices, verts):
        # how far below the attachment line: 0 above -> fully head
        fall = max(0.0, min(1.0, (start_z - p.z) / 0.06))
        if fall <= 0: continue
        ds = sorted(((segdist(p, a, b), nm) for nm, a, b in segs))[:2]
        w = [1.0 / (d * d + 1e-6) for d, _ in ds]; s = sum(w)
        for g in list(v.groups):
            hair.vertex_groups[g.group].remove([v.index])
        head_g.add([v.index], 1.0 - fall, "REPLACE")
        for (d, nm), wi in zip(ds, w): hair.vertex_groups[nm].add([v.index], fall * wi / s, "ADD")
    log("hair chains", chains)
    return chains

def make_pbr(obj, key, tex=None, normal=None, emissive=None, alpha=None, double=False, cutoff=0.5, rough=0.5, color=(1, 1, 1, 1), em_factor=(0, 0, 0)):
    mname = f"{NAME}_{key}"; mat = bpy.data.materials.get(mname)
    if not mat:
        mat = bpy.data.materials.new(mname); mat.use_nodes = True
        nt = mat.node_tree; bsdf = nt.nodes["Principled BSDF"]
        bsdf.inputs["Roughness"].default_value = rough; bsdf.inputs["Base Color"].default_value = color
        g = mat.vrm_addon_extension.mtoon1; g.enabled = False
        pb = g.pbr_metallic_roughness; pb.base_color_factor = color; pb.roughness_factor = rough; pb.metallic_factor = 0.0
        if tex:
            tn = nt.nodes.new("ShaderNodeTexImage"); tn.image = tex_img(tex); nt.links.new(tn.outputs["Color"], bsdf.inputs["Base Color"])
            if alpha: nt.links.new(tn.outputs["Alpha"], bsdf.inputs["Alpha"])
            pb.base_color_texture.index.source = tex_img(tex)
        if normal:
            im = tex_img(normal); im.colorspace_settings.name = "Non-Color"
            tn = nt.nodes.new("ShaderNodeTexImage"); tn.image = im; nm = nt.nodes.new("ShaderNodeNormalMap"); nm.inputs["Strength"].default_value = 0.6
            nt.links.new(tn.outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
            g.normal_texture.index.source = im; g.normal_texture.scale = 0.6
        if emissive:
            tn = nt.nodes.new("ShaderNodeTexImage"); tn.image = tex_img(emissive); nt.links.new(tn.outputs["Color"], bsdf.inputs["Emission Color"])
            bsdf.inputs["Emission Strength"].default_value = 1.0; g.emissive_texture.index.source = tex_img(emissive); g.emissive_factor = em_factor
        if alpha:
            g.alpha_mode = alpha; mat.surface_render_method = "BLENDED"
            if alpha == "MASK": g.alpha_cutoff = cutoff
        if not emissive and any(em_factor):
            bsdf.inputs["Emission Color"].default_value = (*em_factor, 1.0); bsdf.inputs["Emission Strength"].default_value = 1.0; g.emissive_factor = em_factor
        g.double_sided = double; mat.use_backface_culling = not double
    obj.data.materials.clear(); obj.data.materials.append(mat)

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

def add_props(rig, bm, hair):
    """Headphones (neon rings), leather choker with O-ring, harness straps over the top - ported from v5 in simplified form."""
    from mathutils.bvhtree import BVHTree
    W = lambda n: rig.matrix_world @ rig.data.bones[n].head_local
    eye = (W("eye_l") + W("eye_r")) / 2; head = W("head"); neck = W("neck_01"); chest = W("spine_03")
    sh = (W("clavicle_l"), W("clavicle_r"))
    hv = [hair.matrix_world @ v.co for v in hair.data.vertices]
    ez = eye.z - 0.03; ey = eye.y + 0.085
    near = sorted(abs(p.x) for p in hv if abs(p.z - ez) < 0.015 and abs(p.y - ey) < 0.025)
    half = (near[int(len(near) * 0.95)] if near else 0.085) + 0.003
    top = max(p.z for p in hv if abs(p.x) < 0.02 and abs(p.y - ey) < 0.03)
    depth, R = 0.022, 0.034; cups, rings, band = [], [], []
    for sgn in (1, -1):
        x0, x1 = sgn * half, sgn * (half + depth)
        cups.append(tube([Vector((x0, ey, ez)), Vector((x0 + sgn * depth * 0.5, ey, ez)), Vector((x1, ey, ez))], [R * 0.9, R, R * 0.9], seg=28))
        rings.append(tube([Vector((x1 + sgn * 0.002, ey + 0.028 * math.cos(2 * math.pi * k / 48), ez + 0.028 * math.sin(2 * math.pi * k / 48))) for k in range(48)], [0.0032] * 48, seg=10, closed=True))
    A, Bv = half + depth * 0.5, top - ez + 0.010
    band.append(tube([Vector((A * math.cos(math.pi * i / 32), ey, ez + 0.02 + (Bv - 0.02) * math.sin(math.pi * i / 32))) for i in range(33)], [0.0075] * 33, seg=12))
    out = {}
    o = new_mesh("headphones", *merge(*cups, *band), rig, "head"); make_pbr(o, "leather", None, color=(0.025, 0.02, 0.03, 1), rough=0.32); out["prop_hp"] = o
    o = new_mesh("headphone_rings", *merge(*rings), rig, "head"); make_pbr(o, "neon", None, color=(0.5, 0.2, 1.0, 1), em_factor=(0.6, 0.25, 1.0), rough=0.2); out["prop_ring"] = o
    # choker
    body = [bm.matrix_world @ v.co for v in bm.data.vertices]
    cz = (neck.z + head.z) / 2
    ring = [p for p in body if abs(p.z - cz) < 0.008]
    cx = sum((p.x for p in ring), 0) / len(ring); cy = sum((p.y for p in ring), 0) / len(ring)
    ds = sorted(math.hypot(p.x - cx, p.y - cy) for p in ring); rad = ds[int(len(ds) * 0.5)] + 0.006
    from mathutils.bvhtree import BVHTree as _B
    bm.data.calc_loop_triangles(); bb = _B.FromPolygons(body, [tuple(t.vertices) for t in bm.data.loop_triangles])
    verts, N = [], 72
    for dz in (-0.009, 0.009):          # flat leather band fitted to the neck surface (+2.5 mm)
        for k in range(N):
            a2 = 2 * math.pi * k / N; d = Vector((math.cos(a2), math.sin(a2), 0)); c0 = Vector((cx, cy, cz + dz))
            hit = bb.ray_cast(c0 + d * 0.2, -d, 0.25)[0]
            verts.append(c0 + d * (((hit - c0).length if hit else rad) + 0.0025))
    ch = (verts, [(k, (k + 1) % N, N + (k + 1) % N, N + k) for k in range(N)])
    fy = min(p.y for p in verts[:72])
    oring = tube([Vector((cx + 0.011 * math.cos(2 * math.pi * k / 32), fy - 0.003, cz - 0.016 + 0.011 * math.sin(2 * math.pi * k / 32))) for k in range(32)], [0.0022] * 32, seg=8, closed=True)
    # harness straps projected onto the front of the top
    suit = [o2 for o2 in bpy.data.objects if o2.type == "MESH" and "casualsuit" in o2.name.lower()]
    tgt = suit[0] if suit else bm
    V = [tgt.matrix_world @ v.co for v in tgt.data.vertices]; tgt.data.calc_loop_triangles()
    bvh = BVHTree.FromPolygons(V, [tuple(t.vertices) for t in tgt.data.loop_triangles])
    def proj(x, z):
        hit = bvh.ray_cast(Vector((x, -1.0, z)), Vector((0, 1, 0)), 3.0)[0]
        return None if hit is None else hit + Vector((0, -0.005, 0))
    straps = []
    for sgn in (1, -1):
        pts = [proj(sgn * (0.075 - 0.012 * t), cz - 0.035 - (0.30 * t)) for t in np.linspace(0, 1, 24)]
        pts = [p for p in pts if p]
        if len(pts) > 3: straps.append(tube(pts, [0.0065] * len(pts), seg=6))
    bz = chest.z - 0.04
    pts = [proj(x, bz) for x in np.linspace(-0.14, 0.14, 30)]; pts = [p for p in pts if p]
    if len(pts) > 3: straps.append(tube(pts, [0.0065] * len(pts), seg=6))
    if straps:
        o = new_mesh("harness", *merge(*straps), rig, "spine_03"); make_pbr(o, "leather", None); out["prop_harness"] = o
    o = new_mesh("buckles", *oring, rig, "neck_01"); make_pbr(o, "metal", None, color=(0.8, 0.78, 0.85, 1), rough=0.25); out["prop_metal"] = o
    log("props: headphones half", round(half, 3), "choker r", round(rad, 3), "straps", len(straps))
    return out


def bake_smirk(bm):
    """Default face = ref open-mouth smirk (mouth open + one-sided corner pull + slight brow-down/eye-slit), baked into Basis and every key of this object."""
    if not bm.data.shape_keys: return
    kb = bm.data.shape_keys.key_blocks
    get = lambda k: np.array([v.co[:] for v in k.data], np.float32)
    B0 = get(kb["Basis"]); xs = np.array([(bm.matrix_world @ v.co).x for v in bm.data.vertices], np.float32) * CFG["smirk_side"]
    t = np.clip(xs / 0.03 + 0.5, 0, 1); side = (0.15 + 0.85 * t * t * (3 - 2 * t))[:, None]
    W = [("mouth-open", 0.36, None), ("mouth-corner-puller", 0.50, side), ("mouth-upward-retraction", 0.20, None), ("eyebrows-left-down", 0.25, None),
         ("eyebrows-right-down", 0.25, None), ("eye-left-slit", 0.15, None), ("eye-right-slit", 0.15, None)]
    delta = np.zeros_like(B0)
    for nm, w, sd in W:
        if nm in kb: delta += w * (sd if sd is not None else 1.0) * (get(kb[nm]) - B0)
    for k in kb:
        K = get(k) + delta
        for i, v in enumerate(k.data): v.co = K[i]
    for i, v in enumerate(bm.data.vertices): v.co = B0[i] + delta[i]
    bm.data.update(); log("smirk baked", bm.name, float(np.abs(delta).max()))

def paint_tears(bm, rig):
    """Thin dark-red tear streaks below the eyes (ref_A look), raycast -> UV -> painted into the skin texture."""
    from mathutils.bvhtree import BVHTree
    from mathutils.geometry import barycentric_transform
    me = bm.data; me.calc_loop_triangles(); mw = bm.matrix_world; V = [mw @ v.co for v in me.vertices]
    tris = list(me.loop_triangles); bvh = BVHTree.FromPolygons(V, [tuple(t.vertices) for t in tris]); uvl = me.uv_layers.active.data
    img = tex_img(CFG["skintex"]); W, H = img.size; px = np.array(img.pixels[:], np.float32).reshape(H, W, 4)
    def uv_at(p):
        hit, nrm, i, d = bvh.ray_cast(Vector((p.x, p.y - 0.3, p.z)), Vector((0, 1, 0)), 0.6)
        if hit is None: return None
        t = tris[i]; a, b, c = (V[k] for k in t.vertices); ua, ub, uc = (Vector((*uvl[l].uv, 0)) for l in t.loops)
        return barycentric_transform(hit, a, b, c, ua, ub, uc)
    def stamp(uv, r, col, al):
        cx, cy = uv.x * W, uv.y * H; R = int(r) + 2
        x0, x1, y0, y1 = max(0, int(cx) - R), min(W, int(cx) + R + 1), max(0, int(cy) - R), min(H, int(cy) + R + 1)
        if x0 >= x1 or y0 >= y1: return
        yy, xx = np.mgrid[y0:y1, x0:x1]; d = np.hypot(xx - cx, yy - cy)
        a = (np.clip((r - d) / max(r * 0.6, 1.0), 0, 1) * al)[..., None]
        px[y0:y1, x0:x1, :3] = px[y0:y1, x0:x1, :3] * (1 - a) + np.array(col) * a
    n = 0; rng = np.random.default_rng(4); uv = None
    for eb in ("eye_l", "eye_r"):
        E = rig.matrix_world @ rig.data.bones[eb].head_local
        u0, u1 = uv_at(E + Vector((0, 0, -0.03))), uv_at(E + Vector((0, 0, -0.04)))
        ppm = (u1 - u0).length * H / 0.01 if (u0 and u1) else 3000
        for ox, ln in CFG["tears"][eb]:
            ph = rng.random() * 6
            for i in range(90):
                t = i / 89; p = E + Vector((ox + 0.0012 * math.sin(t * 9 + ph) + 0.0006 * math.sin(t * 23 + ph), 0, -0.012 - ln * t))
                uv = uv_at(p)
                if uv: stamp(uv, (0.00045 * (1 - 0.5 * t) + 0.00025) * ppm, (0.42, 0.03, 0.04), 0.62 * (1 - 0.5 * t)); n += 1
            if uv: stamp(uv, 0.0008 * ppm, (0.36, 0.02, 0.03), 0.55)
    out = bpy.data.images.new("skin_paint", W, H, alpha=True); out.pixels.foreach_set(np.clip(px, 0, 1).ravel())
    out.filepath_raw = os.path.join(TEX, "skin_paint.png"); out.file_format = "PNG"; out.save(); bpy.data.images.remove(out)
    log("tear streak stamps", n)

def add_bangs(rig, bm):
    """Layered bang cards (strand-alpha texture) over the forehead, projected onto the head surface; face stays visible."""
    from mathutils.bvhtree import BVHTree
    me = bm.data; me.calc_loop_triangles(); V = [bm.matrix_world @ v.co for v in me.vertices]
    bvh = BVHTree.FromPolygons(V, [tuple(t.vertices) for t in me.loop_triangles])
    E = (rig.matrix_world @ rig.data.bones["eye_l"].head_local + rig.matrix_world @ rig.data.bones["eye_r"].head_local) / 2
    rng = np.random.default_rng(12); verts, faces, uvs = [], [], []
    def surf(x, z, off):
        hit, nrm, i, d = bvh.ray_cast(Vector((x, E.y - 0.3, z)), Vector((0, 1, 0)), 0.6)
        return None if hit is None else hit + nrm * off
    for n, off in ((44, 0.0100), (36, 0.0125), (26, 0.0150)):
        for i in range(n):
            x0 = -0.066 + 0.132 * (i + rng.random() * 0.8) / n; w = 0.006 + 0.005 * rng.random()
            z0 = E.z + 0.080 + 0.008 * rng.random(); z1 = E.z + 0.006 + 0.030 * (abs(x0) / 0.066) ** 1.5 + 0.022 * rng.random() ** 2
            dx = (rng.random() - 0.5) * 0.010 + x0 * 0.28
            row = []
            for j in range(7):
                t = (j / 6) ** 0.8; p = surf(x0 + dx * t * t, z0 + (z1 - z0) * t, off + 0.002 * t)
                if p is not None: row.append(p)
            if len(row) < 7:
                if len(row) < 4: continue
                row = row + [row[-1] + (row[-1] - row[-2]) * (k + 1) for k in range(7 - len(row))]
            b = len(verts); u0 = rng.random() * 0.75
            for j, p in enumerate(row):
                ww = w * (1 - 0.35 * j / 6)
                verts += [p + Vector((-ww / 2, 0, 0)), p + Vector((ww / 2, 0, 0))]
                uvs += [(u0, 1 - j / 6), (u0 + 0.25, 1 - j / 6)]
            faces += [(b + 2 * j, b + 2 * j + 1, b + 2 * j + 3, b + 2 * j + 2) for j in range(6)]
    o = new_mesh("bangs", verts, faces, rig, "head")
    uvl = o.data.uv_layers[0].data
    for poly in o.data.polygons:
        for li, vi in zip(poly.loop_indices, poly.vertices): uvl[li].uv = uvs[vi]
    log("bang cards", len(faces) // 6); return o

def setup_vrm(bm, rig, parts, look_center, chains):
    ext = rig.data.vrm_addon_extension
    ext.spec_version = "1.0"
    set_active(rig)
    r = bpy.ops.vrm.assign_vrm1_humanoid_human_bones_automatically(armature_object_name=rig.name)
    hb = ext.vrm1.humanoid.human_bones
    hb.left_eye.node.bone_name = "eye_l"; hb.right_eye.node.bone_name = "eye_r"
    assigned = {k: getattr(hb, k).node.bone_name for k in ["hips", "spine", "chest", "upper_chest", "neck", "head", "left_upper_arm", "left_lower_arm", "left_hand",
                 "right_upper_arm", "right_lower_arm", "right_hand", "left_upper_leg", "left_lower_leg", "left_foot", "left_toes", "right_upper_leg",
                 "right_lower_leg", "right_foot", "right_toes", "left_shoulder", "right_shoulder", "left_eye", "right_eye", "left_thumb_metacarpal", "left_index_proximal"]}
    log("humanoid", r, json.dumps(assigned))
    ext.vrm1.humanoid.pose = "autoPose"
    # meta
    m = ext.vrm1.meta
    m.vrm_name = NAME; m.version = "1.0.0"
    while len(m.authors): m.authors.remove(0)
    a = m.authors.add(); a.value = "Bentropie"
    m.copyright_information = "Base mesh, targets, rig and assets: MakeHuman / MPFB2 system assets (CC0 1.0)."
    m.avatar_permission = "everyone"; m.commercial_usage = "corporation"; m.credit_notation = "required"
    m.allow_redistribution = True; m.modification = "allowModification"
    m.allow_excessively_violent_usage = False; m.allow_excessively_sexual_usage = False
    m.allow_political_or_religious_usage = False; m.allow_antisocial_or_hate_usage = False
    m.other_license_url = "https://creativecommons.org/publicdomain/zero/1.0/"
    ref = m.references.add(); ref.value = "http://www.makehumancommunity.org (MakeHuman system assets, CC0)"
    m.third_party_licenses = "MakeHuman/MPFB2 base mesh, morph targets, game_engine rig, skins, eyes, eyebrows, eyelashes, teeth, hair, clothes: CC0 1.0 (makehuman_system_assets_cc0)."
    # lookAt
    la = ext.vrm1.look_at; la.type = "bone"
    hw = rig.matrix_world @ rig.data.bones["head"].head_local
    la.offset_from_head_bone = tuple(look_center - hw)
    # expressions
    ex = ext.vrm1.expressions.preset
    targets = [o for o in [bm, parts.get("lashes"), parts.get("brow"), parts.get("teeth")] if o and o.data.shape_keys]
    for e, units in EXPR.items():
        exp = getattr(ex, e)
        while len(exp.morph_target_binds): exp.morph_target_binds.remove(0)
        for o in targets:
            names = {k.name for k in o.data.shape_keys.key_blocks}
            for u, w in units:
                if u in names:
                    bnd = exp.morph_target_binds.add(); bnd.node.mesh_object_name = o.name; bnd.index = u; bnd.weight = w
        if e.startswith("blink"): exp.override_mouth = "none"
        if e in ("aa", "ih", "ou", "ee", "oh"): pass
        if e in ("happy", "angry", "sad", "relaxed", "surprised"):
            exp.override_blink = "blend"
    ex.blink.is_binary = False
    log("expressions bound", {e: len(getattr(ex, e).morph_target_binds) for e in EXPR})
    # spring bones
    sb = ext.spring_bone1
    bpy.ops.vrm.add_spring_bone1_collider(armature_object_name=rig.name)
    col = sb.colliders[-1]; col.node.bone_name = "head"; col.shape_type = "Sphere"
    hlen = rig.data.bones["head"].length
    col.shape.sphere.radius = 0.085; col.shape.sphere.offset = (0.0, hlen * 0.45, 0.0)
    for nm in ("neck_01", "spine_03"):
        bpy.ops.vrm.add_spring_bone1_collider(armature_object_name=rig.name)
        c = sb.colliders[-1]; c.node.bone_name = nm; c.shape_type = "Sphere"; c.shape.sphere.radius = 0.06 if nm == "neck_01" else 0.11
    bpy.ops.vrm.add_spring_bone1_collider_group(armature_object_name=rig.name)
    grp = sb.collider_groups[-1]; grp.vrm_name = "head_body"
    for c in sb.colliders:
        bpy.ops.vrm.add_spring_bone1_collider_group_collider(armature_object_name=rig.name, collider_group_index=len(sb.collider_groups) - 1)
        grp.colliders[-1].collider_uuid = c.uuid
    for names in chains:
        bpy.ops.vrm.add_spring_bone1_spring(armature_object_name=rig.name)
        sp = sb.springs[-1]; sp.vrm_name = names[0].rsplit("_", 1)[0]
        for nm in names:
            bpy.ops.vrm.add_spring_bone1_spring_joint(armature_object_name=rig.name, spring_index=len(sb.springs) - 1)
            j = sp.joints[-1]; j.node.bone_name = nm; j.stiffness = 0.9; j.drag_force = 0.45; j.gravity_power = 0.15; j.hit_radius = 0.02
        bpy.ops.vrm.add_spring_bone1_spring_collider_group(armature_object_name=rig.name, spring_index=len(sb.springs) - 1)
        sp.collider_groups[-1].collider_group_uuid = grp.uuid
    log("springs", len(sb.springs), "colliders", len(sb.colliders))

def main():
    bm, rig, parts = build()
    look_center = add_eye_bones(rig, parts["eyes"])
    chains = add_hair_chains(rig, parts["hair"])
    names = [k.name for k in bm.data.shape_keys.key_blocks][1:]
    transfer_keys(bm, parts["lashes"], [n for n in names if n.startswith("eye")])
    transfer_keys(bm, parts["brow"], [n for n in names if n.startswith("eyebrows") or n.startswith("eye-")])
    teeth_keys(bm, parts["teeth"], [n for n in names if n.startswith("mouth")])          # lower teeth follow the jaw in mouth keys/visemes
    for o in (bm, parts["lashes"], parts["brow"], parts["teeth"]): bake_smirk(o)
    # materials (glTF PBR, not MToon -> realistic shading in pbr.html)
    paint_tears(bm, rig)
    make_pbr(bm, "SKIN", "skin_paint.png", normal="skin3_n.png", rough=0.5)
    make_pbr(parts["eyes"], "EyeIris", "eye.png", emissive="eye_em.png", em_factor=(1.0, 1.0, 1.0), rough=0.15)
    make_pbr(parts["brow"], "brow", CFG["browtex"], alpha="BLEND", double=True, rough=0.8)
    make_pbr(parts["lashes"], "lashes", "lashes.png", alpha="BLEND", double=True, rough=0.8)
    make_pbr(parts["teeth"], "teeth", None, color=(0.85, 0.82, 0.78, 1), rough=0.3)
    make_pbr(parts["hair"], "HAIR", CFG["hairtex"], alpha="MASK", double=True, cutoff=0.35, rough=0.45)
    make_pbr(parts["suit"], "suit", "suit_cs01.png", double=True, rough=0.7)
    make_pbr(parts["shoes"], "shoes", None, color=(0.03, 0.03, 0.035, 1), rough=0.35)
    parts.update(add_props(rig, bm, parts["hair"]))
    bg = add_bangs(rig, bm); make_pbr(bg, "HAIR3", CFG["bangtex"], alpha="BLEND", double=True, rough=0.45); parts["prop_bangs"] = bg
    # rename + cleanup modifiers
    rename = {"body": bm, **{k: v for k, v in parts.items() if not k.startswith("prop_")}}
    for k, o in rename.items():
        o.name = f"{NAME}_{k}"
        for m in list(o.modifiers):
            if m.type != "ARMATURE": o.modifiers.remove(m)
    rig.name = f"{NAME}_rig"; rig.data.name = f"{NAME}_rig"
    setup_vrm(bm, rig, parts, look_center, chains)
    set_active(rig)
    res = bpy.ops.export_scene.vrm(filepath=OUT, armature_object_name=rig.name, ignore_warning=True)
    log("export", res, os.path.getsize(OUT) if os.path.exists(OUT) else "MISSING")
    with open(OUT.replace(".vrm", ".build.log"), "w") as f: f.write("\n".join(LOG) + "\n")

try:
    main()
except Exception:
    log("FATAL\n" + traceback.format_exc())
    with open(OUT.replace(".vrm", ".build.log"), "w") as f: f.write("\n".join(LOG) + "\n")
    sys.exit(1)
