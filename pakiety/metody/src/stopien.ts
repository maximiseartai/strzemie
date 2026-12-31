/** Stopień statycznej niewyznaczalności w zapisie z trzech uczelni. Liczba jest zawsze ta sama, inne jest to, co się liczy na rysunku. */
import { jestKratownica, przegubNaKoncu, RUCHY, type Policzony } from '@strzemie/uklady';
import { OZNACZENIA, type Symbole, type Uczelnia } from './zapis.ts';

export interface Stopien {
  symbol: Symbole['stopien'];
  wzor: string;
  podstawienie: string;
  wynik: number;
  /** Litery ze wzoru po kolei, z tym, co na rysunku oznaczają. */
  litery: { litera: string; znaczenie: string; ile: number }[];
}

interface Liczby {
  utwierdzenia: number;
  nieprzesuwne: number;
  przesuwne: number;
  reakcje: number;
  /** Przegub, w którym schodzi się k prętów, liczy się k − 1 razy. */
  przeguby: number;
  /** Zamknięte obwody ramy. Każdy to trzy niewiadome więcej. */
  obwody: number;
  prety: number;
  wezly: number;
  kratownica: boolean;
}

function policzRysunek(wynik: Policzony): Liczby {
  const { model } = wynik;
  const naPodporach = model.uklad.wezly.flatMap((w) => (w.podpora ? [RUCHY.filter((r, k) => model.ruchy[k] && w.podpora!.wiezy[r] !== 'wolny').length] : [])).filter((n) => n > 0);
  const reakcje = naPodporach.reduce((s, n) => s + n, 0);
  const zajete = new Set(model.prety.flatMap((p) => [p.od, p.do]));
  const [prety, wezly] = [model.prety.length, zajete.size];
  // Zwolniony obrót każdego końca to jedno równanie więcej, ale gdy w węźle zwolnione są wszystkie i nie trzyma go podpora, węzeł obraca się swobodnie.
  const zwolnione = model.prety.reduce((s, p) => s + p.konce.filter((k, i) => k === 0 && [p.dziala.wzdluz, p.dziala.pion, p.dziala.bok, p.dziala.skret, p.dziala.bok, p.dziala.pion][i % 6]).length, 0);
  const luzne = [...zajete].filter((w) => {
    const trzymaObrot = model.uklad.wezly[w]!.podpora?.wiezy.wokolZ ?? 'wolny';
    return trzymaObrot === 'wolny' && model.prety.every((p) => (p.od !== w || przegubNaKoncu(p, 'od')) && (p.do !== w || przegubNaKoncu(p, 'do')));
  }).length;
  return {
    utwierdzenia: naPodporach.filter((n) => n === 3).length, nieprzesuwne: naPodporach.filter((n) => n === 2).length, przesuwne: naPodporach.filter((n) => n === 1).length,
    reakcje, przeguby: zwolnione - luzne, obwody: prety - wezly + 1, prety, wezly, kratownica: jestKratownica(wynik),
  };
}

const razy = (a: number, b: number) => String.raw`${a} \cdot ${b}`;

/** null = układ nie jest płaski albo ma łączniki, więc wzory z zajęć go nie obejmują. Zostaje wzór z węzłami i prętami w `krokiUkladu`. */
export function stopienNiewyznaczalnosci(wynik: Policzony, uczelnia: Uczelnia): Stopien | null {
  const { model, wyznaczalnosc } = wynik;
  if (model.ruchy.filter(Boolean).length > 3 || model.laczniki.length > 0) return null;
  const q = policzRysunek(wynik);
  const s = zapisz(q, uczelnia);
  // Rysunek policzony inaczej niż silnik to błąd w zliczaniu, a nie wzór dla studenta.
  return s.wynik === wyznaczalnosc.stopien ? s : null;
}

function zapisz(q: Liczby, uczelnia: Uczelnia): Stopien {
  const { utwierdzenia: u, nieprzesuwne: n, przesuwne: p, reakcje: r, przeguby: g, obwody: o, prety, wezly: w } = q;
  const symbol = OZNACZENIA[uczelnia].stopien;
  if (q.kratownica) {
    const e = uczelnia === 'wroclaw';
    return {
      symbol, wynik: prety + r - 2 * w, wzor: e ? 'e - 2w' : 'p + r - 2w', podstawienie: e ? `${prety + r} - ${razy(2, w)}` : `${prety} + ${r} - ${razy(2, w)}`,
      litery: [
        ...(e ? [{ litera: 'e', znaczenie: 'więzi, czyli pręty i reakcje', ile: prety + r }] : [{ litera: 'p', znaczenie: 'pręty', ile: prety }, { litera: 'r', znaczenie: 'reakcje', ile: r }]),
        { litera: 'w', znaczenie: 'węzły, każdy daje dwa równania', ile: w },
      ],
    };
  }
  const zamkniete = o > 0 ? [{ litera: 'o', znaczenie: 'zamknięte obwody', ile: o }] : [];
  switch (uczelnia) {
    case 'poznan': return {
      symbol, wynik: r - g - 3 + 3 * o, wzor: `3u + 2n + p - g - 3${o > 0 ? ' + 3o' : ''}`, podstawienie: `${razy(3, u)} + ${razy(2, n)} + ${p} - ${g} - 3${o > 0 ? ` + ${razy(3, o)}` : ''}`,
      litery: [{ litera: 'u', znaczenie: 'utwierdzenia', ile: u }, { litera: 'n', znaczenie: 'podpory z dwiema reakcjami', ile: n }, { litera: 'p', znaczenie: 'podpory z jedną reakcją', ile: p }, { litera: 'g', znaczenie: 'przeguby', ile: g }, ...zamkniete],
    };
    case 'poznanTarcze':
    case 'wroclaw': {
      const [e, t] = [r + 2 * g + 3 * o, 1 + g];
      const wiezi = uczelnia === 'wroclaw' ? 'e' : 'p';
      return {
        symbol, wynik: e - 3 * t, wzor: `${wiezi} - 3t`, podstawienie: `${e} - ${razy(3, t)}`,
        litery: [{ litera: wiezi, znaczenie: `więzi: reakcje${g > 0 ? ' i po dwie w każdym przegubie' : ''}${o > 0 ? ', po trzy w każdym zamkniętym obwodzie' : ''}`, ile: e }, { litera: 't', znaczenie: 'tarcze, czyli części między przegubami', ile: t }],
      };
    }
    case 'szczecin': return {
      symbol, wynik: r - g - 3 + 3 * o, wzor: `l_r - l_p - 3${o > 0 ? ' + 3o' : ''}`, podstawienie: `${r} - ${g} - 3${o > 0 ? ` + ${razy(3, o)}` : ''}`,
      litery: [{ litera: 'l_r', znaczenie: 'reakcje', ile: r }, { litera: 'l_p', znaczenie: 'przeguby', ile: g }, ...zamkniete],
    };
    default: return uczelnia satisfies never;
  }
}
