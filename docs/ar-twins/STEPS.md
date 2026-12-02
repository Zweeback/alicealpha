# Alice & Sami in AR — Schritte, Geräte, Blocker

Stand: 2. Dezember 2026, Europe/Berlin. Live-Ziel: https://alicealpha.onrender.com/twins/ar/

PR 164 (Passthrough-MVP) ist auf `main` (Merge `47264ab`). Health-Revision auf Render stimmte mit diesem SHA überein, Titel `/twins/ar/` „Alice & Sami · AR“. Pixel-Vorschau (GitHub Pages, unabhängig von Render): https://zweeback.github.io/alice-twins-ar-preview/twins/ar/

WebXR im Browser, keine App-Installation. Die bestehende Anruf-Seite `/twins/` bleibt. Die VRM-Datei, `/alice/`, `/minimal/`, die INK-UI und PR 147 werden nicht verändert. Der Branch `twins-webrtc-proof` bleibt liegen.

## 1. Was gebaut wurde

1. Bestand aufgenommen: `/twins/` aus PR 160 (Merge `f6fe619`) läuft live, Health-Revision stimmte mit dem Merge überein. Chat auf dem Server ist weiterhin nicht operational (kein kostenloser Schlüssel).
2. Neue Multi-Page-Route in `apps/twins/`: Vite baut `public/twins/` (Anruf) und `public/twins/ar/` (AR).
3. Beide Personas teilen sich eine Three.js-Szene, dieselbe unveränderte `/alice/alice.vrm`, Formant-Lip-Sync, Piper-Stimme und die Antwortkette `/api/chat` → WebLLM → vorbereitete Sätze (sichtbar markiert).
4. **Alicealpha:** rotes Haar und blaue Augen der Original-VRM (keine Haar-Umfärbung). Schaut zur Kamera, bleibt nach dem Platzieren stehen.
5. **Sami Elisa Cooper:** schwarzes Haar, dunkleres Outfit, langsamere/tiefere Stimme. Schaut zur Kamera. Kommt nur näher, wenn sie angesprochen wurde oder die Nutzerin / der Nutzer näher als etwa 1,5 m ist; sonst hält sie etwa 2,1 m Abstand. Kein expliziter Inhalt.
6. **Scan-Basis:** in AR optionale WebXR-Features (hit-test, plane-detection, depth-sensing, mesh-detection, anchors, dom-overlay, local-floor), dargestellt als blasses lila Drahtgitter / Punktewolke. Auf dem Desktop ein nachgebildeter Raumscan (Boden, Wände, Möbel, Punkte, Netz), damit die Seite ohne Headset nutzbar ist.
7. Platzieren per Klick/Tipp auf den Boden (Hit-Test in AR). Auswahl per Tipp auf die Figur. Text und Mikro (Web Speech) über das DOM-Overlay.
8. Scan-Export als XYZ bleibt. Zusätzlich: Wohnungs-Scan (zweite Ausbaustufe, siehe Abschnitt 8).
9. Drei GitHub-Issues (Label `jules`):
   - https://github.com/Zweeback/alicealpha/issues/161 Quest 3 mesh-detection polish
   - https://github.com/Zweeback/alicealpha/issues/162 Sami proximity tuning
   - https://github.com/Zweeback/alicealpha/issues/163 Scan point-cloud export
   Copilot ließ sich in dieser Sitzung nicht zuweisen (API 403 / ungültiger Assignee). Jules hat sie zum Zeitpunkt der Erstellung noch nicht aufgenommen.

## 2. Bauen und lokal ansehen

```bash
cd apps/twins
npm ci
npm run build          # schreibt nach public/twins/ und public/twins/ar/
npm run dev            # http://localhost:5173/twins/ und /twins/ar/
```

Der bestehende Render-Dienst liefert `public/` unverändert aus, sobald der Commit auf `main` ist. Kein neues Hosting, keine kostenpflichtigen APIs.

## 3. Geräte-Test

Gemeinsam: die Seite braucht **HTTPS** (bei Render gegeben) und eine erste Gestenaktion, bevor Kamera oder Mikro angehen. Die VRM (ca. 6,4 MB) lädt einmal. Stimme: vorbereitete MP3s sofort, frei gesprochene KI-Antworten laden Piper im Browser (~63 MB, einmalig).

### Pixel 9a (Chrome + ARCore)

