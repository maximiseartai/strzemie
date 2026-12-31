import { CZESC_W_POPRZEK, szerokoscKrzyzulca, wytrzymaloscKrzyzulca, wytrzymaloscWezla } from '../kratownica/index.ts';
import { element } from '../krotki.ts';
import { Liczba, podstaw, wpisz } from '../liczba.ts';
import { PARAMETRY_LICZONE } from '../dane/parametry-krajowe.ts';
import type { Model } from '../model.ts';
import { oparta } from '../podpory.ts';
import type { Podpora } from '../schemat.ts';
import { szerokoscOparcia } from '../sgn/oparcie-przekroju.ts';
import { fcd, fywd, pl, sprawdzenie, tex } from '../sgn/wspolne.ts';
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
  readonly wprost: number;
  readonly cot: number;
  readonly sin: number;
}

type Sily = Pick<Obwiednia, 'Mmin' | 'Mmax' | 'Vmin' | 'Vmax'>;

const silaW = ({ Vmin, Vmax }: Sily, i: number): number => Math.max(Math.abs(element(Vmin, i)), Math.abs(element(Vmax, i)));

function silaStrzemion_N_na_mm(model: Model, { czesc }: Tarcza): number {
  const wCzesci = model.sekcje.filter((s) => s.odX < czesc.do - 1e-6 && s.doX > czesc.od + 1e-6);

  return fywd(model) * Math.min(...wCzesci.map(({ strzemiona }) => (strzemiona ? strzemiona.Asw / strzemiona.rozstaw : 0)));
}

export function krzyzulceTarcz(model: Model, praca: PracaTarcz, sily: Sily): Nachylony[] {
  return praca.tarcze.flatMap((tarcza) => tarcza.konce.map((koniec) => {
    const a = odKoncaDoWypadkowej(tarcza, sily, koniec);
    const z = koniec.ciagly ? Math.min(praca.ramie(koniec.stacja, 'dol'), praca.ramie(koniec.stacja, 'gora')) : praca.ramie(koniec.stacja, 'dol');
    const V = silaW(sily, koniec.stacja);
    const [wprost, zeStrzemionami] = [a / z, Math.max(PARAMETRY_LICZONE.cotThetaMin.polska, (1000 * V) / (silaStrzemion_N_na_mm(model, tarcza) * z))];
    const cot = Math.min(wprost, zeStrzemionami);

    return { tarcza, koniec, V, a, z, wprost, cot, sin: 1 / Math.hypot(1, cot) };
  }));
}

export function wysokoscWezla({ projekt: { zbrojenie, belka }, prety }: Model, podpora: Podpora, znak: 1 | -1): number {
  const osie = zbrojenie.prety.flatMap((g, k) => (g.polozenie === 'dol' && (znak > 0 ? g.odX <= 0 : g.doX >= belka.dlugosc) ? (prety[k] ?? []).map((p) => p.y) : []));

  if (osie.length === 0) return 0;
  const [najnizej, najwyzej] = [Math.min(...osie), Math.max(...osie)];
  const zaPodpora = dlugoscZaLicem(podpora, zbrojenie.otulina) - podpora.szerokosc;

  return najwyzej - najnizej + (zaPodpora >= 2 * najnizej ? 2 * najnizej : 0);
}

export interface Scisniety extends Nachylony {
  readonly naPodporze: number;
  readonly pas: number;
  readonly wysokosc: number;
  readonly szerokosc: number;
  readonly sigma: number;
}

