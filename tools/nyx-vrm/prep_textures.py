"""Recolor CC0 MakeHuman textures into Nyx-A (cool/platinum) and Nyx-B (warm-dark/black) palettes."""
import os, sys, numpy as np
from PIL import Image
D = os.path.expanduser("~/.config/blender/4.3/mpfb/data")
OUT = sys.argv[1] if len(sys.argv) > 1 else "/workspace/nyx-vrm/work/tex"
os.makedirs(OUT, exist_ok=True)

def load(p):
    im = Image.open(os.path.join(D, p)).convert("RGBA")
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

def tint(a, mul):
    b = a.copy(); b[..., :3] *= np.array(mul)[None, None, :]; return b

# --- hair
save(gradient(load("hair/bob02/bob02_diffuse.png"), (0.55, 0.57, 0.66), (0.98, 0.97, 1.0), gamma=0.8, contrast=1.2), "A_hair.png", 1024)
save(gradient(load("hair/long01/long01_diffuse.png"), (0.01, 0.01, 0.02), (0.20, 0.13, 0.16), gamma=1.0, contrast=1.3), "B_hair.png", 1024)
# --- clothes
save(gradient(load("clothes/female_sportsuit01/female_sportsuit01_diffuse.png"), (0.05, 0.06, 0.12), (0.62, 0.66, 0.86), gamma=1.1, contrast=1.1), "A_suit.png", 1024)
save(gradient(load("clothes/female_elegantsuit01/female_elegantsuit01_diffuse.png"), (0.04, 0.0, 0.01), (0.55, 0.08, 0.12), gamma=1.25, contrast=1.2), "B_suit.png", 1024)
save(gradient(load("clothes/shoes05/shoes05_diffuse.png"), (0.30, 0.32, 0.42), (0.95, 0.96, 1.0)), "A_shoes.png", 512)
save(tint(load("clothes/shoes03/shoes03_diffuse.png"), (0.7, 0.6, 0.6)), "B_shoes.png", 512)
# --- skin: A cooler/paler, B slightly warmer
skin = load("skins/young_caucasian_female/young_lightskinned_female_diffuse.png")
a = skin.copy(); a[..., :3] = a[..., :3] * np.array([0.98, 0.99, 1.04]) * 1.04 + 0.02
save(a, "A_skin.png", 2048)
b = skin.copy(); b[..., :3] = b[..., :3] * np.array([1.0, 0.92, 0.84])
save(b, "B_skin.png", 2048)
# --- eyes / brows / lashes / teeth
save(load("eyes/materials/ice_eye.png"), "A_eye.png", 512)
save(load("eyes/materials/brownlight_eye.png"), "B_eye.png", 512)
save(gradient(load("eyebrows/eyebrow001/eyebrow001.png"), (0.55, 0.55, 0.62), (0.85, 0.85, 0.92)), "A_brow.png", 512)
save(gradient(load("eyebrows/eyebrow002/eyebrow002.png"), (0.02, 0.01, 0.02), (0.12, 0.08, 0.08)), "B_brow.png", 512)
save(load("eyelashes/eyelashes01/eyelashes01.png"), "lashes.png", 512)
print("ok", sorted(os.listdir(OUT)))
