# BENTROPIE IRL Control v0.1
Separates Control-Center, kein Eingriff in ALICE main oder laufende GoPro-Streams.
## Codespaces
```sh
cd irl-control
python3 -m unittest -v
python3 control.py
```
Port 8080 privat weiterleiten, URL im Browser öffnen; den temporären Admin-Token aus der privaten Konsole eingeben. Alternativ IRL_ADMIN_TOKEN als privates Secret setzen. Der Server speichert Zustand nur im RAM. Keine echten Stream-Keys in GitHub oder Logs.
## Musik
Android-Projekt unter android/; mit JDK 17, Android SDK 35 und Gradle 8.9: `cd android && gradle :app:assembleDebug`.
APK unter app/build/outputs/apk/debug/. App installieren, HTTPS-Adresse, separaten Medien-Token aus dem Admin und Paketname des gewünschten Musikplayers speichern, Medienzugriff in Android bestätigen und Senden einschalten. Nur Titel/Interpret aktiver Wiedergabe dieser App werden gesendet. APK ist noch nicht auf Pixel getestet. Benachrichtigungszugriff kann Android bei manuell installierten APKs zusätzlich einschränken.
## Video
GoPro Labs: https://gopro.github.io/labs/control/rtmp/
Empfohlener Android-Encoder mit RTMP-Eingang, Browserquellen, SRT und Chat: https://irlwhatever.com/
GoPro im lokalen Hotspot -> RTMP-Eingang des Encoders -> SRT an geeigneten Relay/OBS-Host -> Restream. Für direkten RTMP-Ausgang an Restream bleiben längere Ausfallpuffer und konstante Ersatzszene offen.
Overlay: im Admin auf 'Overlay-Link kopieren' klicken; Link als private Browserquelle verwenden. Er enthält einen separaten Lesetoken im Fragment; Overlay ist noch nicht im Videoencoder getestet. GPS ist standardmäßig aus, ungefähr 1 km gerundet und 120 Sekunden verzögert. Kein Standortverlauf dauerhaft gespeichert. Privatsphäre löscht die Standortwarteschlange. Nur aktivieren, wenn die Standortfreigabe gewünscht ist.
Restream Chat ist verlinkt; API und automatischer Chat-Empfang noch nicht verbunden. Szenenbuttons beeinflussen nur das Overlay. Noch kein Videorelay, keine realen Bitraten, kein echter Ausfallpuffer, kein OBS-Scene-Control.
Musikmetadaten sind nicht gleich Musiklizenz: Rechte für die öffentliche Audioübertragung beachten.
