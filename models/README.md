# Modelle

## ECGFounder auf dem Raspberry Pi 5 messen

Der CPU-Test nutzt die offizielle Einkanal-Variante mit zehn Sekunden
Ableitung I bei 500 Hz. Eingabe ist eine digitale WFDB-Referenz aus
[PTB-XL](https://physionet.org/content/ptb-xl/1.0.3/).
Der Test misst Ladezeit, zwei Inferenzen und maximalen RAM-Verbrauch.
Der Bild-Upload läuft separat.

Im Projektstamm auf einem 64-Bit-System (`uname -m` ergibt auf dem Pi
`aarch64`):

```bash
python3 -m venv apps/inference/.ecgfounder-venv
apps/inference/.ecgfounder-venv/bin/pip install --index-url https://download.pytorch.org/whl/cpu torch
apps/inference/.ecgfounder-venv/bin/pip install numpy scipy matplotlib wfdb
git clone https://github.com/PKUDigitalHealth/ECGFounder.git models/ECGFounder
git -C models/ECGFounder checkout 04edac702b61c91face519774ddcc0cd712fef23
curl -fL https://huggingface.co/PKUDigitalHealth/ECGFounder/resolve/d9b1793951b2342f5f7e84f1ac03cd37f8a08724/1_lead_ECGFounder.pth -o models/ECGFounder/1_lead_ECGFounder.pth
echo 'f863a38897fb49a27fec7e44008ea3c7bdbd29c77fa4a02ecbb8c56df4f37603  models/ECGFounder/1_lead_ECGFounder.pth' | sha256sum -c -
mkdir -p data/ptbxl-reference
for ext in hea dat; do
  curl -fL "https://physionet.org/files/ptb-xl/1.0.3/records500/00000/00001_hr.$ext" -o "data/ptbxl-reference/00001_hr.$ext"
done
apps/inference/.ecgfounder-venv/bin/python apps/inference/app/model/benchmark_ecgfounder.py data/ptbxl-reference/00001_hr
```

## ECG-Digitiser einrichten

Im Projektstamm mit Python 3.11 und installiertem Git LFS:

```bash
GIT_LFS_SKIP_SMUDGE=1 git clone https://github.com/felixkrones/ECG-Digitiser.git models/ECG-Digitiser
git -C models/ECG-Digitiser lfs install --local
git -C models/ECG-Digitiser lfs pull --include='models/M3/**/checkpoint_final.pth'
python3.11 -m venv apps/inference/.venv
apps/inference/.venv/bin/pip install -e apps/inference
apps/inference/.venv/bin/pip install 'numpy<2' 'torch==2.5.1' 'torchvision==0.20.1' 'opencv-python<4.12' 'pandas==2.2.2' 'wfdb==4.1.2' ./models/ECG-Digitiser/nnUNet
```

Anschließend die Python-API und Next.js wie im Projekt-README starten.
Der Upload sendet das Bild an die lokale API. ECG-Digitiser segmentiert und
rekonstruiert die Kurven in einem temporären Verzeichnis. Die API liefert
die Ergebnisgrafik an die Weboberfläche. Für den ersten Test eignet sich
ein vollständiger Scan im 3×4-Layout mit 10-Sekunden-Rhythmusstreifen.

`EKG_DIGITISER_FAST_CPU=1` überspringt zusätzliche gespiegelte
Modellläufe und verwendet je einen Prozess für Vor- und Nachverarbeitung.
Dadurch kann sich die Rekonstruktion gegenüber dem Standardlauf ändern.

Lokale Modellartefakte werden hier abgelegt, aber nicht in Git eingecheckt.
Jeder Modelladapter muss Modellname, Quelle, Lizenz, erwartete Ableitungen,
Abtastrate und Klassen dokumentieren.
## PhysioNet-Bildklassifikation

Wenn ECGFounder keine Bewertung liefert, kann die Upload-API den Scan mit dem
[PhysioNet-2024-Bildmodell](https://github.com/TixXx1337/PhysioNet2024/tree/44d85cce7d991a67625e7cd3a9c786245b23c9b8)
auswerten. Lege `Trainer/model/cnn.py` als `models/PhysioNetImage/cnn.py`
und `model/model_dx.pt` als `models/PhysioNetImage/model.pt` ab.
Verwende den verlinkten Commit und lade für die Gewichte die Git-LFS-Datei.
Die App zeigt Klassen ab einem Score von 0,5 für Forschungszwecke an.
