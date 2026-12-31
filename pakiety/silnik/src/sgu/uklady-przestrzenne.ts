/**
 * Najgorsze układy dla użytkowalności, gdy belka zgina się w dwóch płaszczyznach albo ma siłę podłużną. O naprężeniach i rysach decyduje
 * wtedy para momentów, a nie każdy z osobna, więc szukamy układu osobno dla każdego naroża: tego, który rozciąga je najmocniej, a gdy jest
 * siła podłużna, także tego, który je najmocniej ściska. Ugięcie sprawdzamy w kilku kierunkach naraz.
 */
import { TABELA_ODDZIALYWAN } from '../dane/oddzialywania.ts';
import type { Model } from '../model.ts';
import { przekrojUkosny } from '../sgn/ukosnie.ts';
import type { Przypadek } from '../statyka/belka.ts';
import { najgorszeWarianty, obwiedniaMomentow, wyszukiwarka, zlozStan } from '../statyka/kombinacje.ts';
import { podzialZginania, type Odcinek } from '../statyka/uklad.ts';
import type { PolaStanu, SilyWewnetrzne, Tablica } from '../wyniki.ts';
import { krzywiznaTemperatury, krzywiznaTemperaturyWBok, polaWarunkow, warunkiStanu, type Opcje } from './pola.ts';
import { momentyPoRysach, rysowanieZRamy, warunkiPoRysach } from './po-rysach.ts';
import { wplywyNaNaroza } from './przekroj-ukosny.ts';
import { odCieciwy, odcinekWBok } from './ugiecia.ts';
import { stacjaPorownania, zBliska, type StanUzytkowy, type UkladUgiecia, type Uzytkowanie } from './uklady.ts';

/** Kierunki ugięcia, w których szukamy najgorszego układu, co 45°. */
const KIERUNKI = Array.from({ length: 8 }, (_, k) => [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)] as const);

const czyZmienne = (p: Przypadek): boolean => TABELA_ODDZIALYWAN[p.dzialanie].grupa !== 'stale';

/** Skutek w narożu od siły i momentów: MPa na N i na Nmm. */
type Wplyw = readonly [number, number, number];

