import { czegoNieSprawdza, type RozdzialStopy, type Sprawdzenie, type WynikStopy } from '@strzemie/silnik';
import { wykorzystanie } from '../format.ts';
import type { StopaUkladu } from '@strzemie/uklady';

/** To samo zdanie stoi przy współczynnikach w zakładce Norma i przy nośności gruntu w Obliczeniach. */
export const SKAD_WSPOLCZYNNIKI = 'Współczynniki dla gruntu są z tablicy A.5 Eurokodu 7, zestaw R2. Podejście 2* znamy z cytatu z polskiego załącznika, a samego załącznika jeszcze nie otworzyliśmy.';

/** Od najważniejszego: co się stanie ze stopą, gdy ten warunek nie jest spełniony. */
const SKUTKI: readonly [RegExp, string][] = [
  [/^obrotStopy$/, 'Stopa się przewróci'],
  [/^nosnoscSlabszej$/, 'Słabsza warstwa nie wytrzyma nacisku'],
  [/^(naprezeniePodStopa|nosnosc)/, 'Grunt nie wytrzyma nacisku'],
  [/^przebicie/, 'Słup przebije stopę'],
  [/^scinanieStopy$/, 'Stopa pęknie na całej szerokości'],
  [/^zginanieStopy/, 'Za mało prętów w stopie'],
  [/^zakotwienieStopy/, 'Pręty wyciągną się z betonu'],
  [/^przesuwStopy$/, 'Stopa się przesunie'],
  [/^odrywanieStopy$/, 'Stopa za bardzo się odrywa'],
  [/^rdzen/, 'Stopa będzie się przechylać'],
];
const miejsce = (s: Sprawdzenie): number => { const i = SKUTKI.findIndex(([id]) => id.test(s.id)); return i < 0 ? SKUTKI.length : i; };

export const przekroczone = (sprawdzenia: readonly Sprawdzenie[]): Sprawdzenie[] => sprawdzenia.filter((s) => s.status === 'przekroczone').sort((a, b) => miejsce(a) - miejsce(b) || b.wytezenie - a.wytezenie);

/** Warunki z zapasem. Przepisy konstrukcyjne widać dopiero, gdy trzeba coś zrobić, tak samo jak przy belce. */
export const naLiscie = (sprawdzenia: readonly Sprawdzenie[]): Sprawdzenie[] => sprawdzenia.filter((s) => s.status === 'przekroczone' || (s.status !== 'nieDotyczy' && s.grupa !== 'konstrukcja'));

/** Krótko, bo stoi w zdaniu pod odpowiedzią. */
const KROTKO: readonly [RegExp, string][] = [[/^naprezeniePodStopa$/, 'Nacisk na grunt'], [/^nosnoscSlabszej$/, 'Słabsza warstwa'], [/^nosnosc/, 'Nośność gruntu'], [/^scinanieStopy$/, 'Ścinanie'], [/^odrywanieStopy$/, 'Odrywanie'], [/^rdzen/, 'Rdzeń'], [/^obrotStopy$/, 'Obrót']];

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
  const nazwa = KROTKO.find(([id]) => id.test(naj.id))?.[1] ?? naj.nazwa;

  return { zdanie: 'Stopa spełnia warunki', pod: `Najbliżej granicy jest ${nazwa.charAt(0).toLowerCase()}${nazwa.slice(1)}, ${wykorzystanie(naj.wytezenie)}. ${czegoNieSprawdza(r.wynik.nieObejmuje)}`, zle: null, blad: false };
}

/** Rozdział obliczeń, w którym stoi dany warunek. */
const ROZDZIAL: readonly [RegExp, RozdzialStopy['id']][] = [
  [/^(naprezeniePodStopa|nosnosc)/, 'grunt'], [/^(przesuwStopy|obrotStopy)$/, 'przesuw'], [/^(odrywanieStopy|rdzenStopy|rdzenZeZmiennymi)$/, 'naprezenia'], [/^zakotwienieStopy/, 'zakotwienie'], [/^przebicie/, 'przebicie'], [/^scinanieStopy$/, 'scinanie'],
];
/** Rozstaw, otulina i zbrojenie minimalne dotyczą dolnych prętów. */
export const rozdzialWarunku = (id: string): RozdzialStopy['id'] => ROZDZIAL.find(([wzor]) => wzor.test(id))?.[1] ?? 'zginanie';

export const jestPrzebita = ({ przebicie }: WynikStopy): boolean => (przebicie?.wytezenie ?? 0) > 1;
