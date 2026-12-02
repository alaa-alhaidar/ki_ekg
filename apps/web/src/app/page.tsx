import { ImagePrototype } from "@/features/dashboard/image-prototype";

export default function Home() {
  return (
    <>
      <header className="masthead">
        <div className="shell masthead-inner">
          <a className="brand" href="/">KI<span>EKG</span></a>
          <span className="masthead-context">EKG-Digitalisierung · Forschungsprototyp</span>
        </div>
      </header>
      <main className="shell">
        <div className="hero">
          <h1>EKG-Bild digitalisieren</h1>
          <p>Lade einen Scan oder ein Foto hoch. Der Raspberry Pi rekonstruiert die EKG-Kurven und bewertet sie, wenn ein passendes Modell verfügbar ist.</p>
        </div>
        <ImagePrototype />
      </main>
    </>
  );
}
