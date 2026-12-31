/** Pola wzdłuż belki, która zgina się w dwóch płaszczyznach albo ma siłę podłużną. Odpowiednik `pola.ts` na płaszczyźnie odkształceń. */
import type { Model, Sekcja } from '../model.ts';
import { trzyma, zamocowana } from '../podpory.ts';
import { podporaWBok, type Plaszczyzna } from '../przekroj/kierunek.ts';
import { HSU_MO, prawoSkrecania, type PrawoSkrecania } from '../nieliniowa/skrecanie.ts';
import { punktGraniczny, type Obciazenie, type Odksztalcenia } from '../przekroj/ukosnie.ts';
import { materialyGraniczne } from '../sgn/ukosnie.ts';
import { przygotujUgiecie } from '../statyka/belka.ts';
import { katSkrecenia } from '../statyka/skrecanie.ts';
import type { PolaStanu, SilyWewnetrzne, Tablica } from '../wyniki.ts';
import { modelSredni, stanScinania } from './kratownica.ts';
import { alfaPrawa } from './odpowiedz.ts';
import { zapiszScinanie, type OpcjeProby, type Warunki } from './pola.ts';
import { najwiekszeSciskanie, pelzajacyUkosnie, przekrojUzytkowy, type PrzekrojUzytkowy, type StanUkosny } from './przekroj-ukosny.ts';
import { GRANICA_PELZANIA } from './reologia.ts';
import { geometriaScian, rysyScian, type GeometriaScian } from './rysy-ukosne.ts';

/** Tyle razy naprężenie zaraz po obciążeniu może być większe niż po latach. Poniżej tej granicy pełzanie na pewno jest proporcjonalne. */
const ZAPAS_PELZANIA = 2.5;
/** Tyle przebiegów pamiętamy. Szukanie w dłuższej liście kosztowałoby więcej niż nowe obliczenie. */
const PAMIETANE = 6;

