/*
 * The theme lives in profiles.theme (Preferences) and in localStorage, so it applies before the page paints.
 * Marketing pages stay light by wrapping themselves in data-theme="light".
 */
export type Theme = "light" | "dark" | "system";
export const THEME_KEY = "depod_theme";

export function applyTheme(t: Theme) {
  try {
    localStorage.setItem(THEME_KEY, t);
  } catch {}
  document.documentElement.dataset.theme = t;
}

/** Runs in <head> before paint. */
export const themeScript = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="dark"||t==="system")document.documentElement.dataset.theme=t}catch(e){}`;