export function przygotujPrzestrzenne(model: Model, przypadki: readonly Przypadek[]): Uzytkowanie {
  const n = model.x.length;
  const zera = new Float64Array(n);
  const { yc, zc } = model.geometria;
  const zBokiem = przypadki[0]!.sily.bok != null;
  const zSila = przypadki[0]!.sily.N != null;

  const wplywy = model.sekcje.map((s) => wplywyNaNaroza(model, przekrojUkosny(model, s)));
  /** Po jednym wierzchołku w każdej ćwiartce przekroju, najdalszym od środka. Bez zginania w bok wystarczą dół i góra. */
  const naroza = (zBokiem ? [[-1, 1], [-1, -1], [1, 1], [1, -1]] : [[-1, 0], [1, 0]]).map(([wPionie, wBok]) => {
    const dalej = ({ y, z }: { y: number; z: number }) => (wPionie! * (y - yc)) / Math.sqrt(model.geometria.I) + (wBok! * (z - zc)) / Math.sqrt(model.geometria.Ibok);
    return model.geometria.obrys.reduce((a, p, i, wszystkie) => (dalej(p) > dalej(wszystkie[a]!) ? i : a), 0);
  });

  interface Kryterium { naroze: number; znak: 1 | -1 }
  const kryteria: Kryterium[] = (zSila ? ([1, -1] as const) : ([1] as const)).flatMap((znak) => naroza.map((naroze) => ({ naroze, znak })));
  const skutki = new Float64Array(przypadki.length);
  const szukaj = { charakterystyczna: wyszukiwarka(model, przypadki, 'charakterystyczna'), quasiStala: wyszukiwarka(model, przypadki, 'quasiStala') };
  const ile = przypadki.length;
  const [odM, odB, odN] = [przypadki.map((p) => p.sily.M), przypadki.map((p) => p.sily.bok?.M ?? zera), przypadki.map((p) => p.sily.N ?? zera)];
  const uklad = (stan: StanUzytkowy, { naroze, znak }: Kryterium, i: number, cel: Float64Array): void => {
    const [cN, cM, cB]: Wplyw = wplywy[model.sekcjaStacji[i]!]![naroze]!;
    const [wN, wM, wB] = [znak * cN * 1e3, znak * cM * 1e6, znak * cB * 1e6];
    for (let k = 0; k < ile; k++) skutki[k] = wN * odN[k]![i]! + wM * odM[k]![i]! + wB * odB[k]![i]!;
    szukaj[stan].uklad(skutki, cel);
  };

  /** Wagi, które z sił robią naprężenie w narożu, i wybór wariantów. Wspólne dla obu stanów. */
  const przejrzane = kryteria.map(({ naroze, znak }) => {
    const wagi = { N: new Float64Array(n), M: new Float64Array(n), bok: new Float64Array(n) };
    for (let i = 0; i < n; i++) {
      const [cN, cM, cB]: Wplyw = wplywy[model.sekcjaStacji[i]!]![naroze]!;
      [wagi.N[i], wagi.M[i], wagi.bok[i]] = [znak * cN * 1e3, znak * cM * 1e6, znak * cB * 1e6];
    }
    return najgorszeWarianty(model, przypadki, wagi);
  });

  /** Siły w każdej stacji z jej własnego najgorszego układu. Stacje, w których ten układ niczego nie pogarsza, zostają puste. */
  const najgorsze = (stan: StanUzytkowy): { sily: SilyWewnetrzne; kryterium: Kryterium }[] => {
    const gotowe: { sily: SilyWewnetrzne; kryterium: Kryterium }[] = [];
    let skala = 0;
    kryteria.forEach((kryterium, nr) => {
      const { M, bok: B, N } = szukaj[stan].silyNajgorszych(przejrzane[nr]!);
      let nowe = false;
      for (let i = 0; i < n; i++) {
        const [m, b, s] = [M[i]!, B[i]!, N[i]!];
        skala = Math.max(skala, Math.abs(m), Math.abs(b));
        // Układ o mniejszych momentach w te same strony i tej samej sile nie jest gorszy od już policzonego.
        const slabszy = gotowe.some(({ sily: g }) => mniejszy(m, g.M[i]!, skala) && mniejszy(b, g.bok?.M[i] ?? 0, skala) && Math.abs(s - (g.N?.[i] ?? 0)) <= 1e-9 * Math.abs(s));
        if (slabszy) [M[i], B[i], N[i]] = [0, 0, 0];
        else nowe = true;
      }
      if (nowe || gotowe.length === 0) gotowe.push({ kryterium, sily: { M, V: zera, T: zera, N: zSila ? N : null, bok: zBokiem ? { M: B, V: zera } : null } });
    });
    return gotowe;
  };

  const momenty = {
    charakterystyczna: obwiedniaMomentow(model, przypadki, 'charakterystyczna'),
    quasiStala: obwiedniaMomentow(model, przypadki, 'quasiStala'),
  };
  const warunki = warunkiStanu(model, 'quasiStala');
  const quasi = polaWarunkow(model, warunki);
  const char = polaWarunkow(model, warunkiStanu(model, 'charakterystyczna'));
  const zeStanu = { charakterystyczna: najgorsze('charakterystyczna'), quasiStala: najgorsze('quasiStala') };

  /** Jak mocno dany układ rysuje każdą stację. */
  const rysowanie = ({ N, M, bok }: SilyWewnetrzne): Tablica => Float64Array.from({ length: n }, (_, i) =>
    wplywy[model.sekcjaStacji[i]!]!.reduce((m, [cN, cM, cB]) => Math.max(m, cN * 1e3 * (N?.[i] ?? 0) + cM * 1e6 * M[i]! + cB * 1e6 * (bok?.M[i] ?? 0)), 0) / model.beton.fctm);
  const historia = zeStanu.charakterystyczna.map((s) => rysowanie(s.sily)).reduce((a, b) => a.map((v, i) => Math.max(v, b[i]!)));

  const skrajne = {
    charakterystyczna: zeStanu.charakterystyczna.map(({ sily }) => char(sily, { zakres: 'przekroje' })),
    quasiStala: zeStanu.quasiStala.map(({ sily }) => quasi(sily, { zakres: 'przekroje', rysowanie: historia })),
  };

  const zRama = rysowanieZRamy(przypadki);
  const udzial = (c: ArrayLike<number>) => (id: string) => c[przypadki.findIndex((p) => p.idObciazenia === id)] ?? 0;
  const policzone = new Map<string, UkladUgiecia>();
  const dolicz = (c: Float64Array, opcje: Opcje): UkladUgiecia => {
    const klucz = kluczUkladu(c);
    const gotowy = policzone.get(klucz);
    if (gotowy) return gotowy;
    const sprezyste = zlozStan(przypadki, c).sily;
    const sily = momentyPoRysach(przypadki, c, 'poLatach', sprezyste);
    const policz = (dawne: Tablica, o: Opcje): UkladUgiecia => ({
      mnozniki: c, Mrys: [], rysowanie: dawne,
      pola: quasi(sily, { rysowanie: dawne, wymuszona: krzywiznaTemperatury(model, udzial(c)), wymuszonaBok: krzywiznaTemperaturyWBok(model, udzial(c)), ...o }),
    });
    const poWszystkich = policz(zRama ? historia.map((v, i) => Math.max(v, zRama[i] ?? 0)) : historia, opcje);
    policzone.set(klucz, poWszystkich);
    // Te same obciążenia z pełną wartością: tyle belka musiała unieść, zanim zostało działanie prawie stałe.
    const wlasna = rysowanie(zlozStan(przypadki, c.map((v, k) => (v > 0 && czyZmienne(przypadki[k]!) ? 1 : v))).sily);
    if (!wlasna.every((v, i) => v >= historia[i]! * (1 - 1e-9))) policzone.set(`${klucz}/sam`, policz(wlasna, { zakres: 'ugiecie' }));
    return poWszystkich;
  };
  const stale = (): PolaStanu => {
    const c = Float64Array.from(przypadki, (p) => (czyZmienne(p) ? 0 : 1));
    return polaWarunkow(model, warunkiPoRysach(model, 'zarazPoObciazeniu'))(momentyPoRysach(przypadki, c, 'zarazPoObciazeniu', zlozStan(przypadki, c).sily), { zakres: 'ugiecie' });
  };
  let policzoneStale: PolaStanu | undefined;

  const doPokazania = (c: Float64Array, ukosne: Uint8Array): PolaStanu => {
    const { pola } = dolicz(c, { ukosne });

    if (!przypadki.some((p) => p.poRysach)) return pola;

    const sprezyste = quasi(zlozStan(przypadki, c).sily, { rysowanie: historia, ukosne });

    return { ...sprezyste, ugiecie: pola.ugiecie, krzywizna: pola.krzywizna, ...(pola.bok && { bok: pola.bok }) };
  };

  return {
    model, przypadki, momenty, skrajne, polaCharakterystyczne: char,
    pokazUklad: (c, ukosne) => doPokazania(c, ukosne),
    ukladyUgiecia() {
      for (const skutkiUgiecia of kandydaci(model, przypadki)) {
        const c = new Float64Array(przypadki.length);
        szukaj.quasiStala.uklad(skutkiUgiecia, c);
        dolicz(c, { zakres: 'ugiecie' });
      }
      return [...policzone.values()];
    },
    ugiecieStalych: () => (policzoneStale ??= stale()).ugiecie,
    ugiecieStalychWBok: () => (policzoneStale ??= stale()).bok?.ugiecie ?? null,
    ukladStacji(stan, pole, i) {
      const c = new Float64Array(przypadki.length);
      uklad(stan, zeStanu[stan][skrajne[stan].indexOf(pole)]!.kryterium, i, c);
      return c;
    },
  };
}

