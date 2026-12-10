"""Nyx trio (dark violet neon): recolor CC0 MakeHuman textures for Nyx-A (silver bob, headphones),
Nyx-B (black hair) and Nyx-C (red hair, horns). Makeup streaks + lips are painted later in build_nyx.py (needs UVs)."""
import os, sys, numpy as np
from PIL import Image, ImageFilter
D = os.path.expanduser("~/.config/blender/4.3/mpfb/data")
OUT = sys.argv[1] if len(sys.argv) > 1 else "/workspace/nyx-vrm/work/tex"
os.makedirs(OUT, exist_ok=True)

def load(p, blur=0):
    im = Image.open(os.path.join(D, p)).convert("RGBA")
    if blur:
        rgb = im.convert("RGB").filter(ImageFilter.GaussianBlur(blur)); rgb.putalpha(im.getchannel("A")); im = rgb
    return np.asarray(im).astype(np.float32) / 255.0

def save(a, name, size=None):
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8), "RGBA")
    if size: im = im.resize((size, size), Image.LANCZOS)
    im.save(os.path.join(OUT, name), optimize=True)

def lum(a): return (0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2])

def gradient(a, dark, light, gamma=1.0, contrast=1.0, norm=False):
    l = lum(a)
    if norm:
        m = a[..., 3] > 0.5
        lo, hi = np.percentile(l[m], 2), np.percentile(l[m], 98)
        l = np.clip((l - lo) / max(hi - lo, 1e-3), 0, 1)
    l = np.clip((l - l.mean()) * contrast + l.mean(), 0, 1) ** gamma
    dark, light = np.array(dark), np.array(light)
    rgb = dark[None, None, :] * (1 - l[..., None]) + light[None, None, :] * l[..., None]
    return np.concatenate([rgb, a[..., 3:4]], -1)

# --- hair (anime-ish: blurred strands, strong value range)
save(gradient(load("hair/bob01/bob01_diffuse.png", 1), (0.50, 0.50, 0.60), (0.97, 0.96, 1.0), gamma=0.7, contrast=1.1, norm=True), "A_hair.png", 1024)
save(gradient(load("hair/long01/long01_diffuse.png", 1), (0.005, 0.004, 0.008), (0.10, 0.08, 0.12), gamma=1.1, contrast=1.3, norm=True), "B_hair.png", 1024)
save(gradient(load("hair/long01/long01_diffuse.png", 1), (0.22, 0.01, 0.03), (0.86, 0.10, 0.12), gamma=0.9, contrast=1.2, norm=True), "C_hair.png", 1024)

# --- clothes: casualsuit01 atlas = shirt (top half + sleeve pieces bottom right) / jeans (bottom left)
cs = load("clothes/female_casualsuit01/female_casualsuit01_diffuse.png", 2)
H, W = cs.shape[:2]; yy, xx = np.mgrid[0:H, 0:W]
shirt = (yy < 0.46 * H) | ((xx > 0.72 * W) & (yy > 0.58 * H))
cs_top = load("clothes/female_casualsuit01/female_casualsuit01_diffuse.png", 14)   # heavy blur removes the logo print
def two(a, top, bottom):
    t = gradient(cs_top, *top[:2], contrast=top[2], norm=True); b = gradient(a, *bottom[:2], contrast=bottom[2], norm=True)
    return np.where(shirt[..., None], t, b)
save(two(cs, ((0.20, 0.20, 0.23), (0.58, 0.58, 0.62), 0.7), ((0.02, 0.02, 0.03), (0.13, 0.12, 0.15), 0.8)), "A_suit.png", 1024)
save(two(cs, ((0.015, 0.012, 0.02), (0.12, 0.10, 0.14), 0.8), ((0.02, 0.015, 0.025), (0.12, 0.10, 0.13), 0.8)), "C_suit.png", 1024)
es = load("clothes/female_elegantsuit01/female_elegantsuit01_diffuse.png", 16)   # blur away the pinstripes -> plain black
save(gradient(es, (0.015, 0.012, 0.02), (0.09, 0.08, 0.11), contrast=0.4, norm=True), "B_suit.png", 1024)
boots = gradient(load("clothes/shoes03/shoes03_diffuse.png"), (0.01, 0.01, 0.015), (0.22, 0.20, 0.26), contrast=1.1, norm=True)
for v in "ABC": save(boots, f"{v}_shoes.png", 512)

