import { pierwszy } from '@strzemie/silnik/wspolne';
import { OGRANICZENIA, type Uklad } from '@strzemie/uklady';
import { punktWezelka, punktyTarczy, punktySchematu, skupione, type ObciazenieTarczy, type SchematTarcz } from './ukladTarcz.ts';

type Wezel = Uklad['wezly'][number];

type Pret = Uklad['prety'][number];

const NIE_W_NAROZU = [0.137, 0.091] as const;

const WOLNE = { x: 'wolny', y: 'wolny', z: 'wolny', wokolX: 'wolny', wokolY: 'wolny', wokolZ: 'wolny' } as const;

const trzyma = (tak: boolean): 'zablokowany' | 'wolny' => (tak ? 'zablokowany' : 'wolny');

export const nazwaCialaTarcz = (prety: readonly string[]): string => {
  const pret = pierwszy(prety, 'pręt tarczy');
  const [rodzaj, nazwa] = pret.split(' ');

  return rodzaj === 'pręt' ? pret : `tarcza ${nazwa}`;
};

export function tarczeJakoPrety(schemat: SchematTarcz, obciazenia: readonly ObciazenieTarczy[]): Uklad {
  const punkty = punktySchematu(schemat);
  const przegub = { obrot: 'wolny' } as const;
  const wezly: Wezel[] = [];
  const prety: Pret[] = [];

  for (const { klucz, nazwa, xM, yM } of punkty.values()) {
    const rodzaje = schemat.podpory.flatMap((p) => (`${p.punkt[0]}:${p.punkt[1]}` === klucz ? [p.rodzaj] : []));
    const wiezy = { ...WOLNE, x: trzyma(rodzaje.some((r) => r !== 'pretPionowy')), y: trzyma(rodzaje.some((r) => r !== 'pretPoziomy')) };

    wezly.push({ id: nazwa, x: xM, y: yM, z: 0, ...(rodzaje.length > 0 && { podpora: { wiezy } }) });
  }

  for (const [tarcza, opis] of schemat.tarcze.entries()) {
    const { nazwa } = opis;
    const naTarczy = punktyTarczy(opis, punkty);
    const srodek = `środek ${nazwa}`;
    const sredni = (os: 'xM' | 'yM', i: 0 | 1): number => naTarczy.reduce((s, p) => s + p[os], 0) / naTarczy.length + NIE_W_NAROZU[i];
    wezly.push({ id: srodek, x: sredni('xM', 0), y: sredni('yM', 1), z: 0 });

    for (const p of naTarczy) prety.push({ id: `tarcza ${nazwa} ${p.nazwa}`, od: srodek, do: p.nazwa, przekroj: '1', koniecDo: przegub });

    for (const [i, o] of obciazenia.entries()) {
      if (o.tarcza !== tarcza) continue;
      const q = skupione(o);
      wezly.push({ id: `obciążenie ${i + 1}`, x: q.xM, y: q.yM, z: 0 });
      prety.push({ id: `tarcza ${nazwa} obciążenie ${i + 1}`, od: srodek, do: `obciążenie ${i + 1}`, przekroj: '1' });
    }
  }

  for (const [a, b] of schemat.prety) {
    const [od, dokad] = [punktWezelka(punkty, a).nazwa, punktWezelka(punkty, b).nazwa];
    prety.push({ id: `pręt ${od}${dokad}`, od, do: dokad, przekroj: '1', koniecOd: przegub, koniecDo: przegub });
  }

  return {
    rodzaj: 'uklad', wersja: 2, nazwa: 'Układ tarcz', ruchy: [...OGRANICZENIA.plaski], wezly, prety, materialy: [], przekroje: [{ id: '1', rodzaj: 'sztywnosc', EI: 1e4, EA: 1e5 }],
    przypadki: [{ id: 'P', nazwa: 'Siły', dzialanie: 'G' }],
    obciazenia: obciazenia.flatMap((o, i): Uklad['obciazenia'] => {
      const { poziomoKN, pionowoKN, momentKNm } = skupione(o);
      const [wezel, przypadek] = [`obciążenie ${i + 1}`, 'P'];

      return [
        ...(poziomoKN === 0 && pionowoKN === 0 ? [] : [{ id: `s${i}`, przypadek, rodzaj: 'silaWezla' as const, wezel, P: Math.hypot(poziomoKN, pionowoKN), pochylenie: (Math.atan2(poziomoKN, -pionowoKN) * 180) / Math.PI }]),
        ...(momentKNm === 0 ? [] : [{ id: `m${i}`, przypadek, rodzaj: 'momentWezla' as const, wezel, M: momentKNm }]),
      ];
    }),
  };
}
