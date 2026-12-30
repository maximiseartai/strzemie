/** Miernik wspinaczki: te same miary co w pierwszym etapie, zebrane w 30 warunków celu i jedną ocenę. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripTypeScriptTypes } from 'node:module';
import { parse, type AnyNode } from 'acorn';
import { jsonNaZestaw, policzMiary, WIELKOSCI, type Miary, type Rekord, type Wielkosc } from '@strzemie/zestaw';
import { policzSzybko, type Belka, type Wynik } from '../../pakiety/uproszczony/src/szybki.ts';

export const KATALOG = import.meta.dirname;
export const REPO = join(KATALOG, '../..');
export const PLIK_KODU = join(REPO, 'pakiety/uproszczony/src/szybki.ts');
/** Wersja 2 z założeniami pierwszego etapu: pełzanie proporcjonalne do naprężenia. */
export const jakWPierwszymEtapie = (b: Belka): Wynik => policzSzybko(b, undefined, 'liniowe');
export const CEL = { srednia: 1, najgorsza: 5 } as const;

export const naBelke = (r: Rekord): Belka => ({
  b: r.b_mm, h: r.h_mm, bf: r.b_mm, hf: 0, fck: r.f_ck_mpa, c: r.c_nom_mm, nDol: r.n_dol_szt, fiDol: r.fi_dol_mm, nDol2: 0, nGora: r.n_gora_szt, fiGora: r.fi_gora_mm,
  fiStrz: r.fi_strz_mm, ramiona: r.n_ciec_strz, rozstaw: r.s_strz_mm, L: r.l_eff_mm, Mqp: r.m_qp_knm, schemat: 'swobodna',
});

export const POLE_WYNIKU: Record<Wielkosc, keyof Wynik> = { m_rd_knm: 'MRd', v_rd_kn: 'VRd', t_rd_knm: 'TRd', w_k_mm: 'wk', f_mm: 'f' };

export const zbiorPierwszegoEtapu = (nazwa: string): Rekord[] => jsonNaZestaw(readFileSync(join(REPO, 'eksperyment/zbiory', `${nazwa}.json`), 'utf8')).rekordy;

export interface Warunek { zbior: string; wielkosc: Wielkosc; miary: Miary; srednia: number; najgorsza: number }

export const najgorszaNiebezpieczna = (m: Miary): number => Math.abs(m.najgorszy?.odchylka ?? 0);

export function warunki(zbiory: Record<string, Rekord[]>, oblicz: (b: Belka) => Wynik): Warunek[] {
  return Object.entries(zbiory).flatMap(([zbior, rekordy]) => {
    const wyniki = rekordy.map((r) => oblicz(naBelke(r)));
    for (const [i, w] of wyniki.entries()) for (const v of Object.values(w) as number[]) if (!(Number.isFinite(v) && v >= 0)) throw new Error(`${rekordy[i]!.id}: wynik ${JSON.stringify(w)}`);
    return WIELKOSCI.map((wielkosc): Warunek => {
      const miary = policzMiary(rekordy, wielkosc, wyniki.map((w) => w[POLE_WYNIKU[wielkosc]]!));
      return { zbior, wielkosc, miary, srednia: miary.mape, najgorsza: najgorszaNiebezpieczna(miary) };
    });
  });
}

/** To samo dla belek z rozszerzeń, które nie mieszczą się w formacie zestawu. */
export function warunkiRozszerzenia(zbior: string, belki: readonly { id: string; belka: Belka; silnik: Wynik }[], oblicz: (b: Belka) => Wynik): Warunek[] {
  const rekordy = belki.map(({ id, belka, silnik }) => ({ id, l_eff_mm: belka.L, ...Object.fromEntries(WIELKOSCI.map((w) => [w, silnik[POLE_WYNIKU[w]]])) }) as unknown as Rekord);
  const wyniki = belki.map((b) => oblicz(b.belka));
  return WIELKOSCI.filter((w) => wyniki[0]![POLE_WYNIKU[w]] !== null).map((wielkosc): Warunek => {
    const miary = policzMiary(rekordy, wielkosc, wyniki.map((w) => w[POLE_WYNIKU[wielkosc]]!));
    return { zbior, wielkosc, miary, srednia: miary.mape, najgorsza: najgorszaNiebezpieczna(miary) };
  });
}

/** Średnia z 30 stosunków do celu. 1 = przeciętnie na granicy. */
export const ocena = (w: readonly Warunek[]): number => w.reduce((s, q) => s + q.srednia / CEL.srednia + q.najgorsza / CEL.najgorsza, 0) / (2 * w.length);
export const niespelnione = (w: readonly Warunek[]): number => w.reduce((s, q) => s + Number(q.srednia > CEL.srednia) + Number(q.najgorsza > CEL.najgorsza), 0);

const DZIALANIA = new Set(['+', '-', '*', '/', '**', '<', '>', '<=', '>=', '===', '!==']);
const jednostkowa = (v: number): boolean => v === 0 || v === 1 || v === 2 || (v > 0 && Number.isInteger(Math.round(Math.log10(v) * 1e9) / 1e9));

