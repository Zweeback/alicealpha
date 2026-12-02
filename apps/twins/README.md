# Alice Twins · Videoanruf (MVP)

Live: https://alicealpha.onrender.com/twins/

Vite + React + three.js + @pixiv/three-vrm. Zwei 3D-Avatare (Alice, hell/platinblond mit lila Kopfhörern; Lisa Elisa Cooper, dunkel/schwarzes Haar) in Call-Kacheln.

- **Avatar:** dieselbe Datei wie `/alice/` (`/alice/alice.vrm`, unverändert, Lizenz: keine Modifikation). Haar-, Augen- und Outfitfarben, Kopfhörer, Portal und Partikel entstehen nur zur Laufzeit (Shader/three.js).
- **Bewegung:** Idle-Atmung/Kopf, Blinzeln, Spring Bones (VRM), Formant-Lip-Sync aus `public/alice/index.html` (unverändert übernommen, `src/lipsync.js`).
- **WebRTC:** Das gerenderte Canvas (`captureStream`) plus die Stimmen laufen durch eine echte `RTCPeerConnection` (Loopback im Browser); die Call-Ansicht zeigt den empfangenen Stream. Kommt keine Verbindung zustande (z. B. Browser-Richtlinie ohne ICE-Kandidaten), zeigt die Seite das Canvas direkt und sagt das oben an.
- **AR:** Kamera-Knopf (aus, bis man ihn drückt) legt die Twins über das eigene Kamerabild.
- **Gespräch:** Text oder Mikro (Web Speech API, de-DE). Antwort-Reihenfolge: `/api/chat` (Server) → lokale KI im Browser (WebLLM, Qwen2.5-1.5B, nur mit WebGPU, kostenlos, ca. 1 GB einmalig) → vorbereitete Sätze, sichtbar markiert „vorbereiteter Satz, keine KI-Antwort“.
- **Stimme:** Piper `de_DE-kerstin-low` (vorbereitete Sätze als MP3, KI-Antworten im Browser), Alice schneller/heller, Lisa tiefer/langsamer mit leichtem Echo.

Bauen (schreibt nach `public/twins/`, das der bestehende Render-Dienst ausliefert):

```
cd apps/twins && npm ci && npm run build
```

## AR-Passthrough (`/twins/ar/`)

Live: https://alicealpha.onrender.com/twins/ar/

WebXR `immersive-ar` (Hit-Test, optionale Ebenen/Meshes/Tiefe/Anker, DOM-Overlay). Alice (rotes Haar, blaue Augen) und Sami Elisa Cooper (schwarzes Haar, langsame Stimme, selektive Nähe) stehen in derselben gescannten Szene. Ohne Headset: 3D-Vorschau mit nachgebildetem Raumscan.

Schritte, Geräteanleitung (Pixel 9a, Quest 3) und Blocker: `docs/ar-twins/STEPS.md`.
