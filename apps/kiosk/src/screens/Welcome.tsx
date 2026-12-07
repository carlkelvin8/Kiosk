import { Button, Icon, Pill, ThemeToggle } from "@hairapp/ui";
import { useSession } from "../session/session";
import { useT } from "../i18n";
import { Screen, Split } from "../components/common";
import { useLongPress } from "../components/StaffPanel";

export function Welcome({ onStaff }: { onStaff?: () => void }) {
  const { state, setLang, go } = useSession();
  const t = useT();
  const press = useLongPress(() => onStaff?.());
  return (
    <Screen name="welcome">
      <div className="k-welcome-top">
        <span className="hx-brand" {...press}><span className="hx-brand__mark" />{t.brand}</span>
        <div className="row">
          <Pill selected={state.lang === "en"} onClick={() => setLang("en")} lang="en">EN</Pill>
          <Pill selected={state.lang === "fil"} onClick={() => setLang("fil")} lang="fil">FIL</Pill>
          <ThemeToggle labels={t.theme} />
        </div>
      </div>
      <Split main={<img className="k-poster" src={`${import.meta.env.BASE_URL}brand/poster.jpg`} alt={t.posterAlt} />} bottom={<>
      <div className="stack" style={{ gap: "2rem" }}>
        <h1 style={{ fontSize: "8.4rem", lineHeight: 0.98 }}>{t.welcome.l1}<br /><span className="accent">{t.welcome.l2}</span></h1>
        <p className="lead">{t.welcome.sub}</p>
      </div>
      <Button className="k-pulse" onClick={() => go("privacy")} style={{ minHeight: "12.8rem", fontSize: "4.4rem" }}>
        {t.welcome.cta}<Icon name="arrow" />
      </Button></>} />
    </Screen>
  );
}
