/**
 * Nośność belki, która oprócz zginania w pionie zgina się w bok albo ma siłę podłużną. Wzory są te same co w `index.ts`, tylko każdy
 * dostaje siły z obu kierunków: zginanie z bryły nośności (`ukosnie.ts`), a ścinanie i skręcanie z reguły naroża (`scinanie-bok.ts`).
 * Gdy siła boczna i podłużna maleją do zera, każdy wynik schodzi do tego, co daje belka zginana tylko w pionie.
 */
import type { Model, Sekcja } from '../model.ts';
import { opiszZastepczy, zastepczeSily, type ObwiedniaZPrzypadkami } from '../tarcza/zastepcze.ts';
import type { Projekt } from '../schemat.ts';
import { trzyma } from '../podpory.ts';
import { siegaPoza } from '../przekroj/kawalki.ts';
import { podporaWBok } from '../przekroj/kierunek.ts';
import { przypadkiBelki, przypadkiPodstawowe, type Przypadek } from '../statyka/belka.ts';
import { obwiedniaSgn } from '../statyka/kombinacje.ts';
import { zmniejszNadPodporami } from '../statyka/moment-podporowy.ts';
import type { Analiza, Krok, Nosnosci, NosnosciBok, Obwiednia, Sprawdzenie, Tablica, Uwaga } from '../wyniki.ts';
import type { IdSprawdzeniaSgn, NosnosciWzdluz, RodzajNosnosci, ScinanieStacji } from './index.ts';
import { czySkreca, ilePretow, sprawdzeniaKonstrukcyjne, srednicaStrony } from './konstrukcja.ts';
import { jestZPrawej, kotwica, przebuduj, stacjaW } from './miejsce.ts';
import { silaBoczna, silaPrzyPodporach, strzemionaPrzySile } from './przypodporze.ts';
import {
  alfaCw, cotKratownicy, granicaZPretow, katSamegoSkrecania, nosnoscScinania, polaczeniePolki, wplywNaRyseSkretna, type SilyPrzekroju, type ZakresSily,
} from './scinanie.ts';
import {
  krzyzulceUkosnie, nosnoscWBok, opiszRegule, pasBoczny, regulaNaroza, type NosnoscBoczna, type PasBoczny, type RegulaNaroza, type StronaBoczna,
} from './scinanie-bok.ts';
import { nosnoscSkrecania, podzialPretow, przekrojZastepczy, silaWSciance, wysokoscRury, type NosnoscSkrecania, type PodzialPretow } from './skrecanie.ts';
import { opiszStrone, przygotujStrony } from './strona-scinania.ts';
import { przygotujZginanie, wypadkowy, type Miarodajny, type ZginanieUkosne } from './ukosnie.ts';
import { opiszZginanie } from './ukosnie-kroki.ts';
import {
  fcd, fywd, indeksNajwiekszego, najmniejszeD, ni, nieDotyczy, pl, sprawdzenie, stosunek, tex, wGore, wysokoscUzyteczna, type Strona,
} from './wspolne.ts';
import {
  brakDoMinimum, najgorszyStyk, NAZWA, naMetr, przesun, radaZageszczenia, sekcjaW, sprawdzPolke, stykiWzdluz, wDol10, wMiejscu, zageszczenie, zapas, zMinimum, type SilyBelki,
  type Zageszczenie,
} from './wzdluz.ts';
import { poleZaPrzekrojem, zakotwieniaGrup } from './zakotwienie.ts';
import { warunekBeta } from './zakotwienie-podpory.ts';
import { zakotwioneWMiejscu } from './zginanie.ts';

const STRONY = ['dol', 'gora'] as const;

/** Siły i momenty w bok, przygotowane tak samo jak pionowe. */
interface Bok {
  /** Największa siła w bok, bez znaku, kN. */
  sila: Tablica;
  wstepne: Analiza['sgnPrzesunieta'];
  obwiednia: Pick<Obwiednia, 'Mmin' | 'Mmax'>;
  /** Pas ścinany w bok w każdej sekcji, osobno dla obu stron rozciąganych. */
  pasy: Record<StronaBoczna, PasBoczny>[];
}

interface Belka extends SilyBelki {
  przypadki: readonly Przypadek[];
  lbd: number[];
  obwiednia: Obwiednia;
  zrodlowe: ObwiedniaZPrzypadkami;
  zginanie: ZginanieUkosne;
  bok: Bok | null;
  zSila: boolean;
  strony: ReturnType<typeof przygotujStrony>;
  /** Te same siły na belce z innymi strzemionami. */
  zModelem: (model: Model) => Belka;
}

/** Nośność na ścinanie w stacji, w obu kierunkach i przy wspólnym kącie krzyżulców. */
interface Scinanie extends ScinanieStacji {
  bok: NosnoscBoczna | null;
  /** Boczna strona rozciągana. */
  stronaBoczna: StronaBoczna;
  /** O tyle przesuwają się wykresy obu momentów, mm. */
  alRazem: number;
  /** Ramię sił przy zginaniu w pionie, mm. */
  z0: number;
}

export function nosnosciPrzestrzenne(model: Model, obwiednia: Obwiednia, przypadki?: readonly Przypadek[]): NosnosciWzdluz {
  return policz(zTarczami(model, { obwiednia, przypadki: przypadki ?? przypadkiBelki(model) })).wynik;
}

const zTarczami = (model: Model, sily: ObwiedniaZPrzypadkami): Belka => ({ ...przygotuj(model, zastepczeSily(model, sily)), zrodlowe: sily });

function przygotuj(model: Model, { obwiednia, przypadki }: ObwiedniaZPrzypadkami): Belka {
  const lbd = zakotwieniaGrup(model);
  const d = model.sekcje.map((s) => najmniejszeD(model, s));
  const p = model.projekt.parametry;
  const cotMax = p.cotTheta ?? p.cotThetaMax;
  const najdalej = (wysokosci: readonly number[]) => (i: number) => {
    const nr = model.sekcjaStacji[i]!;
    return model.sekcje[nr]!.strzemiona ? (0.9 * wysokosci[nr]! * cotMax) / 2 : wysokosci[nr]!;
  };
  return {
    model, przypadki, lbd, obwiednia, zrodlowe: { obwiednia, przypadki },
    skreca: czySkreca(obwiednia),
    zSila: obwiednia.N != null && (obwiednia.N.min.some((v) => v < -1e-6) || obwiednia.N.max.some((v) => v > 1e-6)),
    sila: silaPrzyPodporach(model, obwiednia, d, warunekBeta(model, obwiednia)),
    TEd: model.x.map((_, i) => Math.max(Math.abs(obwiednia.Tmin[i]!), Math.abs(obwiednia.Tmax[i]!))),
    wstepne: przesun(model.x, obwiednia, najdalej(d)),
    strony: przygotujStrony(model, obwiednia, () => przypadki),
    zginanie: przygotujZginanie(model, obwiednia, przypadki, lbd),
    bok: obwiednia.bok ? przygotujBok(model, obwiednia.bok, najdalej) : null,
    zModelem: (inny) => przygotuj(inny, { obwiednia, przypadki }),
  };
}

function przygotujBok(
  model: Model, { Mmin, Mmax, Vmin, Vmax }: NonNullable<Obwiednia['bok']>, najdalej: (d: readonly number[]) => (i: number) => number,
): Bok {
  const pasy = model.sekcje.map((s) => ({ przod: pasBoczny(model, s, 'przod'), tyl: pasBoczny(model, s, 'tyl') }));
  const d = pasy.map((p) => Math.min(...[p.przod.d, p.tyl.d].filter((v) => v > 0), Infinity)).map((v) => (Number.isFinite(v) ? v : 0));
  return {
    pasy, obwiednia: { Mmin, Mmax }, wstepne: przesun(model.x, { Mmin, Mmax }, najdalej(d)),
    sila: silaBoczna(model, { Vmin, Vmax }, model.projekt.belka.podpory.filter((q) => trzyma(podporaWBok(q).przesuw))),
  };
}

const nZakres = (belka: Belka, i: number): ZakresSily | undefined => (belka.zSila ? belka.zginanie.sila(i) : undefined);

