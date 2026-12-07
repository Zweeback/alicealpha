# Nyx-A / Nyx-B – VRM 1.0

Zwei frei lizenzierte VRM-1.0-Avatare für das Dual-Prompt-Projekt (Nyx-A / Nyx-B).

| Datei | Bytes | SHA-256 |
|---|---|---|
| Nyx-A.vrm | 15670552 | 9fd35334de1687a944fc4cd814b7c84fd05213ff75fba14fc72e8fafa60ccf7a |
| Nyx-B.vrm | 14786920 | 6817061334a5dc37276e3775965206419195a376d8efb43ebfc63d1f0e636b54 |

- **Nyx-A:** platinblonder Bob, eisblaue Augen, kühle Palette (Navy/Lavendel).
- **Nyx-B:** lange schwarze Haare, hellbraune Augen, warm-dunkle Palette (Bordeaux/Schwarz).
- Inhalt: 54 Humanoid-Knochen (inkl. Augen), 18 Ausdrücke (aa ih ou ee oh, blink/blinkLeft/blinkRight, happy angry sad relaxed surprised, neutral, look*), LookAt (Bone), Haar-Federknochen mit Kollidern, MToon-Materialien.
- Meta: Autor „Bentropie“, avatarPermission everyone, allowModification, allowRedistribution true, kommerzielle Nutzung erlaubt (commercialUsage corporation), Credit erforderlich.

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
