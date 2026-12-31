const WLACZONY = process.env['STRZEMIE_DZIENNIK'] === '1';

export function zapiszKrok(krok: string): void {
  if (WLACZONY) {
    console.error(`[${Math.round(performance.now())} ms od startu] ${krok}`);
  }
}
