/**
 * Rozmowa z serwerem MCP Soldisa. Serwer nie ma osobnych funkcji „dodaj węzeł” i „policz”. Ma `get-specification` z opisem swojego API
 * i `execute`, które wykonuje skrypt. Zamiast modelu językowego skrypt pisze tu zwykły program, zawsze tak samo.
 *
 * Opis API daje dopiero zainstalowany Soldis, więc to, co od niego zależy, jest osobno, w `Dialekt`. Jedyny gotowy dialekt należy do atrapy
 * w testach. Dla prawdziwego programu trzeba go napisać, gdy będziemy mieli opis.
 */
import type { Wczytane, WierszSil } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import { zbierajUwagi, type Uwagi } from '../wynik.ts';
import type { KlientMcp } from './mcp.ts';

/** Nazwy z instrukcji i z filmów producenta, stan na grudzień 2026. Szóstego narzędzia nie widać. */
export const NARZEDZIA_SOLDISA = { skrypt: 'execute', opis: 'get-specification', wzory: 'get-template-scripts', odsylacze: 'get-cross-reference', dalej: 'get-next-output-page' } as const;

export interface Dialekt {
  /** Skrypt, który buduje układ i liczy go. Czego nie umie zapisać, zgłasza jako błąd w `uwagi`. */
  budowa(uklad: Uklad, uwagi: Uwagi): string;
  /** Skrypt, który wypisuje siły w prętach. */
  sily(uklad: Uklad): string;
  /** Siły z tego, co skrypt wypisał, z naszymi znakami i w naszych jednostkach. */
  czytajSily(tekst: string): WierszSil[];
  /** Czy odpowiedź urwała się i trzeba poprosić o następną stronę. Oddaje samą treść. */
  strona(tekst: string): { tresc: string; dalej: boolean };
}

/** Skrypt jest jedynym wymaganym argumentem tekstowym, a jego nazwę podaje sam serwer. */
function argumentSkryptu(klient: KlientMcp): string {
  const n = klient.narzedzia.find((q) => q.name === NARZEDZIA_SOLDISA.skrypt);
  if (!n) throw new Error('Ten serwer nie wykonuje skryptów. Sprawdź, czy to Soldis PROJEKTANT 2D w wersji 3.5 albo nowszej.');
  const { properties = {}, required = Object.keys(properties) } = n.inputSchema;
  const tekstowe = required.filter((k) => [properties[k]?.type].flat().includes('string'));
  if (tekstowe.length !== 1) throw new Error('Soldis zmienił sposób uruchamiania skryptów. Strzemię trzeba do niego dopasować.');
  return tekstowe[0]!;
}

const NAJWIECEJ_STRON = 500;

export async function wykonajSkrypt(klient: KlientMcp, dialekt: Pick<Dialekt, 'strona'>, skrypt: string): Promise<string> {
  let { tresc, dalej } = dialekt.strona(await klient.wywolaj(NARZEDZIA_SOLDISA.skrypt, { [argumentSkryptu(klient)]: skrypt }));
  for (let i = 0; dalej; i++) {
    if (i === NAJWIECEJ_STRON) throw new Error('Odpowiedź Soldisa nie ma końca.');
    const nastepna = dialekt.strona(await klient.wywolaj(NARZEDZIA_SOLDISA.dalej, {}));
    tresc += nastepna.tresc;
    dalej = nastepna.dalej;
  }
  return tresc;
}

/** Buduje układ w Soldisie i oddaje policzone tam siły. Student widzi ten sam układ w otwartym oknie programu. */
export async function policzWSoldisie(klient: KlientMcp, dialekt: Dialekt, uklad: Uklad): Promise<Wczytane<WierszSil[]>> {
  const uwagi = zbierajUwagi();
  const skrypt = dialekt.budowa(uklad, uwagi);
  if (uwagi.saBledy()) return { ok: false, uwagi: uwagi.lista() };
  try {
    await wykonajSkrypt(klient, dialekt, skrypt);
    return { ok: true, wartosc: dialekt.czytajSily(await wykonajSkrypt(klient, dialekt, dialekt.sily(uklad))), uwagi: uwagi.lista() };
  } catch (e) {
    return { ok: false, uwagi: [...uwagi.lista(), { poziom: 'blad', pole: '', tresc: `Soldis nie policzył układu. ${e instanceof Error ? e.message : String(e)}` }] };
  }
}
