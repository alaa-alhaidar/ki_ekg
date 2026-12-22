"use client";

import { useState, type KeyboardEvent } from "react";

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

  function regionProps(region: Region) {
    return {
      role: "button",
      tabIndex: 0,
      "aria-label": `${regions[region].name}: ${regions[region].leads}`,
      "aria-pressed": selected === region,
      onClick: () => setSelected(region),
      onKeyDown: (event: KeyboardEvent<SVGGElement>) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          setSelected(region);
        }
      },
      className: selected === region ? "heart-region active" : "heart-region",
    };
  }

  return (
    <section className="heart-lead-map" aria-labelledby="heart-map-heading">
      <div>
        <h3 id="heart-map-heading">Herzregionen und wichtige Ableitungen</h3>
        <p className="muted">Schematische Orientierung für ein 12-Kanal-EKG. Region auswählen, um die zugehörigen Ableitungen hervorzuheben.</p>
      </div>
      <svg viewBox="0 0 640 430" role="img" aria-label="Schematisches Herz mit zugeordneten EKG-Ableitungen">
        <path className="heart-outline" d="M320 391 C278 350 165 273 151 174 C139 88 238 48 303 119 C309 126 315 135 320 144 C325 135 331 126 337 119 C402 48 501 88 489 174 C475 273 362 350 320 391 Z" />
        <g {...regionProps("lateral")}>
          <path style={{ fill: regions.lateral.color }} d="M320 144 C337 108 371 80 411 82 C469 84 500 128 486 187 C467 265 389 330 337 379 L337 183 C337 163 329 151 320 144 Z" />
          <text x="418" y="200">Lateral</text><text x="418" y="224">I, aVL, V5–V6</text>
        </g>
        <g {...regionProps("anterior")}>
          <path style={{ fill: regions.anterior.color }} d="M248 119 C281 110 307 130 320 153 C333 130 359 110 392 119 L376 298 C356 322 336 342 320 357 C304 342 284 322 264 298 Z" />
          <text x="320" y="242">Anterior</text><text x="320" y="266">V3–V4</text>
        </g>
        <g {...regionProps("septal")}>
          <path style={{ fill: regions.septal.color }} d="M292 139 C307 144 315 157 320 169 C325 157 333 144 348 139 L345 294 C336 307 328 318 320 327 C312 318 304 307 295 294 Z" />
          <text x="320" y="199">Septal</text><text x="320" y="220">V1–V2</text>
        </g>
        <g {...regionProps("inferior")}>
          <path style={{ fill: regions.inferior.color }} d="M231 267 C258 309 291 341 320 370 C349 341 382 309 409 267 C389 334 347 374 320 397 C293 374 251 334 231 267 Z" />
          <text x="320" y="354">Inferior</text><text x="320" y="377">II, III, aVF</text>
        </g>
      </svg>
      <div className="heart-map-selection" aria-live="polite">
        <span className="heart-map-swatch" style={{ background: active.color }} aria-hidden="true" />
        <strong>{active.name}:</strong> {active.leads}
      </div>
      <div className="heart-region-buttons" aria-label="Herzregion auswählen">
        {(Object.keys(regions) as Region[]).map((region) => (
          <button type="button" key={region} aria-pressed={selected === region}
            onClick={() => setSelected(region)}>{regions[region].name} · {regions[region].leads}</button>
        ))}
      </div>
      <p className="muted"><strong>aVR</strong> zeigt das Herz aus Richtung des rechten Arms und gehört nicht eindeutig zu einer einzelnen Wandregion.</p>
    </section>
  );
}
