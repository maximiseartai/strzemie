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
  id: 'osiadanie', dopelniacz: 'osiadania', punkt: 'EC7, 6.6.2', tresc: 'Nie wiadomo, ile stopa osiądzie i czy równo z sąsiednimi.',
};

export const SLABSZA_WARSTWA: NieObejmuje = {
  id: 'slabszaWarstwa', dopelniacz: 'słabszej warstwy głębiej', punkt: 'EC7, 6.5.2.2(5)', tresc: 'Sprawdzona jest tylko warstwa pod stopą. Słabsza głębiej może zdecydować o wymiarach.',
};

export const POLACZENIE_ZE_SLUPEM: NieObejmuje = {
  id: 'polaczenieZeSlupem', dopelniacz: 'połączenia ze słupem', punkt: '6.7, 8.7', tresc: 'Docisku słupa do stopy i zakładu prętów słupa z prętami wypuszczonymi ze stopy nikt tu nie liczy.',
};

export const DOCISK_SLUPA: NieObejmuje = { id: 'dociskSlupa', dopelniacz: 'docisku słupa', punkt: '6.7', tresc: 'Docisku słupa do stopy nikt tu nie liczy.' };

export const ZAKOTWIENIE_W_STOPIE: NieObejmuje = {
  id: 'zakotwienieWStopie', dopelniacz: 'zakotwienia w stopie', punkt: '8.4, 8.7', tresc: 'Zakotwienia prętów słupa w stopie i ich zakładu z prętami wypuszczonymi ze stopy nikt tu nie liczy.',
};

const RYSY_SLUPA: NieObejmuje = { id: 'rysySlupa', dopelniacz: 'rys', punkt: '7.3', tresc: 'Szerokość rys w słupie nie jest sprawdzana.' };

const POZAR_SLUPA: NieObejmuje = { id: 'pozarSlupa', dopelniacz: 'pożaru', punkt: 'PN-EN 1992-1-2', tresc: 'Nie wybrano klasy odporności ogniowej, więc pożar nie jest sprawdzony.' };

export const ZAKRES_ELEMENTU: Readonly<Record<SprawdzanyElement, CzegoNieObejmuje>> = {
  plyta: [
    { id: 'pretyNadZebrem', dopelniacz: 'prętów górnych nad żebrem wzdłuż pasma', punkt: '9.3.1.3, 9.3.1.4', tresc: 'Pręty górne nad belką biegnącą wzdłuż pasma, w narożach i przy swobodnej krawędzi trzeba dodać osobno.' },
    { id: 'obciazenieMiejscowe', dopelniacz: 'obciążeń stojących w jednym miejscu', tresc: 'Pasmo płyty jest obciążone tak samo na całej szerokości, więc ściany działowe i maszyny trzeba sprawdzić osobno.' },
  ],
  belka: [
    { id: 'ugieciePodpor', dopelniacz: 'ugięcia elementów, na których leży', tresc: 'Podpory uginają się tylko wtedy, gdy ktoś poda ich sztywność albo osiadanie.' },
  ],
  slup: [
    RYSY_SLUPA,
    ZAKOTWIENIE_W_STOPIE,
  ],
  stopa: [OSIADANIE, SLABSZA_WARSTWA, POLACZENIE_ZE_SLUPEM],
  belkaStalowa: [
    { id: 'polaczeniaStali', dopelniacz: 'połączeń', punkt: 'PN-EN 1993-1-8', tresc: 'Śrub, spoin i blach, którymi belka trzyma się podciągu albo słupa, nikt tu nie liczy.' },
    { id: 'srodnikNadPodpora', dopelniacz: 'środnika nad podporą', punkt: 'PN-EN 1993-1-5, 6', tresc: 'Nacisk podpory może zgnieść albo wybrzuszyć środnik. Tego program nie sprawdza.' },
    { id: 'drganiaStropu', dopelniacz: 'drgań stropu', punkt: 'PN-EN 1993-1-1, NA.24', tresc: 'Długie i lekkie stropy drżą pod krokami, a tego program nie sprawdza.' },
    { id: 'montaz', dopelniacz: 'montażu', tresc: 'Dopóki beton płyty nie zwiąże, górnego pasa nic nie trzyma. Ten czas trzeba sprawdzić osobno.' },
  ],
};

export const zakresSlupa = (zPozarem: boolean): CzegoNieObejmuje => (zPozarem ? ZAKRES_ELEMENTU.slup : [POZAR_SLUPA, ...ZAKRES_ELEMENTU.slup]);

function wyliczenie(rzeczy: readonly string[]): string {
  return rzeczy.length < 2 ? rzeczy.join('') : `${rzeczy.slice(0, -1).join(', ')} ani ${rzeczy.at(-1)}`;
}

export const czegoNieSprawdza = (zakres: CzegoNieObejmuje): string => `Program nie sprawdza ${wyliczenie(zakres.map(({ dopelniacz }) => dopelniacz))}.`;

export function bezPowtorzen(lista: readonly NieObejmuje[]): NieObejmuje[] {
  return [...new Map(lista.map((rzecz) => [rzecz.id, rzecz])).values()];
}
