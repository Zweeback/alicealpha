"""Build Nyx-A / Nyx-B VRM 1.0 avatars headless.
Usage: blender -b --factory-startup --python build_nyx.py -- <A|B> <tex_dir> <out.vrm>
Base: MakeHuman/MPFB2 base mesh, targets, game_engine rig, CC0 system assets (all CC0)."""
import sys, os, math, json, traceback
import addon_utils, bpy, bmesh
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
FWD = -1
def log(*a):
    s = " ".join(str(x) for x in a); print("[nyx]", s, flush=True); LOG.append(s)

LEATHER_RIM = (0.20, 0.09, 0.38)
CFG = {
  "A": dict(name="Nyx-A",
    macro=dict(gender=0.0, age=0.45, muscle=0.5, weight=0.40, height=0.58, proportions=0.6, cupsize=0.45, firmness=0.6,
               race={"asian": 0.2, "caucasian": 0.8, "african": 0.0}),
    targets={"head/head-oval": 0.6, "nose/nose-scale-horiz-decr": 0.4, "chin/chin-width-decr": 0.4, "eyes/l-eye-scale-incr": 0.5, "eyes/r-eye-scale-incr": 0.5,
             "eyes/l-eye-corner1-up": 0.3, "eyes/r-eye-corner1-up": 0.3, "cheek/l-cheek-bones-incr": 0.4, "cheek/r-cheek-bones-incr": 0.4},
    hair="hair/bob01/bob01.mhclo", brow="eyebrows/eyebrow001/eyebrow001.mhclo",
    clothes=["clothes/female_casualsuit01/female_casualsuit01.mhclo", "clothes/shoes03/shoes03.mhclo"],
    shade=dict(skin=(0.72, 0.62, 0.78), hair=(0.55, 0.52, 0.72), suit=(0.30, 0.26, 0.40)),
    acc=["headphones"], straps=True, bangs=0.02, lips=(0.30, 0.12, 0.24, 0.55),
    makeup=dict(color=(0.06, 0.02, 0.08), streaks=[(-0.004, 0.030), (0.004, 0.022)], smudge=0.55),
    hair_chains=[("hair_L", 0.055, 0.0), ("hair_R", -0.055, 0.0), ("hair_B", 0.0, 0.07)], chain_len=2, hair_drop=0.13),
  "B": dict(name="Nyx-B",
    macro=dict(gender=0.0, age=0.47, muscle=0.45, weight=0.45, height=0.52, proportions=0.6, cupsize=0.55, firmness=0.55,
               race={"asian": 0.0, "caucasian": 0.95, "african": 0.05}),
    targets={"head/head-round": 0.3, "mouth/mouth-lowerlip-volume-incr": 0.4, "mouth/mouth-upperlip-volume-incr": 0.3, "eyes/l-eye-scale-incr": 0.45, "eyes/r-eye-scale-incr": 0.45,
             "nose/nose-scale-vert-decr": 0.25, "chin/chin-prominent-decr": 0.3,
             "eyes/l-eye-corner2-up": 0.35, "eyes/r-eye-corner2-up": 0.35},
    hair="hair/long01/long01.mhclo", brow="eyebrows/eyebrow002/eyebrow002.mhclo",
    clothes=["clothes/female_elegantsuit01/female_elegantsuit01.mhclo", "clothes/shoes03/shoes03.mhclo"],
    shade=dict(skin=(0.70, 0.60, 0.76), hair=(0.02, 0.01, 0.04), suit=(0.02, 0.01, 0.03)),
    acc=[], straps=True, hair_rim=0.25, lips=(0.05, 0.02, 0.06, 0.85),
    makeup=dict(color=(0.03, 0.01, 0.04), streaks=[(-0.007, 0.034), (0.0, 0.046), (0.007, 0.028)], smudge=0.8),
    hair_chains=[("hair_L", 0.06, 0.02), ("hair_R", -0.06, 0.02), ("hair_BL", 0.035, 0.075), ("hair_BR", -0.035, 0.075)], chain_len=3, hair_drop=0.33),
  "C": dict(name="Nyx-C",
    macro=dict(gender=0.0, age=0.46, muscle=0.5, weight=0.44, height=0.56, proportions=0.6, cupsize=0.55, firmness=0.6,
               race={"asian": 0.05, "caucasian": 0.95, "african": 0.0}),
    targets={"head/head-oval": 0.4, "nose/nose-scale-horiz-decr": 0.3, "chin/chin-width-decr": 0.3, "eyes/l-eye-scale-incr": 0.5, "eyes/r-eye-scale-incr": 0.5,
             "eyes/l-eye-corner1-up": 0.45, "eyes/r-eye-corner1-up": 0.45, "mouth/mouth-lowerlip-volume-incr": 0.3},
    hair="hair/long01/long01.mhclo", brow="eyebrows/eyebrow002/eyebrow002.mhclo",
    clothes=["clothes/female_casualsuit01/female_casualsuit01.mhclo", "clothes/shoes03/shoes03.mhclo"],
    shade=dict(skin=(0.76, 0.60, 0.70), hair=(0.30, 0.02, 0.08), suit=(0.02, 0.01, 0.03)),
    acc=["horns"], straps=True, lips=(0.04, 0.02, 0.05, 0.85),
    makeup=dict(color=(0.04, 0.01, 0.05), streaks=[(-0.005, 0.032), (0.005, 0.040)], smudge=0.65),
    hair_chains=[("hair_L", 0.06, 0.02), ("hair_R", -0.06, 0.02), ("hair_BL", 0.035, 0.075), ("hair_BR", -0.035, 0.075)], chain_len=3, hair_drop=0.33),
}[VAR]
CFG["tex"] = {k: f"{VAR}_{k}.png" for k in ("skin", "hair", "eye", "eye_em", "brow", "suit", "shoes")}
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
    capture_landmarks(bm)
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

