import { ImagePrototype } from "@/features/dashboard/image-prototype";

export default function Home() {
  return (
    <>
      <header className="masthead">
        <div className="shell masthead-inner">
          <h1 className="masthead-title"><a className="brand" href="/">KI<span>EKG</span></a></h1>
          <span className="masthead-context">EKG-Digitalisierung · Forschungsprototyp</span>
        </div>
      </header>
      <main className="shell dashboard">
        <ImagePrototype />
      </main>
    </>
  );
}
