import type { Kratownica, PoliczonaKratownica, Powierzchnia } from '@strzemie/powierzchnie';
import type { Uwaga } from '@strzemie/silnik';
import { liczba, wykorzystanie, zapis, zJednostka } from '../../format.ts';
import { jestPoliczone, type Wynik, type WynikPlyty, type WynikTarczy } from '@strzemie/edycja/powierzchnia-wynik';
import { nazwaPrzebicia, nieWytrzyma, wgWykorzystania } from '@strzemie/edycja/przebicie-plyty';
import { coZRysa, NAZWA_RYSY, rysyWgWykorzystania, zaSzeroka } from '@strzemie/edycja/rysy-plyty';
import { coZeScinaniem, nazwaScinania, nieWytrzymaScinania, scinanieWgWykorzystania } from '@strzemie/edycja/scinanie-plyty';
import { najwiekszeUgiecie } from '../../powierzchnia/obraz.ts';
import { kratownicaNaEkranie, kratownicyNieZnaleziono, podpowiedzDla, policzonaKratownica, useWynik } from '../../powierzchnia/wynik.ts';
import { poPorazce } from '../../stan/porazka.ts';

export interface ZKratownica {
  readonly k: Kratownica;
  readonly wynik: PoliczonaKratownica;
}

export type StanPowierzchni =
  | { readonly stan: 'sciana'; readonly w: WynikTarczy; readonly kratownica: ZKratownica | 'szuka' | 'nieMa' | 'nieudana' }
  | { readonly stan: 'plyta'; readonly w: WynikPlyty }
  | { readonly stan: 'bezWyniku'; readonly powod: string; readonly liczy: boolean };

export interface OpisPowierzchni {
  readonly p: Powierzchnia;
  readonly nazwa: string;
  readonly s: StanPowierzchni;
  readonly zdanie: string;
  readonly zle: boolean;
  readonly uwagi: readonly Uwaga[];
}

const NAZWA = { tarcza: 'Ściana', plyta: 'Płyta' } as const;

export const jestKratownica = (k: Extract<StanPowierzchni, { stan: 'sciana' }>['kratownica']): k is ZKratownica => k !== 'szuka' && k !== 'nieMa' && k !== 'nieudana';

function stanPowierzchni(p: Powierzchnia, wynik: Wynik | null): StanPowierzchni {
  if (p.podpory.length === 0) return { stan: 'bezWyniku', powod: `${NAZWA[p.praca]} nie ma podpór, więc nie ma w niej sił.`, liczy: false };

  const { nieudany } = useWynik.getState();

  if (!wynik) return nieudany ? { stan: 'bezWyniku', powod: `Nie udało się tego policzyć. ${poPorazce(nieudany, 'Każda zmiana liczy wszystko od nowa.', 'Uprość kształt albo zmniejsz liczbę przypadków obciążenia.')}`, liczy: false } : { stan: 'bezWyniku', powod: 'Program jeszcze liczy.', liczy: true };

  if (!jestPoliczone(wynik)) return { stan: 'bezWyniku', powod: `${NAZWA[p.praca]} się nie trzyma. ${wynik.uwagi.map((u) => u.tresc).join(' ')}`, liczy: false };

  if (wynik.praca === 'plyta') return { stan: 'plyta', w: wynik };
  const k = kratownicaNaEkranie(p);
  const policzona = k && policzonaKratownica(p, k, wynik);

  return { stan: 'sciana', w: wynik, kratownica: k && policzona ? { k, wynik: policzona } : kratownicyNieZnaleziono(p) ? 'nieudana' : podpowiedzDla(p) === undefined ? 'szuka' : 'nieMa' };
}

const najgorszyBeton = ({ prety, wezly }: PoliczonaKratownica): number => Math.max(0, ...prety.map((r) => r.krzyzulec?.wytezenie ?? 0), ...wezly.map((v) => v.docisk?.wytezenie ?? 0));