def cut_bangs(rig, hair, eye_c):
    """Trim hair hanging in front of the eyes -> fringe ending just above the brows."""
    hw = rig.matrix_world @ rig.data.bones["head"].head_local
    f = 1 if eye_c.y > hw.y else -1
    mw = hair.matrix_world; b = bmesh.new(); b.from_mesh(hair.data)
    kill = [fc for fc in b.faces if (lambda c: c.z < eye_c.z + CFG["bangs"] and (c.y - eye_c.y) * f > -0.035 and abs(c.x) < 0.072)(mw @ fc.calc_center_median())]
    bmesh.ops.delete(b, geom=kill, context="FACES")
    loose = [v for v in b.verts if not v.link_faces]; bmesh.ops.delete(b, geom=loose, context="VERTS")
    b.to_mesh(hair.data); b.free(); hair.data.update()
    log("bangs cut faces", len(kill))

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


INFO = {}
def capture_landmarks(bm):
    """World positions of lower lids / ears / mouth and UV triangles of the lips (before helper verts are deleted)."""
    mw = bm.matrix_world
    def members(name):
        g = bm.vertex_groups.get(name)
        if not g: return []
        return [v.index for v in bm.data.vertices if any(x.group == g.index and x.weight > 0 for x in v.groups)]
    def cen(idx): return sum((mw @ bm.data.vertices[i].co for i in idx), Vector()) / max(len(idx), 1)
    for nm in ("joint-l-lowerlid", "joint-r-lowerlid", "joint-l-eye", "joint-r-eye", "joint-mouth", "joint-head", "joint-neck"):
        INFO[nm] = cen(members(nm))
    ears = members("ears"); pos = [i for i in ears if (mw @ bm.data.vertices[i].co).x > 0]; neg = [i for i in ears if (mw @ bm.data.vertices[i].co).x <= 0]
    INFO["ear+"], INFO["ear-"] = cen(pos), cen(neg)
    INFO["ear_pts"] = [mw @ bm.data.vertices[i].co for i in ears]
    lips = set(members("lips")); uv = bm.data.uv_layers.active.data; tris = []
    for poly in bm.data.polygons:
        if all(v in lips for v in poly.vertices):
            L = [tuple(uv[li].uv) for li in poly.loop_indices]
            for k in range(1, len(L) - 1): tris.append((L[0], L[k], L[k + 1]))
    INFO["lip_tris"] = tris
    log("landmarks", {k: tuple(round(x, 3) for x in v) for k, v in INFO.items() if isinstance(v, Vector)}, "lip tris", len(tris))

