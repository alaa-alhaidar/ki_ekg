const layers = [
  ["01", "EKG-Eingang", "Sensor oder Datei; Hardwareadapter folgt"],
  ["02", "Signalverarbeitung", "Validierung, Filterung und Segmentierung"],
  ["03", "ML-Inferenz", "Austauschbarer Open-Source-Modelladapter"],
  ["04", "Weboberfläche", "Kurve, Status und später Ergebnisse"],
] as const;

export function ArchitectureOverview() {
  return (
    <section aria-labelledby="architecture-title">
      <h2 id="architecture-title">Systemstruktur</h2>
      <div className="grid">
        {layers.map(([number, title, description]) => (
          <article key={number}>
            <span>{number}</span>
            <h3>{title}</h3>
            <p>{description}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
