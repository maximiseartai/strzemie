import { wymagane } from '@strzemie/silnik/wspolne';
import { zKropka } from '@strzemie/silnik/zapis';
import { type NazwaSily, type PrzedzialSil, type ZestawSilPreta } from '@strzemie/stal';
import { miejscePreta, silaW, type SilaPreta } from './obwiednia.ts';
import { najgorszaWWersji, skutki, zeStrona, type KombinacjaRamy, type RamaWKombinacjach } from './rama.ts';
import { NA_PRZEDZIAL, WIELKOSCI, WSPOLCZYNNIKI } from './statyka/pret.ts';
import type { Stan } from './statyka/rozwiaz.ts';

const W_RAMIE = { N: 'N', Vz: 'V', Vy: 'Vbok', My: 'M', Mz: 'Mbok', T: 'T' } as const satisfies Record<NazwaSily, SilaPreta>;

const NAZWY_CELOW = {
  N: ['Największe rozciąganie', 'Największe ściskanie'], My: ['Największy moment', 'Najmniejszy moment'], Mz: ['Największy moment w bok', 'Najmniejszy moment w bok'],
  Vz: ['Największa siła poprzeczna', 'Najmniejsza siła poprzeczna'], Vy: ['Największa siła w bok', 'Najmniejsza siła w bok'], T: ['Największe skręcanie', 'Najmniejsze skręcanie'],
} as const satisfies Record<NazwaSily, readonly [string, string]>;

const SILY = ['N', 'My', 'Mz', 'Vz', 'Vy', 'T'] as const satisfies readonly NazwaSily[];

const RAZEM = 'Siły razem';

const RESZTKA = 1e-9;

const PUNKTOW_W_PRZEDZIALE = 4;

const JEDNAKOWE_MNOZNIKI = 6;

export type NosnosciOdniesienia = Readonly<Record<'N' | 'My' | 'Mz' | 'T', number>>;

type Skutek = (stan: Stan) => number;

interface Cel {
  nazwa: string;
  f: Skutek;
}

function celePreta(r: RamaWKombinacjach, prety: readonly number[], nosnosci: NosnosciOdniesienia): Cel[] {
  const miejsca = prety.flatMap((nr) => {
    const granice = wymagane(r.rama.obciazenia.granice[nr], `granice pręta ${nr}`);

    return Array.from(granice).slice(1).flatMap((b, j) => {
      const a = granice[j] ?? 0;

      return Array.from({ length: PUNKTOW_W_PRZEDZIALE + 1 }, (_, i) => miejscePreta(r, nr, a + ((b - a) * i) / PUNKTOW_W_PRZEDZIALE, i === PUNKTOW_W_PRZEDZIALE ? -1 : 1));
    });
  });

  return miejsca.flatMap((m): Cel[] => {
    const [N, My, Mz, T] = [silaW(r, 'N', m), silaW(r, 'M', m), silaW(r, 'Mbok', m), silaW(r, 'T', m)];

    const osobno = SILY.flatMap((sila): Cel[] => {
      const f = silaW(r, W_RAMIE[sila], m);

      return [{ nazwa: NAZWY_CELOW[sila][0], f }, { nazwa: NAZWY_CELOW[sila][1], f: (s) => -f(s) }];
    });

    const razem = [1, -1].flatMap((n) => [1, -1].flatMap((y) => [1, -1].flatMap((z) => [1, -1].map((t): Cel => ({
      nazwa: RAZEM, f: (s) => (n * N(s)) / nosnosci.N + (y * My(s)) / nosnosci.My + (z * Mz(s)) / nosnosci.Mz + (t * T(s)) / nosnosci.T,
    })))));

    return [...osobno, ...razem];
  });
}

export interface WybranyZestaw {
  zestaw: ZestawSilPreta;
  kombinacja: KombinacjaRamy;
}

