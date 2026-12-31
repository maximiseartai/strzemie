import { nieDotyczy, sprawdzenie, zeroJedynkowe } from '../sgn/wspolne.ts';
import { zeZrodlem, type ZeZrodlem } from '../normy.ts';
import type { Sprawdzenie } from '../wyniki.ts';
import { bezPowtorzen, OSIADANIE, SLABSZA_WARSTWA, type NieObejmuje, type CzegoNieObejmuje } from '../zakres.ts';

import type { DaneStopy, KierunekStopy } from './dane.ts';
import { numerWarstwyPod, podlozeStopy } from './podloze.ts';
import { GRUNTY } from './profil.ts';
import { warstwyGlebiej } from './slabsza.ts';

type RodzajSprawdzeniaPretow = 'zginanieStopy' | 'zakotwienieStopy' | 'minimumStopy' | 'rozstawStopy' | 'odstepStopy';

type RodzajSprawdzeniaPolaczenia = 'dociskSlupa' | 'rozszczepienieStopy' | 'stykSlupa' | 'zakotwienieSlupa' | 'zakladSlupa';

type RodzajSprawdzeniaBryly = 'naprezeniePodStopa' | 'nosnoscZOdplywem' | 'nosnoscBezOdplywu' | 'wyparcieDna' | 'osiadanieStopy' | 'przesuwStopy' | 'obrotStopy' | 'odrywanieStopy' | 'rdzenStopy' | 'rdzenZeZmiennymi'
  | 'przebicieStopy' | 'przebiciePrzyLicu' | 'scinanieStopy' | 'otulinaStopy' | 'srednicaStopy' | RodzajSprawdzeniaPolaczenia;

export type IdSprawdzeniaStopy = RodzajSprawdzeniaBryly | `${RodzajSprawdzeniaPretow}-${KierunekStopy}` | `nosnoscWarstwy-${number}`;

type BezKoncowki<Id extends string> = Id extends `${infer Rodzaj}-${KierunekStopy | number}` ? Rodzaj : Id;

export type RodzajSprawdzeniaStopy = BezKoncowki<IdSprawdzeniaStopy>;

interface ZZakresem extends Sprawdzenie {
  readonly nieObejmuje: readonly NieObejmuje[];
}

export type SprawdzenieStopy = ZeZrodlem<ZZakresem>;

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