1. Chrome aktuell, Google Play-Dienste / ARCore installiert und nicht deaktiviert.
2. Telefon und Chrome-Kamera- sowie Mikrofonrecht für die Seite erlauben.
3. https://alicealpha.onrender.com/twins/ar/ öffnen. Oben sollte „AR bereit“ stehen, nicht nur „Vorschau“.
4. „AR starten“ tippen. Der echte Raum (Pass-Through) erscheint; erkannte Ebenen/Meshes/Tiefe als lila Gitter oder Punkte.
5. Auf den Boden tippen: zuerst Alice, dann Sami. Sie bleiben stehen (Anker, falls das Gerät Anchors liefert).
6. Eine Figur antippen, dann schreiben oder „Mikro“ nutzen. Sami darf sich nur bei Ansprache oder unter ~1,5 m nähern.
7. Wenn „AR starten“ fehlt oder fehlschlägt: ARCore, Kamerarecht, und ob eine andere AR-App die Kamera hält, prüfen. Die Vorschau funktioniert trotzdem.

Bekannte Gerätegrenze: Chrome auf Android unterstützt Hit-Test und oft Ebenen; Mesh-Detection und Depth sind nicht auf jedem Gerät da. Die Seite fordert sie nur optional an und läuft ohne sie weiter.

### Meta Quest 3 (Quest Browser / Meta Horizon)

1. Quest-Browser (Meta Horizon Browser) öffnen, nicht eine isolierte 2D-Webview ohne WebXR.
2. https://alicealpha.onrender.com/twins/ar/ aufrufen, „AR starten“.
3. Pass-Through sollte den echten Raum zeigen. Quest 3 kann Mesh-Detection liefern — dann erscheint die Raumgeometrie als lila Drahtgitter. Das ist der Scan.
4. Mit Zeiger oder Tipp den Boden wählen, beide Figuren platzieren, eine auswählen, sprechen oder schreiben. Das DOM-Overlay trägt die Leiste.
5. Controller-Tracking und Mesh-Stabilität sind der Punkt, den Issue „Quest 3 mesh-detection polish“ vertiefen soll.

Wenn immersive-AR im Quest-Browser abgelehnt wird: Browser-Version notieren und die Desktop-Vorschau nutzen. Kein Sideload, keine APK.

### Desktop (Vorschau)

Jeder aktuelle Desktop-Browser zeigt den nachgebildeten Raumscan. „Beide platzieren“ oder auf den Boden klicken, dann schreiben. Ohne WebXR-Headset gibt es kein echtes Pass-Through. Das ist Absicht, kein Defekt.

## 4. Prüfpunkte nach dem ersten laufenden Stand

- [ ] `/twins/ar/` lädt, beide Avatare erscheinen nach dem Platzieren.
- [ ] Alice rot/blau, Sami schwarz (VRM-Datei unverändert).
- [ ] Lip-Sync und Stimme bei vorbereiteten Sätzen.
- [ ] Antworten ehrlich beschriftet, wenn keine KI hängt.
- [ ] `/alice/` und `/minimal/` unverändert.
- [ ] `/api/health` revision = Merge-SHA.
- [ ] Pixel 9a oder Quest 3: echtes Pass-Through (nur vor Ort prüfbar).

## 5. Blocker (sofort gemeldet)

- **Kein echtes AR-Gerät in dieser Umgebung.** Headless-Chrome auf der Build-Box kann `immersive-ar` nicht starten (und die Box-Chrome-Richtlinie blockiert außerdem WebRTC-ICE). Echter Gerätebeweis braucht Benjamin mit Pixel 9a oder Quest 3.
- **Server-Chat liefert keinen Provider** (`chat.operational: false`). Gespräch fällt auf vorbereitete Sätze zurück, bis ein kostenloser Schlüssel steht oder WebLLM im Gerät geladen wird.
- **WebLLM** braucht WebGPU und lädt ~1 GB. Auf vielen Handys und auf der Quest unsicher; Button ist da, aber nicht überall lauffähig.
- **GitHub-CLI:** `GITHUB_TOKEN` in der Umgebung kann ein ungültiges Token sein und die Geräte-Anmeldung überschreiben. Immer `env -u GITHUB_TOKEN -u GH_TOKEN` vor `gh`/`git` nutzen.
- Mesh-Detection, Depth und Anchors sind geräteabhängig. Fehlen sie, bleibt Hit-Test + lila Gitter der Fallback-Scan bzw. die Desktop-Vorschau.

## 6. Nächste Schritte nach dem ersten laufenden Stand