/** Siły poprzeczne w stacji: do kratownicy, po redukcji β i pełne, do zmiażdżenia betonu, kN. */
const silyPoprzeczne = ({ sila, bok }: Belka, i: number, udzial = 1) => ({
  Vz: udzial * sila.wOdleglosciD[i]!, VzBeta: udzial * sila.zBeta[i]!, VzPelna: sila.pelna[i]!,
  Vy: bok?.sila[i] ?? 0,
});

/** W skrzynce każda ścianka pracuje osobno, więc siły nie zbierają się w narożu. */
const regula = ({ geometria: { otwor, bw, h } }: Model, Vz: number, Vy: number): RegulaNaroza =>
  (otwor ? { r: 0, glowny: Vz >= Vy ? 'pion' : 'bok', pion: Vz, bok: Vy, krzyzulce: 1 } : regulaNaroza(Vz, Vy, bw, h));

/** Strona rozciągana jak w `scinanieW` z `index.ts`: z układu, który daje siłę w pionie. */
function scinanieW(belka: Belka, i: number, slad?: Krok[]): Scinanie {
  const { wstepne, strony, model } = belka;
  const zObwiedni: Strona = wstepne.Mmax[i]! >= -wstepne.Mmin[i]! ? 'dol' : 'gora';
  const gotowe: Partial<Record<Strona, Scinanie>> = {};
  const poStronie = (s: Strona) => (gotowe[s] ??= scinaniePoStronie(belka, i, s, 1));
  const wybor = strony(i, (s) => poStronie(s).VRd);
  if (!wybor || (wybor.strona === zObwiedni && wybor.udzial === 1)) return slad ? scinaniePoStronie(belka, i, zObwiedni, 1, slad) : poStronie(zObwiedni);
  if (slad) opiszStrone(wybor, wysokoscUzyteczna(model, sekcjaW(model, i), wybor.strona), slad);
  const { al, alRazem, z0 } = poStronie(zObwiedni);
  return { ...scinaniePoStronie(belka, i, wybor.strona, wybor.udzial, slad), al, alRazem, z0 };
}

function scinaniePoStronie(belka: Belka, i: number, strona: Strona, udzialSily: number, slad?: Krok[]): Scinanie {
  const { model, sila, TEd, skreca, lbd, wstepne, zginanie, bok } = belka;
  const sekcja = sekcjaW(model, i);
  const d = wysokoscUzyteczna(model, sekcja, strona);
  const N = nZakres(belka, i);
  const stronaBoczna: StronaBoczna = !bok || bok.wstepne.Mmax[i]! >= -bok.wstepne.Mmin[i]! ? 'przod' : 'tyl';
  const pas = bok?.pasy[model.sekcjaStacji[i]!]![stronaBoczna] ?? null;
  const z = { pion: 0.9 * d * (N ? zginanie.skrocenieRamienia(i, strona) : 1), bok: pas ? 0.9 * pas.d * (N ? zginanie.skrocenieRamienia(i, stronaBoczna) : 1) : 0 };
  const sily: SilyPrzekroju = {
    VEd: sila.pelna[i]!, VEdNaStrzemiona: udzialSily * sila.wOdleglosciD[i]!,
    MEd: strona === 'dol' ? Math.max(0, wstepne.Mmax[i]!) : wstepne.Mmin[i]!,
    TEd: skreca ? TEd[i]! : 0,
    Asl: poleZaPrzekrojem(model, sekcja, strona, lbd, d, model.x[i]!),
    ...(skreca ? { MRd: zginanie.wPionie(i, strona) } : {}),
    ...(N && { N, z: z.pion }),
  };
  const cotTheta = d > 0 && pas && sekcja.strzemiona ? katWspolny(belka, i, udzialSily, sekcja, strona, sily, pas, z, slad) : undefined;
  const pion = nosnoscScinania(model, sekcja, { ...sily, ...(cotTheta !== undefined && { cotTheta }) }, slad);
  if (!pas) return { ...pion, udzialSily, bok: null, stronaBoczna, alRazem: pion.al, z0: z.pion };
  const Asl = pas.prety.reduce((s, k) => s + zaPrzekrojem(model, sekcja, k, lbd, pas.d, model.x[i]!), 0);
  const wBok = nosnoscWBok(model, sekcja, pas, { Asl, cotTheta: pion.cotTheta, ...(N && { N, z: z.bok }) }, slad);
  const alBok = sekcja.strzemiona ? (wBok.z * pion.cotTheta) / 2 : pas.d;
  return { ...pion, udzialSily, bok: wBok, stronaBoczna, alRazem: przesuniecie(belka, i, pion.al, alBok), z0: z.pion };
}

/** Pręt liczy się przy ścinaniu, gdy sięga l_bd + d poza przekrój, rys. 6.3. */
function zaPrzekrojem({ kawalki }: Model, sekcja: Sekcja, nr: number, lbd: readonly number[], d: number, x: number): number {
  const p = sekcja.prety[nr]!;
  return siegaPoza(kawalki[p.indeksGrupy]!, x, (lbd[p.indeksGrupy]! + d) / 1000) ? p.As : 0;
}

/** Oba wykresy momentów przesuwają się tak samo. Przy sile ukośnej bierzemy wartość pośrednią, według udziału obu kierunków. */
function przesuniecie({ sila, bok }: Belka, i: number, pion: number, wBok: number): number {
  let [Vz, Vy] = [sila.pelna[i]!, bok!.sila[i]!];
  if (Vz + Vy === 0) [Vz, Vy] = [Math.max(...sila.pelna), Math.max(...bok!.sila)];
  const V = Math.hypot(Vz, Vy);
  return V === 0 ? pion : Math.hypot(Vz * pion, Vy * wBok) / V;
}

/**
 * Jeden kąt krzyżulców dla obu kierunków i skręcania. Tak samo jak w belce zginanej w pionie zrównuje wykorzystanie strzemion
 * z wykorzystaniem betonu, tylko że oba liczą się od siły ukośnej.
 */
function katWspolny(
  belka: Belka, i: number, udzialSily: number, sekcja: Sekcja, strona: Strona, sily: SilyPrzekroju, pas: PasBoczny, z: { pion: number; bok: number }, slad?: Krok[],
): number | undefined {
  const { model } = belka;
  const { Vz, VzPelna, Vy } = silyPoprzeczne(belka, i, udzialSily);
  if (Vy === 0 || model.projekt.parametry.cotTheta !== null) return undefined;
  const { bw } = model.geometria;
  const s = sekcja.strzemiona!;
  const nuFcd = ni(model) * fcd(model);
  const q = regula(model, Vz, Vy);
  const pelna = regula(model, VzPelna, Vy);
  const TEd = sily.TEd * 1e6;
  const rura = TEd > 0 ? przekrojZastepczy(model, sekcja) : null;
  const zeSkrecaniem = rura && rura.Ak > 0 ? rura : null;
  // Wykorzystanie strzemion przy cot θ = 1 i połowa wykorzystania betonu przy cot θ = 1.
  const strzemion = Math.max((q.pion * 1e3) / ((s.Asw / s.rozstaw) * z.pion * fywd(model)), stosunek(q.bok * 1e3, pas.AswNaS * z.bok * fywd(model)))
    + (zeSkrecaniem ? TEd / (zeSkrecaniem.oporStrzemion * fywd(model)) : 0);
  const betonu = stosunek(Math.hypot(VzPelna, Vy) * 1e3 * pelna.krzyzulce, krzyzulceUkosnie(pelna, bw * z.pion * nuFcd, pas.b * z.bok * nuFcd))
    + (zeSkrecaniem ? TEd / (nuFcd * zeSkrecaniem.oporBetonu) : 0);
  if (!Number.isFinite(strzemion) || !Number.isFinite(betonu)) return undefined;
  const zPretow = zeSkrecaniem ? granicaZPretow(model, sekcja, strona, sily, strzemion, zeSkrecaniem) : Infinity;
  const wynik = cotKratownicy(model, { strzemion, polowaBetonu: betonu }, zPretow);
  slad?.push({
    symbol: String.raw`\cot\theta`, punkt: '6.2.3(2), 6.3.2(2), NA.2.5', jednostka: '', wynik,
    opis: 'Pochylenie krzyżulców, wspólne dla obu kierunków. Zrównuje wykorzystanie strzemion z wykorzystaniem betonu, a potem mieści się w granicach z załącznika krajowego.',
    wzor: String.raw`\cot\theta = \min(\max(\sqrt{\frac{\eta_{strzemiona}}{\eta_{beton}} - 1}; \cot\theta_{min}); \cot\theta_{max})`,
    podstawienie: String.raw`\sqrt{\frac{${tex(strzemion, 4)}}{${tex(betonu, 4)}} - 1} \to ${tex(wynik, 3)}`,
  });
  return wynik;
}