export function scisnieteNadPodporami(model: Model, praca: PracaTarcz, sily: Sily): Scisniety[] {
  const { x } = model;
  const b = szerokoscOparcia(model.geometria);
  const naWezel = b * wytrzymaloscWezla('CCC', { fck: model.beton.fck, fcd: fcd(model) });

  return krzyzulceTarcz(model, praca, sily).filter(({ koniec, V }) => oparta(koniec.podpora) && V > 1e-6).map((n) => {
    const { podpora, znak, stacja } = n.koniec;
    const poDrugiej = stacja - znak;
    const zDrugiej = poDrugiej >= 0 && poDrugiej < x.length && element(x, poDrugiej) === element(x, stacja) ? silaW(sily, poDrugiej) : 0;
    const naPodporze = (podpora.szerokosc * n.V) / (n.V + zDrugiej);
    const pas = (1000 * Math.max(0, -element(sily.Mmin, stacja))) / praca.ramie(stacja, 'gora');
    const wysokosc = zDrugiej > 0 ? (1000 * pas) / naWezel : wysokoscWezla(model, podpora, znak);
    const szerokosc = szerokoscKrzyzulca({ docisk: naPodporze, wysokosc }, { sin: n.sin, cos: n.cot * n.sin });

    return { ...n, naPodporze, pas: zDrugiej > 0 ? pas : 0, wysokosc, szerokosc, sigma: (1000 * n.V) / (n.sin * szerokosc * b) };
  });
}

const potrzebnaPodpora = ({ V, sin, cot, wysokosc }: Scisniety, naMilimetr: number): number => Math.max(0, ((1000 * V) / (sin * naMilimetr) - wysokosc * cot * sin) / sin);

export interface KontekstTarczy {
  readonly model: Model;
  readonly analiza: { readonly sgn: Obwiednia };
}

const wGore10 = (mm: number): number => Math.ceil(mm / 10 - 1e-9) * 10;

