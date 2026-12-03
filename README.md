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
