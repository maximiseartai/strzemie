/** Całość obliczeń układu: dokument na wejściu, wszystko, co pokazuje ekran, na wyjściu. */
import type { Uwaga } from '@strzemie/silnik';
import { zbudujModel, type Model, type PretModelu } from './model.ts';
import { iloczyn, wiersz, type Osie, type Wektor } from './osie.ts';
import type { PodporaWezla, Ruch, Uklad } from './schemat.ts';
import { wyznaczalnosc, znajdzMechanizm, type UkladZmienny } from './statyka/niezmiennosc.ts';
import { rozlozObciazenia, type Pominiete, type ObciazeniePrzypadku } from './statyka/obciazenia.ts';
import { przygotuj, rozwiazUklad, type Nieprzejete, type Stan } from './statyka/rozwiaz.ts';
import { zbudujSiatke, type Siatka } from './statyka/siatka.ts';
import { NA_PRZEDZIAL, WIELKOSCI, WSPOLCZYNNIKI } from './statyka/pret.ts';
import type { WynikUkladu } from './wyniki.ts';

/** Od takiej części największej siły brak równowagi w węźle może już zmienić cyfry, które ktoś czyta. Mniejszy to zwykłe zaokrąglenie. */
const NIEDOKLADNE = 1e-5;

const TRZYMANA_W_BOK: Uwaga = { poziom: 'informacja', pole: 'wezly', tresc: 'Obciążenie działa też w bok albo skręca pręty. Program liczy je przy węzłach, które coś trzyma w bok, na przykład strop albo płatwie.' };

const BEZ_WIEZI: PodporaWezla['wiezy'] = { x: 'wolny', y: 'wolny', z: 'wolny', wokolX: 'wolny', wokolY: 'wolny', wokolZ: 'wolny' };

const PRZESUNIECIA = ['x', 'y', 'z'] as const;

const ROWNOLEGLE = 1 - 1e-6;

const obrotyWokol = (osie: readonly Wektor[]): readonly ('wokolX' | 'wokolY')[] => {
  if (osie.every((o) => Math.abs(o[0]) > ROWNOLEGLE)) return ['wokolX'];

  return osie.every((o) => Math.abs(o[1]) > ROWNOLEGLE) ? ['wokolY'] : ['wokolX', 'wokolY'];
};

function trzymaneWBok({ prety, wezly }: Model, ruchy: readonly Ruch[], widelki: boolean): Uklad['wezly'] {
  const blokowane = PRZESUNIECIA.filter((r) => !ruchy.includes(r));

  return wezly.map((w, nr) => {
    const osie = prety.flatMap((p) => (p.od === nr || p.do === nr ? [wiersz(p.osie, 0)] : []));
    const [pierwsza] = osie;
    const naroze = pierwsza !== undefined && osie.some((o) => Math.abs(iloczyn(o, pierwsza)) < ROWNOLEGLE);

    if (!w.podpora && !naroze) return w;

    const wiezy = { ...(w.podpora?.wiezy ?? BEZ_WIEZI) };

    for (const r of blokowane) wiezy[r] = 'zablokowany';

    if (w.podpora && widelki) for (const r of obrotyWokol(osie)) if (!ruchy.includes(r)) wiezy[r] = 'zablokowany';

    return { ...w, podpora: { ...w.podpora, wiezy } };
  });
}

interface DoPoliczenia {
  readonly model: Model;
  readonly siatka: Siatka;
  readonly mechanizm: UkladZmienny | null;
}

function zbadany(model: Model): DoPoliczenia {
  const siatka = zbudujSiatke(model);

  return { model, siatka, mechanizm: znajdzMechanizm(model, siatka) };
}

