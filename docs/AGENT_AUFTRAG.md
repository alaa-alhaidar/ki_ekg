# KI-EKG: Fix für unveränderte PQ/QRS/QT-Werte trotz Validierung

## Beobachtung
Im Frontend bleiben bei 00001_lr die alten NeuroKit-Werte sichtbar:
HF 63,8/min; PQ 65 ms; QRS 150 ms; QT 420 ms.
Die Änderung darf HF/RR NICHT beeinflussen. Sie muss aber in der Ausgabe
und im ausgewählten Einzelschlag sichtbar werden, falls QRS onset abgelehnt wird.

## Ursache prüfen, nicht raten
1. Prüfe, wo `validate_neurokit_intervals()` aufgerufen wird.
2. Logge für 00001_lr je Schlag: R-Peak, ECG_R_Onsets, consensus_sample,
   accepted, reason, pq_ms, qrs_ms, qt_ms.
3. Prüfe, ob die API ihre Intervalle aus dem validierten Ergebnis oder aus
   den ursprünglichen NeuroKit-Werten bildet.
4. Prüfe, ob das Frontend neue JSON-Felder verwendet oder die alten Werte.
5. Prüfe, ob nach Deployment das neue Backend läuft (nicht nur neuer Frontend-Build).

## Integration
- Verwende `validated_output.summarize_validated_intervals(validated_beats)`
  nach `validate_neurokit_intervals()`.
- Im API-Response müssen `pq_ms`, `qrs_ms`, `qt_ms` aus DEM neuen Ergebnis stammen.
- Lösche jedes Fallback der Art `validated.pq_ms ?? oldNeurokitPQ`.
- Gib `quality` (accepted_qrs_onset, total_beats, valid_interval_counts,
  rejection_reasons, measurement_source) für Debugging und UI zurück.
- Das Chart "Messung am Einzelschlag" darf invaliden QRS-Beginn nicht als
  validierten QRS-Beginn markieren: ungültige Intervallbalken ausblenden und
  "Nicht zuverlässig messbar" anzeigen. Originalpunkte nur in explizitem
  Debug-Modus, gekennzeichnet als unvalidierte NeuroKit-Punkte.
- Belasse die HF/RR-Pipeline unverändert.

## Gating
`min_valid_beats=3` und `min_valid_fraction=0.5` sind konservative
PROTOTYP-PARAMETER, keine medizinisch validierten Schwellenwerte.
Bei zu wenig gültigen Schlägen: `null`, niemals 0 oder Altwerte.

## Regressionen
- `00001_lr`: Sample 393, künstlicher alter Onset 382 muss abgelehnt werden.
- Erst wenn der echte NeuroKit-Onset dieses Schlages inspiziert ist, kann
  geklärt werden, ob er tatsächlich abgelehnt werden sollte.
- Test: API Antwort enthält kein altes `150 ms` wenn alle relevanten
  QRS onset checks abgelehnt werden; statt dessen `null`.
- Test: angezeigt wird "Nicht zuverlässig messbar" für `null`.
- Test: HF 63,8/min und RR 930,920,... bleiben gleich.
- Test: wenn valide Onsets tatsächlich akzeptiert werden, dürfen Intervalle
  durchaus unverändert bleiben. Das ist kein Fehler an sich.
- Beachte NeuroKit-Wellenarrays und R-Peaks: Zuordnung je Schlag prüfen.

## Beispiel-Backend-Code (Variablennamen an tatsächliches Projekt anpassen)

```python
from .qrs_onset_validation import validate_neurokit_intervals
from .validated_output import summarize_validated_intervals

validated_beats = validate_neurokit_intervals(
    signals=ecg_12ch,
    sampling_rate=fs,
    rpeaks=rpeaks,
    waves=waves,
    lead_names=lead_names,
)
interval_report = summarize_validated_intervals(validated_beats)
response["pq_ms"] = interval_report["pq_ms"]
response["qrs_ms"] = interval_report["qrs_ms"]
response["qt_ms"] = interval_report["qt_ms"]
response["validation_quality"] = interval_report["quality"]
response["validated_beats"] = validated_beats
# response["heart_rate_bpm"] und response["rr_intervals_ms"] unverändert!
```

Frontend (TypeScript-Orientierung):
```ts
const showInterval = (ms: number | null | undefined) =>
  typeof ms === "number" && Number.isFinite(ms)
    ? `${ms} ms`
    : "Nicht zuverlässig messbar";
```

Das sind Schnittstellenbeispiele, keine fertige Patch-Version des nicht vorliegenden
lokalen Backends. Anpassung an die echte API-Struktur durch den Agenten nötig.

## Test lokal

```bash
cd apps/inference
python -m pip install -e . pytest
python -m pytest -q tests/test_qrs_onset_validation.py tests/test_validated_output.py
```

Keine klinische Zulassung, keine medizinische Diagnostik.
