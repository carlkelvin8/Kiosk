import { Button, Icon } from "@hairapp/ui";
import { useSession } from "../session/session";
import { useT } from "../i18n";
import { CONSENT_ROWS } from "../config/consent";
import { Headline, Screen, StepHeader } from "../components/common";

export function Privacy() {
  const { agree, wipe } = useSession();
  const t = useT();
  return (
    <Screen name="privacy">
      <StepHeader step={1} name={t.stepNames.privacy} />
      <Headline a={t.privacy.h1} b={t.privacy.h2} size={76} />
      <div className="stack">
        {CONSENT_ROWS.map((r) => (
          <div className="k-row" key={r.key}>
            <span className="k-ico"><Icon name={r.icon} /></span>
            <div className="stack" style={{ gap: ".6rem" }}>
              <strong className="k-row-title">{t.privacy[r.key][0]}</strong>
              <span className="k-row-sub">{t.privacy[r.key][1]}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="stack" style={{ marginTop: "auto" }}>
        <Button arrow onClick={agree}>{t.privacy.agree}</Button>
        <Button variant="ghost" onClick={wipe}>{t.privacy.decline}</Button>
      </div>
    </Screen>
  );
}
