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

## v3 (2026-12-10): erwachsener Tech-Look statt Schuluniform

- Schuluniform (Pullunder, Fliege, Faltenrock) komplett entfernt. Neu: enges Tech-Top mit kurzen Ärmeln (A grau, B/C schwarz) mit Nähten, Ärmel-Label und Reißverschluss, schwarzer Leder-Harness mit Schnallen, O-Ringen und Nieten, Choker schwarz mit violettem O-Ring.
- Nyx-A: silberner Bob, Kopfhörer mit von vorn sichtbaren violetten Ringen, Hose. Nyx-B: unordentliches langes schwarzes Haar, schwarze Lederjacke, Hose, Gesicht mit leichtem bösen Grinsen. Nyx-C: lange wellige rote Haare, schwarze Hörner mit violettem Kantenglanz, Tech-Shorts über blickdichten Strumpfhosen, Smirk-Gesicht.
- Gritty: Tattoos auf Unterarmen und Hals, verschmiertes dunkles Augen-Make-up, etwas dunklere Haut mit leichtem Glanz, weniger Bloom, Neon-Tunnel als Hintergrund.
- Viewer: `?pose=dyn` zeigt dynamische Posen (Kontrapost, Hand an der Hüfte bzw. Griff zur Kamera, Kopfneigung, intensive Ausdrücke, tiefe Kamera, violettes Gegenlicht).
- Gerendert: `docs/nyx-vrm-proof/trio_v3/`. Alle drei: VRM 1.0, 54 Knochen, 19 Ausdrücke, commercialUsage `corporation`.
- SHA-256: Nyx-A.vrm `3f5d5d69a9467c511b7747b8811fa5604c828605e7011019bcdd9c627ea31316`, Nyx-B.vrm `00b94bdc2101294f3b4efc1d085c58a850169fe4a3b61648614cd62bfd808f64`, Nyx-C.vrm `146dae752c2a405bb0af0a65b531fc53aefd01f3b6f5fdc0bd44d6def7b5caeb`.
- Lizenz der Basis: die VRoid-Beispielmodelle Shibu (AvatarSample_D) und Sendagaya Shino stehen unter CC0 (Primärquelle pixiv: https://vroid.pixiv.help/hc/en-us/articles/360012381793, https://vroid.pixiv.help/hc/en-us/articles/360013482714). CC0 erlaubt kommerzielle Nutzung und Veränderung, also ist `corporation` ohne Konflikt.
- Noch offen: B und C teilen sich Shinos Gesicht und Haarbasis (verformt). Die Ärmelsäume und die Jackenkante sind gezackt, und die Jacke hat weder Reißverschluss noch Kragen. Shorts und Strumpfhose sind farblich kaum zu unterscheiden. Die Posen gibt es nur im Viewer, sie sind nicht in den VRMs gespeichert.

## v4 (2026-12-10): lebendige Gesichter, PBR-Viewer, kräftige Farben

- Mund: Die alten Ausdrücke happy/angry öffneten den Mund (ALL_Joy/ALL_Angry, Zähne passten nicht zum Kopf). Jetzt sind happy/angry/relaxed neu belegt: Schmunzeln mit einem Mundwinkel (neuer Shape-Key `Fcl_MTH_Smirk`, einseitig), schärfere Brauen, weit offene Augen, keine halb geschlossenen Lider, Mund bleibt geschlossen. Das ruhige Gesicht ist entsprechend lebendiger eingebacken.
- B und C klar unterscheidbar: B schärfere, gewinkelte Brauen + schwarzer Wing-Liner, Smirk rechts; C gerundete, weit offene Augen, höhere Brauen + rotvioletter Smoky Eye, Smirk links. A bleibt der Dunkelviolett-Look.
- Outfit: Ärmelsäume planar abgeschnitten mit Leder-Cuffs, Jacke von B mit begradigter Kante, Metallreißverschluss und Stehkragen, Shorts von C hell-grau mit Gürtelband und Schnalle gegen dunkle Latex-Strumpfhose, V-Naht an Hose/Strumpfhose entfernt (weicher Falloff statt harter Auswahl, keine Panel-Nähte auf Beinen). Schmutz-/Scuff-Texturen und Sommersprossen (nur Dreck und Make-up).
- Viewer `public/nyx/pbr.html` (Parameter `pose=lean|dyn`, `look=toon`, `lx`, `bl`, `fx=lite`, `dof=0`): MeshPhysicalMaterial (Haut mit Roughness-Variation, Sheen, Fake-SSS; Leder mit Bump, Clearcoat; Metall metallisch), dunkle praktische Lichter (warmes Key von unten, violette/blaue Rims, kaltes Taschenlampen-Spot mit sichtbarem Lichtkegel, Staub), selektiver Bloom nur auf Augen und Neon, Filmkorn, Vignette, chromatische Aberration, ACES, leichte Tiefenunschärfe, Sättigung/Kontrast. Auf Handys (`fx=lite`) ohne Tiefenunschärfe.
- SHA-256: Nyx-A.vrm `1e1ed3813d2da694e03f5909527e3995d0e21e7b780c69a5cefea46d9fd06cb9`, Nyx-B.vrm `d4d839c435d133a8ec6b36ff152833c7016efe6f199926acd376de990c469aa1`, Nyx-C.vrm `abe40cee3cefa5ff5f1eb76b465a5b46816225bb795f5f1afd50762d7efdeec3`. Renders: `docs/nyx-vrm-proof/trio_v4/`.
- Ehrlich: Das ist Echtzeit-VRM mit Anime-Gesichtern, kein Video-KI-Fotorealismus; Haut und Gesichter bleiben stilisiert (kein Dirt-Decal im Viewer, nur in den Texturen). Offen: Haare/Gesicht von B und C teilen die Shino-Basis, Augen-Make-up wirkt eher als Schlieren, kleine Dreiecke/Nähte am Schritt von B/C in Posen, Arme in den Lean-Posen sind einfach, Lichtkegel überstrahlt die Brust leicht.
- v4.1 (nur Stirn): Die Marken auf der Stirn kamen vom Schmutz-/Sommersprossen-/Scuff-Pass, der auf die ganze Gesichtstextur gelegt wurde. `clean_forehead()` in build_nyx_vroid.py glättet die Stirnregion der Haut-UV nach dem Pass (aufhellend gewichtetes Weichzeichnen), sonst nichts geändert. Viewer: Hautbump 0.35→0.1 (weniger Glitzern), Canvas-CSS width/height 100% (Hochformat auf Handys war vorher zu groß und die Avatare saßen unten), Debug-Zeile entfernt. SHA-256: Nyx-A.vrm `2e0ab7aa62baaa64e25d528cad1ba3de91ae7a7dd6cba15d9fc87fb95e1762e6`, Nyx-B.vrm `035d61445a56291a4b79ccd1b8db9b9e1daffe2f0916a6ce6562db5200f5bcee`, Nyx-C.vrm `908944f826c96551250f96254c3a2a32df49aabcba50dba088a87ced9878dfcf`. Renders und Viewer-Tests: `docs/nyx-vrm-proof/trio_v4_1/`.
- v5 (näher an ref_A, im VRM-Rahmen): Brauen in Haarton umgefärbt (kein blauer Strich mehr durch Pony-Lücken, A/C), Haartexturen mit feinen Strähnen + einzelnen hellen Haaren, 8–12 lose Strähnen als dünne Röhren am Kopf, neue Iris (Fasern, dunkler Limbusring, Pupille, Catchlight, emissiver Rand) und Iris/Highlight auf 84–86 % verkleinert (mehr Augenweiß, weniger Anime), Haut mit Poren-Normalmap (1024) und wärmerer SSS-artiger Schattenfarbe, im PBR-Viewer leichter Schweißglanz ohne Glitzer-Bump. B: weicher 4-mm-Halo und untere Lidlinie entfernt, keine Tränenstreifen mehr; C: Lidschatten/Liner nur oben (kein Kreis um das Auge), keine Tränenstreifen, Fcl_EYE_Surprised 0.34→0.18. SHA-256: Nyx-A.vrm `73dbf788c6b7f2d2a8357274dcf37a8a04f87cfe372eb2fabe8515b33d98bc9a`, Nyx-B.vrm `7fdd84500ddcf36a77acac9e7d2110a61575d8329158550860b63ffb1a1bc130`, Nyx-C.vrm `df032ae3e8094222670eda3abeaeae639106399ee175b4d8406207febf10ab44`. Renders/Tests: `docs/nyx-vrm-proof/trio_v5/`.
- Nyx-A-real (Prototyp, nur A): neue Pipeline statt VRoid. MPFB2 2.0.18 (MakeHuman für Blender, headless) mit CC0-System-Assets: weiblicher Körper mit realistischen Proportionen und Gesichts-Targets Richtung ref_A, MakeHuman-Haut (young_caucasian_female, blasser, leichter Schmutz, Poren-Normalmap), High-Poly-Augen mit violetter Iris + Emission, Brauen/Wimpern, Haar short02 weiß, T-Shirt/Jeans (casualsuit01) dunkel umgefärbt, Schuhe; Kopfhörer mit Neonringen, Halsband mit O-Ring und Harness-Gurte aus v5 vereinfacht übernommen. game_engine-Rig -> VRM-1.0-Humanoid, Ausdrücke aus MakeHuman-Expression-Units (blink, aa, happy, angry ...), 3 Haar-Federketten. glTF-PBR-Materialien statt MToon (Alpha/Emission per `patch_glb_real.py` gesetzt). Viewer: `pbr.html?model=real&only=A&frame=head|body` (Standardansichten unverändert). Skripte: `tools/nyx-vrm/build_nyx_real.py`, `make_tex_real.py`, `patch_glb_real.py`. SHA-256 Nyx-A-real.vrm `5384fd726df64511f230afdb1bf09a029fddf9efc863bfc8cf5f2bc56c37473e`. Renders: `docs/nyx-vrm-proof/real_A/`. Ehrlich: wirkt wie ein Mensch, aber noch nach Spiel-NPC/MakeHuman, Haut zu warm/glänzend, Haar-Cards einfach, Federbewegung schwach.
- Nyx-A-real Runde 2: lange weiße Haare (MakeHuman long01) + 54 geschichtete Pony-Karten mit Strähnen-Alpha-Textur (Gesicht frei), offenes Smirk-Grinsen aus ref_A als Standardgesicht (mouth-open + einseitiger Mundwinkel + leicht gesenkte Brauen in Basis gebacken), dünne rote Tränenspuren unter den Augen, mehr Schmutz, kühlere und mattere Haut mit dünnem Schweißglanz im PBR-Viewer, Halsband als flaches, an den Hals angepasstes Lederband, 4 Haar-Federketten (12 Gelenke). SHA-256 Nyx-A-real.vrm `7c26c8a6aa352ab54a87b3fc4945f7500b0012aaa0c4ae9502922f483d423b70`. Renders: `docs/nyx-vrm-proof/real_A_r2/`. Ehrlich: deutlich näher an ref_A als f0defa1, aber Pony wirkt noch kartig, Zähne starr (Unterkiefer bewegt sich nicht mit), Haut bleibt MakeHuman-glatt.

## Realistic prototypes – Round 3 (Nyx-A-real + Nyx-B-real)

- `pbr.html?model=real` now loads **Nyx-A-real.vrm** (A) and **Nyx-B-real.vrm** (B); VRoid v5 `Nyx-A/B/C.vrm` and all default views unchanged. New `yaw=<deg>` with `frame=head|body` for 3/4 views.
- Build: `blender -b --factory-startup --python tools/nyx-vrm/build_nyx_real.py -- A|B <tex> <out>.vrm`, then `python3 tools/nyx-vrm/patch_glb_real.py <out>.vrm`; textures from `make_tex_real.py` + `make_tex_real_r3.py` (CC0 MakeHuman assets, free tools only).
- Face: more MPFB targets toward ref_A (cheekbones/hollow cheeks, narrower chin/jaw, upturned nose, fuller lips, taller eye opening). B: rounder-oval face, feline eye corners, black hair + black bangs, dark brows (PR #169 look, ref_duo dark-haired).
- Skin: new albedo with subtle mottling, pores, faint freckles + finer pore normal map (scale 0.4).
- Jaw/teeth: lower teeth now have rigid jaw shape keys (mean chin displacement of every `mouth-*` key), bound to the VRM expressions/visemes; the default smirk is baked after key transfer so teeth match the open mouth.
- Bangs: 3 layers / ~93 narrower cards, alpha BLEND with a soft top fade (no hard crown block).
- Proof: `docs/nyx-vrm-proof/real_r3/`.
