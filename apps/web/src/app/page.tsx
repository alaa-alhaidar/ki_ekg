import { ImagePrototype } from "@/features/dashboard/image-prototype";

export default function Home() {
  return (
    <>
      <header className="masthead">
        <div className="shell masthead-inner">
          <h1 className="masthead-title brand">
            <svg className="brand-mark" viewBox="0 0 42 42" aria-hidden="true">
              <rect x="1.5" y="1.5" width="39" height="39" rx="8" />
              <path d="M6 22h7l3-7 5 17 5-24 5 14h5" />
            </svg>
            <span>ECG</span> Analyser
          </h1>
          <a className="home-link" href="/">Hauptseite</a>
        </div>
      </header>
      <main className="shell dashboard">
        <ImagePrototype />
      </main>
      <footer className="site-footer">
        <div className="shell">Open-Source-Projekt von Alaa Al Haidar</div>
      </footer>
    </>
  );
}
