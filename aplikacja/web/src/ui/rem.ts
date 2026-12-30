/** Wielkość pisma ustawiona w przeglądarce, px. Wymiary, które musi znać także kod, rosną razem z nią tak jak `rem` w stylach. */
export const REM = typeof document === 'undefined' ? 16 : parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
