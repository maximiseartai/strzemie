/** Liczby, nazwy i sumy w krokach. Zasady zapisu są te same co w krokach belki. */

/** Liczba w LaTeX-u z przecinkiem i bez zer na końcu. */
export const tex = (v: number, miejsca = 2): string => v.toFixed(miejsca).replace('.', '{,}').replace(/(\{,\}\d*?)0+$/, '$1').replace(/\{,\}$/, '').replace(/^-0$/, '0');

/** Indeks przy symbolu. Nazwa ze spacją albo polską literą idzie jako tekst. */
export const indeks = (id: string): string => (/^[A-Za-z0-9]+$/.test(id) ? id : String.raw`\text{${id.replace(/[\\{}$&#^_%~]/g, ' ')}}`);

/** Składnik równania: liczba albo niewiadoma, razy ramię albo rzut. */
export interface Wyraz {
  /** null = znana liczba. */
  symbol: string | null;
  wartosc: number;
  /** Mnożnik wypisany obok, na przykład ramię albo sinus. null = nie ma czego pisać. */
  mnoznik: number | null;
}

export const razem = ({ wartosc, mnoznik }: Wyraz): number => wartosc * (mnoznik ?? 1);

/** Lewa strona równania. Niewiadoma ma znak tylko z mnożnika, bo jej wartości jeszcze nie znamy. */
export function zapisz(wyrazy: readonly Wyraz[]): string {
  if (wyrazy.length === 0) return '0';
  return wyrazy.map(({ symbol, wartosc, mnoznik }, i) => {
    const ujemny = (symbol === null ? wartosc : 1) * (mnoznik ?? 1) < 0;
    const co = symbol ?? tex(Math.abs(wartosc));
    const ile = mnoznik === null || (symbol !== null && Math.abs(Math.abs(mnoznik) - 1) < 1e-9) ? '' : String.raw` \cdot ${tex(Math.abs(mnoznik), 3)}`;
    return `${ujemny ? (i === 0 ? '-' : ' - ') : i === 0 ? '' : ' + '}${co}${ile}`;
  }).join('');
}

/** Reszta z odejmowania równych liczb to zero. */
export const czysty = (v: number, wyrazy: readonly Wyraz[]): number => (Math.abs(v) <= 1e-7 * wyrazy.reduce((s, w) => Math.max(s, Math.abs(razem(w))), 1e-3) ? 0 : v);

/** Lista w zdaniu: A, B i C. */
export const wymien = (nazwy: readonly string[]): string => (nazwy.length > 1 ? `${nazwy.slice(0, -1).join(', ')} i ${nazwy.at(-1)}` : nazwy[0] ?? '');