interface WykorzystanieScinania {
  /** Siły pary, która decyduje, kN. */
  Vz: number;
  Vy: number;
  wytezenie: number;
  decyduje: 'beton' | 'strzemiona' | 'strzemionaBok' | 'krzyzulce' | 'zmiazdzenie';
  /** Wykorzystanie samych ramion pionowych i poziomych przez ścinanie. */
  strzemion: { pion: number; bok: number };
  /** Wykorzystanie krzyżulców przez pełną siłę. */
  krzyzulcow: number;
  /** Wykorzystanie betonu bez strzemion. */
  betonu: number;
  poRedukcji: number;
  regula: RegulaNaroza;
}

/** Elipsa dla betonu bez strzemion. W skrzynce każda ścianka pracuje osobno. */
const betonBezStrzemion = (model: Model, v: Scinanie, Vz: number, VRdc: number, Vy: number): number => {
  const [z, y] = [stosunek(Vz, VRdc), v.bok ? stosunek(Vy, v.bok.VRdc) : 0];
  return y === 0 ? z : model.geometria.otwor ? Math.max(z, y) : Math.hypot(z, y);
};

const krzyzulce = (v: Scinanie, q: RegulaNaroza, Vz: number, Vy: number, otwor: boolean): number => {
  if (!v.bok || Vy === 0) return stosunek(Vz, v.VRdmax);
  if (otwor) return Math.max(stosunek(Vz, v.VRdmax), stosunek(Vy, v.bok.VRdmax));
  return stosunek(Math.hypot(Vz, Vy) * q.krzyzulce, krzyzulceUkosnie(q, v.VRdmax, v.bok.VRdmax));
};

function wykorzystanieScinania(belka: Belka, v: Scinanie, i: number, slad?: Krok[]): WykorzystanieScinania {
  const { model, sila } = belka;
  const s = sekcjaW(model, i).strzemiona;
  const otwor = model.geometria.otwor !== null;
  const { Vz, VzBeta, VzPelna, Vy } = silyPoprzeczne(belka, i, v.udzialSily);
  // Redukcję β wolno zastosować, a nie trzeba, więc liczymy oba warianty i bierzemy łagodniejszy.
  // Zmniejszoną siłę wolno porównać tylko z (6.2.a), bez dolnej granicy, 6.2.2(6).
  const warianty = [{ Vz, VRds: v.VRds, VRdc: v.VRdc }];
  if (VzBeta < Vz) warianty.push({ Vz: VzBeta, VRds: Math.min(v.VRds, s ? strzemionaPrzySile(model, sila, i, s) : 0), VRdc: v.VRdcA });
  const ocenione = warianty.map((w) => {
    const q = regula(model, w.Vz, Vy);
    const [pion, bok] = [stosunek(q.pion, w.VRds), v.bok ? stosunek(q.bok, v.bok.VRds) : 0];
    const beton = betonBezStrzemion(model, v, w.Vz, w.VRdc, Vy);
    const pasma = krzyzulce(v, q, w.Vz, Vy, otwor);
    const kratownica = s ? Math.max(pion, bok, pasma) : Infinity;
    return { ...w, q, pion, bok, beton, pasma, kratownica, u: Math.min(beton, kratownica) };
  });
  const naj = ocenione.reduce((a, b) => (b.u < a.u ? b : a));
  const lzejsze = ocenione.reduce((a, b) => (Math.max(b.pion, b.bok) < Math.max(a.pion, a.bok) ? b : a));
  const pelna = regula(model, VzPelna, Vy);
  const krzyzulcow = krzyzulce(v, pelna, VzPelna, Vy, otwor);
  const zmiazdzenie = krzyzulcow > naj.u;
  const wynik: WykorzystanieScinania = {
    Vz: zmiazdzenie ? VzPelna : naj.Vz, Vy, wytezenie: Math.max(naj.u, krzyzulcow),
    decyduje: zmiazdzenie ? 'zmiazdzenie' : naj.beton <= naj.kratownica ? 'beton' : naj.kratownica === naj.pion ? 'strzemiona' : naj.kratownica === naj.bok ? 'strzemionaBok' : 'krzyzulce',
    strzemion: { pion: lzejsze.pion, bok: lzejsze.bok }, krzyzulcow, betonu: Math.min(...ocenione.map((o) => o.beton)), poRedukcji: naj.Vz,
    regula: zmiazdzenie ? pelna : naj.q,
  };
  if (slad) opiszScinanie(model, v, wynik, naj, slad);
  return wynik;
}

const wypadkowaV = ({ Vz, Vy }: Pick<WykorzystanieScinania, 'Vz' | 'Vy'>): number => (Vy === 0 ? Vz : Math.hypot(Vz, Vy));

function opiszScinanie(model: Model, v: Scinanie, w: WykorzystanieScinania, { VRds, VRdc }: { VRds: number; VRdc: number }, slad: Krok[]): void {
  const { bw, h, otwor } = model.geometria;
  const { Vz, Vy, regula: q, wytezenie } = w;
  if (v.bok && Vy > 0) {
    slad.push({
      symbol: 'V_{Ed}', punkt: '6.2.1(8)', jednostka: 'kN', wynik: wypadkowaV(w),
      opis: `Wypadkowa siły poprzecznej: w pionie ${pl(Vz, 1)} kN i w bok ${pl(Vy, 1)} kN${w.decyduje === 'zmiazdzenie' ? ', obie w licu podpory' : ''}.`,
      wzor: String.raw`V_{Ed} = \sqrt{V_{Ed,z}^2 + V_{Ed,y}^2}`, podstawienie: String.raw`\sqrt{${tex(Vz, 2)}^2 + ${tex(Vy, 2)}^2}`,
    });
    if (w.decyduje === 'beton') {
      slad.push({
        symbol: String.raw`\eta_{beton}`, punkt: 'przyjęcie własne', jednostka: '', wynik: w.betonu,
        opis: 'Sam beton przenosi siłę ukośną, dopóki suma kwadratów wykorzystań w obu kierunkach nie przekroczy 1. Norma nie podaje tu reguły. Elipsę potwierdziło pięć badań.',
        wzor: String.raw`\sqrt{(\frac{V_{Ed,z}}{V_{Rd,c}})^2 + (\frac{V_{Ed,y}}{V_{Rd,c,y}})^2}`,
        podstawienie: String.raw`\sqrt{(\frac{${tex(Vz, 2)}}{${tex(VRdc, 2)}})^2 + (\frac{${tex(Vy, 2)}}{${tex(v.bok.VRdc, 2)}})^2}`,
      });
    } else {
      if (!otwor) opiszRegule(q, Vz, Vy, bw, h, slad);
      const nosnosc = otwor ? null : krzyzulceUkosnie(q, v.VRdmax, v.bok.VRdmax);
      slad.push({
        symbol: String.raw`\eta_{strzemiona}`, punkt: '6.2.3(3) (6.8)', jednostka: '', wynik: Math.max(stosunek(q.pion, VRds), stosunek(q.bok, v.bok.VRds)),
        opis: 'Wykorzystanie ramion strzemion: pionowych i poziomych. Liczy się większe.',
        wzor: String.raw`\max(\frac{V_{z,zast}}{V_{Rd,s}}; \frac{V_{y,zast}}{V_{Rd,s,y}})`,
        podstawienie: String.raw`\max(\frac{${tex(q.pion, 2)}}{${tex(VRds, 2)}}; \frac{${tex(q.bok, 2)}}{${tex(v.bok.VRds, 2)}})`,
      });
      if (nosnosc !== null) {
        slad.push({
          symbol: String.raw`\eta_{beton}`, punkt: 'P. Mark (3.33)', jednostka: '', wynik: (wypadkowaV(w) * q.krzyzulce) / nosnosc,
          opis: 'Wykorzystanie krzyżulców. Ukośna siła ściska węższy pas betonu niż pionowa, więc działa jak większa.',
          wzor: String.raw`\frac{V_{Ed} \cdot (1 + \frac{2}{3} \cdot \sqrt{r})}{V_{Rd,max}(r)}`,
          podstawienie: String.raw`\frac{${tex(wypadkowaV(w), 2)} \cdot ${tex(q.krzyzulce, 3)}}{${tex(nosnosc, 2)}}`,
        });
      }
    }
  }
  const razem = wypadkowaV(w);
  const VRd = wytezenie > 0 && Number.isFinite(wytezenie) ? razem / wytezenie : 0;
  slad.push({
    symbol: String.raw`\frac{V_{Ed}}{V_{Rd}}`, punkt: w.decyduje === 'zmiazdzenie' ? '6.2.1(8)' : '6.2.1(8), 6.2.3(3)', jednostka: '', wynik: wytezenie,
    opis: w.decyduje === 'zmiazdzenie' ? 'Wykorzystanie betonu na zmiażdżenie, dla pełnej siły w licu podpory.'
      : `Wykorzystanie nośności na ścinanie${Vy > 0 ? ' w kierunku działającej siły' : ''}. Bliżej podpory niż d bierze się siłę z odległości d od jej lica.`,
    wzor: String.raw`\frac{V_{Ed}}{V_{Rd}} \le 1`, podstawienie: String.raw`\frac{${tex(razem, 2)}}{${tex(VRd, 2)}}`,
  });
}

