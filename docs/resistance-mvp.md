# RESISTANCE MVP

Branch: `resistance/mvp-0` · Milestone: [Resistance MVP](https://github.com/Zweeback/alicealpha/milestone/2)

## Strikter MVP-Scope

- EIN Nano-Körper: **Lunge**
- EIN Bakterien-Typ, EIN Virus-Typ
- Cell-Shade-Pipeline in **Three.js** (flache Farben, harte Ink-Outlines, skalen-invariante Silhouetten)
- Fluffiger 3D-Junge als spielbarer Charakter mit einfachem Movement
- EIN harter Cut Deck→Nano mit visueller Brücke (kein nahtloser Zoom)
- Resistenz-Tabelle als JSON-Datenstruktur, die die KI beeinflusst

**Nicht im MVP:** Flottenkommando, Hangar, mehrere Körper, Wirtschaft.

## Öffnen

`/resistance/` wird additiv wie `/nyx/` ausgeliefert: `public/resistance/` landet beim Vite-Build in `dist/resistance/`.

```bash
npm run dev          # dann http://localhost:5173/resistance/
# oder nur statisch:
python3 -m http.server 8080 --directory public   # http://localhost:8080/resistance/
```

Kamera-Presets: `/resistance/?cam=wide` und `/resistance/?cam=close`.
Optionaler VRM-Hook: `/resistance/?vrm=../nyx/Nyx-A.vrm` (der Platzhalter bleibt Standard; `alice.vrm` wird vom Hook abgelehnt).

Debug-Hooks für automatische Beweise: `window.__RESISTANCE_READY__`, `window.__RESISTANCE_STATS__`.

## Dateien

| Datei | Inhalt |
|---|---|
| `public/resistance/shaders/cellShade.js` | Cell-Shade-Shader (Commit 1): quantisierte Cel-Bänder, harter Specular-Step, kühler Rim-Step, Inverted-Hull-Outline mit bildschirmkonstanter Dicke |
| `public/resistance/index.html` | Seite mit HUD-Badge und Importmap (Three.js wie `/nyx/`) |
| `public/resistance/scene.js` | Szene: Lungen-Gewebe (pulsierende Alveolen, Bronchien-Bögen, Schleimhaut-Ränder), Jungen-Platzhalter mit Schal, Haarbüscheln und Anker-Glow |
| `tests/resistance-cellshade.test.js` | Vitest-Checks für den Shader |

## Issues im Milestone

1. #178 Cell-Shade-Rendering-Grundlage
2. #179 Spielbarer Junge, Movement & Craft-als-Waffe
3. #180 Harter Cut Deck→Nano & Gesinnung
4. #181 Bakterium & Virus mit Gesinnungs-KI
5. #182 Resistenz-Tabelle JSON & Weltanschauungs-Kampf
6. #183 Metroid-Scan-Modus, Symbol-Schicht & MVP-Abnahme

## Konzept-Erweiterung (Benjamin, 18.12.2026)

Diese fünf Mechaniken gehören zum Konzept und sind als Abnahmekriterien in den Issues 2–6 verankert. Für MVP-0 (Issue 1) sind sie noch nicht implementiert.

1. **Outlaw-/Gesinnungssystem (WoW-artig):** Der Spieler wählt Seite: für die Antikörper/das Immunsystem kämpfen oder die Infektion (Dünste/Miasma) übernehmen und die Gegenseite spielen. Das ist keine reine Deko: Es verändert das Verhalten der Nano-KI und welche Glyphen-Erzählungen freigeschaltet werden. → Issue 3 (Wahl + Persistenz), Issue 4 (KI-Reaktion).
2. **Weltanschauungs-Kampf (Control-artig):** Kampf ist ideologisch und physisch. Auf der Symbol-Ebene kämpft man mit Bedeutungen, z. B. eine Gebrüder-Grimm-Fabel gegen eine Resistenz-Mutation. Wer die tiefere Erzählung kontrolliert, gewinnt die Nano-Schlachten. → Issue 5.
3. **Metroid-Scan als Leseakt:** Das Scannen eines Nano-Organismus liefert nicht nur Stats, sondern die darunterliegende Glyphen-Erzählung. Scan = Lesen = Verstehen = Sieg. Der Scan-Modus ist ein eigener Spielmodus. → Issue 6.
4. **Movement:** Mischung aus Metroid (schwer, anzuggebunden), Astral Chain (Leine/Bindung, Arm-als-Rakete-Physik) und Tribes (Ski-Momentum). Das Movement hängt von der Nano-Form ab, die der Junge trägt. → Issue 2.
5. **Craft-als-Waffe:** Diorama-Basteln am Arbeitstisch ist direkte Kampfmechanik. Was man baut, nimmt man mit in den Nano-Körper; ein selbstgebauter Nano-Roboter ist gleichzeitig Werkzeug und Waffe. → Issue 2.

## Regeln

- Kein Merge ohne explizites Go von Benjamin.
- Nur freie/Open-Source-Werkzeuge.
- `/alice/`, `/minimal/` und `/alice/alice.vrm` werden nicht angefasst.

## Vertikaler Slice (Turbo-Modus, 18.12.2026)

Startlevel: `/resistance/` (Deck) oder `/resistance/?level=lung` (Nano-Lunge).

Steuerung: WASD / Pfeiltasten oder Touch-Joystick = laufen, Maus ziehen = Kamera drehen, Mausrad = Zoom, **E** oder **Tab** oder Button = harter Cut Deck ⇄ Nano mit Runen-Brücke, **R** oder Button = Resistenz-Tabelle ein/aus.

- **Level 1, Don-Karnage-Luftschiff-Deck:** dunkle, verwitterte Holzplanken, Stahlplatten mit Nieten, rote Reling, cyan Neon-Gefahrenstreifen, Maschinengehäuse mit Zahnrädern und roter Warnleuchte, Schornstein, Propeller am Heck, Steuerhaus, Mast, stürmischer kalter Himmel, Anker-Bake.
- **Level 2, Nano-Lunge:** kalter, dunkel-karminer Höhlenboden mit Bronchial-Rippen, pulsierende Alveolen-Kuppeln, Bronchien-Bögen und -Röhren, rot/cyan leuchtende Adern.
- **Harter Cut:** E / Tab / Button. Runen-Glyphen blenden auf, dann Weißblitz und harter Wechsel. Kein nahtloser Zoom.
- **Glyphen-Pathogene:** 3 Bazillen-Runen (Bakterium, cyan, patrouillieren, weichen aus) und 2 Viren-Siegel (Virus, rot, kreisen und ziehen zum Jungen). Tempo und Aggression kommen aus der JSON-Resistenz-Tabelle (`public/resistance/data/resistance-table.json`).
- Noch roh: Gesinnungswahl, Craft-als-Waffe, Scan-Modus und Movement-Varianten pro Nano-Form sind noch nicht drin (Issues #179–#183, Label `jules`).

## Art Direction (Benjamin, 18.12.2026)

Weg vom niedlichen, warmen Ghibli-Look. Richtung **Ghost in the Shell + Rumpelstilzchen**: kälter, härter, dunkler, bedrohlich, trailerhaft überzeichnet.

- Palette: dunkler, kalter Industriestahl und Schiefer, tiefe Schattenbänder, harte kontrastreiche Cel-Schatten.
- Akzente: scharfes Rot- und Cyan-Neon (Gefahrenstreifen, kaltes Cyan-Rim-Light, karminrote Warnleuchten und Adern), industrieller Verschleiß.
- Deck: abgedunkelter, verwitterter Stahl und zerschrammtes dunkles Holz, hartes Rot/Cyan-Neon, schwerer stürmischer Himmel.
- Nano-Lunge: kalte, dunkel-karmin/schieferfarbene organisch-industrielle Höhle mit Cyan/Rot-Adern und unheimlichen Grimm/Rumpelstilzchen-Runen-Pathogenen.
- Junge: schärfere, intensivere Silhouette (dunkler Mantel, kantige Stiefel, nach hinten gerissene Haarzacken, taktisches Cyan-Visier, roter Schal, cyan/roter Anker-Ring), kein Pastell.