def paint_skin(body, src, dst):
    """Paint horror makeup (smudge + drip streaks under the eyes) and lipstick into the skin texture via raycast -> UV."""
    import numpy as np
    from mathutils.bvhtree import BVHTree
    from mathutils.geometry import barycentric_transform
    me = body.data; me.calc_loop_triangles(); mw = body.matrix_world
    verts = [mw @ v.co for v in me.vertices]; uvl = me.uv_layers.active.data
    tris = [tuple(t.vertices) for t in me.loop_triangles]; tl = [tuple(t.loops) for t in me.loop_triangles]
    bvh = BVHTree.FromPolygons(verts, tris)
    img = bpy.data.images.load(os.path.join(TEX, src)); W, H = img.size
    px = np.empty(W * H * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(H, W, 4)
    def uv_at(p, fwd):
        o = p - fwd * 0.2
        hit, nrm, idx, dist = bvh.ray_cast(o, fwd, 0.4)
        if hit is None or (hit - p).dot(fwd) > 0.006: return None
        a, b, c = (verts[i] for i in tris[idx]); ua, ub, uc = (Vector((*uvl[l].uv, 0)) for l in tl[idx])
        return barycentric_transform(hit, a, b, c, ua, ub, uc)
    def stamp(uv, r, col, alpha):
        cx, cy = uv.x * W, uv.y * H; R = int(r) + 2
        x0, x1, y0, y1 = max(0, int(cx) - R), min(W, int(cx) + R + 1), max(0, int(cy) - R), min(H, int(cy) + R + 1)
        if x0 >= x1 or y0 >= y1: return
        yy, xx = np.mgrid[y0:y1, x0:x1]; d = np.hypot(xx - cx, yy - cy)
        a = (np.clip((r - d) / max(r * 0.5, 1.0), 0, 1) * alpha)[..., None]
        px[y0:y1, x0:x1, :3] = px[y0:y1, x0:x1, :3] * (1 - a) + np.array(col) * a
    fwd = Vector((0, 1, 0)) if FWD < 0 else Vector((0, -1, 0))  # ray travels from in front of the face towards the back
    E = INFO["eye+"]
    u0, u1 = uv_at(E + Vector((0, 0, -0.025)), fwd), uv_at(E + Vector((0, 0, -0.035)), fwd)
    ppm = ((u1 - u0).length * W / 0.01) if (u0 and u1) else 3000.0   # texture pixels per metre on the face
    M = CFG["makeup"]; col = M["color"]; n_ok = 0
    for ek in ("eye+", "eye-"):
        L = INFO[ek] + Vector((0, 0, -0.011)); side = 1 if L.x > 0 else -1
        # soft smudge under the eye
        for dx in np.linspace(-0.014, 0.014, 15):
            for dz in np.linspace(-0.009, -0.002, 6):
                uv = uv_at(L + Vector((dx, 0, dz)), fwd)
                if uv:
                    fall = (1 - abs(dx) / 0.016) * (1 - abs(dz + 0.004) / 0.007)
                    stamp(uv, 0.0028 * ppm, col, max(0.0, fall) * 0.22 * M["smudge"]); n_ok += 1
        # drip streaks
        for k, (ox, ln) in enumerate(M["streaks"]):
            for i in range(60):
                t = i / 59.0
                p = L + Vector((side * ox + 0.0012 * math.sin(t * 9 + k), 0, -0.003 - ln * t))
                uv = uv_at(p, fwd)
                if uv: stamp(uv, (0.0013 * (1 - t) + 0.0004) * ppm, col, 0.85 * (1 - 0.6 * t)); n_ok += 1
    # lipstick
    lr, lg, lb, la = CFG["lips"]; n_lip = 0
    for tri in INFO["lip_tris"]:
        P = np.array(tri) * np.array([W, H]); x0, y0 = np.floor(P.min(0)).astype(int); x1, y1 = np.ceil(P.max(0)).astype(int) + 1
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, W), min(y1, H)
        if x0 >= x1 or y0 >= y1: continue
        yy, xx = np.mgrid[y0:y1, x0:x1] + 0.5
        (ax, ay), (bx, by), (cx, cy) = P; den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 1e-9: continue
        w1 = ((by - cy) * (xx - cx) + (cx - bx) * (yy - cy)) / den; w2 = ((cy - ay) * (xx - cx) + (ax - cx) * (yy - cy)) / den; w3 = 1 - w1 - w2
        m = ((w1 >= -0.02) & (w2 >= -0.02) & (w3 >= -0.02))[..., None] * la
        px[y0:y1, x0:x1, :3] = px[y0:y1, x0:x1, :3] * (1 - m) + np.array((lr, lg, lb)) * m; n_lip += 1
    img.pixels.foreach_set(px.ravel()); img.filepath_raw = os.path.join(TEX, dst); img.file_format = "PNG"; img.save()
    bpy.data.images.remove(img)
    log("paint_skin", dst, "ppm", round(ppm), "samples", n_ok, "lip tris", n_lip)

def new_mesh(name, verts, faces, rig, bone):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    me.uv_layers.new(name="UVMap")
    for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    vg = o.vertex_groups.new(name=bone); vg.add(list(range(len(verts))), 1.0, "REPLACE")
    o.parent = rig; o.matrix_parent_inverse = rig.matrix_world.inverted()
    m = o.modifiers.new("Armature", "ARMATURE"); m.object = rig
    return o

