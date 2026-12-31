/** Co student musi wiedzieć, żeby policzyć swoją belkę, i nic ponad to. Zależy od tego, o co pyta zadanie. */
import { trzyma, zbudujModel } from '@strzemie/silnik';
import { wielkosciZadania, type DaneElementu, type Wariant, type Zadanie } from '@strzemie/zadania';
import { NAZWA_POLOZENIA, OPCJE_POCHODZENIA } from '../dane/opisy.ts';
import { zakresX } from '../notka/tresc.ts';
import { nazwaKsztaltu } from '../przekroj/nazwa.ts';
import type { Zmienne } from '@strzemie/edycja/zadanie';
import { wartosc, zJednostka } from './opis.ts';
import { wymagane } from '@strzemie/silnik/krotki';

export interface Fakt {
  nazwa: string;
  tresc: string;
  /** Dane tego numeru, inne niż u reszty. */
  wlasny?: boolean;
}

/** Wymiary przekroju z literami, które stoją też we wzorach. */
const przekroj = ({ przekroj: s }: DaneElementu): string =>
  `${nazwaKsztaltu(s)}, ${Object.entries(s).flatMap(([k, v]) => (typeof v === 'number' && v > 0 ? [`${k}\u202f=\u202f${wartosc(v)}`] : [])).join(', ')} mm`;

/** Jak zmniejszyć szczyt momentu nad podporą. Bez tego student liczy w osi i dostaje inną liczbę niż klucz. */
function momentNadPodpora(dane: DaneElementu): Fakt[] {
  const strefy = zbudujModel(dane).strefyPodpor;
  const jak = { lico: 'w licu podpory, nie mniej niż 65% pełnego utwierdzenia', wierzcholek: 'szczyt mniejszy o F·t/8' };
  const zasady = [...new Set(strefy.map((s) => s.zasada))];
  return zasady.map((zasada) => {
    const swoje = strefy.filter((s) => s.zasada === zasada);
    const ktore = zasady.length > 1 ? ` ${swoje.map((s) => s.id).join(', ')}` : '';
    const szerokosci = [...new Set(swoje.map((s) => Math.round((s.do - s.od) * 1000)))];
    return { nazwa: `Moment nad podporą${ktore}`, tresc: `${jak[zasada]}, szerokość ${szerokosci.map(wartosc).join(' i ')}\u202fmm` };
  });
}