function skrecanieW(belka: Belka, i: number, cotTheta: number, slad?: Krok[]): NosnoscSkrecania {
  const N = nZakres(belka, i);
  const { model } = belka;
  return nosnoscSkrecania(model, sekcjaW(model, i), cotTheta, slad, N && { rysa: wplywNaRyseSkretna(model, N), krzyzulce: alfaCw(model, N) });
}

interface WykorzystanieLaczne {
  wytezenie: number;
  decyduje: 'rysa' | 'beton' | 'strzemiona' | 'strzemionaBok' | 'prety';
  pas: Strona;
  podzial: PodzialPretow;
  /** Najbardziej obciążona ścianka skrzynki, gdy to ona decyduje. */
  scianka: 'pionowa' | 'pozioma' | null;
}

/** Przepływ od skręcania krąży po obwodzie, więc w jednej ściance dodaje się do ścinania. Sprawdzamy ścianki pionowe i poziome. */
function wykorzystanieLaczne(
  belka: Belka, przesuniete: Analiza['sgnPrzesunieta'], bokPrzesuniety: Analiza['sgnPrzesunieta'] | null, v: Scinanie, t: NosnoscSkrecania, i: number, slad?: Krok[],
): WykorzystanieLaczne {
  const { model, zginanie, obwiednia } = belka;
  const TEd = belka.TEd[i]!;
  const V = wykorzystanieScinania(belka, v, i);
  const { VzPelna, Vy: VyPelna } = silyPoprzeczne(belka, i);
  const rura = t.lity || t.Ak === 0 ? null : t.rury[0]!;
  // Przepływ razy długość ścianki daje w niej siłę, 6.3.2(1).
  const szerokosc = rura ? Math.abs(rura.scianki[0]!.do.z - rura.scianki[0]!.od.z) : 0;
  const wPionowej = rura ? silaWSciance(rura, 0, TEd) : 0;
  const wPoziomej = rura ? (wPionowej * szerokosc) / wysokoscRury(rura) : 0;

  const rysa = t.lity || TEd === 0 ? stosunek(TEd, t.TRdc) + V.betonu : Infinity;
  const [betonPion, betonBok] = rura
    ? [stosunek(VzPelna / 2 + wPionowej, v.VRdmax / 2), v.bok ? stosunek(VyPelna / 2 + wPoziomej, v.bok.VRdmax / 2) : 0]
    : [stosunek(TEd, t.TRdmax) + V.krzyzulcow, 0];
  const beton = rura ? Math.max(stosunek(TEd, t.TRdmax), betonPion, betonBok) : betonPion;
  const [stalPion, stalBok] = rura
    ? [stosunek(wPionowej, v.VRds / 2) + V.strzemion.pion, v.bok && V.strzemion.bok > 0 ? stosunek(wPoziomej, v.bok.VRds / 2) + V.strzemion.bok : 0]
    : [stosunek(TEd, t.TRdsStrzemiona) + V.strzemion.pion, V.strzemion.bok > 0 ? stosunek(TEd, t.TRdsStrzemiona) + V.strzemion.bok : 0];

  const sekcja = zakotwioneWMiejscu(model, sekcjaW(model, i), belka.lbd, model.x[i]!);
  const { min, max } = zginanie.sila(i);
  /** Jaką część prętów pasa zajmuje zginanie. Moment w bok rozciąga pręty narożne obu pasów. */
  const sily = min === max ? [min] : [min, max];
  const zajete = (pas: Strona, M: number, Mb: readonly number[]): number => {
    let naj = 0;
    for (const N of sily) for (const B of Mb) if (N !== 0 || M > 0 || B !== 0) naj = Math.max(naj, zginanie.wytezenie(i, { N, M: pas === 'dol' ? Math.max(0, M) : -Math.max(0, M), Mbok: B }));
    return naj;
  };
  const rozne = (a: number, b: number) => (a === b ? [a] : [a, b]);
  const wBok = belka.bok ? rozne(belka.bok.obwiednia.Mmin[i]!, belka.bok.obwiednia.Mmax[i]!) : [0];
  const wBokPrzesuniety = bokPrzesuniety ? rozne(bokPrzesuniety.Mmin[i]!, bokPrzesuniety.Mmax[i]!) : [0];
  const najBok = Math.max(...wBokPrzesuniety.map(Math.abs));
  const pasy = STRONY.map((pas) => {
    const [MEd, MPrzesuniety] = pas === 'dol' ? [obwiednia.Mmax[i]!, przesuniete.Mmax[i]!] : [-obwiednia.Mmin[i]!, -przesuniete.Mmin[i]!];
    // Zginanie w pionie dociska ten pas, a moment w bok odciąża jego naroże.
    const zBoku = v.bok && v.bok.z > 0 ? (najBok * v.z0) / v.bok.z : 0;
    const docisk = MPrzesuniety < 0 ? Math.min(0, MPrzesuniety + zBoku) : 0;
    const udzialy = { MEd: zajete(pas, MEd, wBok), MPrzesuniety: zajete(pas, MPrzesuniety, wBokPrzesuniety) };
    // Podział prętów bierze stosunek momentu do nośności, więc podajemy od razu wytężenia względem jedności.
    const dziala = udzialy.MPrzesuniety > 0;
    const silyPasa = { MEd: dziala ? udzialy.MEd : docisk, MPrzesuniety: dziala ? udzialy.MPrzesuniety : docisk, MRd: 1, zSciskania: docisk < 0 ? v.z0 : 0, TEd, cotTheta: v.cotTheta };
    const podzial = podzialPretow(model, sekcja, pas, silyPasa);
    return { pas, sily: silyPasa, podzial, wytezenie: stosunek(podzial.calkowite - podzial.wolne, podzial.calkowite) };
  });
  const prety = pasy[0]!.wytezenie >= pasy[1]!.wytezenie ? pasy[0]! : pasy[1]!;
  const strzemiona = Math.max(stalPion, stalBok);
  const kratownica = Math.max(beton, strzemiona, prety.wytezenie);
  const wytezenie = Math.min(rysa, kratownica);
  const decyduje = rysa <= kratownica && Number.isFinite(rysa) ? 'rysa' : kratownica === beton ? 'beton' : kratownica === stalPion ? 'strzemiona' : kratownica === stalBok ? 'strzemionaBok' : 'prety';
  const scianka = !rura ? null : decyduje === 'beton' ? (betonBok > betonPion ? 'pozioma' : 'pionowa') : decyduje === 'strzemionaBok' ? 'pozioma' : 'pionowa';

  if (slad) {
    if (Number.isFinite(rysa) && t.TRdc > 0) {
      slad.push({
        symbol: String.raw`\eta_{rysa}`, punkt: '6.3.2(5) (6.31)', jednostka: '', wynik: rysa,
        opis: 'Do wartości 1 beton nie rysuje się ukośnie i wystarcza zbrojenie minimalne. Powyżej 1 całość przejmuje kratownica.',
        wzor: String.raw`\frac{T_{Ed}}{T_{Rd,c}} + \eta_{beton,V} \le 1`, podstawienie: String.raw`\frac{${tex(TEd, 3)}}{${tex(t.TRdc, 3)}} + ${tex(V.betonu, 4)}`,
      });
    }
    slad.push(rura ? {
      symbol: String.raw`\eta_{beton}`, punkt: '6.3.2(1) (6.27), 6.2.3 (6.9)', jednostka: '', wynik: beton,
      opis: 'Wykorzystanie krzyżulców w najbardziej obciążonej ściance: połowa siły poprzecznej w jej kierunku i przepływ od skręcania. Osobno ścianki pionowe i poziome płyty.',
      wzor: String.raw`\max(\frac{V_z/2 + V_{T,z}}{V_{Rd,max}/2}; \frac{V_y/2 + V_{T,y}}{V_{Rd,max,y}/2}; \frac{T_{Ed}}{T_{Rd,max}})`,
      podstawienie: String.raw`\max(${tex(betonPion, 3)}; ${tex(betonBok, 3)}; ${tex(stosunek(TEd, t.TRdmax), 3)})`,
    } : {
      symbol: String.raw`\eta_{beton}`, punkt: '6.3.2(4) (6.29)', jednostka: '', wynik: beton,
      opis: 'Ścinanie i skręcanie ściskają te same krzyżulce, więc ich wykorzystania się dodają.',
      wzor: String.raw`\frac{T_{Ed}}{T_{Rd,max}} + \eta_{krzyzulce,V} \le 1`, podstawienie: String.raw`\frac{${tex(TEd, 3)}}{${tex(t.TRdmax, 3)}} + ${tex(V.krzyzulcow, 4)}`,
    });
    if (Number.isFinite(strzemiona)) {
      slad.push({
        symbol: String.raw`\eta_{strzemiona}`, punkt: '6.3.2(2)', jednostka: '', wynik: strzemiona,
        opis: 'Każde zewnętrzne ramię strzemienia pracuje na skręcanie i na swoją część ścinania: pionowe na siłę w pionie, poziome na siłę w bok.',
        wzor: String.raw`\frac{T_{Ed}}{T_{Rd,s,w}} + \max(\eta_{V,z}; \eta_{V,y}) \le 1`,
        podstawienie: String.raw`\max(${tex(stalPion, 4)}; ${tex(stalBok, 4)})`,
      });
    }
    podzialPretow(model, sekcja, prety.pas, prety.sily, slad);
    if (prety.podzial.calkowite > 0) {
      slad.push({
        symbol: String.raw`\eta_{prety}`, punkt: '6.3.2(3)', jednostka: '', wynik: prety.wytezenie,
        opis: 'Jaka część prętów tego pasa jest zajęta przez zginanie w obu kierunkach, ścinanie i skręcanie razem.',
        wzor: String.raw`\frac{A_{sl} - A_{sl,wolne}}{A_{sl}} \le 1`,
        podstawienie: String.raw`\frac{${tex(prety.podzial.calkowite)} - (${tex(prety.podzial.wolne)})}{${tex(prety.podzial.calkowite)}}`,
      });
    }
    slad.push({
      symbol: String.raw`\eta_{V+T}`, punkt: '6.3.2', jednostka: '', wynik: wytezenie,
      opis: 'Wykorzystanie przy wszystkich siłach razem: najsłabsze ogniwo kratownicy albo beton niezarysowany, jeśli wystarcza.',
      wzor: String.raw`\eta_{V+T} = \min(\eta_{rysa}; \max(\eta_{beton}; \eta_{strzemiona}; \eta_{prety}))`,
      podstawienie: [rysa, beton, strzemiona, prety.wytezenie].every(Number.isFinite)
        ? String.raw`\min(${tex(rysa, 3)}; \max(${tex(beton, 3)}; ${tex(strzemiona, 3)}; ${tex(prety.wytezenie, 3)}))` : tex(wytezenie, 3),
    });
  }
  return { wytezenie, decyduje, pas: prety.pas, podzial: prety.podzial, scianka };
}

