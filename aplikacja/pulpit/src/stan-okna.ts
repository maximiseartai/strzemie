/** Rozmiar i miejsce okna z poprzedniego razu. */
import { readFileSync, writeFileSync } from 'node:fs';

export interface Prostokat { x: number; y: number; width: number; height: number }
export interface StanOkna { ramka: Prostokat; powiekszone: boolean }

export const NAJMNIEJSZE = { width: 616, height: 520 };

const DOMYSLNE = { width: 1440, height: 900 };

const PO_ZMNIEJSZENIU = 0.8;
/** Tyle okna musi zostać na ekranie, żeby dało się je złapać za pasek. */
const UCHWYT = { width: 120, height: 40 };

/** @param ekrany wolne miejsca na ekranach podłączonych teraz, główny pierwszy */
export function ustawOkno(zapisany: StanOkna | null, ekrany: readonly Prostokat[]): StanOkna {
  const glowny = ekrany[0]!;
  const ramka = zapisany?.ramka;
  // Ekran, na którym stało okno, mógł zostać w pracy.
  const ekran = ramka && ekrany.find((e) => zachodzi(ramka, e));
  if (!ramka || !ekran) {
    const domyslneSieNieMiesci = !ramka && (glowny.width < DOMYSLNE.width || glowny.height < DOMYSLNE.height);
    const rozmiar = domyslneSieNieMiesci ? czescEkranu(glowny) : zmniejsz(ramka ?? DOMYSLNE, glowny);

    return { ramka: { ...rozmiar, x: glowny.x + Math.round((glowny.width - rozmiar.width) / 2), y: glowny.y + Math.round((glowny.height - rozmiar.height) / 2) }, powiekszone: zapisany?.powiekszone ?? domyslneSieNieMiesci };
  }

  return { ramka: { ...ramka, ...zmniejsz(ramka, ekran), y: Math.max(ramka.y, ekran.y) }, powiekszone: zapisany.powiekszone };
}

const czescEkranu = (e: Prostokat) => ({ width: Math.max(Math.round(e.width * PO_ZMNIEJSZENIU), NAJMNIEJSZE.width), height: Math.max(Math.round(e.height * PO_ZMNIEJSZENIU), NAJMNIEJSZE.height) });

const zmniejsz = (r: { width: number; height: number }, e: Prostokat) => ({ width: Math.min(r.width, e.width), height: Math.min(r.height, e.height) });

function zachodzi(a: Prostokat, b: Prostokat): boolean {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w >= UCHWYT.width && h >= UCHWYT.height;
}

export function odczytajStan(plik: string): StanOkna | null {
  try {
    const s = JSON.parse(readFileSync(plik, 'utf8')) as Partial<StanOkna> | null;
    const r = s?.ramka;
    if (!r || ![r.x, r.y, r.width, r.height].every(Number.isFinite) || r.width < NAJMNIEJSZE.width || r.height < NAJMNIEJSZE.height) return null;
    return { ramka: { x: r.x, y: r.y, width: r.width, height: r.height }, powiekszone: s.powiekszone === true };
  } catch {
    return null;
  }
}

export function zapiszStan(plik: string, stan: StanOkna): void {
  try {
    writeFileSync(plik, JSON.stringify(stan));
  } catch {
    // Bez zapisu okno otworzy się następnym razem w rozmiarze domyślnym.
  }
}
