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
          <img src="/heart-anterior-anatomy.jpg"
            alt="Anatomische Vorderansicht eines menschlichen Herzens mit Vorhöfen, Kammern, Klappen und großen Gefäßen" />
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
      <p className="heart-image-credit">Bild: Patrick J. Lynch, medizinischer Illustrator; C. Carl Jaffe, MD · <a href="https://commons.wikimedia.org/wiki/File:Heart_anterior_normal_anatomy.jpg" target="_blank" rel="noreferrer">Wikimedia Commons</a> · CC BY 2.5.</p>
    </section>
  );
}