1. Benjamin öffnet die Live-URL auf dem Pixel 9a und/oder der Quest 3 und prüft Pass-Through, Platzieren, Nähe von Sami.
2. Copilot/Jules an den drei Issues arbeiten lassen (Mesh-Politur, Nähe-Feintuning, robuster Scan-Export).
3. Wenn ein kostenloser Chat-Provider auf dem Server liegt, die echte Gesprächskette auf dem Gerät prüfen (Piper im Browser).
4. Wohnungs-Scan (Abschnitt 8): auf dem Pixel mit Tiefensensor den Raum gehen, Mesh merken, Avatare darin laufen lassen.

## 7. Dateien

- Quelle: `apps/twins/src/ar/*`, Einstieg `apps/twins/ar/index.html`
- Auslieferung: `public/twins/ar/`
- Geteilt mit dem Anruf: Lip-Sync, Stimme, Brain, VRM-Pfad `/alice/alice.vrm`


## 8. Wohnungs-Scan (zweite Ausbaustufe, Android zuerst)

Ziel: Die Avatare bewegen sich in der *gescannten Wohnung* — um Möbel herum, auf den Boden, setzen sich auf Sitzflächen.

### Pipeline

1. **Aufnahme:** WebXR `depth-sensing` (CPU, typisch Pixel + ARCore in Chrome) liefert pro Frame eine Tiefenkarte plus die Viewer-Pose. Ohne Sensor (Desktop, Headless) gibt es ein **synthetisches Tiefen-Replay** einer Demo-Wohnung (`?scan=replay` oder Knopf „Wohnung (Demo-Scan)“).
2. **TSDF:** Die Tiefenpunkte werden mit der Kamerapose in ein truncates Signed-Distance-Volumen integriert (Voxel typisch 6 cm).
3. **Marching Cubes** erzeugt ein Raum-Mesh (lila Drahtgitter + leichtes Volumen). Dasselbe Mesh schreibt Tiefe und dient als **Occluder** (Avatare verschwinden hinter Sofa/Tisch). Zusätzlich wird, wenn Depth läuft, ein grobes Live-Tiefennetz als Occluder aktualisiert.
4. **Navmesh:** Horizontalflächen nahe der Bodenebene sind begehbar; Erhebungen zwischen etwa 18 cm und 1,15 m blockieren (Möbel). Fast waagerechte Flächen in Sitzhöhe (ca. 38–52 cm) werden als Sitzflächen erkannt.
5. **Bewegung:** Alice und Sami laufen auf diesem Gitter, umgehen Möbel (A*). Sie setzen sich auf erkannte Sitzflächen. Sami behält in einer echten XR-Sitzung das bisherige Nähe-Verhalten, läuft den Weg aber auf dem Navmesh (nicht durch den Tisch).
6. **Speichern:** Mesh, Navmesh und ein Referenzpunkt liegen in IndexedDB (`alice-ar-apartment`) auf diesem Gerät — kein Cloud-Anchor, kein kostenpflichtiger Dienst.
7. **Neu ausrichten:** „Wohnung laden“, dann „Referenz tippen“ und denselben physischen Punkt antippen. Das gespeicherte Mesh wird an die neue XR-Ursprungslage geschoben.

### Bedienung (Pixel 9a)

1. https://alicealpha.onrender.com/twins/ar/ in Chrome, „AR starten“.
2. Alice und Sami auf den Boden setzen.
3. „Raum scannen“ — langsam durch die Wohnung gehen, auch hinters Sofa und um den Tisch. Die Leiste zeigt den Fortschritt (Frames + Abdeckung).
4. „Scan fertig“. Das Mesh erscheint, die Avatare laufen und können sich setzen.
5. Optional „Wohnung merken“. Beim nächsten Besuch „Wohnung laden“ und den Referenzpunkt (erster Bodentipp bzw. gewählter Punkt) erneut antippen.

Desktop / Headless: „Wohnung (Demo-Scan)“ oder `/twins/ar/?place=auto&scan=replay`. Das Replay erzeugt dasselbe Mesh aus synthetischer Tiefe und prüft in CI, dass ein Weg um den Tisch herumführt und mindestens eine Sitzfläche existiert.

### Beweis (ohne Headset)

`?place=auto&scan=replay` in Headless-Chrome (SwiftShader). Ergebnis und Screenshot unter `alice-qa/beweis/…/ar-scan/` bzw. als Workflow-Artefakt `twins-ar-scan`. Echtes Pixel-AR und echte Tiefe sind hier nicht verifizierbar.

### Dateien (zusätzlich)

- `apps/twins/src/ar/scan/` — TSDF, Marching Cubes, Navmesh, IndexedDB, Replay, Occlusion
- Einstieg bleibt `apps/twins/src/ar/App.jsx` und `scene.js`