// --- Cała belka ---

/** Samo zginanie, razem ze ścinaniem, od którego zależy przesunięcie wykresów momentów. */
function policzZginanie(belka: Belka) {
  const { model, zginanie: ukosne, bok, obwiednia } = belka;
  const scinania = Array.from(model.x, (_, i) => scinanieW(belka, i));
  const al = (i: number) => scinania[i]!.alRazem;
  const zginanie = ukosne.policz(al);
  // Bryła jest wypukła, a prawdziwa powierzchnia przy dużej sile miejscami nie. W miejscu miarodajnym sprawdzamy więc przekrój wprost.
  const iM = miejsceZginania(belka, zginanie);
  const miarodajny = ukosne.miarodajny(iM, al(iM));
  if (miarodajny.stan && belka.zSila) {
    const dokladne = dokladneWytezenie(miarodajny);
    if (Number.isFinite(dokladne)) zginanie[iM] = Math.max(zginanie[iM]!, dokladne);
  }
  return { scinania, przesuniete: przesun(model.x, obwiednia, al), bokPrzesuniety: bok && przesun(model.x, bok.obwiednia, al), zginanie, iM, miarodajny };
}

function nosnoscNaZginanie({ model, zrodlowe: { przypadki } }: Belka, i: number, projekt: Projekt): number {
  const inny = przebuduj(model, projekt);
  const nowe = przypadki.some((p) => p.zUkladu) ? { ok: true as const, wartosc: przypadki } : przypadkiPodstawowe(inny);

  if (!nowe.ok) return Number.NaN;
  const belka = zTarczami(inny, { obwiednia: zmniejszNadPodporami(inny, nowe.wartosc, obwiedniaSgn(inny, nowe.wartosc)), przypadki: nowe.wartosc });
  const { zginanie, scinania } = policzZginanie(belka);
  const stacja = stacjaW(inny, kotwica(model, model.x[i] ?? Number.NaN).wModelu(inny), jestZPrawej(model, i));
  const [scinanie, wytezenie] = [scinania[stacja], zginanie[stacja]];

  return scinanie && wytezenie ? wypadkowy(belka.zginanie.miarodajny(stacja, scinanie.alRazem).skutek) / wytezenie : Number.NaN;
}

