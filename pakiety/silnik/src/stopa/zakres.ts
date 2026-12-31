import { nieDotyczy, sprawdzenie, zeroJedynkowe } from '../sgn/wspolne.ts';
import type { Sprawdzenie } from '../wyniki.ts';
import { bezPowtorzen, OSIADANIE, POLACZENIE_ZE_SLUPEM, SLABSZA_WARSTWA, type NieObejmuje, type CzegoNieObejmuje } from '../zakres.ts';

import type { DaneStopy, KierunekStopy } from './dane.ts';

type RodzajSprawdzeniaPretow = 'zginanieStopy' | 'zakotwienieStopy' | 'minimumStopy' | 'rozstawStopy' | 'odstepStopy';

type RodzajSprawdzeniaBryly = 'naprezeniePodStopa' | 'nosnoscZOdplywem' | 'nosnoscBezOdplywu' | 'nosnoscSlabszej' | 'przesuwStopy' | 'obrotStopy' | 'odrywanieStopy' | 'rdzenStopy' | 'rdzenZeZmiennymi'
  | 'przebicieStopy' | 'przebiciePrzyLicu' | 'scinanieStopy' | 'otulinaStopy' | 'srednicaStopy';

export type IdSprawdzeniaStopy = RodzajSprawdzeniaBryly | `${RodzajSprawdzeniaPretow}-${KierunekStopy}`;

type BezKierunku<Id extends string> = Id extends `${infer Rodzaj}-${KierunekStopy}` ? Rodzaj : Id;

type RodzajSprawdzeniaStopy = BezKierunku<IdSprawdzeniaStopy>;

export interface SprawdzenieStopy extends Sprawdzenie {
  readonly nieObejmuje: readonly NieObejmuje[];
}

const WODA_POD_CISNIENIEM: NieObejmuje = {
  id: 'wodaNapieta', dopelniacz: 'wody pod ciśnieniem', punkt: 'EC7, 2.4.6.1(6)', tresc: 'Wody pod ciśnieniem z głębszej warstwy program nie uwzględnia, a zmniejsza ona opór.',
};

const NIEROWNY_TEREN: NieObejmuje = {
  id: 'nierownyTeren', dopelniacz: 'różnego poziomu terenu po dwóch stronach', tresc: 'Gdy teren z jednej strony leży niżej, podaj głębokość od niższego.',
};

const SKARPA: NieObejmuje = {
  id: 'skarpa', dopelniacz: 'stateczności skarpy', punkt: 'EC7, 6.5.1', tresc: 'Stopy przy skarpie albo wykopie ten warunek nie obejmuje.',
};

const BEZ_ODPLYWU: NieObejmuje = {
  id: 'bezOdplywu', dopelniacz: 'nośności bez odpływu', punkt: 'EC7, zał. D.3', tresc: 'Nie podano wytrzymałości bez odpływu, więc nośność spoistego gruntu zaraz po obciążeniu nie jest sprawdzona.',
};

const SLABSZA_BEZ_ODPLYWU: NieObejmuje = {
  id: 'slabszaBezOdplywu', dopelniacz: 'słabszej warstwy bez odpływu', punkt: 'EC7, zał. D.3', tresc: 'Słabszą warstwę sprawdzono tylko z odpływem, bo nie podano jej wytrzymałości bez odpływu.',
};

const PARCIE_NA_BOK: NieObejmuje = {
  id: 'parcieNaBok', dopelniacz: 'oporu gruntu przed stopą', punkt: 'EC7, 6.5.3(7)', tresc: 'Oporu gruntu przed stopą program nie dolicza, bo ktoś może go kiedyś odkopać.',
};

const ODPOR_LINIOWY: NieObejmuje = {
  id: 'podatnoscStopy', dopelniacz: 'ugięcia samej stopy', punkt: 'EC7, 6.8', tresc: 'Stopa jest przyjęta jako sztywna, więc odpór gruntu zmienia się liniowo.',
};

const ZARYSOWANIE: NieObejmuje = {
  id: 'rysyStopy', dopelniacz: 'rys', punkt: '7.3', tresc: 'Szerokość rys od spodu stopy nie jest sprawdzana.',
};

const slabszaWarstwa = ({ grunt }: Pick<DaneStopy, 'grunt'>): readonly NieObejmuje[] => (grunt.rodzaj === 'parametry' && grunt.slabsza ? [] : [SLABSZA_WARSTWA]);

