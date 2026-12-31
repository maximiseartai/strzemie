import { pl, wGore } from '../sgn/wspolne.ts';

import type { DaneStopy } from './dane.ts';
import type { KombinacjaStopy } from './obciazenia.ts';
import { naProstoWStopie } from './przekroje.ts';
import {
  dobierzStrzemionaStartowe, NACISK_GRUNTU_BEZ_STRZEMION_MPA, polaczenieSlupa, poleStrzemionStartowych, przygotujSlup, przyjetySlup,
  type DociskSlupa, type Rozszczepienie, type SlupNaStopie, type StrzemionaStartowe, type StykSlupa, type ZakladPretaSlupa, type ZakotwieniePretaSlupa,
} from './slup-na-stopie.ts';
import type { ocenyStopy, SprawdzenieStopy } from './zakres.ts';

type WKombinacji<T> = T & { readonly kombinacja: number };

export interface WynikPolaczenia {
  readonly slup: SlupNaStopie;
  readonly skadPrety: 'podane' | 'przykladowe' | 'najmniejsze';
  readonly strzemiona: StrzemionaStartowe;
  readonly docisk: WKombinacji<DociskSlupa> | null;
  readonly rozszczepienie: WKombinacji<Rozszczepienie> | null;
  readonly styk: WKombinacji<StykSlupa>;
  readonly zakotwienie: WKombinacji<ZakotwieniePretaSlupa>;
  readonly zaklad: WKombinacji<ZakladPretaSlupa>;
}

interface Oceniany {
  readonly wytezenie: number;
}

const zNumerem = <T extends object>(w: T, kombinacja: number): WKombinacji<T> => ({ ...w, kombinacja });

const gorszy = <T extends Oceniany>(a: T, b: T): T => (b.wytezenie > a.wytezenie ? b : a);

const najgorszyZ = <T extends Oceniany>(lista: readonly (T | null)[]): T | null => lista.reduce<T | null>((a, b) => (a === null || b === null ? a ?? b : gorszy(a, b)), null);

export function ocenPolaczenie(dane: DaneStopy, kombinacje: readonly KombinacjaStopy[]): WynikPolaczenia {
  const slup = dane.slupNaStopie ?? przyjetySlup(dane, kombinacje);

  const gotowy = przygotujSlup(dane, slup);

  const potrzeby = kombinacje.map((k) => polaczenieSlupa(dane, k, gotowy));

  const naProsto = naProstoWStopie(dane);

  const strzemiona = dobierzStrzemionaStartowe({ As: Math.max(0, ...potrzeby.map((p) => p.rozszczepienie?.As ?? 0)), naProsto });

  const zeStrzemionami = potrzeby.some((p) => p.rozszczepienie?.zeStrzemionami);

  const rozszczepienia = potrzeby.map(({ rozszczepienie: r }, nr) => {
    if (r === null || r.zeStrzemionami !== zeStrzemionami) return null;

    return zNumerem({ ...r, wytezenie: r.zeStrzemionami ? r.As / poleStrzemionStartowych(strzemiona) : Math.max(r.sigma / r.fcd, r.grunt / NACISK_GRUNTU_BEZ_STRZEMION_MPA) }, nr);
  });

  return {
    slup, skadPrety: dane.slupNaStopie === undefined ? 'najmniejsze' : dane.slupNaStopie.przyklad ? 'przykladowe' : 'podane', strzemiona,
    docisk: najgorszyZ(potrzeby.map((p, nr) => p.docisk && zNumerem(p.docisk, nr))), rozszczepienie: najgorszyZ(rozszczepienia),
    styk: potrzeby.map((p, nr) => zNumerem(p.styk, nr)).reduce(gorszy), zakotwienie: potrzeby.map((p, nr) => zNumerem(p.zakotwienie, nr)).reduce(gorszy), zaklad: potrzeby.map((p, nr) => zNumerem(p.zaklad, nr)).reduce(gorszy),
  };
}

export const ileStrzemion = ({ liczba, srednica }: StrzemionaStartowe): string => `${liczba} ${liczba < 5 ? 'strzemiona' : 'strzemion'} ⌀${pl(srednica)}`;

