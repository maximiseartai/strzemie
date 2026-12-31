import { GITHUB, type GitHub, type Krok, type Przebieg, type Zadanie } from './github.ts';

const NAJDLUZSZY_PRZEBIEG_S = 300;

const NAJDLUZSZE_ZADANIE_S = 240;

const ILE_OSTATNICH = 20;

export interface OcenaCzasu {
  readonly opis: string;
  readonly ostrzezenia: readonly string[];
  readonly blokuje: string | undefined;
}

function trwaS(od: string | null, do_: string | null): number {
  return od === null || do_ === null ? 0 : (Date.parse(do_) - Date.parse(od)) / 1000;
}

export function p90(wartosci: readonly number[]): number {
  return wartosci.toSorted((a, b) => a - b)[Math.max(0, Math.ceil(0.9 * wartosci.length) - 1)] ?? 0;
}

function czasKroku({ started_at: od, completed_at: do_ }: Krok): number {
  return trwaS(od, do_);
}

function najdluzszyKrok({ steps }: Zadanie): string {
  const [krok] = steps.toSorted((a, b) => czasKroku(b) - czasKroku(a));

  return krok === undefined ? 'brak kroków' : `${krok.name}, ${czasKroku(krok).toFixed(0)} s`;
}

export function ocenCzas(ten: Przebieg, zadania: readonly Zadanie[], ostatnie: readonly Przebieg[]): OcenaCzasu {
  const calosc = trwaS(ten.run_started_at, ten.updated_at);

  const pozostale = ostatnie.filter(({ id, conclusion, head_branch: galaz }) => id !== ten.id && galaz !== 'main' && !galaz.startsWith('proba/') && (conclusion === 'success' || conclusion === 'failure'));

  const typowy = p90([calosc, ...pozostale.slice(0, ILE_OSTATNICH - 1).map((przebieg) => trwaS(przebieg.run_started_at, przebieg.updated_at))]);

  const odNajdluzszego = zadania
    .map((zadanie) => ({ zadanie, czas: trwaS(zadanie.started_at, zadanie.completed_at) }))
    .toSorted((a, b) => b.czas - a.czas);

  const [najdluzsze] = odNajdluzszego;

  const winne = najdluzsze === undefined ? 'brak zadań' : `${najdluzsze.zadanie.name}: ${najdluzszyKrok(najdluzsze.zadanie)}`;

  return {
    opis: `GitHub: ${calosc.toFixed(0)} s, P90 z ostatnich ${Math.min(ILE_OSTATNICH, pozostale.length + 1)}: ${typowy.toFixed(0)} s, najdłużej ${winne}`,
    ostrzezenia: [
      ...(calosc > NAJDLUZSZY_PRZEBIEG_S ? [`Przebieg trwał ${calosc.toFixed(0)} s, a ma trwać do ${NAJDLUZSZY_PRZEBIEG_S}. Najdłużej ${winne}.`] : []),
      ...odNajdluzszego.flatMap(({ zadanie, czas }) =>
        czas > NAJDLUZSZE_ZADANIE_S ? [`${zadanie.name} trwało ${czas.toFixed(0)} s, a ma trwać do ${NAJDLUZSZE_ZADANIE_S}. Najdłuższy krok: ${najdluzszyKrok(zadanie)}.`] : [],
      ),
    ],
    blokuje:
      typowy > NAJDLUZSZY_PRZEBIEG_S && calosc > NAJDLUZSZY_PRZEBIEG_S
        ? `P90 z ostatnich przebiegów to ${typowy.toFixed(0)} s, a budżet to ${NAJDLUZSZY_PRZEBIEG_S} s. Skróć: ${winne}.`
        : undefined,
  };
}

export async function zmierzCzas(github: GitHub, ten: Przebieg): Promise<OcenaCzasu> {
  const [zadania, ostatnie] = await Promise.all([github.zadania(ten.id), github.przebiegi('status=completed')]);

  return ocenCzas(ten, zadania, ostatnie);
}

if (import.meta.main) {
  const ostatni = (await GITHUB.przebiegi('status=completed')).find(({ conclusion, head_branch: galaz }) => galaz !== 'main' && !galaz.startsWith('proba/') && (conclusion === 'success' || conclusion === 'failure'));

  if (ostatni === undefined) {
    throw new Error('Nie ma jeszcze zakończonych przebiegów.');
  }

  const { opis, ostrzezenia, blokuje } = await zmierzCzas(GITHUB, ostatni);

  console.log([opis, ...ostrzezenia, ...(blokuje === undefined ? [] : [blokuje])].join('\n'));
  process.exitCode = blokuje === undefined ? 0 : 1;
}
