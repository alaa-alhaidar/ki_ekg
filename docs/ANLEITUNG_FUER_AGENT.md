# KI-EKG: QRS-Beginn unabhängig validieren

## Ziel
Eine **zusätzliche konservative Qualitätssicherung** für den von NeuroKit2 gelieferten
`ECG_R_Onsets` einbauen, ohne den vorhandenen Rohdatenimport, die EKG-Darstellung,
die Erkennung von R-Zacken oder die Berechnung von RR-Intervallen/Herzfrequenz zu verändern.

**Hinweis:** Dieser Code ist ein Forschungsprototyp, nicht für klinische Diagnosen validiert.

## Dateien
- `qrs_onset_validation.py`: Neues Backend-Modul. Nicht direkt in NeuroKit2 eingreifen.
- `test_qrs_onset_validation.py`: 7 unabhängige Tests.
- `00001_lr.dat` und `00001_lr.hea`: versionierte 100-Hz-WFDB-Testaufzeichnung
  unter `apps/inference/tests/fixtures/`.

## Integration in das vorhandene Backend

1. Kopiere `qrs_onset_validation.py` nach
   `apps/inference/app/services/qrs_onset_validation.py`.
2. Prüfe den tatsächlich vorhandenen Code in `apps/inference/app/services/neurokit_ecg.py`.
   Die konkrete Funktionssignatur nicht raten. Das Modul erhält den Rohsignal-Array
   `(samples, 12)`, die Samplingfrequenz **in Hertz**, die Sampleindizes der R-Zacken,
   den NeuroKit2-Wellen-Dictionary und die Ableitungsnamen in Array-Spaltenreihenfolge.
3. Beispiel **nur zum Anpassen an vorhandene Variablennamen**:

```python
from .qrs_onset_validation import validate_neurokit_intervals

# ecg_12ch: numpy array (n_samples, 12), Zeitachse zuerst
# rpeaks: Sampleindizes, bspw. info["ECG_R_Peaks"]
# waves: dict aus NeuroKit ecg_delineate(...)[1]
# sampling_rate: 100 oder 500 Hz aus WFDB-Header
# lead_names: tatsächliche Reihenfolge der WFDB-Kanäle
validated_beats = validate_neurokit_intervals(
    signals=ecg_12ch,
    sampling_rate=sampling_rate,
    rpeaks=rpeaks,
    waves=waves,
    lead_names=lead_names,
)
```

4. **PQ, QRS und QT nur über gültige Schläge aggregieren**, z. B.:

```python
import numpy as np

def median_or_none(validated_beats, key):
    good = [b[key] for b in validated_beats if b[key] is not None]
    return float(np.median(good)) if good else None

pq_ms = median_or_none(validated_beats, "pq_ms")
qrs_ms = median_or_none(validated_beats, "qrs_ms")
qt_ms = median_or_none(validated_beats, "qt_ms")
```

5. Im Frontend für `null`-Messwerte `Nicht zuverlässig messbar` anzeigen,
   **nicht** `0 ms`, `NaN ms` oder `undefined`.
6. Die ursprünglichen NeuroKit-Messpunkte für Analyse/Debugging erhalten.
   `onset_validation.consensus_sample` ist **nur ein Vergleichswert**, kein
   automatisch korrigierter klinischer QRS-Beginn.
7. Optional einen Hinweis anzeigen: `X von Y Schlägen für QRS ausgewertet`.
   Dies ist Qualitätsdokumentation, keine Diagnose.

## Testfall und erwartetes Verhalten

Datensatz `00001_lr`: 12 Ableitungen, 100 Hz, 10 Sekunden.
Beim R-Peak `393` (3,93 s) ist ein absichtlich zu früher
NeuroKit-Kandidat `382` (3,82 s) **abzulehnen**.
Die eigene Mehrkanal-Heuristik schätzt ca. `391` (3,91 s); dies ist
**kein exakter Referenzwert**.

```python
result = validate_qrs_onset(signals, 100, 393, 382, lead_names)
assert not result.accepted
assert result.onset_sample is None
```

Ein Kandidat um Sample `390` soll bei genau diesem Datensatz akzeptiert werden.
Wenn abgelehnt: PQ, QRS und QT für den Schlag `null`. Die RR-Abstände und
Herzfrequenz bleiben **exakt unverändert**.

## Tests lokal ausführen

Abhängigkeiten: `numpy`, `scipy`, `pytest` (NeuroKit2 ist im vorhandenen Projekt
vermutlich bereits installiert; das neue Modul importiert NeuroKit2 selbst nicht).

```bash
python -m pip install numpy scipy pytest
cd apps/inference
python -m pytest -q tests/test_qrs_onset_validation.py
```

## Sicherheits- und Qualitätsgrenzen

- 100 Hz entsprechen 10 ms pro Sample. Dies begrenzt die Intervallauflösung.
  Nach Möglichkeit später mit `records500/` (500 Hz) prüfen.
- Die auf 5–35 Hz gefilterten Daten werden **nur** für die zusätzliche
  QRS-Validierung verwendet. Rohsignal und Frontend-Kurven bleiben unverändert.
- Die Mehrkanal-Schätzung ist eine Heuristik und selbst fehleranfällig;
  besonders bei Rauschen, Arrhythmien, Schrittmacherimpulsen, breitem QRS,
  Vorhof- und Kammerextrasystolen oder schlechtem Elektrodenkontakt.
- Keine fixe Normwertdiagnose aus alleiniger Validierung ableiten.
- Bei unzureichender Evidenz **keine Zeitwerte erfinden**, sondern `null` ausgeben.
- Unbekannte NeuroKit-Wellen-Array-Ausrichtung prüfen, bevor Ergebnisse
  anhand der Schlag-Indizes kombiniert werden.
- Regressionstests mit verschiedenen Rhythmus-/QRS-Morphologien ergänzen,
  bevor das System großflächig eingesetzt wird.
- Bei großen Datenmengen Filterung optional pro Aufzeichnung cachen;
  die erste Version berechnet sie pro Schlag erneut, was funktional okay,
  aber nicht optimal für Batch-Durchläufe über den gesamten PTB-XL-Datensatz ist.
