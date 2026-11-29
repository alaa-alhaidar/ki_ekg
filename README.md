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
bei 500 Hz. Ein Rhythmusstreifen mit Ableitung II genügt dafür nicht.
Für den Web-Upload müssen beide Modelle in derselben Python-Umgebung
verfügbar sein. Der separate ältere Vorhersage-Endpunkt bleibt deaktiviert.

## Vercel

Vercel baut die Next.js-Oberfläche aus `apps/web`. Für den Upload braucht
das Deployment eine von Vercel erreichbare Modell-API. Die Adresse wird
über `INFERENCE_API_URL` in den Vercel-Projekteinstellungen gesetzt.
Ohne diese Einstellung zeigt die Vercel-Version den Upload als deaktiviert.
