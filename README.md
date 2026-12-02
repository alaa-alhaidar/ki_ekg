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
„Digitalisieren und bewerten“ klicken. Für die automatische Bewertung
braucht ECGFounder zehn vollständig rekonstruierte Sekunden Ableitung I
bei 500 Hz. Alternativ kann die App die rekonstruierten 2,5-Sekunden-Streifen
gemeinsam auswerten, sobald ein trainierter Kurzstreifen-Checkpoint verfügbar ist.
Setze dafür `ECG_FOUNDER_SHORT_CHECKPOINT` auf dessen Pfad. Der Checkpoint
enthält den `state_dict` des Fusionskopfs von `ShortLeadECGFounder`.
Ein solcher Checkpoint ist derzeit nicht enthalten.
Für den Web-Upload müssen beide Modelle in derselben Python-Umgebung
verfügbar sein. Der separate ältere Vorhersage-Endpunkt bleibt deaktiviert.

## Vercel

Vercel baut die Next.js-Oberfläche aus `apps/web`. Für den Fernzugriff
läuft auf dem Pi zusätzlich `app.remote:app` in einem eigenen Dienst,
der über einen HTTPS-Pfad im Tailscale-Funnel erreichbar ist.
Vercel braucht `EKG_RELAY_URL` und `EKG_RELAY_TOKEN`. Der Pi-Dienst
verwendet denselben Relay-Token. Der Upload auf Vercel ist öffentlich.

Die Webversion akzeptiert JPG und PNG bis 4 MB. Die API startet auf dem Pi
einen Auftrag und liefert eine ID für die Statusabfrage. Abgeschlossene
Aufträge verbleiben bis zu 15 Minuten im Arbeitsspeicher des Pi.
