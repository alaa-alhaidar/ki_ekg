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

### Intervallschätzungen im Web

P-Dauer und T-Dauer messen vom jeweiligen Wellenbeginn bis zum Wellenende.
PQ misst vom P-Beginn bis zum QRS-Beginn, QRS vom QRS-Beginn bis zum QRS-Ende
und QT vom QRS-Beginn bis zum T-Ende. Die Dauern werden aus Sampledifferenzen
berechnet und auf ganze Millisekunden gerundet. QT wird ohne Frequenzkorrektur
angegeben. Alle Angaben sind algorithmische Schätzungen.

- `neurokit_ecg.py` verwendet die NeuroKit2-Messpunkte je Schlag direkt.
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

Mit `01000_hr` bei 500 Hz ergab die Einzelschlag-Zusammenfassung
P-Dauer 130 ms, PQ 170 ms, QRS 123 ms, T-Dauer 129 ms und QT 400 ms.
Der Median-Schlag ergab P-Dauer 122 ms, PQ 198 ms, QRS 70 ms,
T-Dauer 160 ms und QT 368 ms. Beide Reihen sind algorithmische
Schätzungen. Die Herzfrequenz lag bei 64,1/min.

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