def tube(path, radii, seg=14, closed=False, cap0=True, cap1=True):
    """Generalised tube along a polyline (parallel-transport frames). Returns verts, faces."""
    n = len(path); verts = []; faces = []; a = None
    for i, p in enumerate(path):
        if closed: t = (path[(i + 1) % n] - path[i - 1]).normalized()
        else: t = (path[min(i + 1, n - 1)] - path[max(i - 1, 0)]).normalized()
        a = t.orthogonal().normalized() if a is None else (a - t * a.dot(t)).normalized()
        b = t.cross(a)
        for k in range(seg):
            ang = 2 * math.pi * k / seg; verts.append(p + (a * math.cos(ang) + b * math.sin(ang)) * radii[i])
    rings = n if closed else n - 1
    for i in range(rings):
        j = (i + 1) % n
        for k in range(seg):
            k2 = (k + 1) % seg; faces.append((i * seg + k, i * seg + k2, j * seg + k2, j * seg + k))
    if not closed:
        if cap0: verts.append(path[0]); c = len(verts) - 1; faces += [(c, (k + 1) % seg, k) for k in range(seg)]
        if cap1: verts.append(path[-1]); c = len(verts) - 1; o = (n - 1) * seg; faces += [(c, o + k, o + (k + 1) % seg) for k in range(seg)]
    return verts, faces

def merge(*parts):
    V, F = [], []
    for v, f in parts:
        o = len(V); V += v; F += [tuple(i + o for i in x) for x in f]
    return V, F

def head_frame(rig):
    hb = rig.data.bones["head"]; hw = rig.matrix_world @ hb.head_local; ht = rig.matrix_world @ hb.tail_local
    return hw, ht, (ht - hw).length

def add_headphones(rig, hair, body):
    """Over-ear headphones: two cups + emissive violet rings + head band + small antenna; rigid on head bone."""
    hw, ht, hlen = head_frame(rig)
    ec = (INFO["ear+"] + INFO["ear-"]) / 2; ez = ec.z; ey = ec.y
    hv = [hair.matrix_world @ v.co for v in hair.data.vertices] + [body.matrix_world @ v.co for v in body.data.vertices if (body.matrix_world @ v.co).z > ez - 0.04]
    near = sorted(abs(p.x) for p in hv if abs(p.z - ez) < 0.02 and abs(p.y - ey) < 0.025)
    half = near[int(len(near) * 0.9)] + 0.002
    top = max(p.z for p in hv if abs(p.x) < 0.03)
    depth, R = 0.026, 0.042
    cups, rings, band = [], [], []
    for s in (1, -1):
        x0, x1 = s * half, s * (half + depth)
        cups.append(tube([Vector((x0, ey, ez)), Vector((x0 + s * depth * 0.5, ey, ez)), Vector((x1, ey, ez))], [R * 0.9, R, R * 0.92], seg=28))
        ring = [Vector((x1 + s * 0.002, ey + 0.035 * math.cos(2 * math.pi * k / 48), ez + 0.035 * math.sin(2 * math.pi * k / 48))) for k in range(48)]
        rings.append(tube(ring, [0.0048] * 48, seg=10, closed=True))
    A, B = half + depth * 0.5, top - ez + 0.012
    arc = [Vector((A * math.cos(math.pi * i / 32), ey + 0.004, ez + 0.02 + (B - 0.02) * math.sin(math.pi * i / 32))) for i in range(33)]
    band.append(tube(arc, [0.0075] * 33, seg=12))
    s = 1 if FWD < 0 else -1
    ant = [Vector((half + depth * 0.6, ey + 0.012, ez + R * 0.6)), Vector((half + depth * 0.65, ey + 0.022, ez + R + 0.05))]
    band.append(tube(ant, [0.003, 0.002], seg=8))
    o1 = new_mesh("headphones", *merge(*cups, *band), rig, "head")
    o2 = new_mesh("headphone_rings", *merge(*rings), rig, "head")
    log("headphones half-width", round(half, 3), "ear z", round(ez, 3), "top", round(top, 3))
    return o1, o2

