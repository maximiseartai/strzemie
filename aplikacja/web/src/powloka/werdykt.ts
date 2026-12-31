/** Jedna odpowiedź na pytanie, czy belka wytrzyma, i lista warunków, z których wynika. */
import { czyPozar, type Projekt, type Sprawdzenie, type Uwaga, type Zapas } from '@strzemie/silnik';
import { liczba, NAZWA_STANU, wykorzystanie } from '../format.ts';
import { gdzie } from './dzialania.ts';
import { wymagane } from '@strzemie/silnik/krotki';

export interface Odpowiedz {
  zdanie: string;
  /** Najważniejszy przekroczony warunek. null = wszystkie spełnione. */
  przekroczony: Sprawdzenie | null;
}

/**
 * Co się stanie z belką, gdy warunek nie jest spełniony. „Nie wytrzyma” mówimy tylko wtedy, gdy zniszczy się przekrój albo wyrwą się pręty.
 * Gdy metoda belkowa nie pasuje do elementu, żadna z policzonych nośności nic nie znaczy, więc nie wiadomo, czy wytrzyma.
 */
type Skutek = 'niePoliczymy' | 'nieWytrzyma' | 'zawiedzieWOgniu' | 'oderwieSie' | 'przeszkadza' | 'niezgodna';

/** Najpierw to, co podważa resztę wyników, potem zniszczenie bez ognia i w ogniu, użytkowanie i na końcu przepisy. */
const WAGA: Record<Skutek, number> = { niePoliczymy: 5, nieWytrzyma: 4, zawiedzieWOgniu: 3, oderwieSie: 2, przeszkadza: 1, niezgodna: 0 };

function skutek(s: Sprawdzenie): Skutek {
  if (/^(granicaBelki|smukloscBoczna)$/.test(s.id)) return 'niePoliczymy';
  if (s.id === 'odrywanie') return 'oderwieSie';
  if (czyPozar(s.id)) return 'zawiedzieWOgniu';
  // Silnik trzyma to wśród warunków konstrukcyjnych, ale pręty, których nic nie trzyma nad podporą, po prostu się wysuną.
  if (s.id === 'zakotwienieNaPodporze' || s.grupa === 'nosnosc') return 'nieWytrzyma';
  return s.grupa === 'uzytkowalnosc' ? 'przeszkadza' : 'niezgodna';
}

/** Przekroczony warunek, przy którym pozostałe wyniki nic nie znaczą. Na listach stoi pierwszy. */
export const podwazaReszte = (s: Sprawdzenie): boolean => s.status === 'przekroczone' && skutek(s) === 'niePoliczymy';

/** Belka, która się nie zniszczy, ale komuś będzie przeszkadzać. */
const ALE: readonly [RegExp, string][] = [
  [/^sgu-ugiecie/, 'za bardzo się ugnie'],
  [/^sgu-przyrost/, 'ścianki mogą popękać'],
  [/^sgu-(rysa|as-min|boki)/, 'rysy będą za szerokie'],
  [/^sgu-(beton|stal)/, 'naprężenia są za duże'],
];

export const zapasSlowami = (m: number): string =>
  (m >= 3 ? `${liczba(m, 'wymiar')}-krotny zapas` : m >= 1 ? `zapas ${wykorzystanie(m - 1)}` : `brakuje ${wykorzystanie(1 - m)}`);

/** Ścinanie bez prętów podłużnych jest nieskończone, ale to skutek ich braku. O przyczynie mówi zginanie. */
const BEZ_POMINIETEGO = 'Belka bez pominiętego obciążenia';

const jakBardzo = (s: Sprawdzenie): number => (s.id === 'scinanie' && s.granica === 0 ? 1 : s.wytezenie);

/**
 * Tablica pożarowa to druga droga do tej samej odpowiedzi. Silnik zgłasza ją jako przekroczoną tylko razem z obliczeniem,
 * a ono podaje minuty i miejsce, więc o belce mówi obliczenie.
 */
const powtarza = (s: Sprawdzenie): boolean => s.id === 'pozar-tablica' && s.status === 'przekroczone';