export function przedzialyWKombinacji({ rama, wersje }: Pick<RamaWKombinacjach, 'rama' | 'wersje'>, prety: readonly number[], { strona, mnozniki }: KombinacjaRamy): PrzedzialSil[] {
  const { dodatek, znak } = wymagane(wersje.find((w) => w.strona === strona), `wersja ramy ${strona}`);
  let od = 0;

  const surowe = prety.flatMap((nr) => {
    const granice = Array.from(wymagane(rama.obciazenia.granice[nr], `granice pręta ${nr}`));
    const pierwszy = wymagane(rama.przedzialy[nr], `przedziały pręta ${nr}`);
    const poczatek = od;
    od += granice.at(-1) ?? 0;

    return granice.slice(1).map((b, j) => {
      const wielomian = (sila: SilaPreta): number[] => {
        const p = (pierwszy + j) * NA_PRZEDZIAL + WIELKOSCI.indexOf(sila) * WSPOLCZYNNIKI;

        return Array.from({ length: WSPOLCZYNNIKI }, (_, i) => mnozniki.reduce((suma, c, k) => suma + c * ((rama.stany[k]?.W[p + i] ?? 0) + (dodatek ? znak * (dodatek[k]?.W[p + i] ?? 0) : 0)), 0));
      };

      return { odM: poczatek + (granice[j] ?? 0), dlugoscM: b - (granice[j] ?? 0), sily: { N: wielomian('N'), Vz: wielomian('V'), Vy: wielomian('Vbok'), My: wielomian('M'), Mz: wielomian('Mbok'), T: wielomian('T') } };
    });
  });

  const najwieksza = Math.max(1, ...surowe.flatMap((p) => Object.values(p.sily).flatMap((w) => w.map((a, i) => Math.abs(a) * p.dlugoscM ** i))));
  const czysty = (sila: NazwaSily): ((p: PrzedzialSil) => readonly number[]) => (surowe.every((p) => p.sily[sila].every((a, i) => Math.abs(a) * p.dlugoscM ** i < RESZTKA * najwieksza)) ? () => [0] : (p) => p.sily[sila]);
  const [N, Vz, Vy, My, Mz, T] = [czysty('N'), czysty('Vz'), czysty('Vy'), czysty('My'), czysty('Mz'), czysty('T')];

  return surowe.map((p) => ({ ...p, sily: { N: N(p), Vz: Vz(p), Vy: Vy(p), My: My(p), Mz: Mz(p), T: T(p) } }));
}

export function zestawyPreta(r: RamaWKombinacjach, prety: readonly number[], nosnosci: NosnosciOdniesienia): readonly [WybranyZestaw, ...WybranyZestaw[]] {
  const wybrane = new Map<string, { nazwy: Set<string>; kombinacja: KombinacjaRamy }>();
  const cele = celePreta(r, prety, nosnosci);

  for (const wersja of r.wersje) {
    for (const { nazwa, f } of cele) {
      const dzialajace = skutki(r, wersja, f);

      if (dzialajace.every((v) => Math.abs(v) < RESZTKA)) continue;
      const { strona, mnozniki } = najgorszaWWersji(r, wersja, 'sgn', dzialajace);
      const klucz = `${strona}/${mnozniki.map((c) => zKropka(c, JEDNAKOWE_MNOZNIKI)).join()}`;
      const juz = wybrane.get(klucz);

      if (juz) juz.nazwy.add(nazwa);
      else wybrane.set(klucz, { nazwy: new Set([nazwa]), kombinacja: { strona, mnozniki } });
    }
  }

  const zestawy = [...wybrane.values()].map(({ nazwy, kombinacja }): WybranyZestaw => {
    const wlasne = [...nazwy].filter((n) => n !== RAZEM);

    return { kombinacja, zestaw: { nazwa: zeStrona(r, wlasne.slice(0, 2).join(', ') || RAZEM, kombinacja.strona), przedzialy: przedzialyWKombinacji(r, prety, kombinacja) } };
  });

  const [pierwszy, ...reszta] = zestawy;

  if (pierwszy) return [pierwszy, ...reszta];
  const bez = { strona: 'prosta', mnozniki: r.opis.map(() => 0) } as const;

  return [{ kombinacja: bez, zestaw: { nazwa: 'Bez obciążeń', przedzialy: przedzialyWKombinacji(r, prety, bez) } }];
}
