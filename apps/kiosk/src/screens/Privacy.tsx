import { useState } from "react";
import { Button, Icon } from "@hairapp/ui";
import { useSession } from "../session/session";
import { useT } from "../i18n";
import { CONSENT_ROWS, PRIVACY } from "../config/consent";
import { Headline, Screen, Split, StepHeader } from "../components/common";

export function Privacy() {
  const { agree, wipe } = useSession();
  const t = useT();
  const [notice, setNotice] = useState(false);
  return (
    <Screen name="privacy">
      <StepHeader step={1} name={t.stepNames.privacy} />
      <Split top={<Headline a={t.privacy.h1} b={t.privacy.h2} size={76} />} main={
      <div className="stack k-consent">
        {CONSENT_ROWS.map((r) => (
          <div className="k-row" key={r.key}>
            <span className="k-ico"><Icon name={r.icon} /></span>
            <div className="stack" style={{ gap: ".6rem" }}>
              <strong className="k-row-title">{t.privacy[r.key][0]}</strong>
              <span className="k-row-sub">{t.privacy[r.key][1]}</span>
            </div>
          </div>
        ))}
      </div>} bottom={
      <div className="stack" style={{ marginTop: "auto" }}>
        <p className="k-note k-consent-line">{t.privacy.notice.consentLine}{" "}
          <button type="button" className="k-inline-link" onClick={() => setNotice(true)}>{t.privacy.notice.open}</button></p>
        <Button arrow onClick={agree}>{t.privacy.agree}</Button>
        <Button variant="ghost" onClick={wipe}>{t.privacy.decline}</Button>
      </div>} />
      {notice && (
        <div className="k-modal" role="dialog" aria-modal="true" aria-label={t.privacy.notice.title}>
          <div className="k-modal-card k-notice">
            <h2>{t.privacy.notice.title}</h2>
            <div className="k-notice-body" tabIndex={0}>
              {t.privacy.notice.sections(PRIVACY).map(([h, p]) => (
                <section key={h}><h3>{h}</h3><p>{p}</p></section>
              ))}
            </div>
            <Button variant="secondary" onClick={() => setNotice(false)}>{t.privacy.notice.close}</Button>
          </div>
        </div>
      )}
    </Screen>
  );
}
