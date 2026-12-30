/** Gotowe typowe błędy. Każdy to zmiana danych: program liczy tę samą belkę źle i porównuje z odpowiedzią. */
import { oparta, zbudujModel, type Projekt } from '@strzemie/silnik';
import type { TypowyBlad } from '../element.ts';
import type { Wartosc } from '../wzor.ts';

const bezZnakuRownosci = (v: Wartosc): string => (typeof v === 'string' && v.startsWith('=') ? `(${v.slice(1)})` : String(v));

export function gotoweBledy(wzor: Projekt, dane: Readonly<Record<string, Wartosc>>): TypowyBlad[] {
  const { parametry: p, przekroj, obciazenia, belka, ciezarWlasny } = wzor;
  const zapis = (sciezka: string, wartosc: number): string => bezZnakuRownosci(dane[sciezka] ?? wartosc);
  const zmienne = obciazenia.some((o) => o.dzialanie !== 'G');
  const przesel = belka.podpory.filter(oparta).length - 1 + (belka.podpory.some((s) => s.x > 0 && s.x < belka.dlugosc) ? 1 : 0);
  const szerokie = zbudujModel(wzor).strefyPodpor.map((s) => belka.podpory.findIndex((q) => q.id === s.id));
  return [
    ...(ciezarWlasny ? [{ nazwa: 'pominięty ciężar własny', zmiana: { ciezarWlasny: false } }] : []),
    { nazwa: 'obciążenia bez współczynników', zmiana: { 'parametry.gammaGsup': 1, 'parametry.gammaGinf': 1, 'parametry.gammaQ': 1, 'parametry.ksi': 1 } },
    ...(p.szachownica && zmienne && przesel > 1 ? [{ nazwa: 'obciążenie zmienne wszędzie naraz, bez najgorszego układu', zmiana: { 'parametry.szachownica': false } }] : []),
    // Podpora bez szerokości to ostrze z rachunku statycznego, nad którym zostaje cały szczyt.
    ...(szerokie.length > 0 ? [{ nazwa: 'moment w osi podpory, bez zmniejszenia na jej szerokości', zmiana: Object.fromEntries(szerokie.map((i) => [`belka.podpory.${i}.szerokosc`, 0])) }] : []),
    p.gammaC === 1.5 ? { nazwa: 'γ_C = 1,4 zamiast 1,5', zmiana: { 'parametry.gammaC': 1.4 } } : { nazwa: 'γ_C = 1,5 zamiast 1,4', zmiana: { 'parametry.gammaC': 1.5 } },
    ...(p.kombinacja === '6.10ab' && zmienne ? [{ nazwa: 'kombinacja 6.10 zamiast 6.10a i 6.10b', zmiana: { 'parametry.kombinacja': '6.10' } }] : []),
    ...(zmienne ? [{ nazwa: 'współczynniki stałego i zmiennego zamienione', zmiana: { 'parametry.gammaGsup': p.gammaQ, 'parametry.gammaQ': p.gammaGsup } }] : []),
    { nazwa: 'f_ck zamiast f_cd', zmiana: { 'parametry.gammaC': 1, 'parametry.alfaCC': 1 } },
    { nazwa: 'f_yk zamiast f_yd', zmiana: { 'parametry.gammaS': 1 } },
    ...(przekroj.ksztalt === 'prostokat' && przekroj.b !== przekroj.h ? [{
      nazwa: 'szerokość i wysokość zamienione', zmiana: { 'przekroj.b': `=${zapis('przekroj.h', przekroj.h)}`, 'przekroj.h': `=${zapis('przekroj.b', przekroj.b)}` },
    }] : []),
    ...obciazenia.flatMap((o, i): TypowyBlad[] => {
      if (o.rodzaj === 'liniowe' && (o.q1 === 0) !== (o.q2 === 0)) {
        const [zero, pelne, q] = o.q1 === 0 ? ['q1', 'q2', o.q2] : ['q2', 'q1', o.q1];
        return [{ nazwa: `${o.nazwa || 'trójkąt'}: trójkąt policzony jak obciążenie równomierne`, zmiana: { [`obciazenia.${i}.${zero}`]: `=${zapis(`obciazenia.${i}.${pelne}`, q as number)}` } }];
      }
      const odKonca = belka.dlugosc - ('x' in o ? o.x : 0);
      if (o.rodzaj !== 'sila' || Math.abs(odKonca - o.x) < 1e-6 || odKonca < 1e-6 || o.x < 1e-6) return [];
      return [{ nazwa: `${o.nazwa || 'siła'}: odległość od drugiego końca belki`, zmiana: { [`obciazenia.${i}.x`]: `=${zapis('belka.dlugosc', belka.dlugosc)}-${zapis(`obciazenia.${i}.x`, o.x)}` } }];
    }),
  ];
}
