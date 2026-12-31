export interface NieObejmuje {
  readonly id: string;
  readonly dopelniacz: string;
  readonly tresc: string;
  readonly punkt?: string;
}

export type CzegoNieObejmuje = readonly [NieObejmuje, ...NieObejmuje[]];

export type SprawdzanyElement = 'plyta' | 'belka' | 'slup' | 'stopa' | 'belkaStalowa';

export type KazdyMaZakres<Rodzaj extends SprawdzanyElement> = Rodzaj;

export const OSIADANIE: NieObejmuje = {
  id: 'osiadanie', dopelniacz: 'osiadania', punkt: 'EC7, 6.6.2', tresc: 'Warstwa pod stopą nie ma modułu M₀ i nie ma go w tablicach. Wpisz go, a program policzy osiadanie.',
};

export const ROZNICA_OSIADAN: NieObejmuje = {
  id: 'roznicaOsiadan', dopelniacz: 'różnicy osiadań', punkt: 'EC7, 6.6.2(13), (15)', tresc: 'Sąsiednie stopy mogą osiąść inaczej, a stopa z momentem także się przechyli.',
};

export const SLABSZA_WARSTWA: NieObejmuje = {
  id: 'slabszaWarstwa', dopelniacz: 'słabszej warstwy głębiej', punkt: 'EC7, 6.5.2.2(5)', tresc: 'Głębiej jest przyjęty taki sam grunt jak pod stopą. Słabszy może zdecydować o wymiarach, więc gdy tam leży, wpisz warstwy.',
};

const POZAR_SLUPA: NieObejmuje = { id: 'pozarSlupa', dopelniacz: 'pożaru', punkt: 'PN-EN 1992-1-2', tresc: 'Nie wybrano klasy odporności ogniowej, więc pożar nie jest sprawdzony.' };

export const ZAKRES_ELEMENTU: Readonly<Record<Exclude<SprawdzanyElement, 'slup'>, CzegoNieObejmuje>> = {
  plyta: [
    { id: 'pretyNadZebrem', dopelniacz: 'prętów górnych nad żebrem wzdłuż pasma', punkt: '9.3.1.3, 9.3.1.4', tresc: 'Pręty górne nad belką biegnącą wzdłuż pasma, w narożach i przy swobodnej krawędzi trzeba dodać osobno.' },
    { id: 'obciazenieMiejscowe', dopelniacz: 'obciążeń stojących w jednym miejscu', tresc: 'Pasmo płyty jest obciążone tak samo na całej szerokości, więc ściany działowe i maszyny trzeba sprawdzić osobno.' },
  ],
  belka: [
    { id: 'ugieciePodpor', dopelniacz: 'ugięcia elementów, na których leży', tresc: 'Podpory uginają się tylko wtedy, gdy ktoś poda ich sztywność albo osiadanie.' },
  ],
  stopa: [ROZNICA_OSIADAN],
  belkaStalowa: [
    { id: 'polaczeniaStali', dopelniacz: 'połączeń', punkt: 'PN-EN 1993-1-8', tresc: 'Śrub, spoin i blach, którymi belka trzyma się podciągu albo słupa, nikt tu nie liczy.' },
    { id: 'montaz', dopelniacz: 'montażu', tresc: 'Dopóki beton płyty nie zwiąże, górnego pasa nic nie trzyma. Ten czas trzeba sprawdzić osobno.' },
  ],
};

export const zakresSlupa = (zPozarem: boolean): readonly NieObejmuje[] => (zPozarem ? [] : [POZAR_SLUPA]);

function wyliczenie(rzeczy: readonly string[]): string {
  return rzeczy.length < 2 ? rzeczy.join('') : `${rzeczy.slice(0, -1).join(', ')} ani ${rzeczy.at(-1)}`;
}

export const czegoNieSprawdza = (zakres: readonly NieObejmuje[]): string => (zakres.length === 0 ? '' : `Program nie sprawdza ${wyliczenie(zakres.map(({ dopelniacz }) => dopelniacz))}.`);

export function bezPowtorzen(lista: readonly NieObejmuje[]): NieObejmuje[] {
  return [...new Map(lista.map((rzecz) => [rzecz.id, rzecz])).values()];
}