def add_horns(rig, hair):
    """Two small curved horns growing out of the hair at the top of the head; rigid on head bone."""
    hw, ht, hlen = head_frame(rig)
    hv = [hair.matrix_world @ v.co for v in hair.data.vertices]
    cy = (INFO["ear+"].y + INFO["ear-"].y) / 2; f = -1 if FWD < 0 else 1   # f*dy = forward
    parts = []
    for s in (1, -1):
        bx = s * 0.042; by = cy + f * 0.035
        cand = [p for p in hv if abs(p.x - bx) < 0.012 and abs(p.y - by) < 0.015]
        bz = (max(p.z for p in cand) if cand else ht.z) - 0.006
        path, radii = [], []
        for i in range(18):
            t = i / 17
            dx = s * (0.020 * math.sin(math.pi * 0.9 * t) - 0.006 * t ** 3)
            dy = -f * (0.030 * t - 0.022 * t ** 3)      # back, then the tip curls forward
            dz = 0.088 * t - 0.014 * t * t
            path.append(Vector((bx + dx, by + dy, bz + dz))); radii.append(0.0135 * (1 - t) ** 0.85 + 0.0007)
        parts.append(tube(path, radii, seg=16, cap1=False))
    o = new_mesh("horns", *merge(*parts), rig, "head")
    log("horns base z", round(bz, 3))
    return o

def strap_from(src, rig, name, pick, offset, thick=0.0018):
    """Duplicate the faces of `src` chosen by pick(face_center_world, dominant_bone) and push them out along the
    normals -> conforming strap/band that inherits src skin weights."""
    import bmesh as _bm
    o = src.copy(); o.data = src.data.copy(); o.name = name; bpy.context.collection.objects.link(o)
    if o.data.shape_keys: o.shape_key_clear()
    for m in list(o.modifiers):
        if m.type != "ARMATURE": o.modifiers.remove(m)
    gi = {g.index: g.name for g in o.vertex_groups}; mw = o.matrix_world
    dom = []
    for v in o.data.vertices:
        gs = [(x.weight, gi.get(x.group, "")) for x in v.groups if gi.get(x.group, "") in rig.data.bones]
        dom.append(max(gs)[1] if gs else "")
    b = _bm.new(); b.from_mesh(o.data); b.faces.ensure_lookup_table()
    kill = []
    for fc in b.faces:
        c = mw @ fc.calc_center_median()
        bones = {dom[v.index] for v in fc.verts}
        if not pick(c, bones): kill.append(fc)
    _bm.ops.delete(b, geom=kill, context="FACES")
    for v in b.verts: v.co += v.normal * offset
    if thick > 0:
        _bm.ops.solidify(b, geom=list(b.faces), thickness=thick)
    b.to_mesh(o.data); b.free(); o.data.update()
    log("strap", name, "faces", len(o.data.polygons))
    return o

def _dominant(o, rig):
    gi = {g.index: g.name for g in o.vertex_groups}; dom = []
    for v in o.data.vertices:
        gs = [(x.weight, gi.get(x.group, "")) for x in v.groups if gi.get(x.group, "") in rig.data.bones]
        dom.append(max(gs)[1] if gs else "")
    return dom

def _surface(o, rig, allowed):
    """BVH over the faces of o whose verts are all dominated by bones in `allowed` + KD tree for weight lookup."""
    from mathutils.bvhtree import BVHTree
    from mathutils.kdtree import KDTree
    dom = _dominant(o, rig); mw = o.matrix_world; o.data.calc_loop_triangles()
    V = [mw @ v.co for v in o.data.vertices]
    T = [tuple(t.vertices) for t in o.data.loop_triangles if all(dom[i] in allowed for i in t.vertices)]
    kd = KDTree(len(V))
    for i, p in enumerate(V): kd.insert(p, i)
    kd.balance()
    return BVHTree.FromPolygons(V, T), kd, V