export function faktyBelki(zadanie: Zadanie, { dane, parametry }: Pick<Wariant, 'dane' | 'parametry'>, { pola, wybor }: Zmienne): Fakt[] {
  const grupy = new Set(zadanie.pytania.flatMap((p) => wielkosciZadania(zadanie).find((w) => w.id === p.wielkosc)?.grupa ?? []));
  const { materialy: m, zbrojenie: z, parametry: p, obciazenia, ciezarWlasny, belka } = dane;
  const obliczeniowe = grupy.has('Siły obliczeniowe') || grupy.has('Wymiarowanie na zginanie');
  const wymiarowanie = grupy.has('Wymiarowanie na zginanie');
  const zPretami = grupy.has('Belka z podanymi prętami');
  const rysaIUgiecie = zadanie.pytania.some((q) => q.wielkosc === 'w_k' || q.wielkosc === 'u');
  const pochodzenie = (d: string) => wymagane(OPCJE_POCHODZENIA.find((o) => o.wartosc === d), `pochodzenie ${d}`).etykieta.toLowerCase();
  const prety = (polozenie: 'dol' | 'gora') => z.prety.filter((g) => g.polozenie === polozenie);
  const srednice = (polozenie: 'dol' | 'gora') => [...new Set(prety(polozenie).map((g) => `⌀${wartosc(g.srednica)}`))].join(' i ');
  const strzemiona = [...new Set(z.strzemiona.map((s) => `⌀${wartosc(s.srednica)}`))].join(' i ');
  const zPrzekrojem = ciezarWlasny || wymiarowanie || zPretami;
  const zMaterialem = wymiarowanie || zPretami;
  const wymiar = (q: { id: string }) => q.id.startsWith('przekroj.');
  // Zmienna, której nie widać ani na rysunku, ani w wierszach niżej, ma własny wiersz.
  const pokazane = new Set(pola.filter((q) => q.grupa === 'dlugosc' || q.grupa === 'obciazenie' || (wymiar(q) ? zPrzekrojem : zMaterialem)).map((q) => wybor[q.id]));
  const symbolObciazenia = (id: string) => pola.filter((q) => q.obciazenie === id).map((q) => wybor[q.id]).find(Boolean);
  return [
    ...Object.entries(zadanie.parametry).flatMap(([s, q]): Fakt[] => {
      if (pokazane.has(s)) return [];
      const v = wymagane(parametry[s], `zmienna ${s}`);

      return [{ nazwa: q.nazwa, tresc: `${typeof v === 'number' ? `${s} = ` : ''}${zJednostka(v, q.jednostka)}`, wlasny: true }];
    }),
    ...(zPrzekrojem ? [{ nazwa: 'Przekrój', tresc: przekroj(dane), wlasny: pola.some((q) => wymiar(q) && wybor[q.id]) }] : []),
    { nazwa: 'Ciężar własny', tresc: ciezarWlasny ? `wliczony, żelbet ${zJednostka(m.ciezar, 'kN/m³')}` : 'pominięty' },
    ...(grupy.has('Siły bez współczynników') && obliczeniowe ? [{ nazwa: 'Reakcje i siły', tresc: 'reakcje, M_max, M_min i V_max od obciążeń bez współczynników' }] : []),
    ...(obliczeniowe || rysaIUgiecie ? [
      { nazwa: 'Obciążenia', tresc: obciazenia.map((o) => [symbolObciazenia(o.id), `${o.nazwa || 'obciążenie'}, ${pochodzenie(o.dzialanie)}`].filter(Boolean).join(': ')).join('; ') },
    ] : []),
    ...(obliczeniowe ? [
      { nazwa: 'Kombinacja', tresc: `${p.kombinacja === '6.10ab' ? '6.10a i 6.10b' : '6.10'}, γ_G = ${wartosc(p.gammaGsup)}, γ_Q = ${wartosc(p.gammaQ)}${p.kombinacja === '6.10ab' ? `, ξ = ${wartosc(p.ksi)}` : ''}${p.szachownica && belka.podpory.filter((s) => trzyma(s.wiezy.pion)).length > 2 ? ', obciążenie zmienne w najgorszym układzie' : ''}` },
    ] : []),
    ...(obliczeniowe && zadanie.pytania.some((q) => q.wielkosc.endsWith('_podpora')) ? momentNadPodpora(dane) : []),
    ...(zMaterialem ? [
      { nazwa: 'Beton', tresc: `${m.beton}, γ_C = ${wartosc(p.gammaC)}, α_cc = ${wartosc(p.alfaCC)}`, wlasny: wybor['materialy.beton'] !== undefined },
      { nazwa: 'Stal', tresc: `${m.stalPodluzna}, γ_S = ${wartosc(p.gammaS)}` },
      { nazwa: 'Otulina', tresc: `${zJednostka(z.otulina, 'mm')} do strzemion${strzemiona ? ` ${strzemiona}` : ''}, kruszywo do ${zJednostka(m.kruszywo, 'mm')}` },
    ] : []),
    ...(zPretami ? (['dol', 'gora'] as const).flatMap((g) => (prety(g).length === 0 ? [] : [{
      nazwa: `Pręty: ${NAZWA_POLOZENIA[g].toLowerCase()}`, tresc: prety(g).map((q) => `${q.liczba}⌀${wartosc(q.srednica)}, ${zakresX(q.odX, q.doX, belka.dlugosc)}`).join('; '),
    }])) : wymiarowanie ? [{ nazwa: 'Średnica prętów', tresc: [srednice('dol') && `dołem ${srednice('dol')}`, srednice('gora') && `górą ${srednice('gora')}`].filter(Boolean).join(', ') }] : []),
    ...(zPretami && z.strzemiona.length > 0 ? [{ nazwa: 'Strzemiona', tresc: z.strzemiona.map((s) => `⌀${wartosc(s.srednica)} co ${zJednostka(s.rozstaw, 'mm')}, ${zakresX(s.odX, s.doX, belka.dlugosc)}`).join('; ') }] : []),
    ...(rysaIUgiecie ? [{ nazwa: 'Otoczenie', tresc: `${dane.srodowisko.ekspozycja}, wilgotność ${wartosc(dane.srodowisko.wilgotnosc)}%, obciążenie po ${wartosc(dane.srodowisko.wiekObciazenia)} dniach` }] : []),
  ];
}
