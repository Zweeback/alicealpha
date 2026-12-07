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
def log(*a):
    s = " ".join(str(x) for x in a); print("[nyx]", s, flush=True); LOG.append(s)

CFG = {
  "A": dict(name="Nyx-A",
    macro=dict(gender=0.0, age=0.47, muscle=0.5, weight=0.40, height=0.58, proportions=0.6, cupsize=0.45, firmness=0.6,
               race={"asian": 0.15, "caucasian": 0.85, "african": 0.0}),
    targets={"head/head-oval": 0.6, "nose/nose-scale-horiz-decr": 0.35, "chin/chin-width-decr": 0.3,
             "eyes/l-eye-corner1-up": 0.3, "eyes/r-eye-corner1-up": 0.3, "cheek/l-cheek-bones-incr": 0.4, "cheek/r-cheek-bones-incr": 0.4},
    hair="hair/bob02/bob02.mhclo", brow="eyebrows/eyebrow001/eyebrow001.mhclo",
    clothes=["clothes/female_sportsuit01/female_sportsuit01.mhclo", "clothes/shoes05/shoes05.mhclo"],
    tex=dict(skin="A_skin.png", hair="A_hair.png", eye="A_eye.png", brow="A_brow.png", suit="A_suit.png", shoes="A_shoes.png"),
    shade=dict(skin=(0.80, 0.72, 0.82), hair=(0.62, 0.64, 0.78), suit=(0.45, 0.48, 0.70)),
    hair_chains=[("hair_L", 0.055, 0.0), ("hair_R", -0.055, 0.0), ("hair_B", 0.0, 0.07)], chain_len=2, hair_drop=0.13),
  "B": dict(name="Nyx-B",
    macro=dict(gender=0.0, age=0.5, muscle=0.45, weight=0.47, height=0.50, proportions=0.55, cupsize=0.6, firmness=0.55,
               race={"asian": 0.0, "caucasian": 0.8, "african": 0.2}),
    targets={"head/head-round": 0.35, "mouth/mouth-lowerlip-volume-incr": 0.5, "mouth/mouth-upperlip-volume-incr": 0.35,
             "nose/nose-scale-vert-decr": 0.2, "chin/chin-prominent-decr": 0.3,
             "eyes/l-eye-corner2-up": 0.35, "eyes/r-eye-corner2-up": 0.35},
    hair="hair/long01/long01.mhclo", brow="eyebrows/eyebrow002/eyebrow002.mhclo",
    clothes=["clothes/female_elegantsuit01/female_elegantsuit01.mhclo", "clothes/shoes03/shoes03.mhclo"],
    tex=dict(skin="B_skin.png", hair="B_hair.png", eye="B_eye.png", brow="B_brow.png", suit="B_suit.png", shoes="B_shoes.png"),
    shade=dict(skin=(0.78, 0.58, 0.55), hair=(0.05, 0.03, 0.06), suit=(0.22, 0.02, 0.05)),
    hair_chains=[("hair_L", 0.06, 0.02), ("hair_R", -0.06, 0.02), ("hair_BL", 0.035, 0.075), ("hair_BR", -0.035, 0.075)], chain_len=3, hair_drop=0.33),
}[VAR]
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

def make_mtoon(obj, key, tex, shade, alpha=None, double=False, cutoff=0.5):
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
        mt.shading_toony_factor = 0.75; mt.shading_shift_factor = -0.05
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
    m.copyright_information = "Base mesh, targets, rig and assets: MakeHuman / MPFB2 system assets (CC0 1.0)."
    m.avatar_permission = "everyone"; m.commercial_usage = "personalNonProfit"; m.credit_notation = "required"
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
    chains = add_hair_chains(rig, parts["hair"])
    names = [k.name for k in bm.data.shape_keys.key_blocks][1:]
    transfer_keys(bm, parts["lashes"], [n for n in names if n.startswith("eye")])
    transfer_keys(bm, parts["brow"], [n for n in names if n.startswith("eyebrows") or n.startswith("eye-")])
    # materials
    T, S = CFG["tex"], CFG["shade"]
    make_mtoon(bm, "skin", T["skin"], S["skin"])
    make_mtoon(parts["eyes"], "eye", T["eye"], (0.85, 0.85, 0.9), alpha="MASK", cutoff=0.5)
    make_mtoon(parts["brow"], "brow", T["brow"], (0.3, 0.3, 0.3), alpha="BLEND", double=True)
    make_mtoon(parts["lashes"], "lashes", "lashes.png", (0.1, 0.1, 0.1), alpha="BLEND", double=True)
    make_mtoon(parts["teeth"], "teeth", T["skin"], (0.8, 0.8, 0.8))
    make_mtoon(parts["hair"], "hair", T["hair"], S["hair"], alpha="MASK", double=True, cutoff=0.4)
    make_mtoon(parts["suit"], "suit", T["suit"], S["suit"], double=True)
    make_mtoon(parts["shoes"], "shoes", T["shoes"], S["suit"])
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
