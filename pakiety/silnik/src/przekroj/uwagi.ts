/** Czego przy danym kształcie program nie liczy albo o czym trzeba wiedzieć, żeby dobrze odczytać wynik. */
import type { Model } from '../model.ts';
import { odlegloscOsiPretow } from '../sgn/skrecanie.ts';
import { fywd, pl } from '../sgn/wspolne.ts';
import type { Nosnosci, Obwiednia, Uwaga } from '../wyniki.ts';

/** Poniżej tych grubości trudno ułożyć zbrojenie i beton, mm. Ścianka skrzynki ma dwie siatki. research/09, 3.6 i przekroje.json. */
const CIENKA = { scianka: 150, srodnik: 120, plyta: 100 } as const;

/** Od takiej części momentu rysującego skręcanie dwuteownika przestaje być drugorzędne. */
const DUZE_SKRECANIE = 1;

export function uwagiKsztaltu(model: Model, { Tmin, Tmax }: Obwiednia, { TRdc }: Nosnosci): Uwaga[] {
  const { projekt, geometria } = model;
  const p = projekt.przekroj;
  const uwagi: Uwaga[] = [];
  const dodaj = (poziom: Uwaga['poziom'], pole: string, tresc: string) => uwagi.push({ poziom, pole, tresc });
  const T = Tmax.reduce((m, t, i) => Math.max(m, t, -Tmin[i]!), 0);
  const skreca = T > 1e-6;

  if (p.ksztalt === 'katowy') {
    if (!p.usztywniony) {
      dodaj('ostrzezenie', 'przekroj.usztywniony', 'Belka kątowa bez podparcia z boku zgina się ukośnie i ucieka w bok. Program tego nie liczy, więc nie podaje nośności na zginanie, a ugięcie i naprężenia są zaniżone. Zaznacz usztywnienie tylko wtedy, gdy belkę trzyma strop.');
    }
    if (projekt.ciezarWlasny) {
      dodaj('informacja', 'przekroj', 'Półka leży z jednej strony, więc obciążenie na niej skręca belkę. Wpisz mu przesunięcie od osi środnika. Skręcania od ciężaru samej półki program nie dolicza.');
    }
  }
  if (p.ksztalt === 'dwuteowy' || p.ksztalt === 'skrzynkowy') {
    dodaj('informacja', 'przekroj', 'Takie belki zwykle się spręża. Tu liczymy wersję ze zwykłym zbrojeniem, więc wymiary z katalogów belek sprężonych mogą nie wystarczyć.');
  }
  if (p.ksztalt === 'dwuteowy' && p.bw < CIENKA.srodnik) {
    dodaj('ostrzezenie', 'przekroj.bw', `Środnik ma ${pl(p.bw)} mm. Poniżej ${CIENKA.srodnik} mm trudno zmieścić w nim strzemiona z otuliną i dobrze ułożyć beton.`);
  }
  if (p.ksztalt === 'skrzynkowy') {
    const czesci = [
      { t: p.tw, min: CIENKA.scianka, pole: 'przekroj.tw', co: 'Ścianka' },
      { t: p.td, min: CIENKA.plyta, pole: 'przekroj.td', co: 'Płyta dolna' }, { t: p.tg, min: CIENKA.plyta, pole: 'przekroj.tg', co: 'Płyta górna' },
    ];
    for (const { t, min, pole, co } of czesci) {
      if (t < min) dodaj('ostrzezenie', pole, `${co} ma ${pl(t)} mm. Poniżej ${min} mm trudno ułożyć w niej dwie warstwy zbrojenia i beton.`);
    }
    if (skreca) {
      const c = Math.max(...model.sekcje.map((s) => odlegloscOsiPretow(model, s)));
      const { t: grubosc, pole } = czesci.reduce((a, b) => (b.t < a.t ? b : a));
      if (2 * c > grubosc) {
        dodaj('ostrzezenie', pole, `Pręty podłużne leżą ${pl(c)} mm od krawędzi, czyli za środkiem ścianki o grubości ${pl(grubosc)} mm. Przy skręcaniu ścianka powinna mieć co najmniej ${pl(2 * c)} mm.`);
      }
      dodaj('informacja', 'przekroj', 'Skręcana skrzynka może też zmieniać kształt przekroju. Program tego nie liczy. Zapobiegają temu przepony, czyli poprzeczne ściany nad podporami i pod siłami.');
    }
  }
  if (p.ksztalt === 'dwuteowy' && T > DUZE_SKRECANIE * Math.max(...TRdc)) {
    dodaj('ostrzezenie', 'przekroj', 'Dwuteownik słabo znosi skręcanie, a przy tak dużym momencie jego półki wyginają się w przeciwne strony. Tego zginania półek program nie liczy (6.3.3). Lepszy będzie przekrój skrzynkowy albo prostokątny.');
  }
  if ((p.ksztalt === 'teowy' || p.ksztalt === 'katowy') && p.polka === 'dol' && geometria.polki.length > 0) {
    // Każde 10 kN/m położone na półce wymaga A_sw/s = q/f_ywd, w cm² na metr.
    dodaj('informacja', 'zbrojenie.strzemiona', `Obciążenie oparte na dolnej półce strzemiona muszą dodatkowo podwiesić, a program tego nie dolicza (6.2.1(9)). Na każde 10 kN/m potrzeba ${pl((10 / fywd(model)) * 10, 2)} cm² strzemion na metr belki, ponad te na ścinanie.`);
  }
  uwagi.push(...statecznoscBoczna(model));
  return uwagi;
}

/** Zwichrzenie wolno pominąć, gdy l_0t/b ≤ 50/(h/b)^(1/3) i h/b ≤ 2,5, 5.9(3) (5.40a). b to szerokość półki ściskanej u góry. */
function statecznoscBoczna({ projekt: { przekroj: p, belka } }: Model): Uwaga[] {
  const b = p.ksztalt === 'dwuteowy' || p.ksztalt === 'trapezowy' ? p.bg : p.ksztalt === 'skrzynkowy' ? p.b : null;
  if (b === null) return [];
  const trzymane = [0, ...belka.podpory.filter((q) => q.blokujeSkrecanie).map((q) => q.x), belka.dlugosc].sort((x, y) => x - y);
  const l0 = Math.max(...trzymane.slice(1).map((x, i) => x - trzymane[i]!)) * 1000;
  if (l0 / b <= 50 / Math.cbrt(p.h / b) && p.h / b <= 2.5) return [];
  return [{
    poziom: 'ostrzezenie', pole: 'przekroj.h',
    tresc: `Belka jest wysoka i wąska (góra ${pl(b)} mm przy wysokości ${pl(p.h)} mm), więc może wyboczyć się w bok. Program tego nie liczy (5.9). Poszerz górę belki albo podeprzyj ją z boku.`,
  }];
}
