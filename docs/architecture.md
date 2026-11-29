# Architektur

```text
EKG-Sensor / Datei
        |
        v
Python Inference API (FastAPI)
  input -> validation -> preprocessing -> model adapter -> result
        ^                                      |
        |                                      v
        +----------- Next.js Web UI <----------+
```

## Grenzen

- `apps/web` enthält Darstellung und Bedienung, aber keine ML-Logik.
- `apps/inference/app/api` definiert die HTTP-Schnittstelle.
- `schemas` enthält versionierte Ein- und Ausgaben.
- `services` orchestriert Signalverarbeitung und Inferenz.
- `model` kapselt das konkrete Open-Source-Modell hinter einem Protokoll.
- Ein späterer `hardware`-Adapter bindet den konkreten EKG-Sensor am Pi an.

Modellgewichte und Patientendaten gehören nicht in Git. Vor einer realen
medizinischen Nutzung sind fachliche Validierung, Datenschutz, Security und
die regulatorische Einordnung erforderlich.