/** Przekroczone warunki od najważniejszego. */
export const przekroczone = (sprawdzenia: readonly Sprawdzenie[]): Sprawdzenie[] => sprawdzenia
  .filter((s) => s.status === 'przekroczone' && !powtarza(s))
  .sort((a, b) => WAGA[skutek(b)] - WAGA[skutek(a)] || (jakBardzo(a) === jakBardzo(b) ? 0 : jakBardzo(b) - jakBardzo(a)));

/** To, co bada próba do zniszczenia. O prętach wyrwanych z podpory, docisku i pożarze nic nie wie. */
const BADANE = /^(zginanie|scinanie|skrecanie|scinanieISkrecanie)$/;

/**
 * `niePeka` = próba na średnich wytrzymałościach mówi, że belka uniesie obecne obciążenie. `bezZapasu` zostawia samo „spełnia normę”: obok próby,
 * która mówi, ile razy więcej belka uniosła naprawdę, zapas z normy wyglądałby na drugą odpowiedź na to samo pytanie.
 */
export function odpowiedz(
  { sprawdzenia, zapas, pominiete, niePeka = false, bezZapasu = false }: { sprawdzenia: readonly Sprawdzenie[]; zapas: Pick<Zapas, 'mnoznik'>; pominiete: readonly Uwaga[] | undefined; niePeka?: boolean; bezZapasu?: boolean },
): Odpowiedz {
  const niepelne = pominiete !== undefined && pominiete.length > 0;
  const przekroczoneWarunki = przekroczone(sprawdzenia);
  const [przekroczony = null] = przekroczoneWarunki;

  if (!przekroczony && niepelne) return { zdanie: Number.isFinite(zapas.mnoznik) ? `${BEZ_POMINIETEGO} ma ${zapasSlowami(Math.max(1, zapas.mnoznik))}` : 'Belka nie ma policzonego obciążenia', przekroczony };

  if (!przekroczony) return { zdanie: !Number.isFinite(zapas.mnoznik) ? 'Belka nie jest obciążona' : bezZapasu ? 'Belka spełnia normę' : `Belka wytrzyma, ${zapasSlowami(zapas.mnoznik)}`, przekroczony };
  const zdanie = ((): string => {
    switch (skutek(przekroczony)) {
      case 'niePoliczymy': return 'Tą metodą nie da się jej policzyć';
      // Norma ma zapas na słabszy beton i większe obciążenie, więc belka, która jej nie spełnia, zwykle jeszcze nie pęka.
      case 'nieWytrzyma': return niePeka && przekroczoneWarunki.every((s) => WAGA[skutek(s)] < WAGA.zawiedzieWOgniu || BADANE.test(s.id))
        ? 'Belka nie spełnia normy, choć by nie pękła' : 'Belka nie wytrzyma';
      case 'zawiedzieWOgniu': return `Belka nie wytrzyma ${przekroczony.granica} minut pożaru`;
      case 'oderwieSie': return 'Belka oderwie się od podpory';
      case 'przeszkadza': return `Belka wytrzyma, ale ${ALE.find(([id]) => id.test(przekroczony.id))?.[1] ?? 'nie spełnia normy'}`;
      case 'niezgodna': return 'Belka wytrzyma, ale nie spełnia normy';
    }
  })();

  return { zdanie: niepelne ? zdanie.replace(/^Belka(?= wytrzyma, ale)/, BEZ_POMINIETEGO) : zdanie, przekroczony };
}

/** To samo zdanie o pręcie konstrukcji albo elemencie stropu. „Rygiel BC” jest rodzaju męskiego, „żebro” nijakiego, a „płyta” żeńskiego, tak jak „belka”. */
export function oPrecie(zdanie: string, nazwa: string): string {
  const onim = zdanie.replace(/^Belka(?= )/, nazwa);
  const [pierwsze = ''] = nazwa.split(' ');
  if (/a$/i.test(pierwsze)) return onim;
  const [pekl, obciazony] = /o$/i.test(pierwsze) ? ['pękło', 'obciążone'] : ['pękł', 'obciążony'];
  return onim.replace(/pękła$/, pekl).replace(/obciążona$/, obciazony).replace('się jej ', 'się go ');
}