/** Przejazd daje setki przypadków, a w układzie działa kilka, więc zapisujemy tylko te. */
const kluczUkladu = (c: Float64Array): string => {
  let klucz = '';
  for (let k = 0; k < c.length; k++) if (c[k] !== 0) klucz += `${k}:${c[k]},`;
  return klucz;
};

/** Czy `a` działa w tę samą stronę co `b` i nie mocniej. */
const mniejszy = (a: number, b: number, skala: number): boolean => Math.abs(a) <= 1e-9 * skala || (a * b > 0 && Math.abs(a) <= Math.abs(b) * (1 + 1e-9));

/** Skutki dla każdej części belki: ugięcie w ośmiu kierunkach. W belce ciągłej także moment nad każdą podporą i każde przęsło osobno. */
function* kandydaci(model: Model, przypadki: readonly Przypadek[]): Generator<Float64Array> {
  const podzial = podzialZginania(model);
  if (!podzial.ok) return;
  const { przesla, wezly } = podzial.wartosc;
  const { x } = model;
  const zBokiem = przypadki[0]!.ugiecieBok != null;
  const boczny = zBokiem ? odcinekWBok(model) : null;
  const ugiecie = przesla.map((o) => {
    const i = stacjaPorownania(x, o);
    const b: Odcinek | null = boczny?.(i) ?? null;
    return przypadki.map((p) => [odCieciwy(x, p.ugiecie, o, i), b && p.ugiecieBok ? odCieciwy(x, p.ugiecieBok, b, i) : 0] as const);
  });
  const kierunki = zBokiem ? KIERUNKI : ([[1, 0], [-1, 0]] as const);
  for (const w of ugiecie) {
    for (const [c, s] of kierunki) {
      const skutki = new Float64Array(w.length);
      for (let k = 0; k < w.length; k++) skutki[k] = c * w[k]![0] + s * w[k]![1];
      yield skutki;
    }
  }
  if (przesla.length === 1) return;
  for (const { nr, dziala } of zBliska(przesla.length, przypadki)) {
    for (const [c, s] of kierunki) yield Float64Array.from(ugiecie[nr]!, ([pion, bok], k) => (dziala(k) ? c * pion + s * bok : -1));
  }
  for (const { lewa, prawa } of wezly) {
    if (lewa < 0 || prawa >= x.length) continue;
    yield Float64Array.from(przypadki, (p) => -p.sily.M[lewa]!);
    if (zBokiem) for (const znak of [1, -1]) yield Float64Array.from(przypadki, (p) => znak * p.sily.bok!.M[lewa]!);
  }
  for (let nr = 0; nr < przesla.length; nr++) {
    for (const [c, s] of zBokiem ? KIERUNKI.filter((_, k) => k % 2 === 0) : ([[1, 0]] as const)) {
      yield Float64Array.from(przypadki, (p, k) => {
        const [pion, bok] = ugiecie[p.przeslo ?? nr]![k]!;
        return (p.przeslo ?? nr) === nr ? c * pion + s * bok : -1;
      });
    }
  }
  yield new Float64Array(przypadki.length).fill(-1);
}
