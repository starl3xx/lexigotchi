/**
 * Pure server-safe theme constants for the Collector’s Tabletop Daylight / Night Table system.
 * Imported by `src/app/layout.tsx` (Server Component) and re-exported by `src/lib/theme.ts` (client).
 */
export type AppTheme = "light" | "night";

export const THEME_STORAGE_KEY = "lexigotchi:theme";

export const THEME_INIT_SCRIPT = `(function(){try{if(localStorage.getItem("${THEME_STORAGE_KEY}")==="night"){document.documentElement.dataset.theme="night";}}catch(e){}})();`;