export function polaPrzestrzenne(model: Model, { prawo, beta, kt, epsCs, phi }: Warunki): (sily: SilyWewnetrzne, opcje?: OpcjeProby) => PolaStanu {
  const { x, sekcje, sekcjaStacji, projekt, geometria: { h, yc, zc } } = model;
  const n = x.length;
  // Sekcje różnią się często tylko strzemionami, a w użytkowaniu liczą się same pręty.
  const wspolne = new Map<string, PrzekrojUzytkowy>();
  const przekroje = sekcje.map((s) => {
    const klucz = [...new Set(s.prety.map((p) => p.indeksGrupy))].join();
    let q = wspolne.get(klucz);
    if (!q) wspolne.set(klucz, (q = przekrojUzytkowy(model, s, prawo)));
    return q;
  });
  const sciany: GeometriaScian[] = [];
  const pelzanie = phi === undefined ? null : pelzajacyUkosnie(model, phi);
  const doScinania = prawo.rodzaj === 'obliczeniowe' ? model : modelSredni(model);
  const skrecanie: PrawoSkrecania[] = [];
  const Ec = model.stal.Es / alfaPrawa(model, prawo);
  const skret = (i: number, T: number): number => {
    const s = sekcjaStacji[i]!;
    return Math.sign(T) * (skrecanie[s] ??= prawoSkrecania(model, sekcje[s]!, Ec, HSU_MO)).skret(Math.abs(T));
  };

  // Ile prętów zajmuje zginanie, liczy się tylko przy skręcaniu, bo wtedy decyduje, ile zostaje na nie. Oba kierunki sumujemy wprost.
  const granice = sekcje.map((): Partial<Record<'dol' | 'gora' | 'przod' | 'tyl', number>> => ({}));
  const graniczny = (nr: number, strona: 'dol' | 'gora' | 'przod' | 'tyl'): number => (granice[nr]![strona] ??= (() => {
    const { p } = przekroje[nr]!;
    if (p.prety.length === 0) return 0;
    const q = punktGraniczny(p, materialyGraniczne(doScinania), 0, { dol: 0, przod: Math.PI / 2, gora: Math.PI, tyl: -Math.PI / 2 }[strona]);
    return Math.hypot(q.M, strona === 'dol' || strona === 'gora' ? 0 : q.Mbok) / 1e6;
  })());
  const przyKierunku = (nr: number, M: number, Mbok: number): number => {
    const zajete = Math.abs(M) / graniczny(nr, M < 0 ? 'gora' : 'dol') + (Mbok === 0 ? 0 : Math.abs(Mbok) / graniczny(nr, Mbok < 0 ? 'tyl' : 'przod'));
    return zajete > 0 ? Math.abs(M) / zajete : Infinity;
  };

  /** Stany z poprzednich przebiegów. Wiele układów daje w stacji te same siły, a różni je tylko historia rys. */
  const przebiegi: { N: Tablica | null; M: Tablica; B: Tablica | null; stany: StanUkosny[] }[] = [];
  const policzony = (i: number, N: number, M: number, B: number): StanUkosny | null => {
    for (const p of przebiegi) if (p.M[i] === M && (p.B?.[i] ?? 0) === B && (p.N?.[i] ?? 0) === N) return p.stany[i]!;
    return null;
  };

  const ugiecie: Partial<Record<Plaszczyzna, ReturnType<typeof przygotujUgiecie>>> = {};
  // Podatność przekrojów potrzebna jest tylko wtedy, gdy podpór jest więcej, niż trzeba do równowagi.
  const { podpory, przeguby } = projekt.belka;
  const niewyznaczalna = podpory.length > 2 || Boolean(przeguby?.length) || podpory.some((p) => zamocowana(p) || trzyma(podporaWBok(p).obrot));
  /** Krzywizny, 1/m, i podatności, 1/m na kNm, przekroju w stanie `s`. */
  const zgiety = (sekcja: Sekcja, q: PrzekrojUzytkowy, o: Obciazenie, s: StanUkosny, sciskanie: number) => {
    const mocne = pelzanie && sciskanie * ZAPAS_PELZANIA > GRANICA_PELZANIA * model.beton.fck ? pelzanie(sekcja, o, s) : null;
    const [przekroj, stan] = mocne ? [mocne.przekroj, mocne.przekroj.stan(o, s.rysowanie, s, s.zarysowany)] : [q, s];
    return { krzywizna: przekroj.krzywizna(o, stan, { beta, epsCs }), podatnosc: () => przekroj.podatnosc(stan, beta) };
  };

  return (sily, { rysowanie: dawne, ukosne, wymuszona = 0, wymuszonaBok = 0, zakres } = {}) => {
    const nowa = () => new Float64Array(n);
    const bok: PolaStanu['bok'] = sily.bok ? { ugiecie: nowa(), krzywizna: nowa(), rysaPrzod: nowa(), rysaTyl: nowa() } : null;
    const plaszczyzna = { eps0: nowa(), ky: nowa(), kz: nowa() };
    const pola: PolaStanu = {
      x: model.x, sily, krzywizna: nowa(), ugiecie: nowa(), zarysowany: new Uint8Array(n),
      sigmaBetonuGora: nowa(), sigmaBetonuDol: nowa(),
      sigmaPretow: projekt.zbrojenie.prety.map(() => nowa().fill(NaN)),
      sigmaStrzemion: nowa(), rysa: nowa(), rozstawRys: nowa(), rozstawRysSkosnych: nowa(), rysaSkosna: nowa(), yOsi: nowa().fill(NaN),
      katSkrecenia: zakres ? nowa() : katSkrecenia(model, sily.T, skret), bok, plaszczyzna,
    };
    const nosnoscM = nowa();
    const podatnosci = { pion: nowa(), bok: nowa() };
    let poprzedni: StanUkosny | null = null;
    let poprzednie = 0;
    const stany: StanUkosny[] = [];
    for (let i = 0; i < n; i++) {
      const nr = sekcjaStacji[i]!;
      const sekcja = sekcje[nr]!;
      const q = przekroje[nr]!;
      const o: Obciazenie = { N: (sily.N?.[i] ?? 0) * 1e3, M: sily.M[i]! * 1e6, Mbok: (sily.bok?.M[i] ?? 0) * 1e6 };
      // Sąsiednia stacja ma zwykle ten sam kierunek momentu, więc jej stan przeskalowany do nowego obciążenia jest prawie rozwiązaniem.
      const wielkosc = Math.abs(o.M) + Math.abs(o.Mbok);
      const c = poprzednie > 0 ? wielkosc / poprzednie : 0;
      const start: Odksztalcenia | null = poprzedni?.sztywnosc && c > 0 ? { e0: poprzedni.e0 * c, ky: poprzedni.ky * c, kz: poprzedni.kz * c } : null;
      const znany = policzony(i, sily.N?.[i] ?? 0, sily.M[i]!, sily.bok?.M[i] ?? 0);
      const s: StanUkosny = (znany && q.zHistoria(o, znany, dawne?.[i] ?? 0)) ?? q.stan(o, dawne?.[i] ?? 0, start);
      stany.push(s);
      poprzedni = s;
      poprzednie = wielkosc;
      // Bez prętów stan to chwila tuż przed pęknięciem, kiedy beton jeszcze pracuje na całej wysokości.
      const rysa = s.zarysowany && s.sztywnosc !== null;
      const { wierzcholki: w } = q.p;
      let gora = 0;
      let dol = 0;
      for (let k = 0; k < w.length; k += 2) {
        const sigma = q.sigmaBetonu(s.e0 + s.ky * w[k]! + s.kz * w[k + 1]!, rysa);
        if (w[k]! >= 0) { if (Math.abs(sigma) > Math.abs(gora)) gora = sigma; } else if (Math.abs(sigma) > Math.abs(dol)) dol = sigma;
      }
      pola.sigmaBetonuGora[i] = gora;
      pola.sigmaBetonuDol[i] = dol;
      if (zakres !== 'ugiecie') {
        for (let k = 0; k < sekcja.prety.length; k++) {
          const { y, z } = q.p.prety[k]!;
          const sigma = q.stal.s(s.e0 + s.ky * y + s.kz * z);
          const t = pola.sigmaPretow[sekcja.prety[k]!.indeksGrupy]!;
          // Przy zginaniu w bok jedna grupa ma pręty rozciągane i ściskane. Warunki dotyczą rozciągania, więc ma pierwszeństwo.
          const dotad = t[i]!;
          if (Number.isNaN(dotad) || (sigma > 0 ? sigma > dotad : dotad <= 0 && sigma < dotad)) t[i] = sigma;
        }
      }
      if (!zakres && sily.T[i] !== 0) nosnoscM[i] = przyKierunku(nr, sily.M[i]!, sily.bok?.M[i] ?? 0);
      plaszczyzna.eps0[i] = (s.e0 - s.ky * yc - s.kz * zc) * 1e3;
      plaszczyzna.ky[i] = s.ky * 1e3;
      plaszczyzna.kz[i] = s.kz * 1e3;
      const yOsi = yc - (s.e0 - s.kz * zc) / s.ky;
      if (yOsi >= 0 && yOsi <= h) pola.yOsi[i] = yOsi;

      if (zakres !== 'przekroje') {
        const { krzywizna: k, podatnosc: f } = zgiety(sekcja, q, o, s, Math.max(-gora, -dol));
        pola.krzywizna[i] = k.pion * 1000 + wymuszona;
        if (bok) bok.krzywizna[i] = k.bok * 1000 + wymuszonaBok;
        if (niewyznaczalna) {
          const { pion, bok: wBok } = f();
          podatnosci.pion[i] = pion * 1e9;
          podatnosci.bok[i] = wBok * 1e9;
        }
      }
      if (s.zarysowany) {
        pola.zarysowany[i] = 1;
        if (zakres === 'ugiecie') continue;
        const r = rysyScian(model, (sciany[nr] ??= geometriaScian(model, sekcja)), q, s, kt);
        pola.rysa[i] = r.w[r.najgorsza];
        pola.rozstawRys[i] = r.rozstaw;
        if (bok) [bok.rysaPrzod[i], bok.rysaTyl[i]] = [r.w.przod, r.w.tyl];
      }
    }
    if (przebiegi.length < PAMIETANE) przebiegi.push({ N: sily.N ?? null, M: sily.M, B: sily.bok?.M ?? null, stany });
    if (zakres !== 'przekroje') {
      // W belce ciągłej momenty nad podporami poprawiamy osobno w każdej płaszczyźnie, przy niezmienionych momentach w drugiej.
      const wPlaszczyznie = (ktora: Plaszczyzna, M: Tablica, krzywizna: Tablica, wymuszonaTu: number): Tablica =>
        (ugiecie[ktora] ??= przygotujUgiecie(model, ktora))(M, { krzywizna, podatnosc: podatnosci[ktora] }, (i, Mi) => {
          const nr = sekcjaStacji[i]!;
          const q = przekroje[nr]!;
          const o: Obciazenie = { N: (sily.N?.[i] ?? 0) * 1e3, M: (ktora === 'pion' ? Mi : sily.M[i]!) * 1e6, Mbok: (ktora === 'bok' ? Mi : sily.bok?.M[i] ?? 0) * 1e6 };
          const s = stany[i]!.przeciazony ? null : q.obok(o, dawne?.[i] ?? 0, stany[i]!);
          // Przekrój, który już się wyczerpał, zachowuje podatność, z którą go policzono.
          if (!s) return { krzywizna: krzywizna[i]! + podatnosci[ktora][i]! * (Mi - M[i]!), podatnosc: podatnosci[ktora][i]! };
          const z = zgiety(sekcje[nr]!, q, o, s, najwiekszeSciskanie(q, s));
          return { krzywizna: z.krzywizna[ktora] * 1000 + wymuszonaTu, podatnosc: z.podatnosc()[ktora] * 1e9 };
        }, ktora === 'pion' ? sily.podatne : sily.bok?.podatne);
      pola.ugiecie = wPlaszczyznie('pion', sily.M, pola.krzywizna, wymuszona);
      if (bok) bok.ugiecie = wPlaszczyznie('bok', sily.bok!.M, bok.krzywizna, wymuszonaBok);
    }
    if (!zakres) zapiszScinanie(model, pola, stanScinania(doScinania, sily, (i) => nosnoscM[i]!), ukosne);
    return pola;
  };
}