export function sprawdzeniaPolaczenia({ docisk, rozszczepienie: r, styk, zakotwienie: z, zaklad, strzemiona, skadPrety }: WynikPolaczenia, kombinacje: readonly KombinacjaStopy[], { sprawdzenie, zeroJedynkowe, nieDotyczy }: ReturnType<typeof ocenyStopy>): SprawdzenieStopy[] {
  const wspolne = { grupa: 'nosnosc', warunek: 'max', x: null } as const;

  const wSytuacji = ({ kombinacja }: { readonly kombinacja: number }) => ({ ...wspolne, ...(kombinacje[kombinacja]?.sytuacja === 'wyjatkowa' && ({ sytuacja: 'wyjatkowa' } as const)) });

  const opisStrzemion = ileStrzemion(strzemiona);

  const dobraneDoSily: typeof sprawdzenie = (dane) => zeroJedynkowe({ ...dane, rosnieZObciazeniem: false });

  const zPretamiSlupa = skadPrety === 'najmniejsze' ? dobraneDoSily : sprawdzenie;

  return [
    docisk ? sprawdzenie({
      id: 'dociskSlupa', nazwa: 'Docisk słupa do stopy', punkt: '6.7(2) (6.63)', jednostka: 'MPa', wartosc: docisk.sigma, granica: docisk.granica, ...wSytuacji(docisk),
      opis: { dobrze: 'Beton stopy pod słupem nie zostanie zgnieciony.', zle: 'Słup zgniata beton stopy. Weź mocniejszy beton stopy albo powiększ słup.' },
    }) : nieDotyczy({ id: 'dociskSlupa', nazwa: 'Docisk słupa do stopy', punkt: '6.7(2) (6.63)', jednostka: 'MPa', ...wspolne, opis: 'Słup ciągnie stopę do góry, więc jej nie zgniata.' }),
    r ? (r.zeStrzemionami ? dobraneDoSily : sprawdzenie)({
      id: 'rozszczepienieStopy', nazwa: 'Rozszczepienie stopy pod słupem', wytezenie: r.wytezenie, ...wSytuacji(r),
      ...(r.zeStrzemionami ? { punkt: '6.7(4), 6.5.3(3)', jednostka: 'cm²', wartosc: r.As / 100, granica: poleStrzemionStartowych(strzemiona) / 100 } : { punkt: '6.7(4), 9.8.4(1)', jednostka: 'MPa', wartosc: r.sigma, granica: r.fcd }),
      opis: {
        dobrze: r.zeStrzemionami ? `Nacisk słupa rozpycha beton na boki, a trzymają go ${opisStrzemion} w stopie.` : 'Nacisk słupa jest mniejszy od zwykłej wytrzymałości betonu stopy, więc nie trzeba dodatkowych strzemion.',
        zle: 'Tylu strzemion, ile trzeba, nie da się zmieścić w stopie. Podwyższ ją albo powiększ słup.',
      },
    }) : nieDotyczy({ id: 'rozszczepienieStopy', nazwa: 'Rozszczepienie stopy pod słupem', punkt: '6.7(4), 6.5.3(3)', jednostka: 'cm²', ...wspolne, opis: 'Słup nie naciska na stopę, więc jej nie rozpycha.' }),
    zPretamiSlupa({
      id: 'stykSlupa', nazwa: 'Przejście sił ze słupa do stopy', punkt: '6.1, 8.4.1(3)', jednostka: styk.MEd > 0 ? 'kNm' : 'kN', wartosc: styk.MEd > 0 ? styk.MEd : Math.abs(styk.sily.N), granica: styk.MEd > 0 ? styk.MRd : styk.NRd, wytezenie: styk.wytezenie, ...wSytuacji(styk),
      opis: { dobrze: 'Beton i pręty w miejscu styku przenoszą siłę i moment ze słupa.', zle: 'Pręty słupa są za krótko zakotwione w stopie, żeby oddać jej swoją siłę. Podwyższ stopę, weź cieńsze pręty albo powiększ słup.' },
    }),
    zPretamiSlupa({
      id: 'zakotwienieSlupa', nazwa: 'Zakotwienie prętów słupa w stopie', punkt: z.rozciagany ? '8.4.4(1)' : '8.4.3(2)', jednostka: 'mm', wartosc: z.potrzeba, granica: z.jest, wytezenie: z.wytezenie, ...wSytuacji(z),
      opis: { dobrze: `Pręty ⌀${pl(z.srednica)} siedzą w stopie dość głęboko.`, zle: `Pręty ⌀${pl(z.srednica)} potrzebują jeszcze ${wGore(z.potrzeba - z.jest)} mm. Podwyższ stopę albo weź cieńsze pręty słupa.` },
    }),
    dobraneDoSily({
      id: 'zakladSlupa', nazwa: 'Zakład prętów słupa z prętami ze stopy', punkt: '8.7.3(1) (8.10)', jednostka: 'mm', wartosc: zaklad.potrzeba, granica: zaklad.jest, wytezenie: zaklad.wytezenie, ...wSytuacji(zaklad),
      opis: { dobrze: `Pręty ⌀${pl(zaklad.srednica)} wypuszczone ze stopy łączą się z prętami słupa na ${pl(zaklad.jest)} mm.`, zle: 'Zakład jest za krótki.' },
    }),
  ];
}
