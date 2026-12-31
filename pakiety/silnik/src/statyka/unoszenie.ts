/** Podpora, która zwykle tylko podpiera, nie utrzyma belki, gdy ta chce się od niej oderwać. */
import { DOMYSLNE } from '../domyslne.ts';
import type { Model } from '../model.ts';
import { zamocowana } from '../podpory.ts';
import { nieDotyczy, pl, sprawdzenie, tex } from '../sgn/wspolne.ts';
import type { Podpora } from '../schemat.ts';
import type { Krok, Reakcja, Sprawdzenie, Uwaga } from '../wyniki.ts';
import { przypadkiRownowagi, type Przypadek } from './belka.ts';
import { GAMMA_EQU, odrywanie, type Odrywanie } from './kombinacje.ts';
import { opisUkladu } from './opis-ukladu.ts';

/** Mniejsza siła unosząca to zaokrąglenie, kN. */
const PROG = 1e-6;

/** Uwaga do każdej podpory przegubowej, którą w którymś układzie sił belka ciągnie w górę mocniej, niż trzyma kotwa. */
export function uwagiUnoszenia(podpory: readonly Podpora[], uklady: readonly (readonly Pick<Reakcja, 'idPodpory' | 'R'>[])[]): Uwaga[] {
  return podpory.flatMap((p, i): Uwaga[] => {
    const R = Math.min(...uklady.flat().filter((r) => r.idPodpory === p.id).map((r) => r.R));
    if (zamocowana(p) || !(R + (p.kotwa ?? DOMYSLNE.kotwa) < -PROG)) return [];
    return [{
      poziom: 'ostrzezenie', pole: `belka.podpory.${i}`,
      tresc: `Belka unosi się na podporze ${p.id}: żeby tam została, trzeba ją przytrzymać siłą ${pl(-R, 1)} kN. Zakotwij ją albo dociąż. Obliczenia zakładają, że podpora trzyma.`,
    }];
  });
}

/** Najgorsza podpora: ta, której najwięcej brakuje do równowagi, a gdy żadnej nie brakuje, ta z najmniejszym zapasem. */
export function sprawdzOdrywanie(model: Model, przypadki: readonly Przypadek[], slad?: Krok[]): Sprawdzenie {
  const opis = { id: 'odrywanie', nazwa: 'Odrywanie od podpory', grupa: 'nosnosc', punkt: 'EN 1990, 6.4.2 (6.7), tabl. A1.2(A)', warunek: 'max', jednostka: 'kN', rosnieZObciazeniem: false } as const;
  const zestawy = [{ rownowaga: true, przypadki: przypadkiRownowagi(model, przypadki) }, { rownowaga: false, przypadki }];
  let n: (Odrywanie & { podpora: Podpora; kotwa: number; wytezenie: number; brakuje: number; rownowaga: boolean; przypadki: readonly Przypadek[] }) | undefined;
  model.projekt.belka.podpory.forEach((podpora, i) => {
    if (zamocowana(podpora)) return;
    const kotwa = podpora.kotwa ?? DOMYSLNE.kotwa;
    for (const z of zestawy) {
      const o = odrywanie(model, z.przypadki, i, z.rownowaga);
      if (o.unosi <= PROG) continue;
      const wytezenie = o.unosi / (o.dociska + kotwa);
      const brakuje = Math.max(0, o.unosi - o.dociska - kotwa);
      if (!n || brakuje > n.brakuje || (brakuje === n.brakuje && wytezenie > n.wytezenie)) n = { ...o, ...z, podpora, kotwa, wytezenie, brakuje };
    }
  });
  if (!n) return nieDotyczy({ ...opis, opis: 'Żadne obciążenie nie unosi belki z podpory.' });
  const { podpora, unosi, dociska, kotwa } = n;
  if (slad) {
    const uklad = opisUkladu(model, n.przypadki, n.mnozniki);
    const nr = model.projekt.belka.podpory.indexOf(podpora);
    const suma = (znak: 1 | -1) => n!.przypadki.flatMap((p, k) => {
      const [R, c] = [znak * p.reakcje[nr]!.R, n!.mnozniki[k]!];
      return R * c > PROG ? [String.raw`${tex(c, 3)} \cdot ${tex(R, 2)}`] : [];
    }).join(' + ');
    slad.push({
      symbol: 'E_{d,dst}', punkt: opis.punkt, jednostka: 'kN', wynik: unosi,
      opis: `Siła, która unosi belkę na podporze ${podpora.id}. ${n.rownowaga ? `Ciężar, który unosi, bierzemy ${pl(GAMMA_EQU.niekorzystne, 1)} raza większy. ` : ''}${uklad}`,
      wzor: String.raw`E_{d,dst} = \sum \gamma_{G,sup} \cdot |R_G^-| + \sum \gamma_Q \cdot |R_Q^-|`,
      podstawienie: suma(-1),
    }, {
      symbol: 'E_{d,stb}', punkt: opis.punkt, jednostka: 'kN', wynik: dociska + kotwa,
      opis: `Siła, która belkę dociska: ciężar w pozostałych przęsłach${kotwa > 0 ? ' i kotwa' : ''}. ${n.rownowaga ? `Bierzemy z niego ${pl(GAMMA_EQU.korzystne, 1)}, bo może być mniejszy. ` : ''}Zmiennych obciążeń nie liczymy, bo może ich nie być.`,
      wzor: String.raw`E_{d,stb} = \sum \gamma_{G,inf} \cdot R_G^+ + F_{kotwy}`,
      podstawienie: `${suma(1) || '0'} + ${tex(kotwa, 2)}`,
    }, {
      symbol: String.raw`\frac{E_{d,dst}}{E_{d,stb}}`, punkt: opis.punkt, jednostka: '', wynik: n.wytezenie,
      opis: 'Powyżej 1 belka odrywa się od podpory.',
      wzor: String.raw`E_{d,dst} \le E_{d,stb}`, podstawienie: String.raw`\frac{${tex(unosi, 2)}}{${tex(dociska + kotwa, 2)}}`,
    });
  }
  return sprawdzenie({
    ...opis, wartosc: unosi, granica: dociska + kotwa, x: podpora.x, wytezenie: n.wytezenie,
    opis: {
      dobrze: `Ciężar belki${kotwa > 0 ? ' i kotwa trzymają' : ' trzyma'} ją na podporze ${podpora.id}, nawet gdy obciążone są tylko te miejsca, które ją unoszą.`,
      zle: `Belka odrywa się od podpory ${podpora.id}. Zakotwij ją tam na co najmniej ${pl(Math.ceil((unosi - dociska) * 10) / 10, 1)} kN i wpisz tę siłę przy podporze albo dociąż sąsiednie przęsło.`,
    },
  });
}
