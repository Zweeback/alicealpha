import json, struct, sys
p = sys.argv[1]; b = open(p, 'rb').read()
n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); rest = b[20 + n:]
fix = {"brow": dict(alphaMode="BLEND"), "lashes": dict(alphaMode="BLEND"), "HAIR": dict(alphaMode="MASK", alphaCutoff=0.35), "HAIR3": dict(alphaMode="MASK", alphaCutoff=0.3),
       "neon": dict(emissiveFactor=[0.6, 0.25, 1.0]), "EyeIris": dict(emissiveFactor=[1.0, 1.0, 1.0], alphaMode="MASK", alphaCutoff=0.5)}
for m in j["materials"]:
    k = m["name"].split("_", 1)[1]
    if k in fix: m.update(fix[k])
    if k == "SKIN" and "normalTexture" in m: m["normalTexture"]["scale"] = 0.35
js = json.dumps(j, separators=(",", ":")).encode(); js += b" " * ((4 - len(js) % 4) % 4)
out = struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + len(rest)) + struct.pack('<I4s', len(js), b'JSON') + js + rest
open(p, 'wb').write(out); print("patched", [(m["name"], m.get("alphaMode"), m.get("emissiveFactor")) for m in j["materials"] if m["name"].split("_", 1)[1] in fix])
