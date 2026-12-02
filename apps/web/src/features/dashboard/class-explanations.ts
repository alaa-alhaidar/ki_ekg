export const classExplanations: Record<string, {
  meaning: string;
  mechanism: string;
  causes: string;
  source: string;
  sourceTitle: string;
}> = {
  "NORM": {
    meaning: "Der Scan ähnelt EKGs der Normalklasse.",
    mechanism: "Im normalen Sinusrhythmus gibt der Sinusknoten den Takt vor. Die elektrische Erregung breitet sich über Vorhöfe und Kammern aus.",
    causes: "Keine krankhafte Ursache ist mit diesem Label gemeint. Ein normales EKG kann auch bei bestehenden Erkrankungen vorkommen.",
    source: "https://www.merckmanuals.com/professional/cardiovascular-disorders/cardiovascular-tests-and-procedures/electrocardiography",
    sourceTitle: "Merck Manual – Elektrokardiografie",
  },
  "Acute MI": {
    meaning: "Das Modell erkennt ein Muster, das bei einem akuten Herzinfarkt vorkommen kann.",
    mechanism: "Bei einem Infarkt wird Herzmuskel durch akuten Sauerstoffmangel geschädigt. Dabei können sich ST-Strecke und T-Welle verändern.",
    causes: "Häufig entsteht ein Blutgerinnsel auf einer aufgebrochenen Plaque in einem Herzkranzgefäß. Auch ein Missverhältnis zwischen Sauerstoffangebot und -bedarf kann einen Infarkt auslösen.",
    source: "https://www.jacc.org/doi/10.1016/j.jacc.2018.08.1038",
    sourceTitle: "Vierte universelle Herzinfarktdefinition",
  },
  "Old MI": {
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
    meaning: "Ein Vorhofschlag kommt früher als erwartet.",
    mechanism: "Ein vorzeitiger elektrischer Impuls entsteht in einem Vorhof außerhalb des normalen Takts.",
    causes: "Mögliche Auslöser sind Schlafmangel, Stress, Alkohol oder viel Koffein. Auch Elektrolytstörungen können eine Rolle spielen.",
    source: "https://www.heart.org/en/health-topics/arrhythmia/about-arrhythmia/premature-contractions-pacs-and-pvcs",
    sourceTitle: "American Heart Association – Extraschläge",
  },
  "PVC": {
    meaning: "Ein Kammerschlag kommt früher als erwartet.",
    mechanism: "Ein vorzeitiger elektrischer Impuls entsteht in einer Herzkammer und aktiviert den Kammermuskel.",
    causes: "Möglich sind Elektrolytstörungen, eine verminderte Durchblutung oder eine strukturelle Herzerkrankung. Extraschläge kommen auch bei Gesunden vor.",
    source: "https://www.heart.org/en/health-topics/arrhythmia/about-arrhythmia/premature-contractions-pacs-and-pvcs",
    sourceTitle: "American Heart Association – Extraschläge",
  },
  "AFIB/AFL": {
    meaning: "Die Klasse umfasst Vorhofflimmern und Vorhofflattern.",
    mechanism: "Beim Flimmern ist die elektrische Aktivität im Vorhof ungeordnet. Beim Flattern läuft die Erregung meist in einer regelmäßigen Schleife.",
    causes: "Risikofaktoren sind unter anderem Bluthochdruck und bestehende Herzkrankheiten.",
    source: "https://www.jacc.org/doi/10.1016/j.jacc.2023.08.017",
    sourceTitle: "ACC/AHA/ACCP/HRS-Leitlinie zu Vorhofflimmern",
  },
  "TACHY": {
    meaning: "Das Modell erkennt ein Muster eines schnellen Herzrhythmus.",
    mechanism: "Der Sinusknoten kann schneller takten. Je nach Rhythmusstörung können auch zusätzliche elektrische Impulse oder kreisende Erregungen den Takt beschleunigen.",
    causes: "Beispiele sind körperliche Belastung, Fieber, Stress, Blutarmut oder eine eigenständige Rhythmusstörung.",
    source: "https://www.heart.org/en/health-topics/arrhythmia/about-arrhythmia/tachycardia--fast-heart-rate",
    sourceTitle: "American Heart Association – Tachykardie",
  },
  "BRADY": {
    meaning: "Das Modell erkennt ein Muster eines langsamen Herzrhythmus.",
    mechanism: "Der Sinusknoten kann langsamer takten. Auch eine verzögerte oder blockierte Überleitung zu den Kammern kann die Herzfrequenz senken.",
    causes: "Ein langsamer Puls kann im Schlaf oder bei Trainierten vorkommen. Weitere mögliche Gründe sind bestimmte Medikamente oder eine Schilddrüsenunterfunktion.",
    source: "https://www.heart.org/en/health-topics/arrhythmia/about-arrhythmia/bradycardia--slow-heart-rate",
    sourceTitle: "American Heart Association – Bradykardie",
  },
};
