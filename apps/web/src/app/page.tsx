import { ImagePrototype } from "@/features/dashboard/image-prototype";

export default function Home() {
  return (
    <>
      <header className="masthead">
        <div className="shell masthead-inner">
          <h1 className="masthead-title brand">KI<span>EKG</span></h1>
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
