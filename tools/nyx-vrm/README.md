# Nyx-Trio (Nyx-A / Nyx-B / Nyx-C) – VRM 1.0

Drei frei lizenzierte VRM-1.0-Avatare im Look „dark violet neon“ (Anime-/VRM-Stil, nicht fotoreal, voll bekleidet; Horror nur über Make-up-Streifen).

| Datei | Bytes | SHA-256 |
|---|---|---|
| Nyx-A.vrm | 12944996 | b90913c1d01d7107dd59684bd522f57a075be1226b8b1f424b3aa7c22a99be4e |
| Nyx-B.vrm | 10958136 | 35a4d8fe4484ebdf312c18fea9452349e49da5dfdbec697fd3cc068f31f0eaeb |
| Nyx-C.vrm | 11169528 | 778a2fa485b57e71e17213beaf3d4e2c683cc378486a9f209e2e12c97d0457dc |

**v2 (Anime-Gesichter):** Basis sind jetzt CC0-VRoid-Beispielmodelle von pixiv (VRM 0.x, nach VRM 1.0 konvertiert mit `tools/nyx-vrm/build_nyx_vroid.py`):
- Nyx-A: „Sendagaya Shibu“ (β Ver AvatarSample_1), CC0 laut https://vroid.pixiv.help/hc/en-us/articles/360012381793
- Nyx-B, Nyx-C: „Sendagaya Shino“, CC0 laut https://vroid.pixiv.help/hc/en-us/articles/360013482714
- Übersicht CC0-Modelle: https://vroid.pixiv.help/hc/en-us/articles/4402614652569 ; Download (ohne Login) über den CC0-Spiegel https://opengameart.org/content/vroid-studio-cc0-models (avatarsample_d_0.zip, sendagaya_shino.zip).
- Haare/Kleidung umgefärbt, Iris violett + Emission, Make-up-Streifen auf die Gesichtstextur gemalt, Lippen dunkel, Kopfhörer (A), Hörner (C), Choker prozedural.
- Nachbauen: `blender -b --factory-startup --python tools/nyx-vrm/build_nyx_vroid.py -- A AvatarSample_D.vrm <swatch_tex> work out/Nyx-A.vrm` (B/C mit „Sendagaya Shino.vrm“; Swatches aus `prep_textures_trio.py`).
- Noch offen in v2: Schuluniform (Weste/Rock/Schleife) statt Tech-Top, kein Harness, keine Lederjacke für B, B und C teilen Frisur/Gesicht von Shino.

Die v1-Beschreibung (MakeHuman-Basis, `build_nyx.py`) unten gilt nur noch für den alten Stand.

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
