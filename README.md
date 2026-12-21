# Lokale EKG-Anwendung für Raspberry Pi 5

Monorepo-Grundgerüst für eine lokal auf dem Raspberry Pi 5 laufende Anwendung:

- `apps/web`: Next.js-Weboberflaeche
- `apps/inference`: Python-API für ECG-Digitiser und die spätere Klassifikation
- Browser und Next.js sprechen mit der Inferenz-API; Modell und EKG-Verarbeitung bleiben serverseitig.

## Entwicklungsstruktur

```text
apps/
  web/
    src/app/             Next.js App Router
    src/features/        UI-Funktionen, z. B. EKG-Ansicht
    src/lib/             API-Client und gemeinsame Web-Helfer
  inference/
    app/api/             HTTP-Endpunkte
    app/core/            Konfiguration
    app/model/           Adapter zum später ausgewählten ML-Modell
    app/schemas/         Versionierte API-Datentypen
    app/services/        EKG-Verarbeitung und Inferenz
docs/architecture.md     Systemgrenzen und Datenfluss
models/                  Lokale, nicht eingecheckte Modellartefakte
data/                    Lokale, nicht eingecheckte EKG-Daten
```

## Lokal starten

Für die Bildrekonstruktion zuerst [ECG-Digitiser und die Modellgewichte einrichten](models/README.md).

```bash
cd apps/inference
python -m venv .venv
source .venv/bin/activate
pip install -e .
uvicorn app.main:app --reload
```

In einem zweiten Terminal:

```bash
cd apps/web
npm install
npm run dev
```

Web: `http://localhost:3000` · API-Dokumentation: `http://localhost:8000/docs`

## Noch bewusst offen

Unter `http://localhost:3000` ein PNG oder JPEG auswählen und
„Digitalisieren und messen“ klicken. ECG-Digitiser rekonstruiert die
Kurvengrafik. Die regelbasierte Messung schätzt Herzfrequenz und RR-Abstände
aus einem auswertbaren digitalisierten Streifen und markiert die erkannten Schläge.
Der separate ältere Vorhersage-Endpunkt bleibt deaktiviert.

## Vercel

Vercel baut die Next.js-Oberfläche aus `apps/web`. Für den Fernzugriff
läuft auf dem Pi zusätzlich `app.remote:app` in einem eigenen Dienst,
der über einen HTTPS-Pfad im Tailscale-Funnel erreichbar ist.
Vercel braucht `EKG_RELAY_URL` und `EKG_RELAY_TOKEN`. Der Pi-Dienst
verwendet denselben Relay-Token. Der Upload auf Vercel ist öffentlich.

Die Webversion akzeptiert JPG und PNG bis 4 MB. Die API startet auf dem Pi
einen Auftrag und liefert eine ID für die Statusabfrage. Abgeschlossene
Aufträge verbleiben bis zu 15 Minuten im Arbeitsspeicher des Pi.
## Digitale EKG-Rohdaten messen

Im Web-Upload beide Dateien einer PTB-XL-Aufnahme (`.hea` und `.dat`)
gemeinsam auswählen. Die App zeichnet alle zwölf Ableitungen und zeigt die
Rhythmusmessung und Schlagmarkierungen für die ausgewertete Ableitung an.

MIT-BIH-Arrhythmia-Aufnahmen werden ebenfalls unterstützt. Dafür die
gleichnamigen Dateien `.hea` und `.dat` sowie optional `.atr` gemeinsam
auswählen. Der Importer liest das Zwei-Kanal-WFDB-Format 212 bei 360 Hz und
wertet die ersten zehn Sekunden aus. Die vollständige Langzeitaufnahme wird
nicht auf einmal an die Messalgorithmen übergeben. Wenn `.atr` vorhanden ist,
zeigt die Webansicht die Referenz-Schlagtypen und ihre Häufigkeiten getrennt
von der automatischen Erkennung. `.xws` ist eine Anzeige-Konfiguration und
wird nicht benötigt.

Die obere **Originalkurve** bietet die zwölf Ableitungen im angezeigten
Schlagausschnitt. Zoom und der horizontale Regler ändern den Ausschnitt,
ohne die Messsamples zu verändern. Mit aktiviertem **Messlineal** wählt man
A und B direkt an der Kurve. Die Zeiten sind relativ zum Aufnahmestart,
die Differenzen sind vorzeichenbehaftet (`B − A`). Beim Ableitungswechsel
bleiben die Samplepositionen bestehen und die Spannungen wechseln mit der
Ableitung. Automatische Zeitmarken stammen aus der Auswertungsableitung.
Die Median-Kurve bleibt eine separate Vergleichsansicht.