const podStopa = (dane: DaneStopy): readonly NieObejmuje[] => [...slabszaWarstwa(dane), WODA_POD_CISNIENIEM, NIEROWNY_TEREN, SKARPA];

function zOdplywem(dane: DaneStopy): readonly NieObejmuje[] {
  const { grunt } = dane;

  return grunt.rodzaj === 'parametry' && grunt.c > 0 && grunt.cu === undefined ? [...podStopa(dane), BEZ_ODPLYWU] : podStopa(dane);
}

function naSlabszej({ grunt }: DaneStopy): readonly NieObejmuje[] {
  const spoistaBezCu = grunt.rodzaj === 'parametry' && grunt.slabsza !== undefined && grunt.slabsza.c > 0 && grunt.slabsza.cu === undefined;

  return spoistaBezCu ? [WODA_POD_CISNIENIEM, SLABSZA_BEZ_ODPLYWU] : [WODA_POD_CISNIENIEM];
}

const zawsze = (...lista: readonly NieObejmuje[]) => (): readonly NieObejmuje[] => lista;

const ZAKRES_SPRAWDZENIA: Readonly<Record<RodzajSprawdzeniaStopy, (dane: DaneStopy) => readonly NieObejmuje[]>> = {
  naprezeniePodStopa: podStopa,
  nosnoscZOdplywem: zOdplywem,
  nosnoscBezOdplywu: podStopa,
  nosnoscSlabszej: naSlabszej,
  przesuwStopy: zawsze(PARCIE_NA_BOK),
  obrotStopy: zawsze(PARCIE_NA_BOK),
  odrywanieStopy: zawsze(ODPOR_LINIOWY),
  rdzenStopy: zawsze(ODPOR_LINIOWY),
  rdzenZeZmiennymi: zawsze(ODPOR_LINIOWY),
  zginanieStopy: zawsze(ODPOR_LINIOWY, ZARYSOWANIE),
  zakotwienieStopy: zawsze(ODPOR_LINIOWY),
  przebicieStopy: zawsze(ODPOR_LINIOWY),
  przebiciePrzyLicu: zawsze(ODPOR_LINIOWY, POLACZENIE_ZE_SLUPEM),
  scinanieStopy: zawsze(ODPOR_LINIOWY),
  minimumStopy: zawsze(ZARYSOWANIE),
  rozstawStopy: zawsze(ZARYSOWANIE),
  odstepStopy: zawsze(),
  otulinaStopy: zawsze(),
  srednicaStopy: zawsze(),
};

const PRZED_KIERUNKIEM = /-[LB]$/;

const rodzajSprawdzenia = (id: IdSprawdzeniaStopy): RodzajSprawdzeniaStopy => id.replace(PRZED_KIERUNKIEM, '') as RodzajSprawdzeniaStopy;

type DoOceny<Ocen extends (dane: never) => Sprawdzenie> = Omit<Parameters<Ocen>[0], 'id'> & { readonly id: IdSprawdzeniaStopy };

export function ocenyStopy(stopa: DaneStopy) {
  const zZakresem = (wynik: Sprawdzenie, id: IdSprawdzeniaStopy): SprawdzenieStopy => ({ ...wynik, nieObejmuje: ZAKRES_SPRAWDZENIA[rodzajSprawdzenia(id)](stopa) });

  return {
    sprawdzenie: (dane: DoOceny<typeof sprawdzenie>): SprawdzenieStopy => zZakresem(sprawdzenie(dane), dane.id),
    zeroJedynkowe: (dane: DoOceny<typeof zeroJedynkowe>): SprawdzenieStopy => zZakresem(zeroJedynkowe(dane), dane.id),
    nieDotyczy: (dane: DoOceny<typeof nieDotyczy>): SprawdzenieStopy => zZakresem(nieDotyczy(dane), dane.id),
  };
}

export const zakresStopy = (dane: Pick<DaneStopy, 'grunt'>): CzegoNieObejmuje => [OSIADANIE, ...slabszaWarstwa(dane), POLACZENIE_ZE_SLUPEM];

const GRUNTU: ReadonlySet<string> = new Set<IdSprawdzeniaStopy>(['naprezeniePodStopa', 'nosnoscZOdplywem', 'nosnoscBezOdplywu', 'nosnoscSlabszej']);

export function czegoNieObejmujeNosnosc(sprawdzenia: readonly SprawdzenieStopy[]): string {
  return bezPowtorzen(sprawdzenia.flatMap(({ id, nieObejmuje }) => (GRUNTU.has(id) ? nieObejmuje : []))).map(({ tresc }) => tresc).join(' ');
}
