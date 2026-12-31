import { CZESC_W_POPRZEK, szerokoscKrzyzulca, wytrzymaloscKrzyzulca } from '../kratownica/index.ts';
import { element } from '../krotki.ts';
import { Liczba, podstaw, wpisz } from '../liczba.ts';
import { PARAMETRY_LICZONE } from '../dane/parametry-krajowe.ts';
import type { Model } from '../model.ts';
import { oparta } from '../podpory.ts';
import type { Podpora } from '../schemat.ts';
import type { Geometria } from '../przekroj/geometria.ts';
import { fcd, pl, sprawdzenie, tex } from '../sgn/wspolne.ts';
import { dlugoscZaLicem } from '../sgn/zakotwienie-podpory.ts';
import { zBetonu, zeSladu } from '../sgn/zrodla.ts';
import type { Krok, Obwiednia, Sprawdzenie } from '../wyniki.ts';
import { krokProporcji, krokRamienia } from './kroki.ts';
import { miejsceRamienia, odKoncaDoWypadkowej, PracaTarcz, type KoniecTarczy, type Tarcza } from './tarcze.ts';

export interface Nachylony {
  readonly tarcza: Tarcza;
  readonly koniec: KoniecTarczy;
  readonly V: number;
  readonly a: number;
  readonly z: number;
  readonly cot: number;
  readonly sin: number;
}

type Sily = Pick<Obwiednia, 'Mmin' | 'Mmax' | 'Vmin' | 'Vmax'>;

const silaW = ({ Vmin, Vmax }: Sily, i: number): number => Math.max(Math.abs(element(Vmin, i)), Math.abs(element(Vmax, i)));

export function krzyzulceTarcz(praca: PracaTarcz, sily: Sily): Nachylony[] {
  return praca.tarcze.flatMap((tarcza) => tarcza.konce.map((koniec) => {
    const a = odKoncaDoWypadkowej(tarcza, sily, koniec);
    const z = koniec.ciagly ? Math.min(praca.ramie(koniec.stacja, 'dol'), praca.ramie(koniec.stacja, 'gora')) : praca.ramie(koniec.stacja, 'dol');
    const cot = a / z;

    return { tarcza, koniec, V: silaW(sily, koniec.stacja), a, z, cot, sin: 1 / Math.hypot(1, cot) };
  }));
}

export function wysokoscWezla({ projekt: { zbrojenie, belka }, prety }: Model, podpora: Podpora, znak: 1 | -1): number {
  const osie = zbrojenie.prety.flatMap((g, k) => (g.polozenie === 'dol' && (znak > 0 ? g.odX <= 0 : g.doX >= belka.dlugosc) ? (prety[k] ?? []).map((p) => p.y) : []));

  if (osie.length === 0) return 0;
  const [najnizej, najwyzej] = [Math.min(...osie), Math.max(...osie)];
  const zaPodpora = dlugoscZaLicem(podpora, zbrojenie.otulina) - podpora.szerokosc;

  return najwyzej - najnizej + (zaPodpora >= 2 * najnizej ? 2 * najnizej : 0);
}

interface Scisniety extends Nachylony {
  readonly naPodporze: number;
  readonly wysokosc: number;
  readonly szerokosc: number;
  readonly potrzebna: number;
  readonly sigma: number;
  readonly wytezenie: number;
}

function sciskaj(model: Model, b: number, wytrzymalosc: number, { sily, stacje }: { readonly sily: Sily; readonly stacje: Model['x'] }) {
  return (n: Nachylony): Scisniety => {
    const { podpora, znak, stacja } = n.koniec;
    const poDrugiej = stacja - znak;
    const zDrugiej = poDrugiej >= 0 && poDrugiej < stacje.length && element(stacje, poDrugiej) === element(stacje, stacja) ? silaW(sily, poDrugiej) : 0;
    const naPodporze = (podpora.szerokosc * n.V) / (n.V + zDrugiej);
    const wysokosc = zDrugiej > 0 ? 0 : wysokoscWezla(model, podpora, znak);
    const cos = n.cot * n.sin;
    const szerokosc = szerokoscKrzyzulca({ docisk: naPodporze, wysokosc }, { sin: n.sin, cos });
    const potrzebna = (1000 * n.V) / (n.sin * b * wytrzymalosc);
    const sigma = (1000 * n.V) / (n.sin * szerokosc * b);

    return { ...n, naPodporze, wysokosc, szerokosc, sigma, potrzebna: Math.max(0, (potrzebna - wysokosc * cos) / n.sin), wytezenie: podpora.szerokosc > 0 ? sigma / wytrzymalosc : Infinity };
  };
}

