import { Brand, Button, Card, ThemeToggle } from "@hairapp/ui";

/** Phase 1 shell. Phase 4 builds the real dashboard. */
export function App() {
  return (
    <div className="shell admin">
      <nav className="side" aria-label="Main">
        <Brand />
        {["Overview", "Kiosks", "Hairstyles", "Sessions", "Settings"].map((n, i) => (
          <a key={n} href="#" aria-current={i === 0 ? "page" : undefined}>{n}</a>
        ))}
      </nav>
      <main className="main">
        <div className="top">
          <h1>Overview</h1>
          <div className="actions">
            <Button variant="secondary">Add kiosk</Button>
            <Button>Push update</Button>
            <ThemeToggle />
          </div>
        </div>
        <Card><p style={{ margin: 0 }}>Dashboard coming in Phase 4.</p></Card>
      </main>
    </div>
  );
}
