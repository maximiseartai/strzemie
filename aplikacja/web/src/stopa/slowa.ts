import { rodzajSprawdzenia, type RodzajSprawdzeniaStopy, type Sprawdzenie, type WynikStopy } from '@strzemie/silnik';
import { wykorzystanie, zJednostka } from '../format.ts';
import { jestPytaniem } from '../powloka/werdykt.ts';
import type { StopaUkladu } from '@strzemie/uklady';

/** To samo zdanie stoi przy współczynnikach w zakładce Norma i przy nośności gruntu w Obliczeniach. */
export const SKAD_WSPOLCZYNNIKI = 'Współczynniki dla gruntu są z tablicy A.5 Eurokodu 7, zestaw R2. Podejście 2* znamy z cytatu z polskiego załącznika, a samego załącznika jeszcze nie otworzyliśmy.';

/** Od najważniejszego: co się stanie ze stopą, gdy ten warunek nie jest spełniony. */
const SKUTKI: Readonly<Record<RodzajSprawdzeniaStopy, string>> = {
  obrotStopy: 'Stopa się przewróci',
  nosnoscWarstwy: 'Słabsza warstwa nie wytrzyma nacisku',
  naprezeniePodStopa: 'Grunt nie wytrzyma nacisku',
  nosnoscZOdplywem: 'Grunt nie wytrzyma nacisku',
  nosnoscBezOdplywu: 'Grunt nie wytrzyma nacisku',
  wyparcieDna: 'Woda wypchnie dno wykopu',
  przebicieStopy: 'Słup przebije stopę',
  przebiciePrzyLicu: 'Słup przebije stopę',
  scinanieStopy: 'Stopa pęknie na całej szerokości',
  zginanieStopy: 'Za mało prętów w stopie',
  zakotwienieStopy: 'Pręty wyciągną się z betonu',
  dociskSlupa: 'Słup zgniecie beton stopy',
  rozszczepienieStopy: 'Słup rozepchnie stopę',
  stykSlupa: 'Stopa nie przejmie sił ze słupa',
  zakotwienieSlupa: 'Pręty słupa wyciągną się ze stopy',
  zakladSlupa: 'Pręty słupa rozjadą się na zakładzie',
  przesuwStopy: 'Stopa się przesunie',
  odrywanieStopy: 'Stopa za bardzo się odrywa',
  osiadanieStopy: 'Stopa osiądzie za bardzo',
  rysyStopy: 'Rysy od spodu będą za szerokie',
  rdzenStopy: 'Stopa będzie się przechylać',
  rdzenZeZmiennymi: 'Stopa będzie się przechylać',
  minimumStopy: 'Stopa nie spełnia przepisów',
  rozstawStopy: 'Stopa nie spełnia przepisów',
  odstepStopy: 'Stopa nie spełnia przepisów',
  otulinaStopy: 'Stopa nie spełnia przepisów',
  srednicaStopy: 'Stopa nie spełnia przepisów',
};

const KOLEJNOSC = Object.values(SKUTKI);

/** Co się stanie ze stopą, gdy ten warunek nie jest spełniony. To samo zdanie mówi o niej strop. */
export const skutek = ({ id }: Pick<Sprawdzenie, 'id'>): string => SKUTKI[rodzajSprawdzenia(id)];

const miejsce = (s: Sprawdzenie): number => KOLEJNOSC.indexOf(skutek(s));

export const przekroczone = (sprawdzenia: readonly Sprawdzenie[]): Sprawdzenie[] => sprawdzenia.filter((s) => s.status === 'przekroczone').sort((a, b) => miejsce(a) - miejsce(b) || b.wytezenie - a.wytezenie);

/** Warunki z zapasem. Przepisy konstrukcyjne widać dopiero, gdy trzeba coś zrobić, tak samo jak przy belce. */
export const naLiscie = (sprawdzenia: readonly Sprawdzenie[]): Sprawdzenie[] => sprawdzenia.filter((s) => s.status === 'przekroczone' || jestPytaniem(s) || (s.status !== 'nieDotyczy' && s.grupa !== 'konstrukcja'));

/** Krótko, bo stoi w zdaniu pod odpowiedzią. */
const KROTKO: Partial<Record<RodzajSprawdzeniaStopy, string>> = {
  naprezeniePodStopa: 'Nacisk na grunt', nosnoscZOdplywem: 'Nośność gruntu', nosnoscBezOdplywu: 'Nośność gruntu', scinanieStopy: 'Ścinanie', odrywanieStopy: 'Odrywanie', rdzenStopy: 'Rdzeń', rdzenZeZmiennymi: 'Rdzeń', obrotStopy: 'Obrót',
};

function oOsiadaniu({ osiadanie }: Pick<WynikStopy, 'osiadanie'>): string {
  if (osiadanie === null || osiadanie.przyjete.length === 0) return '';
  const { s, granica } = osiadanie;

  return s > granica
    ? ` Osiadanie w gruncie z tablic, ${zJednostka(s, 'ugiecie')}, przekracza ${zJednostka(granica, 'ugiecie')}. Wpisz warstwy z badań podłoża.`
    : ` Osiadanie, ${zJednostka(s, 'ugiecie')}, jest dla gruntu z tablic, bo nie podano warstw z badań.`;
}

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
  const { sprawdzenia } = r.wynik;
  const naj = naLiscie(sprawdzenia).filter((s) => s.rosnieZObciazeniem && !jestPytaniem(s)).reduce((a, b) => (b.wytezenie > a.wytezenie ? b : a));
  const nazwa = KROTKO[rodzajSprawdzenia(naj.id)] ?? naj.nazwa;
  const spelnia = sprawdzenia.some(jestPytaniem) ? 'Bez osiadania stopa spełnia warunki' : 'Stopa spełnia warunki';

  return { zdanie: r.pominiete.length > 0 ? `Stopa bez pominiętego obciążenia ma wykorzystanie ${wykorzystanie(naj.wytezenie)}` : spelnia, pod: `Najbliżej granicy jest ${nazwa.charAt(0).toLowerCase()}${nazwa.slice(1)}, ${wykorzystanie(naj.wytezenie)}.${oOsiadaniu(r.wynik)}`, zle: null, blad: false };
}

export const jestPrzebita = ({ przebicie }: WynikStopy): boolean => (przebicie?.wytezenie ?? 0) > 1;

export const SKAD_PRETY_SLUPA: Readonly<Record<WynikStopy['polaczenie']['skadPrety'], string>> = {
  podane: '',
  przykladowe: 'Pręty słupa są przykładowe, bo nikt ich jeszcze nie dobrał.',
  najmniejsze: 'Prętów słupa nikt jeszcze nie dobrał, więc program przyjął najmniejsze, które przenoszą te siły.',
};