/** To samo zdanie obok nazwy belki, więc bez jej powtarzania. */
export function krotko(zdanie: string): string {
  const bez = zdanie.replace(/^Belka /, '').replace(/, choć .*$/, '');
  return bez.charAt(0).toLocaleUpperCase('pl') + bez.slice(1);
}

/** Co dokładnie znaczy zapas: które obciążenia rosną, o ile i co wyczerpie się pierwsze. null = nie ma o czym mówić. */
export function opisZapasu({ mnoznik, przyczyna: id, x }: Zapas, p: Projekt, sprawdzenia: readonly Sprawdzenie[]): string | null {
  const s = sprawdzenia.find((q) => q.id === id);
  if (!s || mnoznik < 1 || !Number.isFinite(mnoznik)) return null;
  const poza = sprawdzenia.some((q) => q.grupa === 'uzytkowalnosc' && q.status !== 'nieDotyczy' && q.wytezenie * mnoznik > 1);
  const ciezar = p.ciezarWlasny ? ' razem z ciężarem belki' : '';
  const przesla = new Set([0, ...p.belka.podpory.map((q) => q.x), p.belka.dlugosc]).size - 1;
  const zmienne = p.obciazenia.some((o) => o.dzialanie !== 'G');
  const uklad = przesla > 1 && zmienne && p.parametry.szachownica ? ', a zmienne stać na najgorszych przęsłach' : '';
  const nazwa = s.nazwa.charAt(0).toLowerCase() + s.nazwa.slice(1);
  // „Docisk nad podporą” ma już miejsce w nazwie, brakuje tylko litery.
  const co = nazwa.endsWith('nad podporą') ? nazwa.replace(/nad podporą$/, gdzie(x, p)) : `${nazwa} ${gdzie(x, p)}`.trim();
  return `${p.pozar ? 'Bez pożaru wszystkie' : 'Wszystkie'} obciążenia${ciezar} mogą naraz wzrosnąć o ${wykorzystanie(mnoznik - 1)}${uklad}. Potem wyczerpie się ${co}.${poza ? ' Rys i ugięcia ten zapas nie obejmuje.' : ''}`;
}

// ---------------------------------------------------------------- lista warunków

/** Pytania o belkę. Gdy na jedno odpowiada kilka sprawdzeń, na liście stoi najgorsze z nich. */
const PYTANIA: readonly { nazwa: string; pasuje: RegExp }[] = [
  { nazwa: 'Zginanie', pasuje: /^zginanie$/ },
  { nazwa: 'Ścinanie', pasuje: /^scinanie$/ },
  { nazwa: 'Skręcanie', pasuje: /^skrecanie$/ },
  { nazwa: 'Ścinanie i skręcanie', pasuje: /^scinanieISkrecanie$/ },
  { nazwa: 'Naprężenia', pasuje: /^sgu-(beton|stal)/ },
  { nazwa: 'Rysy', pasuje: /^sgu-(rysa|as-min|boki)/ },
  { nazwa: 'Ugięcie', pasuje: /^sgu-(ugiecie|smuklosc)/ },
  { nazwa: 'Ugięcie po wykonaniu ścianek', pasuje: /^sgu-przyrost/ },
  { nazwa: 'Pożar', pasuje: /^pozar-/ },
];

/** Nazwa warunku bez numeru przęsła, taka sama na liście, w tabeli i w zdaniu. */
export const nazwaPytania = (s: Sprawdzenie): string => PYTANIA.find((q) => q.pasuje.test(s.id))?.nazwa ?? wymagane(s.nazwa.split(',')[0], 'nazwa');

const nazwaWZdaniu = ({ nazwa }: Sprawdzenie): string => `${nazwa.charAt(0).toLowerCase()}${nazwa.slice(1)}`;

export const naGranicySlowami = (s: Sprawdzenie | null): string[] => (s ? [`na granicy: ${nazwaWZdaniu(s)}, ${wykorzystanie(s.wytezenie)}`] : []);