Die Webansicht und die Upload-Antwort enthalten Messwerte und Signalmerkmale.
PTB-XL-Befundcodes bleiben im Referenzindex für lokale Vergleichstests.
Die Zuordnung erfordert passende Prüfsummen beider Dateien. Der Index enthält
Dateiprüfsummen, Aufnahmenamen und Befundcodes. Datenquelle ist Wagner et al.,
[PTB-XL v1.0.3 (PhysioNet, CC BY 4.0)](https://physionet.org/content/ptb-xl/1.0.3/).
Der Index lässt sich aus `apps/inference` mit
`python -m app.build_ptbxl_reference /pfad/zum/ptb-xl-1.0.3` neu erzeugen.

Unter „Rhythmus pro Schlag“ zeigt `discordantLeads` technische Hinweise auf
einzelne Ableitungen, deren QRS-Form von beiden ähnlichen Nachbarschlägen
abweicht. Der Hinweis verändert die Schlagklassifikation nicht. Eine leere
Liste bedeutet, dass die Prüfung keine solche Abweichung gemeldet hat.

### Intervallschätzungen im Web

P-Dauer und T-Dauer messen vom jeweiligen Wellenbeginn bis zum Wellenende.
PQ misst vom P-Beginn bis zum QRS-Beginn, QRS vom QRS-Beginn bis zum QRS-Ende
und QT vom QRS-Beginn bis zum T-Ende. Die Dauern werden aus Sampledifferenzen
berechnet und auf ganze Millisekunden gerundet. QT wird ohne Frequenzkorrektur
angegeben. Alle Angaben sind algorithmische Schätzungen.

- `neurokit_ecg.py` startet mit den NeuroKit2-Messpunkten je Schlag.
  `median_refinement.py` sucht bei morphologisch passenden, unauffälligen
  Schlägen nach lokalen Signalflanken nahe den R-relativen Median-Grenzen.
  Fehlt eine passende Flanke, bleibt die ursprüngliche Schätzung erhalten.
  Ein fehlender oder zeitlich unpassender Punkt betrifft nur die Intervalle,
  die ihn benötigen. Der zusammenfassende Wert ist der Median der vorhandenen
  Einzelschätzungen, auch bei nur einer Einzelschätzung.
- `median_ecg.py` behält die Auswahl und R-Ausrichtung ähnlicher Schläge bei.
  Die Intervalle stammen aus den gefundenen Messpunkten auf dem Median-Schlag.
  Bei mehreren Ableitungen wird je Punkt der Median der gefundenen Positionen
  verwendet. Ableitungszahl und Streuung werden angezeigt und sperren keinen Wert.
- `interval_estimates.py` berechnet beide Intervallarten aus geordneten
  Samplepositionen und erzeugt die P-, QRS- und T-Markierungen. Ersatzwerte
  für fehlende Grenzen werden nicht erzeugt.
- `p_wave.py` meldet die separate P-Wellen-Evidenz weiter. Sie beeinflusst
  NeuroKit2-PQ nicht. R-Zacken, Herzfrequenz, RR-Abstände und Rhythmusanalyse
  behalten ihre Berechnung.
- Das Frontend trennt Einzelschlag und Median-Schlag, markiert die Wellen auf
  beiden Kurven und beschriftet die ermittelten Dauern direkt am Signal.
  Farbige Spannen bleiben innerhalb der Grafik. Bei fehlenden Intervallen
  steht „Nicht bestimmbar“. Die
  früheren Prüfschwellen und Freigabequoten gelten nur für historische
  Vergleichstests und sind aus dem aktiven Messpfad entfernt.
- Die Backend-Tests decken fehlende Punkte, eine einzelne verfügbare Schätzung,
  Medianpunkte aus unterschiedlichen Ableitungen und die unveränderte
  Rhythmusberechnung ab. Der Median-Referenzbenchmark nutzt dieselbe
  Intervallzuordnung wie das Backend.

Mit `01000_hr` bei 500 Hz ergab die Einzelschlag-Zusammenfassung nach der
lokalen Anpassung P-Dauer 130 ms, PQ 189 ms, QRS 97 ms, T-Dauer 133 ms
und QT 381 ms.
Der Median-Schlag ergab P-Dauer 122 ms, PQ 198 ms, QRS 70 ms,
T-Dauer 160 ms und QT 368 ms. Beide Reihen sind algorithmische
Schätzungen. Die Herzfrequenz lag bei 64,1/min.

#### Wellengrenzen vor und nach der Anpassung

Der Vergleich ist im Web ausklappbar und wird als `delineationComparison`
im Rohdaten-Ergebnis mitgeliefert. Auffällige Schläge und Schläge außerhalb
der Median-Gruppe behalten ihre ursprünglichen Grenzen. Die Vorlage grenzt
das Suchfenster ein. Nur eine Flanke im Originalsignal kann einen Messpunkt ändern.
Die R-Zacken, die RR-Statistik und die Rhythmushinweise
werden vor der Anpassung berechnet.

Für `01000_hr` stehen die Grenzen in ms relativ zur R-Zacke als Beginn / Ende
in der Tabelle. `→` kennzeichnet eine Änderung. Die R-Position und
Intervalldauern stehen ebenfalls in ms.

| R-Position | P | QRS | T | P-Dauer | PQ | QRS-Dauer | T-Dauer | QT |
|---:|---|---|---|---:|---:|---:|---:|---:|
| 976 | -226 / -92 | -154 / 58 → -36 / 58 | 204 / 334 | 134 | 72 → 190 | 212 → 94 | 130 | 488 → 370 |
| 1894 | -238 / -100 | -156 / 62 → -34 / 62 | 212 / 338 | 138 | 82 → 204 | 218 → 96 | 126 | 494 → 372 |
| 2842 | -228 / -98 | -160 / 66 → -32 / 42 | 206 / 332 | 130 | 68 → 196 | 226 → 74 | 126 | 492 → 364 |
| 3794 | -230 / -102 | -58 / 66 → -34 / 66 | 208 / 334 | 128 | 172 → 196 | 124 → 100 | 126 | 392 → 368 |
| 4756 | -224 / -102 | -170 / 66 → -36 / 44 | 196 / 344 | 122 | 54 → 188 | 236 → 80 | 148 | 514 → 380 |
| 5690 | -224 / -94 | -42 / 72 → -42 / 32 | 206 / 342 | 130 | 182 | 114 → 74 | 136 | 384 |
| 6618 | -220 / -102 | -46 / 62 | 206 / 348 | 118 | 174 | 108 | 142 | 394 |
| 7546 | -232 / -90 | -44 / 62 | 216 / 348 → 168 / 348 | 142 | 188 | 106 | 132 → 180 | 392 |
| 8482 | -230 / -100 | -44 / 60 | 212 / 340 | 130 | 186 | 104 | 128 | 384 |
| 9418 | -228 / -92 | -60 / 62 → -36 / 62 | 218 / 346 → 174 / 346 | 136 | 168 → 192 | 122 → 98 | 128 → 172 | 406 → 382 |

Ein Stichprobentest mit 20 manuell annotierten
[LUDB-Aufnahmen](https://physionet.org/content/ludb/1.0.1/)
(1, 11, …, 191; Referenz Ableitung II) verglich nur Schläge mit
passender annotierter R-Position und beiden Schätzungen. Die mittlere absolute
Abweichung des QRS-Beginns sank von 47,6 auf 14,6 ms (173 Schläge) und
die PQ-Abweichung von 52,8 auf 19,5 ms (136 Schläge). Die Abweichung
der QRS-Dauer sank von 63,1 auf 22,8 ms (166 Schläge). Für `01000_hr`
liegen hier keine manuell annotierten Wellengrenzen vor. Aus der Stichprobe
folgt keine klinische Güteaussage.

Das eigenständige Python-Programm misst Schlagpositionen, RR-Abstände und
Herzfrequenz direkt aus digitalen Rohdaten und gibt JSON aus.

```bash
cd apps/inference
.venv/bin/python -m app.measure_ecg ../../data/ptbxl-reference/00001_hr.hea --lead II
.venv/bin/python -m app.measure_ecg /pfad/zum/ekg.csv --lead II --fs 500
```

Die CSV-Datei braucht eine Kopfzeile mit dem Ableitungsnamen und einen Messwert
pro Zeile in dieser Spalte. WFDB benötigt zusätzlich das Python-Paket `wfdb`.
Die Messung ist ein Forschungsprototyp.