export interface KontekstTarczy {
  readonly model: Model;
  readonly analiza: { readonly sgn: Obwiednia };
}

const wGore10 = (mm: number): number => Math.ceil(mm / 10 - 1e-9) * 10;

export function sprawdzKrzyzulec({ model, analiza: { sgn } }: KontekstTarczy, szerokosc: (g: Geometria) => number, slad?: Krok[]): Sprawdzenie | null {
  const praca = PracaTarcz.belki(model);

  if (!praca) return null;
  const b = szerokosc(model.geometria);
  const wytrzymalosc = wytrzymaloscKrzyzulca({ fck: model.beton.fck, fcd: fcd(model) }, 'rozciagany');
  const scisniete = krzyzulceTarcz(praca, sgn).filter(({ koniec, V }) => oparta(koniec.podpora) && V > 1e-6).map(sciskaj(model, b, wytrzymalosc, { sily: sgn, stacje: model.x }));
  const [pierwszy, ...reszta] = scisniete;

  if (!pierwszy) return null;
  const n = reszta.reduce((naj, q) => (q.wytezenie > naj.wytezenie ? q : naj), pierwszy);
  const { podpora } = n.koniec;
  const opis = { id: 'krzyzulecTarczy', nazwa: 'Krzyżulec tarczy', grupa: 'nosnosc', punkt: '6.5.2(2) (6.56)', warunek: 'max', x: podpora.x } as const;
  const szerokoscPodpory = pl(wGore10((n.potrzebna * Math.max(podpora.szerokosc, 1)) / Math.max(n.naPodporze, 1)));

  if (slad) opiszKrzyzulec({ model, n, b, wytrzymalosc }, slad);

  if (podpora.szerokosc === 0) {
    return sprawdzenie({ ...opis, jednostka: 'mm', wartosc: n.potrzebna, granica: 0, opis: { dobrze: '', zle: `${n.tarcza.nazwa} opiera się na podporze ${podpora.id} ukośnym pasmem betonu, a ta podpora ma szerokość 0. Wpisz co najmniej ${pl(wGore10(n.potrzebna))} mm.` } });
  }

  return sprawdzenie({
    ...opis, jednostka: 'MPa', wartosc: n.sigma, granica: wytrzymalosc,
    opis: {
      dobrze: `${n.tarcza.nazwa} opiera się na podporze ${podpora.id} ukośnym pasmem betonu, które się nie zmiażdży.`,
      zle: `Ukośne pasmo betonu nad podporą ${podpora.id} się zmiażdży. Poszerz podporę z ${pl(podpora.szerokosc)} do co najmniej ${szerokoscPodpory} mm, poszerz belkę albo weź mocniejszy beton.`,
    },
  });
}

