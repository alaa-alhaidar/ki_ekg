export const classExplanations: Record<string, {
  meaning: string;
  mechanism: string;
  causes: string;
  source: string;
  sourceTitle: string;
  germanSource?: { title: string; url: string };
}> = {
  "NORM": {
    germanSource: { title: "IQWiG – Elektrokardiografie", url: "https://www.gesundheitsinformation.de/was-passiert-bei-einer-elektrokardiografie-ekg.html" },
    meaning: "Der Scan ähnelt EKGs der Normalklasse.",
    mechanism: "Im normalen Sinusrhythmus gibt der Sinusknoten den Takt vor. Die elektrische Erregung breitet sich über Vorhöfe und Kammern aus.",
    causes: "Keine krankhafte Ursache ist mit diesem Label gemeint. Ein normales EKG kann auch bei bestehenden Erkrankungen vorkommen.",
    source: "https://www.merckmanuals.com/professional/cardiovascular-disorders/cardiovascular-tests-and-procedures/electrocardiography",
    sourceTitle: "Merck Manual – Elektrokardiografie",
  },
  "Acute MI": {
    germanSource: { title: "Gesundheitsportal des Bundes – Herzinfarkt", url: "https://gesund.bund.de/herzinfarkt" },
    meaning: "Das Modell erkennt ein Muster, das bei einem akuten Herzinfarkt vorkommen kann.",
    mechanism: "Bei einem Infarkt wird Herzmuskel durch akuten Sauerstoffmangel geschädigt. Dabei können sich ST-Strecke und T-Welle verändern.",
    causes: "Häufig entsteht ein Blutgerinnsel auf einer aufgebrochenen Plaque in einem Herzkranzgefäß. Auch ein Missverhältnis zwischen Sauerstoffangebot und -bedarf kann einen Infarkt auslösen.",
    source: "https://www.jacc.org/doi/10.1016/j.jacc.2018.08.1038",
    sourceTitle: "Vierte universelle Herzinfarktdefinition",
  },
  "Old MI": {
    germanSource: { title: "DGK – Definition des Myokardinfarkts", url: "https://leitlinien.dgk.org/files/2019_kommentar_vierte_universelle_definition_myokardinfarkt.pdf" },
    meaning: "Das Muster kann zu einem früheren Herzinfarkt passen.",
    mechanism: "Nach einem Infarkt kann zurückgebliebenes Narbengewebe die elektrische Aktivierung verändern. Im EKG können krankhafte Q-Wellen sichtbar bleiben.",
    causes: "Ein früherer Infarkt kann das Muster erklären. Auch Herzmuskel- oder Leitungsstörungen können ähnliche Q-Wellen verursachen.",
    source: "https://www.jacc.org/doi/10.1016/j.jacc.2018.08.1038",
    sourceTitle: "Vierte universelle Herzinfarktdefinition",
  },
  "STTC": {
    meaning: "Die ST-Strecke oder T-Welle ist verändert.",
    mechanism: "Die Veränderungen betreffen die elektrische Erholung der Herzkammern. Auch eine veränderte Aktivierung der Kammern kann ihre elektrische Erholung beeinflussen.",
    causes: "Beispiele sind Durchblutungsstörungen, eine Herzbeutelentzündung, ein Schenkelblock oder eine Verdickung des Herzmuskels.",
    source: "https://www.jacc.org/doi/10.1016/j.jacc.2018.08.1038",
    sourceTitle: "Fachkonsens zur EKG-Interpretation bei Herzinfarkt",
  },
  "CD": {
    germanSource: { title: "DGK – Schrittmacherleitlinie", url: "https://leitlinien.dgk.org/files/01_2021_pocket_leitlinien_herzschrittmacher_.pdf#page=25" },
    meaning: "Die Klasse umfasst Störungen der elektrischen Erregungsleitung.",
    mechanism: "Der elektrische Impuls wird zum Beispiel am AV-Knoten oder in einem Kammerschenkel verzögert oder blockiert.",
    causes: "Je nach Art kommen altersbedingte Veränderungen des Leitungssystems, eine Durchblutungsstörung oder bestimmte Medikamente infrage.",
    source: "https://www.jacc.org/guidelines/doi/10.1016/j.jacc.2018.10.044",
    sourceTitle: "ACC/AHA/HRS-Leitlinie zu Leitungsstörungen",
  },
  "HYP": {
    meaning: "Das EKG-Muster kann auf verdickten Herzmuskel hinweisen.",
    mechanism: "Bei dauerhafter Druckbelastung kann sich beispielsweise die Wand der linken Herzkammer verdicken.",
    causes: "Häufige Ursachen einer linksventrikulären Hypertrophie sind Bluthochdruck und eine verengte Aortenklappe.",
    source: "https://www.heart.org/en/health-topics/heart-valve-problems-and-disease/heart-valve-problems-and-causes/what-is-left-ventricular-hypertrophy-lvh",
    sourceTitle: "American Heart Association – Linksherzhypertrophie",
  },
  "PAC": {
    germanSource: { title: "Deutsche Herzstiftung – Herzstolpern", url: "https://herzstiftung.de/system/files/2021-05/BR13-herzstolpern.pdf" },
    meaning: "Ein Vorhofschlag kommt früher als erwartet.",
    mechanism: "Ein vorzeitiger elektrischer Impuls entsteht in einem Vorhof außerhalb des normalen Takts.",
    causes: "Mögliche Auslöser sind Schlafmangel, Stress, Alkohol oder viel Koffein. Auch Elektrolytstörungen können eine Rolle spielen.",
    source: "https://www.heart.org/en/health-topics/arrhythmia/about-arrhythmia/premature-contractions-pacs-and-pvcs",
    sourceTitle: "American Heart Association – Extraschläge",
  },
  "PVC": {
    germanSource: { title: "Deutsche Herzstiftung – Herzstolpern", url: "https://herzstiftung.de/system/files/2021-05/BR13-herzstolpern.pdf" },
    meaning: "Ein Kammerschlag kommt früher als erwartet.",
    mechanism: "Ein vorzeitiger elektrischer Impuls entsteht in einer Herzkammer und aktiviert den Kammermuskel.",
    causes: "Möglich sind Elektrolytstörungen, eine verminderte Durchblutung oder eine strukturelle Herzerkrankung. Extraschläge kommen auch bei Gesunden vor.",
    source: "https://www.heart.org/en/health-topics/arrhythmia/about-arrhythmia/premature-contractions-pacs-and-pvcs",
    sourceTitle: "American Heart Association – Extraschläge",
  },
  "AFIB/AFL": {
    germanSource: { title: "DGK – Vorhofflimmern und Vorhofflattern", url: "https://ll.dgk.org/gl_toc/index.php?GL_id=94" },
    meaning: "Die Klasse umfasst Vorhofflimmern und Vorhofflattern.",
    mechanism: "Beim Flimmern ist die elektrische Aktivität im Vorhof ungeordnet. Beim Flattern läuft die Erregung meist in einer regelmäßigen Schleife.",
    causes: "Risikofaktoren sind unter anderem Bluthochdruck und bestehende Herzkrankheiten.",
    source: "https://www.jacc.org/doi/10.1016/j.jacc.2023.08.017",
    sourceTitle: "ACC/AHA/ACCP/HRS-Leitlinie zu Vorhofflimmern",
  },
  "TACHY": {
    germanSource: { title: "Gesundheitsportal des Bundes – Herzrasen", url: "https://gesund.bund.de/herzrasen" },
    meaning: "Das Modell erkennt ein Muster eines schnellen Herzrhythmus.",
    mechanism: "Der Sinusknoten kann schneller takten. Je nach Rhythmusstörung können auch zusätzliche elektrische Impulse oder kreisende Erregungen den Takt beschleunigen.",
    causes: "Beispiele sind körperliche Belastung, Fieber, Stress, Blutarmut oder eine eigenständige Rhythmusstörung.",
    source: "https://www.heart.org/en/health-topics/arrhythmia/about-arrhythmia/tachycardia--fast-heart-rate",
    sourceTitle: "American Heart Association – Tachykardie",
  },
  "BRADY": {
    germanSource: { title: "DGK – Bradykardie und Schrittmacher", url: "https://leitlinien.dgk.org/files/01_2021_pocket_leitlinien_herzschrittmacher_.pdf#page=9" },
    meaning: "Das Modell erkennt ein Muster eines langsamen Herzrhythmus.",
    mechanism: "Der Sinusknoten kann langsamer takten. Auch eine verzögerte oder blockierte Überleitung zu den Kammern kann die Herzfrequenz senken.",
    causes: "Ein langsamer Puls kann im Schlaf oder bei Trainierten vorkommen. Weitere mögliche Gründe sind bestimmte Medikamente oder eine Schilddrüsenunterfunktion.",
    source: "https://www.heart.org/en/health-topics/arrhythmia/about-arrhythmia/bradycardia--slow-heart-rate",
    sourceTitle: "American Heart Association – Bradykardie",
  },
};
