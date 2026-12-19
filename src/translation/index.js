import i18next from "i18next";
import { initReactI18next } from "react-i18next";
import ru from "./ru.json";
import en from "./en.json";
import es from "./es.json";
import zh from "./zh.json";
import fr from "./fr.json";
export const languages = {
  ru: "Русский",
  en: "English",
  es: "Español",
  zh: "中文",
  fr: "Français",
};
i18next.on("languageChanged", (code) => {
  document.documentElement.lang = code;
  try {
    localStorage.setItem("tg.lang", code);
  } catch {}
});
i18next.use(initReactI18next).init({
  lng: localStorage.getItem("tg.lang") || "ru",
  supportedLngs: Object.keys(languages),
  fallbackLng: "ru",
  keySeparator: false,
  nsSeparator: false,
  interpolation: { escapeValue: false },
  resources: Object.fromEntries(
    Object.entries({ ru, en, es, zh, fr }).map(([code, translation]) => [
      code,
      { translation },
    ]),
  ),
});
