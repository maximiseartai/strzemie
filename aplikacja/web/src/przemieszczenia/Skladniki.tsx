/** To, co do przemieszczenia dokładają sprężyny, temperatura i osiadania. Każdy wiersz to jeden składnik sumy. */
import type { ReactNode } from 'react';
import type { Uklad } from '@strzemie/uklady';
import { tex4, type Praca } from '@strzemie/metody';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { W4 } from './liczby.ts';
import { useSymbole } from './stan.ts';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

/** Główny iloczyn to momenty, a w kratownicy siły podłużne. Reszta stoi przy pozostałych składnikach, bo na kartce zwykle się ją pomija. */
export const glownyIloczyn = (p: Praca): Praca['mnozenia'][number] | undefined => p.mnozenia.find((m) => m.wielkosc === 'M') ?? p.mnozenia.find((m) => m.wielkosc === 'N');
export const pozostaleIloczyny = (p: Praca): Praca['mnozenia'] => p.mnozenia.filter((m) => m !== glownyIloczyn(p));
export const maPozostale = (p: Praca): boolean => pozostaleIloczyny(p).length + p.sprezyny.length + p.ogrzania.length + p.osiadania.length > 0;

/** Tabela, która bywa szersza od swojej kolumny. Przewija się wtedy sama i da się do niej dojść klawiaturą. */
export const Tabela = ({ nazwa, children }: { nazwa: string; children: ReactNode }) => <div className={css.szeroki} tabIndex={0} role="region" aria-label={nazwa}><table className={css.skladniki}>{children}</table></div>;

const RUCH = new Map<string, string>([['x', 'poziomo'], ['y', 'pionowo'], ['wokolZ', 'obrót']]);

/** @param jednostka mm albo mrad: przemieszczenie w miejscu siły jednostkowej */
export function PozostaleSkladniki({ praca, uklad, EI, litery, jednostka }: { praca: Praca; uklad: Uklad; EI: number; litery: string; jednostka: string }) {
  const { sprezyny, ogrzania, osiadania } = praca;
  const { ogrzanie } = useSymbole();
  const wiersze = [
    ...pozostaleIloczyny(praca).flatMap((m) => m.figury.map((f) => ({
      co: m.wielkosc === 'N' ? 'Siła podłużna' : 'Siła poprzeczna', gdzie: wymagane(uklad.prety[wymagane(m.odcinki[f.odcinek], 'odcinek wykresu').pret], 'pręt').id, rachunek: `${W4(f.pole)} · ${W4(f.rzedna)} : ${W4(wymagane(m.odcinki[f.odcinek], 'odcinek wykresu').sztywnosc)} kN`, wklad: f.wklad,
    }))),
    ...sprezyny.map((s) => ({
      co: 'Sprężyna', gdzie: 'wezel' in s.miejsce ? s.miejsce.wezel : 'pret' in s.miejsce ? s.miejsce.pret : s.miejsce.lacznik,
      rachunek: `${W4(s.jednostkowa)} · ${W4(s.rzeczywista)} : ${EI / s.sztywnosc >= 0.01 ? `(${litery} : ${W4(EI / s.sztywnosc)})` : W4(s.sztywnosc)}`, wklad: s.wklad,
    })),
    ...ogrzania.map((o) => ({
      co: o.wielkosc === 'N' ? 'Ogrzanie równomierne' : 'Różnica temperatur', gdzie: wymagane(uklad.prety[o.pret], 'pręt').id,
      rachunek: `pole ${o.wielkosc === 'N' ? 'N̄' : 'M̄'} ${W4(o.pole)} · ${W4(1000 * o.odksztalcenie)}${o.wielkosc === 'N' ? '‰' : ' · 10⁻³/m'}`, wklad: o.wklad,
    })),
    ...osiadania.map((o) => ({
      co: 'Osiadanie', gdzie: `${o.wezel}, ${RUCH.get(o.ruch) ?? ''}`, rachunek: `−(${W4(o.jednostkowa)}) · ${W4(1000 * o.oIle)} ${o.ruch.startsWith('wokol') ? 'mrad' : 'mm'}`, wklad: o.wklad,
    })),
  ];
  const jednakowe = ogrzania.length > 0 && ogrzania.every((o) => o.wielkosc === 'N' && Math.abs(o.odksztalcenie / wymagane(ogrzania[0], 'ogrzany pręt').odksztalcenie - 1) < 1e-9);
  const wzory = [...new Set(ogrzania.flatMap((o) => wzorOgrzania(uklad, o, ogrzanie.tex)))];
  return (
    <>
    {wzory.map((w) => <Wzor key={w} tex={w} />)}
    {jednakowe ? <Wzor tex={`\\sum \\bar N\\,l \\cdot \\alpha_t\\,${ogrzanie.tex} = ${tex4(ogrzania.reduce((s, o) => s + o.pole, 0))}\\,\\alpha_t\\,${ogrzanie.tex}`} /> : null}
    <Tabela nazwa="Pozostałe składniki">
      <thead><tr><th scope="col">Składnik</th><th scope="col">Rachunek</th><th scope="col">{jednostka}</th></tr></thead>
      <tbody>{wiersze.map((w, i) => <tr key={i}><th scope="row">{w.co} <small>{w.gdzie}</small></th><td>{w.rachunek}</td><td><b>{W4(1000 * w.wklad)}</b></td></tr>)}</tbody>
    </Tabela>
    </>
  );
}