function policz(belka: Belka) {
  const { model, TEd, zginanie, bok } = belka;
  const n = model.x.length;
  const tablica = () => new Float64Array(n);
  const nosnosci: Nosnosci = {
    MRdDol: tablica(), MRdGora: tablica(), VRdc: tablica(), VRds: tablica(), VRdmax: tablica(), VRd: tablica(),
    cotTheta: tablica(), cotThetaT: tablica(), TRdc: tablica(), TRdmax: tablica(), TRd: tablica(),
  };
  const nosnosciBok: NosnosciBok | null = bok && { MRd: tablica(), VRds: tablica(), VRdmax: tablica(), VRdc: tablica() };
  const VEdMiarodajne = tablica();
  const { scinania, przesuniete, bokPrzesuniety, iM, miarodajny, zginanie: wytezenieZginania } = policzZginanie(belka);
  const wytezenia = { zginanie: wytezenieZginania, scinanie: tablica(), skrecanie: tablica(), scinanieISkrecanie: tablica() };
  // Mniejszy moment to reszta z zaokrągleń, na przykład 1e-14 kNm nad podporą sprężystą. Nie wyznacza kierunku zginania.
  const najwiekszyM = [przesuniete, bokPrzesuniety].flatMap((o) => (o ? [o.Mmax, o.Mmin] : [])).reduce((m, t) => t.reduce((w, v) => Math.max(w, Math.abs(v)), m), 0);
  const zgina = (M: number): boolean => M > 1e-9 * najwiekszyM;

  const gestsze = zageszczenie(model, wytezenia.zginanie, (gestsza) => policzZginanie(belka.zModelem(gestsza)));

  const katy = belka.skreca ? null : model.sekcje.map((s) => katSamegoSkrecania(model, s));
  const skrecania = new Map<string, NosnoscSkrecania>();
  for (let i = 0; i < n; i++) {
    const v = scinania[i]!;
    const katT = katy?.[model.sekcjaStacji[i]!] ?? v.cotTheta;
    const { min, max } = zginanie.sila(i);
    const klucz = `${model.sekcjaStacji[i]}/${katT}/${min}/${max}`;
    let t = skrecania.get(klucz);
    if (!t) skrecania.set(klucz, (t = skrecanieW(belka, i, katT)));
    const u = wytezenia.zginanie[i]!;
    // Nośność przy obecnym kierunku to moment podzielony przez wytężenie. Gdzie momentu nie ma, zostaje nośność na samo zginanie w pionie.
    const przyKierunku = (M: number, strona: Strona) => (zgina(M) && u > 0 && Number.isFinite(u) ? M / u : zginanie.wPionie(i, strona));
    nosnosci.MRdDol[i] = przyKierunku(przesuniete.Mmax[i]!, 'dol');
    nosnosci.MRdGora[i] = przyKierunku(-przesuniete.Mmin[i]!, 'gora');
    nosnosci.VRdc[i] = v.VRdc;
    nosnosci.VRds[i] = v.VRds;
    nosnosci.VRdmax[i] = v.VRdmax;
    nosnosci.cotTheta[i] = v.cotTheta;
    nosnosci.cotThetaT[i] = katT;
    nosnosci.TRdc[i] = t.TRdc;
    nosnosci.TRdmax[i] = t.TRdmax;
    nosnosci.TRd[i] = t.TRd;
    const s = wykorzystanieScinania(belka, v, i);
    wytezenia.scinanie[i] = s.wytezenie;
    VEdMiarodajne[i] = s.poRedukcji;
    nosnosci.VRd[i] = s.Vy > 0 && s.Vz > 0 && Number.isFinite(s.wytezenie) ? s.Vz / s.wytezenie : v.VRd;
    if (nosnosciBok) {
      const Mb = Math.max(bokPrzesuniety!.Mmax[i]!, -bokPrzesuniety!.Mmin[i]!);
      nosnosciBok.MRd[i] = zgina(Mb) && u > 0 && Number.isFinite(u) ? Mb / u : 0;
      nosnosciBok.VRds[i] = v.bok!.VRds;
      nosnosciBok.VRdmax[i] = v.bok!.VRdmax;
      nosnosciBok.VRdc[i] = v.bok!.VRdc;
    }
    if (belka.skreca) {
      wytezenia.skrecanie[i] = stosunek(TEd[i]!, t.TRd);
      wytezenia.scinanieISkrecanie[i] = wykorzystanieLaczne(belka, przesuniete, bokPrzesuniety, v, t, i).wytezenie;
    }
  }
  const styki = stykiWzdluz(belka, scinania);
  const styk = najgorszyStyk(styki);
  const sprawdzenia = [
    sprawdzZginanie(belka, wytezenia.zginanie, iM, miarodajny, gestsze),
    sprawdzScinanie(belka, wytezenia.scinanie, scinania),
    ...sprawdzSkrecanie(belka, wytezenia, scinania, przesuniete, bokPrzesuniety),
    ...(styk ? [sprawdzPolke(belka, styk)] : []),
    ...sprawdzeniaKonstrukcyjne(model, belka.zrodlowe.obwiednia),
  ];
  const wynik: NosnosciWzdluz = {
    nosnosci, nosnosciBok, wytezenia, sgnPrzesunieta: przesuniete, VEdMiarodajne, sprawdzenia, krzywe: zginanie.krzywe,
    uwagi: zbierzUwagi(belka, wytezenia.zginanie[iM]!, iM, miarodajny, gestsze?.rozstaw ?? null, Math.max(0, ...styki.map((q) => q.wynik.AsfNaS))),
  };
  return { wynik, scinania, przesuniete, bokPrzesuniety, iM, miarodajny };
}

/** Płaski wierzchołek przesuniętego wykresu rozstrzyga nieprzesunięty moment wypadkowy. */
const miejsceZginania = ({ obwiednia: { Mmin, Mmax, bok } }: Belka, wytezenia: Tablica): number =>
  indeksNajwiekszego(wytezenia, (i) => Math.hypot(Math.max(Mmax[i]!, -Mmin[i]!), bok ? Math.max(bok.Mmax[i]!, -bok.Mmin[i]!) : 0));

/** Stan graniczny policzono przy sile podzielonej przez wytężenie, więc stosunek momentów mówi, o ile powierzchnia leży bliżej. */
function dokladneWytezenie({ skutek, stan }: Miarodajny): number {
  const MRd = Math.hypot(stan!.M, stan!.Mbok) / 1e6;
  return MRd > 0 ? wypadkowy(skutek) / MRd : Infinity;
}

export function sladPrzestrzenny(model: Model, obwiednia: Obwiednia, id: IdSprawdzeniaSgn, przypadki?: readonly Przypadek[]): Krok[] {
  const belka = zTarczami(model, { obwiednia, przypadki: przypadki ?? przypadkiBelki(model) });
  const { wynik, scinania, przesuniete, bokPrzesuniety, iM, miarodajny } = policz(belka);
  const slad: Krok[] = [];
  if (id === 'polkaISrodnik') {
    const n = najgorszyStyk(stykiWzdluz(belka, scinania));
    if (n) polaczeniePolki(model, n.sily, slad);
    return slad;
  }
  if (!(id in wynik.wytezenia)) return slad;
  const rodzaj = id as RodzajNosnosci;
  const i = rodzaj === 'zginanie' ? iM : indeksNajwiekszego(wynik.wytezenia[rodzaj]);
  const u = wynik.wytezenia[rodzaj][i]!;
  if (u === 0) return slad;
  switch (rodzaj) {
    case 'zginanie':
      opiszZastepczy(model, i, slad);
      opiszZginanie({ model, przypadki: belka.przypadki, zginanie: belka.zginanie, i, miarodajny, wytezenie: u, al: scinania[i]!.alRazem, policzNosnosc: (projekt) => nosnoscNaZginanie(belka, i, projekt) }, slad);
      break;
    case 'scinanie':
      wykorzystanieScinania(belka, scinanieW(belka, i, slad), i, slad);
      break;
    case 'skrecanie': {
      const { TRd } = skrecanieW(belka, i, scinania[i]!.cotTheta, slad);
      slad.push({
        symbol: String.raw`\frac{T_{Ed}}{T_{Rd}}`, punkt: '6.3.2', jednostka: '', wynik: stosunek(belka.TEd[i]!, TRd),
        opis: 'Wykorzystanie nośności na samo skręcanie. Wartość 1 oznacza wyczerpanie.',
        wzor: String.raw`\frac{T_{Ed}}{T_{Rd}} \le 1`, podstawienie: String.raw`\frac{${tex(belka.TEd[i]!, 3)}}{${tex(TRd, 3)}}`,
      });
      break;
    }
    case 'scinanieISkrecanie': {
      const v = scinanieW(belka, i, slad);
      wykorzystanieLaczne(belka, przesuniete, bokPrzesuniety, v, skrecanieW(belka, i, v.cotTheta, slad), i, slad);
      break;
    }
    default:
      rodzaj satisfies never;
  }
  return slad;
}

// --- Zdania ---

/** Skąd biorą się siły, jednym zdaniem. */
function kierunekZginania({ model, zSila }: Belka, { skutek: { N, M, Mbok } }: Miarodajny): string {
  const sila = zSila && Math.abs(N) > 1e-6 ? ` ${N > 0 ? 'Rozciąga' : 'Ściska'} ją przy tym ${pl(Math.abs(N))} kN.` : '';
  if (!model.przestrzen!.bok || Mbok === 0) return sila;
  return ` Moment w pionie wynosi ${pl(Math.abs(M), 1)} kNm, a w bok ${pl(Math.abs(Mbok), 1)} kNm.${sila}`;
}

/** Mimośród względem wysokości, poniżej którego przekrój pracuje prawie osiowo. Zmienia tylko to, w czym podajemy wynik. */
const OSIOWO = 0.05;

