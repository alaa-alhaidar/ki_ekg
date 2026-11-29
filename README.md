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

Der Prototyp rekonstruiert Kurven aus PNG- und JPEG-Aufnahmen. Die
Klassifikation ist separat geplant. Der Vorhersage-Endpunkt antwortet
bis dahin mit HTTP 503.