# --- skin: pale, cool, smoothed (less photoreal pores)
skin = load("skins/young_caucasian_female/young_lightskinned_female_diffuse.png", 3)
l = lum(skin)[..., None]
def pale(mul, lift, desat):
    b = skin.copy(); rgb = b[..., :3]
    rgb = rgb * (1 - desat) + l * desat
    b[..., :3] = rgb * np.array(mul) + lift; return b
save(pale((0.95, 0.94, 1.00), 0.10, 0.45), "A_skin.png", 2048)
save(pale((0.93, 0.92, 0.98), 0.12, 0.55), "B_skin.png", 2048)
save(pale((0.98, 0.93, 0.95), 0.08, 0.35), "C_skin.png", 2048)

# --- eyes: glowing violet iris (base + emissive mask)
eye = load("eyes/materials/grey_eye.png")
H, W = eye.shape[:2]; yy, xx = np.mgrid[0:H, 0:W]
dark = (lum(eye) < 0.15) & ~((xx > 0.8 * W) & (yy > 0.8 * H))
lab = np.zeros_like(dark)
cents = []
for half in (xx > yy, xx <= yy):            # two eyeballs lie on either side of the diagonal
    m = dark & half; cents.append((xx[m].mean(), yy[m].mean()))
pr = np.sqrt(dark.sum() / 2 / np.pi)
d = np.min([np.hypot(xx - cx, yy - cy) for cx, cy in cents], axis=0)
IR = pr * 4.6                                 # iris radius ~ 3.3x pupil
iris = np.clip((IR - d) / 6.0, 0, 1)
pupil = np.clip((pr * 1.05 - d) / 3.0, 0, 1)
ring = np.clip(1 - np.abs(d - IR * 0.92) / (IR * 0.12), 0, 1)
print("eye centers", [tuple(round(c) for c in x) for x in cents], "pupil r", round(pr, 1), "iris r", round(IR, 1))
def eyes(col, name):
    col = np.array(col); b = eye.copy()
    sclera = gradient(eye, (0.42, 0.40, 0.50), (0.80, 0.78, 0.86))[..., :3]
    irisc = col * (0.55 + 0.6 * np.clip(d / IR, 0, 1))[..., None] + ring[..., None] * 0.25
    rgb = sclera * (1 - iris[..., None]) + irisc * iris[..., None]
    rgb = rgb * (1 - pupil[..., None]) + np.array((0.05, 0.0, 0.1)) * pupil[..., None]
    b[..., :3] = rgb; save(b, f"{name}_eye.png", 512)
    em = np.zeros_like(eye); em[..., :3] = (col * iris[..., None] * (1 - pupil[..., None] * 0.7)); em[..., 3] = 1
    save(em, f"{name}_eye_em.png", 512)
for v in "ABC": eyes((0.58, 0.22, 1.0), v)

# --- brows / lashes
save(gradient(load("eyebrows/eyebrow001/eyebrow001.png"), (0.50, 0.50, 0.58), (0.80, 0.80, 0.88)), "A_brow.png", 512)
save(gradient(load("eyebrows/eyebrow002/eyebrow002.png"), (0.01, 0.01, 0.02), (0.10, 0.08, 0.10)), "B_brow.png", 512)
save(gradient(load("eyebrows/eyebrow002/eyebrow002.png"), (0.20, 0.02, 0.03), (0.45, 0.06, 0.08)), "C_brow.png", 512)
lash = load("eyelashes/eyelashes01/eyelashes01.png"); lash[..., :3] *= 0.2
save(lash, "lashes.png", 512)
# --- flat colour swatches for procedural parts
def sw(name, c): a = np.ones((16, 16, 4), np.float32); a[..., :3] = c; save(a, name)
sw("leather.png", (0.035, 0.03, 0.045)); sw("metal.png", (0.55, 0.53, 0.60)); sw("horn.png", (0.03, 0.025, 0.035))
sw("violet.png", (0.6, 0.25, 1.0)); sw("black.png", (0.0, 0.0, 0.0))
print("ok", sorted(os.listdir(OUT)))