function oScianie(kratownica: Extract<StanPowierzchni, { stan: 'sciana' }>['kratownica']): Pick<OpisPowierzchni, 'zdanie' | 'zle'> {
  if (kratownica === 'szuka') return { zdanie: 'Program szuka jeszcze kratownicy.', zle: false };

  if (kratownica === 'nieudana') return { zdanie: 'Nie udało się poszukać kratownicy.', zle: true };

  if (kratownica === 'nieMa') return { zdanie: 'Program nie znalazł w tej ścianie prostej kratownicy, więc nośności nie ma. Narysuj ją między podporami i siłami.', zle: true };
  const { wynik } = kratownica;

  if (!wynik.wRownowadze) return { zdanie: 'Kratownica nie jest w równowadze, więc nośności nie ma.', zle: true };
  const beton = najgorszyBeton(wynik);
  const sciagi = `Ściągi ważą ${zapis(wynik.masaSciagow, 0)}\u202fkg.`;

  return beton > 1
    ? { zdanie: `Beton w krzyżulcu albo węźle nie wytrzyma, jest wykorzystany w ${wykorzystanie(beton)}. ${sciagi}`, zle: true }
    : { zdanie: `Beton w krzyżulcach i węzłach wytrzyma, jest wykorzystany najwyżej w ${wykorzystanie(beton)}. ${sciagi}`, zle: false };
}

function oPlycie(w: WynikPlyty): Pick<OpisPowierzchni, 'zdanie' | 'zle'> {
  const prety = w.zbrojenie ? Object.values(w.zbrojenie.prety) : [];
  const najgesciej = prety.flatMap((q) => (q && q !== 'zaGesto' ? [q] : [])).toSorted((a, b) => a.rozstaw - b.rozstaw)[0];
  const ugiecie = `Płyta bez rys ugina się o ${zJednostka(1000 * najwiekszeUgiecie(w).dol, 'ugiecie')}.`;

  if (prety.includes('zaGesto')) return { zdanie: `Pręty tej średnicy stałyby za gęsto. Weź grubsze pręty albo grubszą płytę. ${ugiecie}`, zle: true };

  const przebite = wgWykorzystania(w.zbrojenie?.przebicie.filter(nieWytrzyma) ?? []);
  const [najgorsze] = przebite;

  if (najgorsze) return { zdanie: `${przebite.map((m) => nazwaPrzebicia(w.dokument, m)).join(', ')}: tu beton nie wytrzyma siły skupionej, wykorzystanie do ${wykorzystanie(najgorsze.wykorzystanie)}. ${ugiecie}`, zle: true };

  const [scieta] = scinanieWgWykorzystania(w.zbrojenie?.scinanie.filter(nieWytrzymaScinania) ?? []);

  if (scieta) return { zdanie: `${nazwaScinania(w.dokument, scieta)}: ${coZeScinaniem(scieta)} ${ugiecie}`, zle: true };

  const [rysa] = rysyWgWykorzystania(w.zbrojenie?.rysy.filter(zaSzeroka) ?? []);

  if (rysa) return { zdanie: `Rysy ${NAZWA_RYSY[rysa.warstwa].toLowerCase()} będą za szerokie. ${coZRysa(rysa)} ${ugiecie}`, zle: true };

  return { zdanie: najgesciej ? `Najgęstsze pręty to ⌀${liczba(najgesciej.srednica, 'wymiar')} co ${zJednostka(najgesciej.rozstaw, 'wymiar')}. ${ugiecie}` : `Bez obciążenia płyta nie potrzebuje prętów. ${ugiecie}`, zle: false };
}

function uwagiPowierzchni(s: StanPowierzchni): readonly Uwaga[] {
  if (s.stan === 'bezWyniku') return [];
  const zKratownicy = s.stan === 'sciana' && jestKratownica(s.kratownica) ? s.kratownica.wynik.uwagi : [];
  const wszystkie = [...(s.stan === 'plyta' ? s.w.uwagi : []), ...(s.w.zbrojenie?.uwagi ?? []), ...zKratownicy];

  return [...new Map(wszystkie.map((u) => [u.tresc, u])).values()];
}

export function opisPowierzchni(p: Powierzchnia, wynik: Wynik | null): OpisPowierzchni {
  const s = stanPowierzchni(p, wynik);
  const wspolne = { p, nazwa: NAZWA[p.praca], s, uwagi: uwagiPowierzchni(s) };

  switch (s.stan) {
    case 'bezWyniku': return { ...wspolne, zdanie: s.powod, zle: wynik !== null || p.podpory.length === 0 };
    case 'sciana': return { ...wspolne, ...oScianie(s.kratownica) };
    case 'plyta': return { ...wspolne, ...oPlycie(s.w) };
    default: return s satisfies never;
  }
}