const WARSTWA_BEZ_ODPLYWU: NieObejmuje = {
  id: 'warstwaBezOdplywu', dopelniacz: 'głębszych warstw bez odpływu', punkt: 'EC7, zał. D.3', tresc: 'Spoistą warstwę głębiej sprawdzono tylko z odpływem, bo nie podano jej wytrzymałości bez odpływu.',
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

const POZA_ZASIEGIEM: NieObejmuje = {
  id: 'pozaZasiegiem', dopelniacz: 'warstw głębiej niż dwie szerokości stopy', tresc: 'Warstw głębiej niż dwie szerokości stopy pod spodem się nie sprawdza. To zasada z zajęć.',
};

const ROZNICA_OSIADAN: NieObejmuje = {
  id: 'roznicaOsiadan', dopelniacz: 'różnicy osiadań', punkt: 'EC7, 6.6.2(13), (15)', tresc: 'Sąsiednie stopy mogą osiąść inaczej, a stopa z momentem także się przechyli.',
};

const SASIEDNIE_STOPY: NieObejmuje = {
  id: 'sasiednieStopy', dopelniacz: 'nacisku sąsiednich stóp', punkt: 'EC7, 6.6.1(8)', tresc: 'Sąsiednie stopy i nasypy też ściskają ten grunt, a program ich nie dolicza.',
};

const PELZANIE: NieObejmuje = {
  id: 'pelzanieGruntu', dopelniacz: 'osiadania od pełzania', punkt: 'EC7, 6.6.2(4)', tresc: 'Torf i namuł osiadają jeszcze przez lata, a tej części program nie liczy.',
};

const TARCIE_KORKA: NieObejmuje = {
  id: 'tarcieKorka', dopelniacz: 'tarcia na ścianach wykopu', punkt: 'EC7, 10.2(2)', tresc: 'Tarcia, które też trzyma dno wykopu, program nie dolicza.',
};

export const znaGlebiej = (grunt: DaneStopy['grunt']): boolean => grunt.rodzaj === 'profil' || (grunt.rodzaj === 'parametry' && grunt.slabsza !== undefined);

export function bezCuPodStopa(dane: DaneStopy): boolean {
  const podloze = podlozeStopy(dane);
  const warstwa = podloze?.warstwy[numerWarstwyPod(podloze, dane.stopa.glebokosc)];

  return warstwa !== undefined && warstwa.spoista && warstwa.cu === undefined;
}

const slabszaWarstwa = ({ grunt }: Pick<DaneStopy, 'grunt'>): readonly NieObejmuje[] => (znaGlebiej(grunt) ? [] : [SLABSZA_WARSTWA]);

const wodaPodCisnieniem = ({ grunt }: DaneStopy): readonly NieObejmuje[] => (grunt.rodzaj === 'profil' ? [] : [WODA_POD_CISNIENIEM]);

function pozaZasiegiem(dane: DaneStopy): readonly NieObejmuje[] {
  const podloze = podlozeStopy(dane);

  return podloze !== null && warstwyGlebiej(dane, podloze).pozaZasiegiem.length > 0 ? [POZA_ZASIEGIEM] : [];
}

const podStopa = (dane: DaneStopy): readonly NieObejmuje[] => [...slabszaWarstwa(dane), ...pozaZasiegiem(dane), ...wodaPodCisnieniem(dane), NIEROWNY_TEREN, SKARPA];

const zOdplywem = (dane: DaneStopy): readonly NieObejmuje[] => (bezCuPodStopa(dane) ? [...podStopa(dane), BEZ_ODPLYWU] : podStopa(dane));

function naWarstwie(dane: DaneStopy): readonly NieObejmuje[] {
  const podloze = podlozeStopy(dane)!;
  const spoistaBezCu = warstwyGlebiej(dane, podloze).sprawdzane.some((nr) => podloze.warstwy[nr]!.spoista && podloze.warstwy[nr]!.cu === undefined);

  return [...wodaPodCisnieniem(dane), ...(spoistaBezCu ? [WARSTWA_BEZ_ODPLYWU] : [])];
}

function osiadania(dane: DaneStopy): readonly NieObejmuje[] {
  const organiczne = podlozeStopy(dane)!.warstwy.some(({ rodzaj }) => rodzaj !== null && GRUNTY[rodzaj].grupa === 'organiczny');

  return [ROZNICA_OSIADAN, SASIEDNIE_STOPY, ...(organiczne ? [PELZANIE] : [])];
}

const zawsze = (...lista: readonly NieObejmuje[]) => (): readonly NieObejmuje[] => lista;

const ZAKRES_SPRAWDZENIA: Readonly<Record<RodzajSprawdzeniaStopy, (dane: DaneStopy) => readonly NieObejmuje[]>> = {
  naprezeniePodStopa: podStopa,
  nosnoscZOdplywem: zOdplywem,
  nosnoscBezOdplywu: podStopa,
  nosnoscWarstwy: naWarstwie,
  wyparcieDna: zawsze(TARCIE_KORKA),
  osiadanieStopy: osiadania,
  przesuwStopy: zawsze(PARCIE_NA_BOK),
  obrotStopy: zawsze(PARCIE_NA_BOK),
  odrywanieStopy: zawsze(ODPOR_LINIOWY),
  rdzenStopy: zawsze(ODPOR_LINIOWY),
  rdzenZeZmiennymi: zawsze(ODPOR_LINIOWY),
  zginanieStopy: zawsze(ODPOR_LINIOWY, ZARYSOWANIE),
  zakotwienieStopy: zawsze(ODPOR_LINIOWY),
  przebicieStopy: zawsze(ODPOR_LINIOWY),
  przebiciePrzyLicu: zawsze(ODPOR_LINIOWY),
  scinanieStopy: zawsze(ODPOR_LINIOWY),
  minimumStopy: zawsze(ZARYSOWANIE),
  rozstawStopy: zawsze(ZARYSOWANIE),
  odstepStopy: zawsze(),
  otulinaStopy: zawsze(),
  srednicaStopy: zawsze(),
  dociskSlupa: zawsze(),
  rozszczepienieStopy: zawsze(),
  stykSlupa: zawsze(),
  zakotwienieSlupa: zawsze(),
  zakladSlupa: zawsze(),
};

const KONCOWKA = /-(?:[LB]|\d+)$/;

export const rodzajSprawdzenia = (id: string): RodzajSprawdzeniaStopy => id.replace(KONCOWKA, '') as RodzajSprawdzeniaStopy;

type DoOceny<Ocen extends (dane: never) => Sprawdzenie> = Omit<Parameters<Ocen>[0], 'id'> & { readonly id: IdSprawdzeniaStopy };

export function ocenyStopy(stopa: DaneStopy) {
  const zZakresem = (wynik: Sprawdzenie, id: IdSprawdzeniaStopy): SprawdzenieStopy => zeZrodlem('EC2-1-1:2008', { ...wynik, nieObejmuje: ZAKRES_SPRAWDZENIA[rodzajSprawdzenia(id)](stopa) });

  return {
    sprawdzenie: (dane: DoOceny<typeof sprawdzenie>): SprawdzenieStopy => zZakresem(sprawdzenie(dane), dane.id),
    zeroJedynkowe: (dane: DoOceny<typeof zeroJedynkowe>): SprawdzenieStopy => zZakresem(zeroJedynkowe(dane), dane.id),
    nieDotyczy: (dane: DoOceny<typeof nieDotyczy>): SprawdzenieStopy => zZakresem(nieDotyczy(dane), dane.id),
  };
}

export const zakresStopy = (dane: Pick<DaneStopy, 'grunt'>, zOsiadaniem = false): CzegoNieObejmuje => [zOsiadaniem ? ROZNICA_OSIADAN : OSIADANIE, ...slabszaWarstwa(dane)];

const NOSNOSC_GRUNTU: ReadonlySet<RodzajSprawdzeniaStopy> = new Set(['naprezeniePodStopa', 'nosnoscZOdplywem', 'nosnoscBezOdplywu', 'wyparcieDna']);

const zdania = (sprawdzenia: readonly SprawdzenieStopy[], ktore: (rodzaj: RodzajSprawdzeniaStopy) => boolean): string => bezPowtorzen(sprawdzenia.flatMap(({ id, nieObejmuje }) => (ktore(rodzajSprawdzenia(id)) ? nieObejmuje : []))).map(({ tresc }) => tresc).join(' ');

export const czegoNieObejmujeNosnosc = (sprawdzenia: readonly SprawdzenieStopy[]): string => zdania(sprawdzenia, (rodzaj) => NOSNOSC_GRUNTU.has(rodzaj));

export const czegoNieObejmuje = (sprawdzenia: readonly SprawdzenieStopy[], szukany: RodzajSprawdzeniaStopy): string => zdania(sprawdzenia, (rodzaj) => rodzaj === szukany);
