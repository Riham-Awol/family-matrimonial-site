import { createContext, useContext, useState, useCallback, useMemo } from "react";

const KEY = "fk_lang";
const LangContext = createContext(null);

export function LangProvider({ children }) {
  const [lang, setLang] = useState(() => localStorage.getItem(KEY) || "en");

  const set = useCallback((l) => {
    const v = l === "am" ? "am" : "en";
    localStorage.setItem(KEY, v);
    document.documentElement.lang = v;
    document.documentElement.classList.toggle("lang-am", v === "am");
    setLang(v);
  }, []);

  const toggle = useCallback(() => set(lang === "en" ? "am" : "en"), [lang, set]);

  // Pick the right string for the current language.
  const t = useCallback((en, am) => (lang === "am" ? am : en), [lang]);

  // keep <html> attributes in sync on first render
  useMemo(() => {
    document.documentElement.lang = lang;
    document.documentElement.classList.toggle("lang-am", lang === "am");
  }, [lang]);

  const value = useMemo(() => ({ lang, set, toggle, t }), [lang, set, toggle, t]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang() {
  const ctx = useContext(LangContext);
  if (!ctx) throw new Error("useLang must be used within LangProvider");
  return ctx;
}
