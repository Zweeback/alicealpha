# Nyx-Trio (Nyx-A / Nyx-B / Nyx-C) – VRM 1.0

Drei frei lizenzierte VRM-1.0-Avatare im Look „dark violet neon“ (Anime-/VRM-Stil, nicht fotoreal, voll bekleidet; Horror nur über Make-up-Streifen).

| Datei | Bytes | SHA-256 |
|---|---|---|
| Nyx-A.vrm | 14107436 | 3ffa8fb8394ea366005ce1e69b6320889e6008ebec555ae85948d854414f7f5c |
| Nyx-B.vrm | 12980496 | 1d25b562d9eb78ae8b88778b5e83577564db94cb67dc6ade709ea6fe3befc72a |
| Nyx-C.vrm | 13473304 | 622cb0035a093922be9d19ad988b6d8753ef1a0a63470d1f31143b2b0dea24b6 |

- **Nyx-A:** silberweißer Bob mit Pony (Haar vor den Augen weggeschnitten), große schwarze Kopfhörer mit leuchtendem Violett-Ring (emissive), violett leuchtende Augen, schwarzer Choker mit O-Ring, schwarzes Leder-Harness über grauem Top, dunkle Make-up-Streifen unter den Augen.
- **Nyx-B:** lange schwarze Haare, blasse Haut, verschmierte dunkle Streifen, schwarze Lippen, Choker, Harness über schwarzer Jacke/Rock, im Viewer leicht schelmisches Lächeln (happy 0.45).
- **Nyx-C (neu):** lange rote Haare, zwei kleine gebogene schwarze Hörner, violett leuchtende Augen, schwarze Lippen, Choker, schwarzes Top mit Leder-Harness.
- Inhalt je Avatar: 54 Humanoid-Knochen (inkl. Augen), 18 Ausdrücke, LookAt (Bone), Haar-Federknochen mit Kollidern, MToon-Materialien mit Outlines und violettem Rim, Emission für Augen und Kopfhörer-Ringe.
- Meta: Autor „Bentropie“, avatarPermission everyone, allowModification, allowRedistribution true, kommerzielle Nutzung erlaubt (commercialUsage corporation), Credit erforderlich.

## Herkunft / Lizenz
- Basis-Mesh, Morph-Targets, Gesichtsausdrucks-Targets, Rig „game_engine“: MakeHuman / MPFB2 2.0.17.
- Haut, Augen, Brauen, Wimpern, Zähne, Haare (bob01, long01), Kleidung (female_casualsuit01, female_elegantsuit01, shoes03): `makehuman_system_assets_cc0.zip` von files.makehumancommunity.org – jede Datei „explicitly released as CC0“. Farben/Make-up per Skript umgefärbt bzw. aufgemalt.
- Kopfhörer, Hörner, Harness-Riemen, Choker, Schnallen: prozedural in `build_nyx.py` erzeugt (keine externen Assets).
- Nicht verwendet: `/alice/alice.vrm` (Lizenz verbietet Änderung).

## Nachbauen (nur freie Software)
Blender 4.3 headless + VRM-Add-on 4.10.4 (saturday06) + MPFB2 + CC0-Asset-Pack.
```
python3 tools/nyx-vrm/prep_textures_trio.py work/tex
blender -b --factory-startup --python tools/nyx-vrm/build_nyx.py -- A work/tex out/Nyx-A.vrm
blender -b --factory-startup --python tools/nyx-vrm/build_nyx.py -- B work/tex out/Nyx-B.vrm
blender -b --factory-startup --python tools/nyx-vrm/build_nyx.py -- C work/tex out/Nyx-C.vrm
```
`prep_textures.py` ist die alte A/B-Palette und passt nicht mehr zu `build_nyx.py`.
Viewer: `public/nyx/index.html` (Neon-Szene mit Gitter, Bloom; Parameter `only=A|B|C`, `shot=A|B|C|bust|full`, `clean=1`).
Test: `tools/nyx-vrm/shoot_trio.py <outdir>` (Headless Chrome + three-vrm, Viewer unter `NYX_URL`) erzeugt Screenshots und Stats-JSON. Belege: `docs/nyx-vrm-proof/trio/`.

## Noch grob
MakeHuman-Gesichter bleiben halbrealistisch (kein echtes Anime-Gesicht), Nyx-B und Nyx-C teilen sich die Frisur long01 (glatt statt wellig/zerzaust), Kopfhörer und Hörner sind einfache Primitive, Harness ohne echte Lederjacke, ~13–14 MB pro Datei (PNG-Texturen).