function opiszKrzyzulec({ model, n, b, wytrzymalosc }: { readonly model: Model; readonly n: Scisniety; readonly b: number; readonly wytrzymalosc: number }, slad: Krok[]): void {
  const { tarcza, koniec } = n;
  const { belka, zbrojenie } = Liczba.dane(model.projekt);
  const nr = model.projekt.belka.podpory.indexOf(koniec.podpora);
  const osie = belka.podpory.map((p) => p.x);
  const V = wpisz(Liczba.zRachunku(`Siła poprzeczna przy podporze ${koniec.podpora.id}`, n.V, 'kN', osie), 2);
  fcd(model, slad);
  const ramie = krokRamienia(model, miejsceRamienia(tarcza, koniec.stacja, n.z === ramiePoStronie(model, n, 'dol') ? 'dol' : 'gora'));

  const cot: Krok = {
    symbol: String.raw`\cot\theta`, punkt: '6.5.2(2), rys. 6.23', jednostka: '', wynik: n.cot, opis: 'Nachylenie krzyżulca: jak daleko od podpory działa wypadkowa obciążenia, względem ramienia sił.', wzor: String.raw`\cot\theta = \frac{a}{z_t}`,
    ...podstaw`\frac{${wpisz(Liczba.zRachunku('Odległość wypadkowej od podpory', n.a, 'mm', osie), 0)}}{${wpisz(Liczba.zKroku(ramie))}}`,
  };

  const naPodporze: Krok = {
    symbol: 'a_1', punkt: '6.5.4(4), rys. 6.27', jednostka: 'mm', wynik: n.naPodporze, opis: 'Część szerokości podpory, na którą naciska ten krzyżulec. Gdy belka biegnie w obie strony, dzielą się nią w stosunku sił.', wzor: String.raw`a_1 = a_{podp} \cdot \frac{V_{Ed}}{R_{Ed}}`,
    ...podstaw`${wpisz(belka.podpory[nr]?.szerokosc ?? Liczba.przyjeta('Podpora', koniec.podpora.szerokosc, 'mm'), 0)} \cdot ${wpisz(Liczba.zRachunku('Udział w reakcji', n.naPodporze / Math.max(koniec.podpora.szerokosc, 1), '', osie), 3)}`,
  };

  const pasmo: Krok = {
    symbol: 'a_2', punkt: '6.5.4(4), rys. 6.27', jednostka: 'mm', wynik: n.szerokosc, opis: 'Szerokość ukośnego pasma betonu przy podporze. Im bardziej płasko, tym węziej.', wzor: String.raw`a_2 = a_1 \cdot \sin\theta + u \cdot \cos\theta`,
    ...podstaw`${wpisz(Liczba.zKroku(naPodporze), 0)} \cdot ${wpisz(Liczba.zRachunku('Sinus kąta krzyżulca', n.sin, '', [Liczba.zKroku(cot)]), 4)} + ${wpisz(Liczba.zRachunku('Wysokość węzła', n.wysokosc, 'mm', [zbrojenie.otulina]), 0)} \cdot ${wpisz(Liczba.zRachunku('Cosinus kąta krzyżulca', n.cot * n.sin, '', [Liczba.zKroku(cot)]), 4)}`,
  };

  slad.push(krokProporcji(model, tarcza), ramie, cot, naPodporze, pasmo);

  if (koniec.podpora.szerokosc > 0) {
    slad.push({
      symbol: String.raw`\sigma_c`, punkt: '6.5.2(2), rys. 6.27', jednostka: 'MPa', wynik: n.sigma, opis: 'Ściskanie betonu w tym paśmie.', wzor: String.raw`\sigma_c = \frac{V_{Ed}}{\sin\theta \cdot a_2 \cdot b}`,
      ...podstaw`\frac{${V} \cdot 10^{3}}{${wpisz(Liczba.zRachunku('Sinus kąta krzyżulca', n.sin, '', [Liczba.zKroku(cot)]), 4)} \cdot ${wpisz(Liczba.zKroku(pasmo), 1)} \cdot ${wpisz(Liczba.zRachunku('Szerokość betonu nad podporą', b, 'mm', () => [Liczba.dane(model.projekt).przekroj.h]), 0)}}`,
    });
  }

  slad.push({
    symbol: String.raw`\sigma_{Rd,max}`, punkt: '6.5.2(2) (6.56)', jednostka: 'MPa', wynik: wytrzymalosc, opis: 'Wytrzymałość krzyżulca, który rozciąganie w poprzek rozszczepia wzdłuż.', wzor: String.raw`\sigma_{Rd,max} = 0{,}6 \cdot (1 - \frac{f_{ck}}{${tex(PARAMETRY_LICZONE.niPrim.polska)}}) \cdot f_{cd}`,
    ...podstaw`${wpisz(Liczba.zNormy(CZESC_W_POPRZEK, { norma: 'EC2-1-1:2008', punkt: '6.5.2(2) (6.56)' }), 1)} \cdot (1 - \frac{${wpisz(zBetonu(model, 'Wytrzymałość charakterystyczna', (q) => q.fck, 'MPa'), 0)}}{${wpisz(Liczba.zNormy(PARAMETRY_LICZONE.niPrim.polska, { norma: 'EC2-1-1:2008', punkt: '6.5.2(2)' }), 0)}}) \cdot ${wpisz(zeSladu(slad, 'f_{cd}'), 2)}`,
  });
}

const ramiePoStronie = (model: Model, { koniec }: Nachylony, strona: 'dol' | 'gora'): number => PracaTarcz.belki(model)?.ramie(koniec.stacja, strona) ?? Infinity;