function zObciazeniemWBok(plaski: DoPoliczenia): DoPoliczenia {
  const { uklad } = plaski.model;

  if (!uklad.ruchy || plaski.mechanizm) return plaski;

  const pominiete = new Set(rozlozObciazenia(plaski.model).pominiete.flatMap((p) => (p.powod === 'kierunek' ? [p.idObciazenia] : [])));

  if (!uklad.obciazenia.some((o) => 'prety' in o && pominiete.has(o.id))) return plaski;

  const { ruchy, ...reszta } = uklad;
  const wPrzestrzeni = (widelki: boolean): DoPoliczenia => zbadany(zbudujModel({ ...reszta, wezly: trzymaneWBok(plaski.model, ruchy, widelki) }));
  const bezWidelek = wPrzestrzeni(false);

  return bezWidelek.mechanizm ? wPrzestrzeni(true) : bezWidelek;
}

export function policzUklad(uklad: Uklad): WynikUkladu {
  const plaski = zbudujModel(uklad);
  const wychodzi = pozaPlaszczyzna(plaski);
  if (wychodzi) return { ok: false, uwagi: [wychodzi], mechanizm: null };
  // Osobny rachunek na samym kształcie, bo sztywności potrafią ukryć mechanizm albo go udawać. Kosztuje tyle co jeden rozkład macierzy.
  const { model, siatka, mechanizm } = zObciazeniemWBok(zbadany(plaski));
  if (mechanizm) return { ok: false, uwagi: [{ poziom: 'blad', pole: 'wezly', tresc: mechanizm.opis }], mechanizm };
  const gotowy = przygotuj(model, siatka);
  const obciazenia = rozlozObciazenia(model);
  const { stany, przedzialy, nieprzejete, niedokladnosc } = rozwiazUklad(gotowy, obciazenia);
  if (nieprzejete.length > 0) return { ok: false, uwagi: nieprzejete.map((n) => uwagaNieprzejetej(model, n)), mechanizm: null };
  const wyznaczalny = wyznaczalnosc(model === plaski ? gotowy : przygotuj(plaski, zbudujSiatke(plaski)), 0);

  return {
    ok: true, model, stany: stany.map((s, i) => (wyznaczalny.stopien === 0 && jestBezSil(obciazenia.przypadki[i]!) ? bezSil(s) : s)), obciazenia, przedzialy, niedokladnosc, wyznaczalnosc: wyznaczalny, ...(model !== plaski && { modelWPlaszczyznie: plaski }),
    uwagi: [
      ...(model === plaski ? [] : [TRZYMANA_W_BOK]),
      ...obciazenia.pominiete.map((p) => uwagaPominietego(uklad, p)),
      ...(niedokladnosc > NIEDOKLADNE ? [{ poziom: 'ostrzezenie', pole: 'prety', tresc: 'Sztywności w układzie różnią się tak bardzo, że wynik traci dokładność. Sprawdź najsztywniejsze i najsłabsze pręty.' } satisfies Uwaga] : []),
    ],
  };
}

export const policzBezOstrzezen = (uklad: Uklad): WynikUkladu => policzUklad(uklad);

const jestBezSil = ({ prety, wezly }: ObciazeniePrzypadku): boolean => wezly.every((v) => v === 0) && prety.every((o) => !o?.skoki && !o?.ciagle);

const PRZEMIESZCZENIA: ReadonlySet<string> = new Set(['u', 'w', 'wbok', 'fi']);

const jestSila = (i: number): boolean => !PRZEMIESZCZENIA.has(WIELKOSCI[Math.floor((i % NA_PRZEDZIAL) / WSPOLCZYNNIKI)]!);

function bezSil({ ruch, reakcje, konce, laczniki, W }: Stan): Stan {
  return { ruch, reakcje: reakcje.map(() => 0), konce: konce.map(() => 0), laczniki: laczniki.map(() => 0), W: W.map((v, i) => (jestSila(i) ? 0 : v)) };
}

