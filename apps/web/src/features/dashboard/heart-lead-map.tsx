"use client";

import { useState, type CSSProperties } from "react";

const regions = {
  septal: { name: "Septal", leads: "V1–V2", color: "#5b8db8" },
  anterior: { name: "Anterior", leads: "V3–V4", color: "#c96d5b" },
  lateral: { name: "Lateral", leads: "I, aVL, V5–V6", color: "#8b6aa8" },
  inferior: { name: "Inferior", leads: "II, III, aVF", color: "#609b72" },
} as const;

type Region = keyof typeof regions;

export function HeartLeadMap() {
  const [selected, setSelected] = useState<Region>("anterior");
  const active = regions[selected];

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
              <g className={selected === "septal" ? "territory active" : "territory"}
                onClick={() => setSelected("septal")}>
                <path style={{ fill: regions.septal.color }} d="M590 510 C660 470 735 510 770 590 L770 1055 C725 1115 660 1110 615 1050 Z" />
                <text x="681" y="780">Septal</text><text x="681" y="820">V1–V2</text>
              </g>
              <g className={selected === "anterior" ? "territory active" : "territory"}
                onClick={() => setSelected("anterior")}>
                <path style={{ fill: regions.anterior.color }} d="M690 520 C790 500 905 560 955 675 L905 1055 C845 1145 730 1135 665 1055 L665 635 C670 590 677 550 690 520 Z" />
                <text x="826" y="865">Anterior</text><text x="826" y="905">V3–V4</text>
              </g>
              <g className={selected === "lateral" ? "territory active" : "territory"}
                onClick={() => setSelected("lateral")}>
                <path style={{ fill: regions.lateral.color }} d="M895 580 C1005 610 1065 720 1072 850 C1080 1010 1000 1135 900 1175 L850 1080 C925 970 950 790 895 580 Z" />
                <text x="986" y="900">Lateral</text><text x="986" y="940">I, aVL, V5–V6</text>
              </g>
              <g className={selected === "inferior" ? "territory active" : "territory"}
                onClick={() => setSelected("inferior")}>
                <path style={{ fill: regions.inferior.color }} d="M445 1030 C590 1110 770 1165 945 1050 L1015 1125 C880 1240 650 1260 475 1165 Z" />
                <text x="720" y="1175">Inferior · II, III, aVF</text>
              </g>
            </svg>
          </div>
          <figcaption>Vorderansicht, zur Darstellung der inneren Strukturen teilweise eröffnet.</figcaption>
        </figure>
        <div className="heart-region-buttons" aria-label="Herzregion auswählen">
          {(Object.keys(regions) as Region[]).map((region) => (
            <button type="button" key={region} aria-pressed={selected === region}
              onClick={() => setSelected(region)}
              style={{ "--region-color": regions[region].color } as CSSProperties}>
              <span>{regions[region].name}</span><strong>{regions[region].leads}</strong>
            </button>
          ))}
        </div>
      </div>
      <div className="heart-map-selection" aria-live="polite">
        <span className="heart-map-swatch" style={{ background: active.color }} aria-hidden="true" />
        <strong>{active.name}:</strong> {active.leads}
      </div>
      <p className="muted"><strong>aVR</strong> zeigt das Herz aus Richtung des rechten Arms und gehört nicht eindeutig zu einer einzelnen Wandregion.</p>
      <p className="muted">Die Farbzonen sind eine vereinfachte EKG-Orientierung; die Versorgungs- und Übergangsbereiche besitzen keine scharfen anatomischen Grenzen.</p>
      <p className="heart-image-credit">Bild: Patrick J. Lynch, medizinischer Illustrator; C. Carl Jaffe, MD · <a href="https://commons.wikimedia.org/wiki/File:Heart_anterior_normal_anatomy.jpg" target="_blank" rel="noreferrer">Wikimedia Commons</a> · CC BY 2.5.</p>
    </section>
  );
}