function sprawdzZginanie(belka: Belka, wytezenia: Tablica, i: number, m: Miarodajny, gestsze: Zageszczenie<ReturnType<typeof policzZginanie>> | null): Sprawdzenie {
  const { model } = belka;
  const opis = { id: 'zginanie', nazwa: 'Zginanie', grupa: 'nosnosc', punkt: belka.zSila || model.przestrzen!.bok ? '6.1, 5.8.9' : '6.1', warunek: 'max', jednostka: 'kNm' } as const;
  const u = wytezenia[i]!;
  if (u === 0) return nieDotyczy({ ...opis, opis: 'Brak zginania.' });
  // Przy bardzo małym mimośrodzie moment nic nie mówi, więc porównujemy siłę.
  const osiowo = wypadkowy(m.skutek) < OSIOWO * Math.abs(m.skutek.N) * (model.geometria.h / 1000);
  const wartosc = osiowo ? Math.abs(m.skutek.N) : wypadkowy(m.skutek);
  const wx = wMiejscu(model, i);
  const ukosnie = model.przestrzen!.bok && Math.abs(m.skutek.Mbok) > 1e-6;
  return sprawdzenie({
    ...opis, ...(osiowo && { jednostka: 'kN' }), wartosc, granica: Number.isFinite(u) ? wartosc / u : 0, wytezenie: u, x: model.x[i]!,
    opis: {
      dobrze: `${ukosnie ? 'Belka zgina się też w bok, więc najbardziej pracuje jeden narożnik przekroju' : 'Pręty przenoszą moment'} w ${wx}. ${zapas(u)}${kierunekZginania(belka, m)}`,
      zle: gestsze
        ? radaZageszczenia(wx, m.skutek.M >= 0 ? 'gora' : 'dol', sekcjaW(model, i).strzemiona?.rozstaw ?? 0, gestsze, `wykorzystanie spadnie z ${pl(100 * u)}% do ${pl(100 * gestsze.wynik.zginanie[i]!)}%`)
        : radaNaZginanie(belka, m, u, i),
    },
  });
}

function radaNaZginanie(belka: Belka, m: Miarodajny, u: number, i: number): string {
  const { model } = belka;
  const wx = wMiejscu(model, i);
  const { N, M } = m.skutek;
  if (!Number.isFinite(u) || !m.stan || !m.opis) {
    return Math.abs(N) > 1e-6 && Number.isFinite(u)
      ? `W ${wx} sama siła podłużna ${pl(Math.abs(N))} kN przekracza nośność przekroju. ${N > 0 ? 'Dodaj pręty na całej długości.' : 'Zwiększ przekrój albo klasę betonu.'}`
      : `W ${wx} przekrój nie ma prętów, które przejęłyby rozciąganie. Dodaj pręty w narożach na dole i na górze.`;
  }
  const { stan, opis } = m;
  if (opis.epsStali < belka.model.stal.fyk / belka.model.projekt.parametry.gammaS / belka.model.stal.Es) {
    return `W ${wx} miażdży się beton, zanim zadziała cała stal, więc samo dokładanie prętów nie pomoże. Zwiększ przekrój albo klasę betonu.${kierunekZginania(belka, m)}`;
  }
  // Gdzie leżą pręty, które pracują najmocniej: strona pionowa, boczna albo naroże.
  const [cos, sin] = [Math.cos(stan.kat), Math.sin(stan.kat)];
  const strona: Strona = M >= 0 ? 'dol' : 'gora';
  const brakuje = ((u - 1) * wypadkowy(m.skutek) * 1e6) / u / ((model.stal.fyk / model.projekt.parametry.gammaS) * Math.max(opis.z, 1));
  const ile = ilePretow(brakuje, srednicaStrony(model, strona));
  const gdzie = Math.abs(sin) < 0.35 ? NAZWA[strona] : Math.abs(cos) < 0.35 ? `na ${sin > 0 ? 'przednim' : 'tylnym'} boku belki`
    : `w narożu ${cos > 0 ? 'dolnym' : 'górnym'} od ${sin > 0 ? 'przodu' : 'tyłu'}`;
  return `Dodaj w ${wx} pręty ${gdzie}: brakuje około ${wGore(brakuje / 100, 1)} cm², czyli ${ile}. Możesz też powiększyć przekrój${Math.abs(sin) >= 0.35 ? ' w bok albo przytrzymać belkę stropem' : ''}.${kierunekZginania(belka, m)}`;
}

const wKierunkach = ({ Vz, Vy }: Pick<WykorzystanieScinania, 'Vz' | 'Vy'>): string => (Vy > 1e-6 ? ` W pionie działa ${pl(Vz, 1)} kN, a w bok ${pl(Vy, 1)} kN.` : '');

function sprawdzScinanie(belka: Belka, wytezenia: Tablica, scinania: Scinanie[]): Sprawdzenie {
  const { model } = belka;
  const i = indeksNajwiekszego(wytezenia);
  const v = scinania[i]!;
  const s = sekcjaW(model, i).strzemiona;
  const opis = { id: 'scinanie', nazwa: 'Ścinanie', grupa: 'nosnosc', warunek: 'max', jednostka: 'kN' } as const;
  if (wytezenia[i] === 0) return nieDotyczy({ ...opis, punkt: '6.2.3 (6.8)', opis: 'Brak ścinania.' });
  const w = wykorzystanieScinania(belka, v, i);
  const u = w.wytezenie;
  const VEd = wypadkowaV(w);
  const wx = wMiejscu(model, i);
  const rada = (): string => {
    if (v.d === 0 && w.Vz > 0) return `W ${wx} brakuje prętów podłużnych po stronie rozciąganej, a bez nich strzemiona nie mają się o co oprzeć. Dodaj pręty ${NAZWA[v.strona]}.`;
    if (v.bok?.d === 0 && w.Vy > 0) return `W ${wx} siła działa w bok, a z tej strony nie ma prętów podłużnych. Dodaj pręty w narożach strzemion.`;
    if (w.decyduje === 'zmiazdzenie' || w.decyduje === 'krzyzulce') return `W ${wx} miażdży się beton, więc gęstsze strzemiona nie pomogą. Zwiększ szerokość lub wysokość środnika albo klasę betonu.${wKierunkach(w)}`;
    if (!s) return `Beton sam nie przeniesie tej siły. Dodaj w ${wx} zamknięte strzemiona, na początek fi 8 co ${pl(wDol10((0.75 * Math.max(v.d, 100)) / 2))} mm.${wKierunkach(w)}`;
    return `Zagęść strzemiona w ${wx} do najwyżej ${pl(Math.max(10, wDol10(s.rozstaw / u)))} mm${s.rozstaw / u < 80 ? ' albo użyj grubszych' : ''}.${w.decyduje === 'strzemionaBok' ? ' Najwięcej pracują ich poziome ramiona.' : ''}${wKierunkach(w)}`;
  };
  const punkt = { zmiazdzenie: s ? '6.2.3 (6.9)' : '6.2.2 (6.5)', krzyzulce: '6.2.3 (6.9)', beton: '6.2.2 (6.2)', strzemiona: '6.2.3 (6.8)', strzemionaBok: '6.2.3 (6.8)' }[w.decyduje];
  return sprawdzenie({
    ...opis, punkt, wartosc: VEd, granica: Number.isFinite(u) ? VEd / u : 0, wytezenie: u, x: model.x[i]!,
    opis: { dobrze: `${s ? 'Strzemiona i beton przenoszą' : 'Sam beton przenosi'} siłę poprzeczną w ${wx}. ${zapas(u)}${wKierunkach(w)}`, zle: rada() },
  });
}

