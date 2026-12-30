/** Podaje belki silnikowi i zapisuje jego wyniki do JSON. Nic nie liczy: `npx tsx silnik.ts wejscie.json wyjscie.json`. */
import { readFileSync, writeFileSync } from 'node:fs';
import {
  analizuj, ileUniesie, obciazeniaStropu, przekrojW, sladObliczen, ugiecieWCzasie, wykazStali, zapasBelki, zProjekt, type Pytanie, type Strop, type WynikAnalizy,
} from '../../pakiety/silnik/src/index.ts';

interface Zadanie {
  id: string;
  projekt: unknown;
  /** Miejsca, w których potrzebny jest pełny obraz przekroju. */
  przekroje?: { stan: 'teraz' | 'sgn' | 'charakterystyczna' | 'quasiStala'; x: number }[];
  /** Sprawdzenia, dla których zapisać kroki. `*` = wszystkie. */
  slad?: string[];
  tablice?: boolean;
  zapas?: boolean;
  wykaz?: boolean;
  uniesie?: Pytanie[];
  /** Ugięcie od obciążenia do 50 lat. */
  wCzasie?: boolean;
  /** Opis stropu do zebrania obciążeń. */
  strop?: Strop;
}

const zwykle = (_k: string, v: unknown): unknown =>
  (ArrayBuffer.isView(v) ? Array.from(v as unknown as number[], (n) => (Number.isFinite(n) ? n : null)) : v === Infinity ? 'inf' : v);

const [, , wejscie, wyjscie] = process.argv;
const zadania = JSON.parse(readFileSync(wejscie!, 'utf8')) as Zadanie[];

const wyniki = zadania.map((z) => {
  const wejscieProjektu = zProjekt.safeParse(z.projekt);
  if (!wejscieProjektu.success) return { id: z.id, schemat: wejscieProjektu.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) };
  const projekt = wejscieProjektu.data;
  if (z.strop) return { id: z.id, obciazenia: obciazeniaStropu(z.strop, projekt.belka) };
  try {
    const w: WynikAnalizy = analizuj(projekt);
    if (!w.ok) return { id: z.id, ok: false, uwagi: w.uwagi };
    const { analiza } = w;
    const ids = z.slad?.[0] === '*' ? analiza.sprawdzenia.map((s) => s.id) : z.slad ?? [];
    return {
      id: z.id, ok: true,
      sprawdzenia: analiza.sprawdzenia, uwagi: analiza.uwagi, zapas: analiza.zapas,
      reakcje: analiza.reakcje, obwiednieReakcji: analiza.obwiednieReakcji, strop: analiza.strop, krzywe: analiza.krzywe,
      ...(z.tablice === false ? {} : {
        x: analiza.x, sgn: analiza.sgn, VEd: analiza.VEdMiarodajne, nosnosci: analiza.nosnosci, nosnosciBok: analiza.nosnosciBok,
        wytezenia: analiza.wytezenia,
        stany: Object.fromEntries(Object.entries(analiza.stany).map(([k, s]) => [k, {
          sily: s.sily, ugiecie: s.ugiecie, krzywizna: s.krzywizna, rysa: s.rysa, sigmaPretow: s.sigmaPretow,
          sigmaBetonuGora: s.sigmaBetonuGora, sigmaBetonuDol: s.sigmaBetonuDol, zarysowany: s.zarysowany, bok: s.bok,
        }])),
      }),
      pozar: analiza.pozar ? { ...analiza.pozar, pole: undefined } : null,
      przekroje: (z.przekroje ?? []).map((p) => ({ ...p, wynik: przekrojW(w, p.stan, p.x) })),
      slady: Object.fromEntries(ids.map((id) => [id, sladObliczen(w, id)])),
      zapasDokladny: z.zapas ? zapasBelki(w) : null,
      wykaz: z.wykaz ? wykazStali(projekt, w) : null,
      wCzasie: z.wCzasie ? ugiecieWCzasie(w) : null,
      uniesie: (z.uniesie ?? []).map((p) => ileUniesie(projekt, p)),
    };
  } catch (e) {
    return { id: z.id, wyjatek: String((e as Error).stack ?? e).slice(0, 800) };
  }
});
writeFileSync(wyjscie!, JSON.stringify(wyniki, zwykle));
console.log(`${wyniki.length} belek`);