/** Skąd biorą się krzywizna i wydłużenie, raz dla każdej wysokości przekroju. */
function wzorOgrzania(uklad: Uklad, o: Praca['ogrzania'][number], t0: string): string[] {
  const p = wymagane(uklad.prety[o.pret], 'pręt');
  const t = uklad.obciazenia.flatMap((q) => (q.rodzaj === 'temperatura' && q.prety.includes(p.id) ? [q] : []));
  const [roznica, srednia] = [Math.abs(t.reduce((s, q) => s + q.roznica, 0)), t.reduce((s, q) => s + (q.rownomierna ?? 0), 0)];
  if (o.wielkosc === 'N') return srednia === 0 ? [] : [String.raw`\alpha_t\,${t0} = ${potega(o.odksztalcenie / srednia)} \cdot ${tex4(srednia)} = ${potega(o.odksztalcenie)}`];
  const przekroj = wymagane(uklad.przekroje.find((q) => q.id === p.przekroj), 'przekrój');
  const h = 'h' in przekroj ? przekroj.h : przekroj.rodzaj === 'ksztalt' && 'h' in przekroj.ksztalt ? przekroj.ksztalt.h : undefined;
  if (h === undefined || roznica === 0) return [];
  const alfa = (Math.abs(o.odksztalcenie) * (h / 1000)) / roznica;
  return [String.raw`\frac{\alpha_t\,\Delta t}{h} = \frac{${potega(alfa)} \cdot ${tex4(roznica)}}{${tex4(h / 1000)}} = ${potega(Math.abs(o.odksztalcenie))}\;\tfrac{1}{\text{m}}`];
}

/** Mała liczba z potęgą dziesiątki: 1,2 · 10⁻⁵. */
function potega(v: number): string {
  const n = Math.floor(Math.log10(Math.abs(v)) + 1e-9);
  return String.raw`${tex4(v / 10 ** n)}\cdot 10^{${n}}`;
}

/** Wynik na końcu: suma składników i liczba w mm albo mrad. */
export function sumaTex(co: string, p: Praca, EI: number, litery: string, jednostka: string): string {
  const zginanie = glownyIloczyn(p)?.suma ?? 0;
  const iloczyny = pozostaleIloczyny(p).flatMap((m) => m.figury);
  const czesci = [
    ...(p.mnozenia.length > 0 ? [`\\frac{${tex4(zginanie * EI)}}{${litery}}`] : []),
    ...[iloczyny, p.sprezyny, p.ogrzania, p.osiadania].filter((t) => t.length > 0).map((t) => tex4(t.reduce((s, v) => s + v.wklad, 0))),
  ];
  const suma = czesci.map((c, i) => (i > 0 && !c.startsWith('-') ? `+ ${c}` : c)).join(' ') || '0';
  return `${co} = ${suma}${czesci.length > 0 ? ` = ${tex4(1000 * p.razem)}\\;\\text{${jednostka}}` : ''}${p.mnozenia.length > 0 ? `\\qquad ${litery} = ${tex4(EI)}\\;\\text{${litery === 'EA' ? 'kN' : 'kNm²'}}` : ''}`;
}
