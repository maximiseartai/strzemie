/** Zdania o stopie. „Wytrzyma” nie pada nigdy, bo osiadania i połączenia ze słupem program nie sprawdza. */
import type { RozdzialStopy, Sprawdzenie, WynikStopy } from '@strzemie/silnik';
import { wykorzystanie } from '../format.ts';
import type { StopaUkladu } from '@strzemie/uklady';

export const NIE_SPRAWDZAMY = 'Osiadania i połączenia ze słupem program nie sprawdza.';
/** To samo zdanie stoi przy współczynnikach w zakładce Norma i przy nośności gruntu w Obliczeniach. */
export const SKAD_WSPOLCZYNNIKI = 'Współczynniki dla gruntu są z polskiego załącznika do Eurokodu 7. Znamy je z opracowań uczelni, a w tekście normy ich jeszcze nie potwierdziliśmy.';

/** Od najważniejszego: co się stanie ze stopą, gdy ten warunek nie jest spełniony. */
const SKUTKI: readonly [RegExp, string][] = [
  [/^obrotStopy$/, 'Stopa się przewróci'],
  [/^(naprezeniePodStopa|nosnosc)/, 'Grunt nie wytrzyma nacisku'],
  [/^przebicie/, 'Słup przebije stopę'],
  [/^scinanieStopy$/, 'Stopa pęknie na całej szerokości'],
  [/^zginanieStopy/, 'Za mało prętów w stopie'],
  [/^zakotwienieStopy/, 'Pręty wyciągną się z betonu'],
  [/^przesuwStopy$/, 'Stopa się przesunie'],
  [/^odrywanieStopy$/, 'Stopa za bardzo się odrywa'],
  [/^rdzenStopy$/, 'Stopa będzie się przechylać'],
];
const miejsce = (s: Sprawdzenie): number => { const i = SKUTKI.findIndex(([id]) => id.test(s.id)); return i < 0 ? SKUTKI.length : i; };

export const przekroczone = (sprawdzenia: readonly Sprawdzenie[]): Sprawdzenie[] => sprawdzenia.filter((s) => s.status === 'przekroczone').sort((a, b) => miejsce(a) - miejsce(b) || b.wytezenie - a.wytezenie);

/** Warunki z zapasem. Przepisy konstrukcyjne widać dopiero, gdy trzeba coś zrobić, tak samo jak przy belce. */
export const naLiscie = (sprawdzenia: readonly Sprawdzenie[]): Sprawdzenie[] => sprawdzenia.filter((s) => s.status === 'przekroczone' || (s.status !== 'nieDotyczy' && s.grupa !== 'konstrukcja'));

/** Krótko, bo stoi w zdaniu pod odpowiedzią. */
const KROTKO: readonly [RegExp, string][] = [[/^naprezeniePodStopa$/, 'Nacisk na grunt'], [/^nosnosc/, 'Nośność gruntu'], [/^scinanieStopy$/, 'Ścinanie'], [/^odrywanieStopy$/, 'Odrywanie'], [/^rdzenStopy$/, 'Rdzeń'], [/^obrotStopy$/, 'Obrót']];

/** Co się stanie ze stopą, gdy ten warunek nie jest spełniony. To samo zdanie mówi o niej strop. */
export const skutek = (zle: Sprawdzenie): string => SKUTKI[miejsce(zle)]?.[1] ?? 'Stopa nie spełnia przepisów';

export interface OdpowiedzStopy {
  zdanie: string;
  pod: string;
  zle: Sprawdzenie | null;
  /** Nie ma wyniku, więc nie ma też listy warunków. */
  blad: boolean;
}

export function odpowiedz(r: StopaUkladu): OdpowiedzStopy {
  if (!r.ok) return { zdanie: 'Nie da się policzyć', pod: r.uwagi.map((q) => q.tresc).join(' '), zle: null, blad: true };
  const [zle] = przekroczone(r.wynik.sprawdzenia);
  if (zle) {
    const zdanie = skutek(zle);
    // Silnik zaczyna czasem od tego samego zdania, które stoi już na górze.
    return { zdanie, pod: zle.opis.replace(`${zdanie}. `, ''), zle, blad: false };
  }
  const naj = naLiscie(r.wynik.sprawdzenia).reduce((a, b) => (b.wytezenie > a.wytezenie ? b : a));
  return { zdanie: 'Stopa spełnia warunki', pod: `${KROTKO.find(([id]) => id.test(naj.id))?.[1] ?? naj.nazwa} ${wykorzystanie(naj.wytezenie)}. ${NIE_SPRAWDZAMY}`, zle: null, blad: false };
}

/** Rozdział obliczeń, w którym stoi dany warunek. */
const ROZDZIAL: readonly [RegExp, RozdzialStopy['id']][] = [
  [/^(naprezeniePodStopa|nosnosc)/, 'grunt'], [/^(przesuwStopy|obrotStopy)$/, 'przesuw'], [/^(odrywanieStopy|rdzenStopy)$/, 'naprezenia'], [/^zakotwienieStopy/, 'zakotwienie'], [/^przebicie/, 'przebicie'], [/^scinanieStopy$/, 'scinanie'],
];
/** Rozstaw, otulina i zbrojenie minimalne dotyczą dolnych prętów. */
export const rozdzialWarunku = (id: string): RozdzialStopy['id'] => ROZDZIAL.find(([wzor]) => wzor.test(id))?.[1] ?? 'zginanie';

export const jestPrzebita = ({ przebicie }: WynikStopy): boolean => (przebicie?.wytezenie ?? 0) > 1;