export function sprawdzKrzyzulec({ model, analiza: { sgn } }: KontekstTarczy, slad?: Krok[]): Sprawdzenie | null {
  const praca = PracaTarcz.belki(model);

  if (!praca) return null;
  const b = szerokoscOparcia(model.geometria);
  const wytrzymalosc = wytrzymaloscKrzyzulca({ fck: model.beton.fck, fcd: fcd(model) }, 'rozciagany');
  const [pierwszy, ...reszta] = scisnieteNadPodporami(model, praca, sgn);

  if (!pierwszy) return null;
  const n = reszta.reduce((naj, q) => (q.sigma > naj.sigma ? q : naj), pierwszy);
  const potrzebna = potrzebnaPodpora(n, b * wytrzymalosc);
  const { podpora } = n.koniec;
  const opis = { id: 'krzyzulecTarczy', nazwa: 'Krzyżulec tarczy', grupa: 'nosnosc', punkt: '6.5.2(2) (6.56)', warunek: 'max', x: podpora.x } as const;
  const szerokoscPodpory = pl(wGore10((potrzebna * Math.max(podpora.szerokosc, 1)) / Math.max(n.naPodporze, 1)));

  if (slad) opiszKrzyzulec({ model, n, b, wytrzymalosc }, slad);

  if (podpora.szerokosc === 0) {
    return sprawdzenie({ ...opis, jednostka: 'mm', wartosc: potrzebna, granica: 0, opis: { dobrze: '', zle: `${n.tarcza.nazwa} opiera się na podporze ${podpora.id} ukośnym pasmem betonu, a ta podpora ma szerokość 0. Wpisz co najmniej ${pl(wGore10(potrzebna))} mm.` } });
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

  const wprost: Krok = {
    symbol: n.cot < n.wprost ? String.raw`\cot\theta_{pas}` : String.raw`\cot\theta`, punkt: '6.5.2(2), rys. 6.23', jednostka: '', wynik: n.wprost, opis: 'Nachylenie krzyżulca: jak daleko od podpory działa wypadkowa obciążenia, względem ramienia sił.', wzor: String.raw`\cot\theta = \frac{a}{z_t}`,
    ...podstaw`\frac{${wpisz(Liczba.zRachunku('Odległość wypadkowej od podpory', n.a, 'mm', osie), 0)}}{${wpisz(Liczba.zKroku(ramie))}}`,
  };

  const cot: Krok = n.cot < n.wprost ? {
    symbol: String.raw`\cot\theta`, punkt: '6.5.2(3), 6.2.3(3) (6.8)', jednostka: '', wynik: n.cot, opis: 'Strzemiona podwieszają część siły, więc krzyżulec przy podporze stoi bardziej stromo, niż gdyby szedł prosto od obciążenia. Bardziej stromo niż 45° się nie przyjmuje.', wzor: String.raw`\cot\theta = \max(1; \frac{V_{Ed}}{\frac{A_{sw}}{s} \cdot z_t \cdot f_{ywd}})`,
    ...podstaw`\max(1; \frac{${V} \cdot 10^{3}}{${wpisz(Liczba.zRachunku('Siła strzemion na milimetr belki', silaStrzemion_N_na_mm(model, tarcza), 'N/mm', zbrojenie.strzemiona.flatMap((s) => [s.srednica, s.ramiona, s.rozstaw])))} \cdot ${wpisz(Liczba.zKroku(ramie))}})`,
  } : wprost;

  const naPodporze: Krok = {
    symbol: 'a_1', punkt: '6.5.4(4), rys. 6.27', jednostka: 'mm', wynik: n.naPodporze, opis: 'Część szerokości podpory, na którą naciska ten krzyżulec. Gdy belka biegnie w obie strony, dzielą się nią w stosunku sił.', wzor: String.raw`a_1 = a_{podp} \cdot \frac{V_{Ed}}{R_{Ed}}`,
    ...podstaw`${wpisz(belka.podpory[nr]?.szerokosc ?? Liczba.przyjeta('Podpora', koniec.podpora.szerokosc, 'mm'), 0)} \cdot ${wpisz(Liczba.zRachunku('Udział w reakcji', n.naPodporze / Math.max(koniec.podpora.szerokosc, 1), '', osie), 3)}`,
  };

  const wysokosc: Krok = {
    symbol: 'u', punkt: '6.5.4(4), rys. 6.26', jednostka: 'mm', wynik: n.wysokosc, opis: 'Wysokość węzła nad podporą, przez którą belka biegnie dalej. Dolny pas jest tam ściskany, a węzeł musi zmieścić jego siłę.', wzor: String.raw`u = \frac{F_c}{b \cdot \nu' \cdot f_{cd}}`,
    ...podstaw`\frac{${wpisz(Liczba.zRachunku('Siła w ściskanym pasie', n.pas, 'kN', osie), 1)} \cdot 10^{3}}{${wpisz(Liczba.zRachunku('Szerokość betonu nad podporą', b, 'mm', [Liczba.dane(model.projekt).przekroj.h]), 0)} \cdot ${wpisz(Liczba.zRachunku('Wytrzymałość węzła bez ściągów', wytrzymaloscWezla('CCC', { fck: model.beton.fck, fcd: fcd(model) }), 'MPa', [zeSladu(slad, 'f_{cd}')]), 2)}}`,
  };

  const pasmo: Krok = {
    symbol: 'a_2', punkt: '6.5.4(4), rys. 6.27', jednostka: 'mm', wynik: n.szerokosc, opis: 'Szerokość ukośnego pasma betonu przy podporze. Im bardziej płasko, tym węziej.', wzor: String.raw`a_2 = a_1 \cdot \sin\theta + u \cdot \cos\theta`,
    ...podstaw`${wpisz(Liczba.zKroku(naPodporze), 0)} \cdot ${wpisz(Liczba.zRachunku('Sinus kąta krzyżulca', n.sin, '', [Liczba.zKroku(cot)]), 4)} + ${wpisz(n.pas > 0 ? Liczba.zKroku(wysokosc) : Liczba.zRachunku('Wysokość węzła', n.wysokosc, 'mm', [zbrojenie.otulina]), 0)} \cdot ${wpisz(Liczba.zRachunku('Cosinus kąta krzyżulca', n.cot * n.sin, '', [Liczba.zKroku(cot)]), 4)}`,
  };

  slad.push(krokProporcji(model, tarcza), ramie, ...(n.cot < n.wprost ? [wprost] : []), cot, naPodporze, ...(n.pas > 0 ? [wysokosc] : []), pasmo);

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