export const nieSpelniaSlowami = (s: Sprawdzenie | null): string[] => (s ? [`nie spełnia: ${nazwaWZdaniu(s)}`] : []);

/** Nazwa z numerem przęsła, dla obliczeń. Silnik mówi o przyroście, a na liście i w notce ten sam warunek nazywa się po tym, czego pilnuje. */
export const nazwaWarunku = (s: Sprawdzenie): string => s.nazwa.replace(/^Przyrost ugięcia/, 'Ugięcie po wykonaniu ścianek');

/** Spełnione tylko pod warunkiem, który trzeba przenieść na rysunek, na przykład po zagięciu prętów. */
export const zWarunkiem = (s: Sprawdzenie): boolean => s.status === 'blisko' && s.wytezenie <= 0.9;

/**
 * Warunek zależy od czegoś, czego użytkownik nie podał, na przykład od tego, czy na belce staną ścianki. Silnik nie ocenia wtedy belki,
 * tylko pyta, więc warunek nie jest czerwony, ale nie może też zniknąć.
 */
export const jestPytaniem = (s: Sprawdzenie): boolean => s.przyjete !== undefined && s.wytezenie > 1;

/** Warunek, który trzeba pokazać: dotyczy belki albo czeka na odpowiedź. To samo na liście, w obliczeniach i w notce. */
export const widoczny = (s: Sprawdzenie): boolean => s.status !== 'nieDotyczy' || jestPytaniem(s);

/** Przy takim warunku samo opisanie liczb nie wystarcza, więc obok stoi całe zdanie silnika. */
export const wymagaZdania = (s: Sprawdzenie): boolean => s.status === 'przekroczone' || zWarunkiem(s) || jestPytaniem(s);

const NAZWA_OCENY: Record<Sprawdzenie['status'], string> = { spelnione: NAZWA_STANU.ok, blisko: NAZWA_STANU.blisko, przekroczone: NAZWA_STANU.zle, nieDotyczy: '' };
export const nazwaOceny = (s: Sprawdzenie): string => (jestPytaniem(s) ? 'Pytanie' : NAZWA_OCENY[s.status]);

/** Pytania „czy tak wolno liczyć” i przepisy konstrukcyjne nie mają zapasu, więc widać je dopiero, gdy trzeba coś zrobić. */
const milczyGdySpelnione = (s: Sprawdzenie): boolean => s.grupa === 'konstrukcja' || /^(granicaBelki|smukloscBoczna)$/.test(s.id);

/**
 * Warunki, które dotyczą tej belki. Lista powstaje z wyniku silnika: nowe sprawdzenie nośności lub użytkowania pojawia się
 * samo, pod własną nazwą. `ile` to liczba sprawdzeń, z których pokazane jest najgorsze.
 */
export function warunkiBelki(sprawdzenia: readonly Sprawdzenie[]): (Sprawdzenie & { ile: number })[] {
  const dotycza = sprawdzenia.filter((s) => widoczny(s) && !Number.isNaN(s.wytezenie) && !powtarza(s));
  const najgorszy = (lista: readonly Sprawdzenie[]) => lista.reduce((a, b) => (b.wytezenie > a.wytezenie ? b : a));
  const pytania = PYTANIA.flatMap(({ nazwa, pasuje }) => {
    const pasujace = dotycza.filter((s) => pasuje.test(s.id));
    return pasujace.length === 0 ? [] : [{ ...najgorszy(pasujace), nazwa, ile: pasujace.length }];
  });
  const pozostale = dotycza
    .filter((s) => !PYTANIA.some((q) => q.pasuje.test(s.id)) && (!milczyGdySpelnione(s) || s.status === 'przekroczone' || zWarunkiem(s)))
    .map((s) => ({ ...s, ile: 1 }));
  // Zdanie pod wierszem rozdzielałoby liczby, które porównuje się wzrokiem, więc takie wiersze stoją na końcu.
  const miejsce = (s: Sprawdzenie) => (podwazaReszte(s) ? 0 : wymagaZdania(s) && s.status !== 'przekroczone' ? 2 : 1);
  return [...pytania, ...pozostale].sort((a, b) => miejsce(a) - miejsce(b));
}