/**
 * W układzie z ograniczeniem każda oś pręta musi leżeć cała w kierunkach, w których węzły się ruszają, albo cała poza nimi. Inaczej węzły
 * trzymałyby pręt w płaszczyźnie, a między nimi i tak by z niej wychodził.
 */
export function pozaPlaszczyzna({ ruchy, prety, osieWezlow }: Model): Uwaga | null {
  if (ruchy.every(Boolean)) return null;
  const wKierunkach = (os: Wektor, wezel: Osie | null, przesuniecie: 0 | 3): number => Math.hypot(...([0, 1, 2] as const).map((i) =>
    (ruchy[przesuniecie + i] ? (wezel ? iloczyn(os, wiersz(wezel, i)) : os[i]) : 0)));
  const skosna = (p: PretModelu, k: 0 | 1 | 2) => [p.od, p.do].some((w) => ([0, 3] as const).some((t) => {
    const c = wKierunkach(wiersz(p.osie, k), osieWezlow[w]!, t);
    return c > 1e-4 && c < 1 - 1e-6;
  }));
  for (const p of prety) {
    const pole = `prety.${p.nr}`;
    if (skosna(p, 0)) return { poziom: 'blad', pole, tresc: `Pręt ${p.dane.id} wychodzi z płaszczyzny układu. Przesuń jego węzły albo zmień układ na przestrzenny.` };
    if (skosna(p, 1) || skosna(p, 2)) {
      return { poziom: 'blad', pole, tresc: `Przekrój pręta ${p.dane.id} jest obrócony skośnie, więc pręt wygina się też z płaszczyzny układu. Obróć go o 0° albo 90° lub zmień układ na przestrzenny.` };
    }
  }
  return null;
}

function uwagaNieprzejetej({ uklad, prety }: Model, n: Nieprzejete): Uwaga {
  return n.co === 'momentWezla' ? {
    poziom: 'blad', pole: `wezly.${n.wezel}`,
    tresc: `Moment w węźle ${uklad.wezly[n.wezel]!.id} nie ma czego zgiąć, bo wszystkie pręty są tam połączone przegubami. Przyłóż go do pręta albo połącz jeden pręt sztywno.`,
  } : {
    poziom: 'blad', pole: `prety.${n.pret}`,
    tresc: `Pręt ${prety[n.pret]!.dane.id} obróci się wokół własnej osi, bo obciążenie go skręca, a na obu końcach ma przeguby. Połącz jeden koniec tak, żeby trzymał skręcanie.`,
  };
}

const POWODY: Record<Pominiete['powod'], { poziom: Uwaga['poziom']; tresc: string }> = {
  pozaPretem: { poziom: 'ostrzezenie', tresc: 'część obciążenia leży poza prętem i nie jest liczona.' },
  kierunek: { poziom: 'informacja', tresc: 'siłę w bok w węźle przejmuje od razu to, co trzyma tam ramę, więc w prętach nic nie zmienia.' },
  brakPodpory: { poziom: 'ostrzezenie', tresc: 'w tym kierunku węzła nic nie trzyma, więc wymuszony ruch niczego nie zmienia.' },
  brakWymiarow: { poziom: 'ostrzezenie', tresc: 'przekrój nie ma podanej wysokości albo szerokości, więc nierówne ogrzanie nie jest liczone.' },
  przejazd: { poziom: 'informacja', tresc: 'pojazd stoi tam, gdzie go postawiono. Przejazd liczy na razie tylko belka.' },
};

function uwagaPominietego({ obciazenia, przypadki }: Uklad, { idObciazenia, powod }: Pominiete): Uwaga {
  const i = obciazenia.findIndex((o) => o.id === idObciazenia);
  const o = obciazenia[i]!;
  const nazwa = o.nazwa || przypadki.find((p) => p.id === o.przypadek)!.nazwa || o.id;
  return { poziom: POWODY[powod].poziom, pole: `obciazenia.${i}`, tresc: `${nazwa}: ${POWODY[powod].tresc}` };
}
