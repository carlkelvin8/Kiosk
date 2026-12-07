import { Button } from "@hairapp/ui";
import { useSession } from "../session/session";
import { useT } from "../i18n";
import { styleThumb, type Audience as Who } from "../catalog";
import { Headline, Screen, Split, StepHeader } from "../components/common";

/** Asked before the camera, so the first preview is already a style from the right list (each preview costs money). */
export function Audience() {
  const { selectAudience, go } = useSession();
  const t = useT();
  const pick = (who: Who) => { selectAudience(who); go("scan"); };
  return (
    <Screen name="audience">
      <StepHeader step={2} name={t.stepNames.audience} />
      <Split top={<Headline a={t.audience.h1} b={t.audience.h2} size={72} />} main={
      <div className="k-who">
        {([["MEN", t.styles.men, "textured-crop"], ["WOMEN", t.styles.women, "curtain-bangs"]] as const).map(([who, label, photo]) => (
          <button key={who} type="button" className="k-whocard" onClick={() => pick(who)}>
            <img src={styleThumb({ id: photo })!} alt="" />
            <span>{label}</span>
          </button>
        ))}
      </div>} bottom={
      <div className="stack" style={{ marginTop: "auto" }}>
        <Button variant="secondary" onClick={() => pick("all")}>{t.audience.all}</Button>
        <Button variant="ghost" onClick={() => go("privacy")}>{t.scan.back}</Button>
      </div>} />
    </Screen>
  );
}
