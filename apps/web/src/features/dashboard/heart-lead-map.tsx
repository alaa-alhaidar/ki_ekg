"use client";

import { useState, type CSSProperties } from "react";

const regions = {
  septal: { name: "Septal", leads: "V1–V2", color: "#5b8db8" },
  anterior: { name: "Anterior", leads: "V3–V4", color: "#c96d5b" },
  lateral: { name: "Lateral", leads: "I, aVL, V5–V6", color: "#8b6aa8" },
  inferior: { name: "Inferior", leads: "II, III, aVF", color: "#609b72" },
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
                <path style={{ fill: regions.septal.color }} d="M590 510 C660 470 735 510 770 590 L770 1055 C725 1115 660 1110 615 1050 Z" />
                <text x="681" y="780">Septal</text><text x="681" y="820">V1–V2</text>
              </g>
              <g className={selected === "anterior" ? "territory active" : "territory"}>
                <path style={{ fill: regions.anterior.color }} d="M690 520 C790 500 905 560 955 675 L905 1055 C845 1145 730 1135 665 1055 L665 635 C670 590 677 550 690 520 Z" />
                <text x="826" y="865">Anterior</text><text x="826" y="905">V3–V4</text>
              </g>
              <g className={selected === "lateral" ? "territory active" : "territory"}>
                <path style={{ fill: regions.lateral.color }} d="M895 580 C1005 610 1065 720 1072 850 C1080 1010 1000 1135 900 1175 L850 1080 C925 970 950 790 895 580 Z" />
                <text x="986" y="900">Lateral</text><text x="986" y="940">I, aVL, V5–V6</text>
              </g>
              <g className={selected === "inferior" ? "territory active" : "territory"}>
                <path style={{ fill: regions.inferior.color }} d="M445 1030 C590 1110 770 1165 945 1050 L1015 1125 C880 1240 650 1260 475 1165 Z" />
                <text x="720" y="1175">Inferior · II, III, aVF</text>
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
              <span>{regions[region].name}</span><strong>{regions[region].leads}</strong>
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
      <p className="muted">Weiße Punkte mit der Maus berühren, um anatomische Namen anzuzeigen. Die Farbzonen sind eine vereinfachte EKG-Orientierung; die Übergangsbereiche besitzen keine scharfen anatomischen Grenzen.</p>
      <p className="heart-image-credit">Bild: Patrick J. Lynch, medizinischer Illustrator; C. Carl Jaffe, MD · <a href="https://commons.wikimedia.org/wiki/File:Heart_anterior_normal_anatomy.jpg" target="_blank" rel="noreferrer">Wikimedia Commons</a> · CC BY 2.5.</p>
    </section>
  );
}