function sprawdzSkrecanie(
  belka: Belka, wytezenia: NosnosciWzdluz['wytezenia'], scinania: Scinanie[], przesuniete: Analiza['sgnPrzesunieta'], bokPrzesuniety: Analiza['sgnPrzesunieta'] | null,
): Sprawdzenie[] {
  const { model, TEd } = belka;
  const samo = { id: 'skrecanie', nazwa: 'Skręcanie', grupa: 'nosnosc', punkt: '6.3.2', warunek: 'max', jednostka: 'kNm' } as const;
  const razem = { id: 'scinanieISkrecanie', nazwa: 'Ścinanie ze skręcaniem', grupa: 'nosnosc', punkt: '6.3.2(4) (6.29)', warunek: 'max', jednostka: '' } as const;
  if (!belka.skreca) return [samo, razem].map((o) => nieDotyczy({ ...o, opis: 'Brak skręcania.' }));

  const PRZEKROJ_ZA_MALY = 'miażdży się beton, więc gęstsze strzemiona nie pomogą. Zwiększ szerokość lub wysokość środnika albo klasę betonu';
  const i = indeksNajwiekszego(wytezenia.skrecanie);
  const t = skrecanieW(belka, i, scinania[i]!.cotTheta);
  const s = sekcjaW(model, i).strzemiona;
  const ogniwo = Math.min(t.TRdmax, t.TRdsStrzemiona, t.TRdsPodluzne);
  const wxT = wMiejscu(model, i);
  const radaT = t.Ak === 0 ? 'Środnik jest za wąski, żeby opierać się skręcaniu. Zwiększ jego szerokość.'
    : t.TRdmax < TEd[i]! ? `W ${wxT} ${PRZEKROJ_ZA_MALY}.`
      : !s ? `Beton sam nie przeniesie skręcania. Dodaj w ${wxT} zamknięte strzemiona, także pręty w każdym narożu.`
        : ogniwo === t.TRdsStrzemiona ? `Zagęść strzemiona w ${wxT} do najwyżej ${pl(Math.max(10, wDol10((s.rozstaw * t.TRdsStrzemiona) / TEd[i]!)))} mm.`
          : `W ${wxT} brakuje prętów podłużnych na obwodzie. Dodaj pręty w słabszym pasie albo po bokach.`;

  const j = indeksNajwiekszego(wytezenia.scinanieISkrecanie);
  const v = scinania[j]!;
  const sj = sekcjaW(model, j).strzemiona;
  const l = wykorzystanieLaczne(belka, przesuniete, bokPrzesuniety, v, skrecanieW(belka, j, v.cotTheta), j);
  const wx = wMiejscu(model, j);
  const radaVT = !sj ? `Beton sam nie przeniesie ścinania razem ze skręcaniem. Dodaj w ${wx} zamknięte strzemiona i pręty w narożach.`
    : l.decyduje === 'beton' ? `W ${wx} ${PRZEKROJ_ZA_MALY}.`
      : l.decyduje === 'prety' ? `W ${wx} pręty ${NAZWA[l.pas]} nie wystarczą na zginanie i skręcanie razem. Brakuje ${wGore(-l.podzial.wolne / 100, 1)} cm², czyli ${ilePretow(-l.podzial.wolne, srednicaStrony(model, l.pas))}.`
        : `Zagęść strzemiona w ${wx} do najwyżej ${pl(Math.max(10, wDol10(sj.rozstaw / l.wytezenie)))} mm.${l.decyduje === 'strzemionaBok' ? ' Najwięcej pracują ich poziome ramiona, bo siła działa też w bok.' : ''}`;
  const SCIANKA = { pionowa: ' Najbardziej obciążona jest ścianka pionowa.', pozioma: ' Najbardziej obciążona jest płyta, górna albo dolna.' };
  const OGNIWO = { rysa: 'beton nie rysuje się ukośnie', beton: 'krzyżulce betonowe', strzemiona: 'pionowe ramiona strzemion', strzemionaBok: 'poziome ramiona strzemion', prety: `pręty ${NAZWA[l.pas]}` };
  const ogniwoBetonu = t.lity && t.TRdc >= ogniwo;
  return [
    zMinimum(sprawdzenie({
      ...samo, wartosc: TEd[i]!, granica: t.TRd, x: model.x[i]!,
      opis: { dobrze: `Przekrój przenosi moment skręcający w ${wxT}. ${zapas(wytezenia.skrecanie[i]!)}`, zle: radaT },
    }), ogniwoBetonu ? brakDoMinimum(model, i, scinania[i]!.strona) : null),
    zMinimum(sprawdzenie({
      ...razem, punkt: l.decyduje === 'rysa' ? '6.3.2(5) (6.31)' : l.decyduje === 'beton' ? '6.3.2(4) (6.29)' : l.decyduje === 'prety' ? '6.3.2(3) (6.28)' : '6.3.2(2)',
      wartosc: l.wytezenie, granica: 1, x: model.x[j]!,
      opis: {
        dobrze: `Belka przenosi ścinanie, skręcanie i zginanie razem. Najbliżej granicy: ${OGNIWO[l.decyduje]}. ${zapas(l.wytezenie)}${l.scianka ? SCIANKA[l.scianka] : ''}`,
        zle: `${radaVT}${l.scianka ? SCIANKA[l.scianka] : ''}`,
      },
    }), l.decyduje === 'rysa' ? brakDoMinimum(model, j, v.strona) : null),
  ];
}

/** Od takiej względnej siły ściskającej element pracuje już jak słup, EN 1998-1, 5.1.2. */
const JAK_SLUP = 0.1;

function zbierzUwagi(belka: Belka, u: number, i: number, m: Miarodajny, gestsze: number | null, potrzebaPolki: number): Uwaga[] {
  const { model, zSila, zginanie, bok, skreca } = belka;
  const { projekt, geometria } = model;
  const p = projekt.parametry;
  const uwagi: Uwaga[] = [];
  const dodaj = (poziom: Uwaga['poziom'], pole: string, tresc: string) => uwagi.push({ poziom, pole, tresc });
  const zUkosnymScinaniem = bok !== null && bok.sila.some((v) => v > 1e-6);

  if (u > 0 && m.opis && m.opis.epsStali < model.stal.fyk / p.gammaS / model.stal.Es) {
    dodaj('ostrzezenie', 'przekroj', `W ${wMiejscu(model, i)} przekrój jest przezbrojony: beton zmiażdży się, zanim pręty zaczną płynąć, czyli bez ostrzeżenia. ${gestsze === null ? 'Zwiększ przekrój albo klasę betonu' : `Zagęść strzemiona do najwyżej ${pl(gestsze)} mm, żeby pręty ściskane pomogły betonowi`}.`);
  }
  if (zUkosnymScinaniem) {
    dodaj('informacja', 'obciazenia', geometria.polki.length > 0 && !geometria.otwor
      ? 'Siłę boczną przenosi w obliczeniach tylko środnik. Półki by pomogły, ale badań takich belek przy sile ukośnej nie znaleźliśmy, więc wynik jest ostrożny i warto go sprawdzić inną metodą.'
      : 'Norma nie mówi, jak łączyć ścinanie w pionie ze ścinaniem w bok. Program bierze regułę P. Marka z Bochum i elipsę dla betonu bez strzemion. Sprawdziliśmy je na pięciu belkach z badań.');
    if (projekt.zbrojenie.strzemiona.some((s) => s.ramiona > 2)) dodaj('informacja', 'zbrojenie.strzemiona', 'Regułę dla siły ukośnej sprawdzono na strzemionach dwuramiennych. Przy większej liczbie ramion traktuj wynik na ścinanie jako oszacowanie.');
  }
  if (zSila) {
    const najwieksze = Math.max(0, ...model.x.map((_, k) => -zginanie.sila(k).min));
    const wzgledna = (najwieksze * 1e3) / (geometria.A * fcd(model));
    if (wzgledna > JAK_SLUP) dodaj('ostrzezenie', 'obciazenia', `Siła ściskająca ${pl(najwieksze)} kN zajmuje ${pl(wzgledna * 100)}% wytrzymałości betonu, więc element pracuje bardziej jak słup niż jak belka. Zasad rozmieszczania zbrojenia słupów program nie sprawdza.`);
    const { sciskanie } = zginanie;
    const smukle = [sciskanie?.pion, sciskanie?.bok].flatMap((q) => q?.odcinki.filter((o) => o.smuklosc.e2 > 0) ?? []);
    if (smukle.length > 0) {
      const naj = smukle.reduce((a, b) => (b.smuklosc.lambda / b.smuklosc.granica > a.smuklosc.lambda / a.smuklosc.granica ? b : a)).smuklosc;
      dodaj('informacja', 'obciazenia', `Belka jest smukła, więc siła ściskająca wygina ją dodatkowo ${naj.plaszczyzna === 'pion' ? 'w pionie' : 'w bok'}. Program doliczył moment od tego ugięcia, do ${pl(naj.e2 * naj.n * geometria.A * fcd(model) / 1e3, 1)} kNm.`);
    }
  }
  if (skreca && geometria.polki.length > 0 && !geometria.otwor) {
    dodaj('informacja', 'przekroj', projekt.zbrojenie.polki?.zamkniete
      ? 'Przekrój z półkami skręca się jak kilka osobnych prostokątów. Program próbuje kilku podziałów i bierze najmocniejszy. To przyjęte założenie, bo norma nie mówi, jak dzielić.'
      : 'Skręcanie liczymy na samym środniku, jako prostokącie. Półki trochę by pomogły, więc wynik jest po bezpiecznej stronie.');
  }
  if (potrzebaPolki > 0 && projekt.zbrojenie.polki === null) {
    dodaj('ostrzezenie', 'przekroj', `Półka potrzebuje prętów poprzecznych: ${naMetr(potrzebaPolki)}. Podaj zbrojenie półek albo dopilnuj go na rysunku.`);
  }
  return uwagi;
}
