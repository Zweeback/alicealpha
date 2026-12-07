import json, struct, sys
def read(p):
    b = open(p, "rb").read(); assert b[:4] == b"glTF"
    ln = struct.unpack("<I", b[12:16])[0]; return json.loads(b[20:20 + ln]), len(b)
for p in sys.argv[1:]:
    j, n = read(p)
    print("==", p, n, "extUsed", j.get("extensionsUsed"))
    print(" images", [(i.get("name"), i.get("mimeType")) for i in j.get("images", [])])
    print(" textures", len(j.get("textures", [])))
    for m in j["materials"]:
        pbr = m.get("pbrMetallicRoughness", {}); mt = m.get("extensions", {}).get("VRMC_materials_mtoon", {})
        print("  mat", m["name"], "bct", pbr.get("baseColorTexture"), "bcf", pbr.get("baseColorFactor"), "alpha", m.get("alphaMode"), "mtoon", bool(mt), "shadeTex", mt.get("shadeMultiplyTexture"))