def ribbon(name, rig, src, bvh, kd, pts_dirs, width, off, closed=False, zmin=-9.0):
    """Flat strap following the surface: for each (origin, direction) ray hit build a cross-section of `width`
    lying in the surface, pushed out by `off`. Skin weights copied from the nearest source vertex."""
    hits = []
    for o, d in pts_dirs:
        h, n, i, dist = bvh.ray_cast(o, d, 2.0)
        if h is not None and h.z >= zmin: hits.append((h, n))
    if len(hits) < 3: log("ribbon", name, "too few hits", len(hits)); return None
    # light smoothing of the polyline
    P = [h for h, _ in hits]; N = [n for _, n in hits]
    for _ in range(2):
        P = [P[i] if (not closed and i in (0, len(P) - 1)) else (P[i - 1] + P[i] * 2 + P[(i + 1) % len(P)]) / 4 for i in range(len(P))]
    verts, faces = [], []; n = len(P)
    for i in range(n):
        t = (P[(i + 1) % n] - P[i - 1]) if closed else (P[min(i + 1, n - 1)] - P[max(i - 1, 0)])
        t.normalize(); nn = N[i].normalized(); sd = t.cross(nn).normalized()
        c = P[i] + nn * off
        verts += [c - sd * width / 2, c + sd * width / 2, c + sd * width / 2 - nn * off * 0.6, c - sd * width / 2 - nn * off * 0.6]
    segs = n if closed else n - 1
    for i in range(segs):
        j = (i + 1) % n; a, b = i * 4, j * 4
        faces += [(a, a + 1, b + 1, b), (a + 1, a + 2, b + 2, b + 1), (a + 2, a + 3, b + 3, b + 2), (a + 3, a, b, b + 3)]
    if not closed: faces += [(0, 3, 2, 1), ((n - 1) * 4, (n - 1) * 4 + 1, (n - 1) * 4 + 2, (n - 1) * 4 + 3)]
    o = new_mesh(name, verts, faces, rig, "spine_03")
    o.vertex_groups.clear()
    gi = {g.index: g.name for g in src.vertex_groups}
    groups = {}
    for vi, p in enumerate(verts):
        _, si, _ = kd.find(p)
        for x in src.data.vertices[si].groups:
            nm = gi.get(x.group, "")
            if nm in rig.data.bones and x.weight > 0:
                g = groups.get(nm) or o.vertex_groups.new(name=nm); groups[nm] = g; g.add([vi], x.weight, "REPLACE")
    return o, P, N

