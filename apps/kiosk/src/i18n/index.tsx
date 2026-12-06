import { createContext, useContext, useEffect, type ReactNode } from "react";
import { en, type Dict } from "./en";
import { fil } from "./fil";

export type Lang = "en" | "fil";
export const DICTS: Record<Lang, Dict> = { en, fil };

const Ctx = createContext<Dict>(en);
export const useT = () => useContext(Ctx);

/** Keeps <html lang> in step with the EN/FIL toggle. */
export function I18nProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  useEffect(() => { document.documentElement.lang = lang === "fil" ? "fil" : "en"; }, [lang]);
  return <Ctx.Provider value={DICTS[lang]}>{children}</Ctx.Provider>;
}
