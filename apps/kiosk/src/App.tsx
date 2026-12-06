import { useState } from "react";
import { Button, Card, Header, Icon, LinkButton, Pill, ThemeToggle } from "@hairapp/ui";

/** Phase 1 component gallery. Phase 2 replaces this with the real flow. */
export function App() {
  const [lang, setLang] = useState<"EN" | "FIL">("EN");
  const [sel, setSel] = useState(0);
  return (
    <main className="kiosk-frame">
      <Header step={1} name="Privacy" />
      <h1>Try it before<br /><span className="accent">you cut it.</span></h1>
      <p className="lead">Shared components, rendered at the 720x1280 reference.</p>
      <div className="row">
        {(["EN", "FIL"] as const).map((l) => (
          <Pill key={l} selected={lang === l} onClick={() => setLang(l)}>{l}</Pill>
        ))}
        <ThemeToggle />
      </div>
      <div className="stack">
        {["camera", "clock", "lock"].map((n, i) => (
          <Card key={n} selected={sel === i} onClick={() => setSel(i)} role="button" tabIndex={0}>
            <span className="row"><Icon name={n as "camera"} />Card {i + 1}</span>
          </Card>
        ))}
      </div>
      <div className="stack" style={{ marginTop: "auto" }}>
        <Button arrow>Touch to start</Button>
        <Button variant="secondary">Secondary</Button>
        <LinkButton variant="ghost" href="#">No thanks, go back</LinkButton>
      </div>
    </main>
  );
}