/** Działania i stałe liczone jak w `kontrola.ts` pierwszego etapu, ale w całym pliku: każda funkcja raz. */
export function zlozonosc(plik = PLIK_KODU): { dzialania: number; stale: number; linie: number } {
  const kod = stripTypeScriptTypes(readFileSync(plik, 'utf8'));
  const komentarze: [number, number][] = [];
  const program = parse(kod, { ecmaVersion: 2024, sourceType: 'module', onComment: (_b, _t, od, do_) => komentarze.push([od, do_]) });
  let [dzialania, stale] = [0, 0];
  const idz = (w: unknown): void => {
    if (Array.isArray(w)) return w.forEach(idz);
    if (!w || typeof w !== 'object' || !('type' in w)) return;
    const n = w as AnyNode;
    if (n.type === 'BinaryExpression' && DZIALANIA.has(n.operator)) dzialania++;
    if (n.type === 'AssignmentExpression' && n.operator !== '=') dzialania++;
    if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && n.callee.object.type === 'Identifier' && n.callee.object.name === 'Math') dzialania++;
    if (n.type === 'Literal' && typeof n.value === 'number' && !jednostkowa(n.value)) stale++;
    for (const [k, v] of Object.entries(n)) if (k !== 'type' && k !== 'start' && k !== 'end') idz(v);
  };
  idz(program);
  let bez = kod;
  for (const [od, do_] of komentarze) bez = bez.slice(0, od) + bez.slice(od, do_).replace(/[^\n]/g, ' ') + bez.slice(do_);
  return { dzialania, stale, linie: bez.split('\n').filter((l) => l.trim() !== '').length };
}

/** Ile działań wykonuje się naprawdę dla jednej belki, średnio. Funkcja wywołana trzy razy liczy się trzy razy. */
export async function wykonaneDzialania(belki: readonly Belka[], plik = PLIK_KODU): Promise<number> {
  const kod = stripTypeScriptTypes(readFileSync(plik, 'utf8'));
  const wstawki: { gdzie: number; co: string; koniec: boolean }[] = [];
  const idz = (w: unknown): void => {
    if (Array.isArray(w)) return w.forEach(idz);
    if (!w || typeof w !== 'object' || !('type' in w)) return;
    const n = w as AnyNode;
    if ((n.type === 'BinaryExpression' && DZIALANIA.has(n.operator))
      || (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && n.callee.object.type === 'Identifier' && n.callee.object.name === 'Math')) {
      wstawki.push({ gdzie: n.start, co: '(__n.ile++, ', koniec: false }, { gdzie: n.end, co: ')', koniec: true });
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'type' && k !== 'start' && k !== 'end') idz(v);
  };
  idz(parse(kod, { ecmaVersion: 2024, sourceType: 'module' }));
  // W tym samym miejscu najpierw zamykamy, potem otwieramy. Otwarcia i zamknięcia mają ten sam tekst, więc ich kolejność nie ma znaczenia.
  wstawki.sort((a, b) => a.gdzie - b.gdzie || Number(b.koniec) - Number(a.koniec));
  let [wynik, od] = ['export const __n = { ile: 0 };\n', 0];
  for (const { gdzie, co } of wstawki) { wynik += kod.slice(od, gdzie) + co; od = gdzie; }
  const modul = await import(`data:text/javascript;base64,${Buffer.from(wynik + kod.slice(od)).toString('base64')}`) as { __n: { ile: number }; policzSzybko: typeof policzSzybko };
  modul.__n.ile = 0;
  for (const b of belki) modul.policzSzybko(b, undefined, 'liniowe');
  return modul.__n.ile / belki.length;
}

/** ns na belkę: mediana, minimum i pusta pętla, 25 powtórzeń. */
export function czas(belki: readonly Belka[], oblicz: (b: Belka) => Wynik): { mediana: number; minimum: number; narzut: number } {
  let suma = 0;
  const petla = (f: (b: Belka) => Wynik) => (n: number): number => {
    const od = process.hrtime.bigint();
    for (let k = 0; k < n; k++) for (let i = 0; i < belki.length; i++) { const w = f(belki[i]!); suma += w.MRd + w.VRd + w.TRd + w.wk + w.f!; }
    return Number(process.hrtime.bigint() - od);
  };
  const zmierz = (f: (b: Belka) => Wynik) => {
    const p = petla(f);
    let n = 1;
    while (Math.min(p(n), p(n), p(n)) < 1e6) n *= 2;
    return Array.from({ length: 25 }, () => p(n) / (n * belki.length)).sort((a, b) => a - b);
  };
  const t = zmierz(oblicz);
  const staly: Wynik = { MRd: 1, VRd: 1, TRd: 1, wk: 1, f: 1 };
  const pusta = zmierz(() => staly);
  if (!(suma > 0)) throw new Error('Pomiar niczego nie policzył.');
  return { mediana: t[12]!, minimum: t[0]!, narzut: pusta[12]! };
}