def buckle(P, N, up, sd, w, h, off):
    c = P + N * off; pts = [c + sd * (w / 2) * a + up * (h / 2) * b for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    path = []
    for k in range(4):
        for t in range(6): path.append(pts[k].lerp(pts[(k + 1) % 4], t / 6))
    return tube(path, [0.0016] * len(path), seg=6, closed=True)

def add_straps(rig, body, suit):
    B = lambda n: rig.matrix_world @ rig.data.bones[n].head_local
    torso = {"pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "clavicle_l", "clavicle_r"}
    z1, z2, z3 = B("spine_01").z, B("spine_02").z, B("spine_03").z
    zs = B("clavicle_l").z; zn = B("neck_01").z; nl = rig.data.bones["neck_01"].length
    yc = B("spine_03").y
    bvh, kd, V = _surface(suit, rig, torso)
    f = Vector((0, FWD, 0))
    parts_v = []; metal = []; objs = []
    zb1 = z2 * 0.3 + z3 * 0.7; zbelt = z1 + 0.015
    # horizontal loops (underbust band + belt): rays from outside towards the body axis
    loops = {}
    for nm, z in (("band", zb1), ("belt", zbelt)):
        pd = []
        for k in range(72):
            ang = 2 * math.pi * k / 72; d = Vector((math.sin(ang), math.cos(ang), 0))
            pd.append((Vector((0, yc, z)) + d * 0.6, -d))
        r = ribbon(nm, rig, suit, bvh, kd, pd, 0.024 if nm == "band" else 0.032, 0.0045, closed=True)
        if r: objs.append(r[0]); loops[nm] = r
    # vertical shoulder straps: polar sweep in the y-z plane around a chest centre
    zc = (zb1 + zs) / 2
    for sgn in (1, -1):
        x = sgn * 0.062; pd = []
        for k in range(61):
            th = math.radians(-70 + 320 * k / 60)            # front-low -> over the shoulder -> back-low
            d = Vector((0, FWD * math.cos(th), math.sin(th)))  # th=0 points straight forward
            pd.append((Vector((x, yc, zc)) + d * 0.6, -d))
        r = ribbon(f"strap_{'l' if sgn > 0 else 'r'}", rig, suit, bvh, kd, pd, 0.022, 0.0055, zmin=zbelt - 0.01)
        if r:
            objs.append(r[0])
            # buckles where the strap crosses the band at the front
            P, N = r[1], r[2]
            for i in range(len(P)):
                if abs(P[i].z - zb1) < 0.012 and (P[i].y - yc) * FWD > 0:
                    sd = Vector((1, 0, 0)); up = N[i].cross(sd).normalized()
                    metal.append(buckle(P[i], N[i], up, sd, 0.03, 0.026, 0.0085)); break
    # merge leather ribbons into one object (keeps weights via join)
    for o in objs: o.select_set(False)
    harness = objs[0]
    if len(objs) > 1:
        set_active(harness)
        for o in objs[1:]: o.select_set(True)
        bpy.ops.object.join()
    harness.name = "harness"
    # choker: closed ribbon around the neck (rays towards the neck axis)
    nb, nkd, _ = _surface(body, rig, {"neck_01", "head"})
    zc2 = zn + nl * 0.35; nc = B("neck_01").lerp(rig.matrix_world @ rig.data.bones["neck_01"].tail_local, 0.35)
    pd = []
    for k in range(64):
        ang = 2 * math.pi * k / 64; d = Vector((math.sin(ang), math.cos(ang), 0))
        pd.append((Vector((nc.x, nc.y, zc2)) + d * 0.3, -d))
    choker, CP, CN = ribbon("choker", rig, body, nb, nkd, pd, 0.02, 0.0035, closed=True)
    front = min(range(len(CP)), key=lambda i: CP[i].y * -FWD)
    ctr = CP[front] + CN[front] * 0.007 + Vector((0, 0, -0.016))
    ring = [ctr + Vector((0.009 * math.cos(2 * math.pi * k / 32), 0, 0.009 * math.sin(2 * math.pi * k / 32))) for k in range(32)]
    metal.append(tube(ring, [0.0018] * 32, seg=8, closed=True))
    mo = new_mesh("buckles", *merge(*metal), rig, "spine_03")
    # ring + buckles: weight to the nearest body bone (neck ring -> neck, buckles -> chest)
    mo.vertex_groups.clear(); gN = mo.vertex_groups.new(name="neck_01"); gC = mo.vertex_groups.new(name="spine_03")
    for v in mo.data.vertices: (gN if v.co.z > zs else gC).add([v.index], 1.0, "REPLACE")
    log("straps z", round(z1, 3), round(z2, 3), round(z3, 3), "shoulder", round(zs, 3), "choker z", round(zc2, 3), "loops", list(loops))
    return harness, choker, mo

def make_mtoon(obj, key, tex, shade, alpha=None, double=False, cutoff=0.5, toony=0.9, shift=-0.1, em_tex=None, em=(0, 0, 0), rim=None, rim_power=3.0, rim_lift=0.05, outline=0.0):
    from bl_ext.user_default.vrm.editor.mtoon1.property_group import convert_material_to_mtoon1
    mname = f"{NAME}_{key}"
    mat = bpy.data.materials.get(mname)
    if not mat:
        mat = bpy.data.materials.new(mname); mat.use_nodes = True
        nt = mat.node_tree; bsdf = nt.nodes["Principled BSDF"]
        tn = nt.nodes.new("ShaderNodeTexImage"); tn.image = tex_img(tex)
        nt.links.new(tn.outputs["Color"], bsdf.inputs["Base Color"])
        if alpha: nt.links.new(tn.outputs["Alpha"], bsdf.inputs["Alpha"])
        convert_material_to_mtoon1(mat)
        g = mat.vrm_addon_extension.mtoon1; g.enabled = True; mt = g.extensions.vrmc_materials_mtoon
        g.pbr_metallic_roughness.base_color_texture.index.source = tex_img(tex)
        mt.shade_multiply_texture.index.source = tex_img(tex)
        g.pbr_metallic_roughness.base_color_factor = (1.0, 1.0, 1.0, 1.0)
        mt.shade_color_factor = shade
        mt.shading_toony_factor = toony; mt.shading_shift_factor = shift
        if em_tex: g.emissive_texture.index.source = tex_img(em_tex)
        g.emissive_factor = em
        g.extensions.khr_materials_emissive_strength.emissive_strength = 1.0
        if rim:
            mt.parametric_rim_color_factor = rim; mt.parametric_rim_fresnel_power_factor = rim_power
            mt.parametric_rim_lift_factor = rim_lift; mt.rim_lighting_mix_factor = 1.0
        if outline > 0:
            mt.outline_width_mode = "worldCoordinates"; mt.outline_width_factor = outline
            mt.outline_color_factor = (0.04, 0.01, 0.07); mt.outline_lighting_mix_factor = 0.0
        if alpha:
            g.alpha_mode = alpha
            if alpha == "MASK": g.alpha_cutoff = cutoff
        g.double_sided = double
    obj.data.materials.clear(); obj.data.materials.append(mat)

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
    m.copyright_information = "Base mesh, targets, rig and assets: MakeHuman / MPFB2 system assets (CC0 1.0). Headphones, horns, harness, choker: procedural (build_nyx.py)."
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
    targets = [o for o in [bm, parts.get("lashes"), parts.get("brow")] if o and o.data.shape_keys]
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
    if CFG.get("bangs"): cut_bangs(rig, parts["hair"], look_center)
    chains = add_hair_chains(rig, parts["hair"])
    names = [k.name for k in bm.data.shape_keys.key_blocks][1:]
    transfer_keys(bm, parts["lashes"], [n for n in names if n.startswith("eye")])
    transfer_keys(bm, parts["brow"], [n for n in names if n.startswith("eyebrows") or n.startswith("eye-")])
    # orientation: +1 if the character faces +Y, -1 if it faces -Y (MPFB default)
    global FWD
    FWD = 1 if look_center.y > (rig.matrix_world @ rig.data.bones["head"].head_local).y else -1
    log("facing", FWD)
    ev = [parts["eyes"].matrix_world @ v.co for v in parts["eyes"].data.vertices]
    for sgn, k in ((1, "eye+"), (-1, "eye-")):
        pts = [p for p in ev if p.x * sgn > 0]; INFO[k] = sum(pts, Vector()) / len(pts)
    # extras: straps/choker, headphones, horns
    extra = {}
    if CFG.get("straps"):
        h, c, r = add_straps(rig, bm, parts["suit"]); extra.update(harness=h, choker=c, choker_ring=r)
    if "headphones" in CFG["acc"]:
        o1, o2 = add_headphones(rig, parts["hair"], bm); extra.update(headphones=o1, headphone_rings=o2)
    if "horns" in CFG["acc"]:
        extra["horns"] = add_horns(rig, parts["hair"])
    # skin: painted makeup + lips
    paint_skin(bm, CFG["tex"]["skin"], f"{VAR}_skin_paint.png")
    # materials (MToon, toon-ish, violet rim, dark outlines)
    T, S = CFG["tex"], CFG["shade"]; RIM = LEATHER_RIM
    make_mtoon(bm, "skin", f"{VAR}_skin_paint.png", S["skin"], toony=0.85, shift=-0.05, rim=tuple(c * 0.35 for c in RIM), outline=0.0012)
    make_mtoon(parts["eyes"], "eye", T["eye"], (0.85, 0.85, 0.9), alpha="MASK", cutoff=0.5, toony=0.5, em_tex=T["eye_em"], em=(1.0, 1.0, 1.0))
    make_mtoon(parts["brow"], "brow", T["brow"], (0.3, 0.3, 0.3), alpha="BLEND", double=True)
    make_mtoon(parts["lashes"], "lashes", "lashes.png", (0.05, 0.05, 0.05), alpha="BLEND", double=True)
    make_mtoon(parts["teeth"], "teeth", T["skin"], (0.8, 0.8, 0.8))
    make_mtoon(parts["hair"], "hair", T["hair"], S["hair"], alpha="MASK", double=True, cutoff=0.4, toony=0.8, rim=tuple(c * CFG.get("hair_rim", 0.6) for c in RIM), rim_power=3.0, outline=0.0008)
    make_mtoon(parts["suit"], "suit", T["suit"], S["suit"], double=True, rim=tuple(c * 0.6 for c in RIM), outline=0.0012)
    make_mtoon(parts["shoes"], "shoes", T["shoes"], S["suit"], rim=tuple(c * 0.5 for c in RIM), outline=0.0012)
    for k in ("harness", "choker", "headphones", "horns"):
        if k in extra: make_mtoon(extra[k], "leather", "leather.png", (0.01, 0.005, 0.015), double=True, toony=0.7, rim=tuple(c * 0.9 for c in RIM), rim_power=2.0, outline=0.0008)
    if "choker_ring" in extra: make_mtoon(extra["choker_ring"], "metal", "metal.png", (0.2, 0.18, 0.25), toony=0.6)
    if "headphone_rings" in extra: make_mtoon(extra["headphone_rings"], "neon", "violet.png", (0.6, 0.25, 1.0), toony=0.0, em=(0.6, 0.25, 1.0))
    parts.update(extra)
    # teeth texture: use own png if present
    tp = os.path.join(UD, "teeth/teeth_base/teeth.png")
    if os.path.isfile(tp):
        img = bpy.data.images.load(tp, check_existing=True)
        g = bpy.data.materials[f"{NAME}_teeth"].vrm_addon_extension.mtoon1
        g.pbr_metallic_roughness.base_color_texture.index.source = img; g.extensions.vrmc_materials_mtoon.shade_multiply_texture.index.source = img
    # rename + cleanup modifiers
    rename = {"body": bm, **parts}
    for k, o in rename.items():
        o.name = f"{NAME}_{k}"
        for m in list(o.modifiers):
            if m.type != "ARMATURE": o.modifiers.remove(m)
    rig.name = f"{NAME}_rig"; rig.data.name = f"{NAME}_rig"
    setup_vrm(bm, rig, parts, look_center, chains)
    bpy.ops.wm.save_as_mainfile(filepath=OUT.replace(".vrm", ".blend"))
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
