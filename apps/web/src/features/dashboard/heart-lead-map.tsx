"use client";

import { useState, type CSSProperties } from "react";

const regions = {
  septal: { name: "Septal", wall: "Kammerscheidewand", leads: "V1–V2", color: "#3379ad" },
  anterior: { name: "Anterior", wall: "Vorderwand", leads: "V3–V4", color: "#c44c3d" },
  lateral: { name: "Lateral", wall: "Seitenwand", leads: "I, aVL, V5–V6", color: "#76529b" },
  inferior: { name: "Inferior", wall: "Unterwand", leads: "II, III, aVF", color: "#398456" },
} as const;

type Region = keyof typeof regions;

const anatomyPoints = [
  { name: "Obere Hohlvene", x: 445, y: 250 },
  { name: "Untere Hohlvene", x: 500, y: 1120 },
  { name: "Aorta", x: 720, y: 250 },
  { name: "Lungenarterienstamm", x: 676, y: 500 },
  { name: "Lungenarterie", x: 945, y: 475 },
  { name: "Lungenvenen", x: 1030, y: 625 },
  { name: "Rechter Vorhof", x: 430, y: 650 },
  { name: "Linker Vorhof", x: 900, y: 570 },
  { name: "Pulmonalklappe", x: 650, y: 610 },
  { name: "Aortenklappe", x: 735, y: 625 },
  { name: "Trikuspidalklappe", x: 555, y: 755 },
  { name: "Mitralklappe", x: 805, y: 705 },
  { name: "Sehnenfäden", x: 805, y: 805 },
  { name: "Papillarmuskel", x: 820, y: 925 },
  { name: "Rechte Herzkammer", x: 565, y: 930 },
  { name: "Linke Herzkammer", x: 835, y: 925 },
  { name: "Kammerscheidewand", x: 700, y: 950 },
  { name: "Herzmuskel", x: 980, y: 960 },
  { name: "Herzinnenhaut", x: 775, y: 1035 },
  { name: "Herzspitze", x: 805, y: 1170 },
];

export function HeartLeadMap() {
  const [selected, setSelected] = useState<Region | null>(null);
  const active = selected ? regions[selected] : null;

  return (
    <section className="heart-lead-map" aria-labelledby="heart-map-heading">
      <div>
        <h3 id="heart-map-heading">Herzregionen und wichtige Ableitungen</h3>
        <p className="muted">Anatomische Vorderansicht. Region auswählen, um die zugehörigen EKG-Ableitungen hervorzuheben.</p>
      </div>
      <div className="anatomical-heart-layout">
        <figure className="anatomical-heart">
          <div className="heart-image-stage">
            <img src="/heart-anterior-anatomy.jpg"
              alt="Anatomische Vorderansicht eines menschlichen Herzens mit Vorhöfen, Kammern, Klappen und großen Gefäßen" />
            <svg className="heart-territory-overlay" viewBox="0 0 1400 1280" aria-hidden="true">
              <g className={selected === "septal" ? "territory active" : "territory"}>
                <path style={{ fill: regions.septal.color }} d="M620 615 C650 580 704 575 738 620 L748 1015 C718 1070 666 1080 626 1030 Z" />
                <text x="684" y="790">Septum</text><text x="684" y="830">V1–V2</text>
              </g>
              <g className={selected === "anterior" ? "territory active" : "territory"}>
                <path style={{ fill: regions.anterior.color }} d="M744 620 C808 575 897 606 940 680 C965 780 944 930 900 1035 C854 1080 790 1060 752 1010 Z" />
                <text x="846" y="825">Vorderwand</text><text x="846" y="865">V3–V4</text>
              </g>
              <g className={selected === "lateral" ? "territory active" : "territory"}>
                <path style={{ fill: regions.lateral.color }} d="M936 650 C1015 675 1062 758 1068 855 C1072 980 1015 1090 923 1152 L888 1065 C948 950 970 786 936 650 Z" />
                <text x="1005" y="900">Seitenwand</text><text x="1005" y="940">I, aVL, V5–V6</text>
              </g>
              <g className={selected === "inferior" ? "territory active" : "territory"}>
                <path style={{ fill: regions.inferior.color }} d="M520 1070 C638 1135 800 1175 936 1072 L998 1138 C852 1242 660 1255 505 1162 Z" />
                <text x="745" y="1185">Unterwand · II, III, aVF</text>
              </g>
              {anatomyPoints.map(({ name, x, y }) => {
                const width = Math.max(150, name.length * 25);
                return (
                  <g className="anatomy-point" key={name} transform={`translate(${x} ${y})`}
                    tabIndex={0} role="img" aria-label={name}>
                    <circle r="19" />
                    <g className="anatomy-tooltip" transform="translate(0 -46)">
                      <rect x={-width / 2} y="-45" width={width} height="56" rx="10" />
                      <text y="-9">{name}</text>
                    </g>
                  </g>
                );
              })}
            </svg>
          </div>
          <figcaption>Vorderansicht, zur Darstellung der inneren Strukturen teilweise eröffnet.</figcaption>
        </figure>
        <div className="heart-region-buttons" aria-label="Herzregion auswählen">
          {(Object.keys(regions) as Region[]).map((region) => (
            <button type="button" key={region} aria-pressed={selected === region}
              onClick={() => setSelected(selected === region ? null : region)}
              style={{ "--region-color": regions[region].color } as CSSProperties}>
              <span>{regions[region].name}<small>{regions[region].wall}</small></span><strong>{regions[region].leads}</strong>
            </button>
          ))}
        </div>
      </div>
      <div className="heart-map-selection" aria-live="polite">
        {active ? (
          <><span className="heart-map-swatch" style={{ background: active.color }} aria-hidden="true" />
            <strong>{active.name}:</strong> {active.leads}
            <button type="button" onClick={() => setSelected(null)}>Farben ausblenden</button></>
        ) : <span>Region auswählen, um eine Farbzone einzublenden.</span>}
      </div>
      <p className="muted"><strong>aVR</strong> zeigt das Herz aus Richtung des rechten Arms und gehört nicht eindeutig zu einer einzelnen Wandregion.</p>
      <p className="muted">Weiße Punkte mit der Maus berühren, um anatomische Namen anzuzeigen. Die inferiore Unterwand liegt überwiegend auf der Zwerchfellseite und ist in der Vorderansicht nur am unteren Rand angedeutet. EKG-Übergangsbereiche besitzen keine scharfen anatomischen Grenzen.</p>
      <p className="heart-image-credit">Bild: Patrick J. Lynch, medizinischer Illustrator; C. Carl Jaffe, MD · <a href="https://commons.wikimedia.org/wiki/File:Heart_anterior_normal_anatomy.jpg" target="_blank" rel="noreferrer">Wikimedia Commons</a> · CC BY 2.5.</p>
    </section>
  );
}
