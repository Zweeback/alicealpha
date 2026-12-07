# Nyx-A / Nyx-B – VRM 1.0

Zwei frei lizenzierte VRM-1.0-Avatare für das Dual-Prompt-Projekt (Nyx-A / Nyx-B).

| Datei | Bytes | SHA-256 |
|---|---|---|
| Nyx-A.vrm | 15670556 | 40775aa649a7c6f06c7c72772a5da644969301da2c11b648df2b61d784d93afe |
| Nyx-B.vrm | 14786928 | 613dc5d7ee643c8963cb97de0aeb6074e95f5a8f386ec90a91b6a5d25a71b8b1 |

- **Nyx-A:** platinblonder Bob, eisblaue Augen, kühle Palette (Navy/Lavendel).
- **Nyx-B:** lange schwarze Haare, hellbraune Augen, warm-dunkle Palette (Bordeaux/Schwarz).
- Inhalt: 54 Humanoid-Knochen (inkl. Augen), 18 Ausdrücke (aa ih ou ee oh, blink/blinkLeft/blinkRight, happy angry sad relaxed surprised, neutral, look*), LookAt (Bone), Haar-Federknochen mit Kollidern, MToon-Materialien.
- Meta: Autor „Bentropie“, avatarPermission everyone, allowModification, allowRedistribution true, personalNonProfit, Credit erforderlich.

## Herkunft / Lizenz
- Basis-Mesh, Morph-Targets, Gesichtsausdrucks-Targets, Rig „game_engine“: MakeHuman / MPFB2 2.0.17.
- Haut, Augen, Brauen, Wimpern, Zähne, Haare (bob02, long01), Kleidung (female_sportsuit01, female_elegantsuit01, shoes05, shoes03): `makehuman_system_assets_cc0.zip` von files.makehumancommunity.org – jede Datei „explicitly released as CC0“.
- Nicht verwendet: `/alice/alice.vrm` (Lizenz verbietet Änderung).

## Nachbauen (nur freie Software)
Blender 4.3 headless + VRM-Add-on 4.10.4 (saturday06) + MPFB2 + CC0-Asset-Pack.
```
python3 tools/nyx-vrm/prep_textures.py work/tex
blender -b --factory-startup --python tools/nyx-vrm/build_nyx.py -- A work/tex out/Nyx-A.vrm
blender -b --factory-startup --python tools/nyx-vrm/build_nyx.py -- B work/tex out/Nyx-B.vrm
```
Test: `tools/nyx-vrm/shoot.py` (Headless Chrome + three-vrm) erzeugt Screenshots und `threevrm_load.json`.

## Noch grob
MakeHuman-Look (kein Anime-Stil), Nyx-A-Pony verdeckt ein Auge, einfache Haar-Federketten, aa wirkt etwas gequält, keine Outlines, ~15 MB pro Datei (PNG-Texturen).
