import { nieDotyczy, pl, sprawdzenie, wgNormy, zeroJedynkowe, type Sprawdzenie, type SprawdzenieRachunku } from '@strzemie/silnik/wspolne';
import type { DociskPreta } from './docisk.ts';
import { BEZ_SPRAWDZANIA_MM, czestotliwoscHz, DLUZSZE_NIZ_M, NAJMNIEJ_HZ, trzebaSprawdzic, type DrganiaStropu } from './drgania.ts';
import type { PretStalowy, PrzekrojPreta, RodzajPrzekroju, WynikPreta } from './pret.ts';
import { KN, KNM } from './sily-preta.ts';
import type { IdSprawdzeniaStali } from './sprawdzenia.ts';
import type { WyboczenieSrodnika } from './srodnik.ts';

export interface UgieciePreta {
  mm: number;
  graniczneMm: number;
  xM: number;
  mianownik: number;
  drgania?: DrganiaStropu | undefined;
}

const ZNIKOME = 1e-9;

const PROFIL_ALBO_STAL = 'Weź większy profil albo mocniejszą stal.';

interface Opis {
  przekroj: Exclude<RodzajPrzekroju, 'lacznie' | 'srodnik'>;
  id: IdSprawdzeniaStali;
  nazwa: string;
  punkt: string;
  jednostka: string;
  skala: number;
  sila: (q: PrzekrojPreta) => number;
  nosnosc: (q: PrzekrojPreta) => number;
  dobrze: string;
  zle: string;
}

const OPISY = [
  {
    przekroj: 'sila', id: 'stal-sila', nazwa: 'Siła podłużna', punkt: '6.2.3 (6.5), 6.2.4 (6.9)', jednostka: 'kN', skala: KN, sila: ({ sily }) => Math.abs(sily.N), nosnosc: ({ wynik }) => wynik.samaSila.NRd,
    dobrze: 'Przekrój przeniesie samą siłę podłużną.', zle: `Sama siła podłużna jest większa niż nośność przekroju. ${PROFIL_ALBO_STAL}`,
  },
  {
    przekroj: 'zginanieY', id: 'stal-zginanie', nazwa: 'Zginanie', punkt: '6.2.5 (6.12)', jednostka: 'kNm', skala: KNM, sila: ({ sily }) => Math.abs(sily.My), nosnosc: ({ wynik }) => wynik.MyRd,
    dobrze: 'Przekrój przeniesie największy moment.', zle: `Moment jest większy niż nośność przekroju. ${PROFIL_ALBO_STAL}`,
  },
  {
    przekroj: 'zginanieZ', id: 'stal-zginanie-bok', nazwa: 'Zginanie w bok', punkt: '6.2.5 (6.12)', jednostka: 'kNm', skala: KNM, sila: ({ sily }) => sily.Mz, nosnosc: ({ wynik }) => wynik.MzRd,
    dobrze: 'Pasy przeniosą zginanie w bok.', zle: 'W bok dwuteownik jest słaby, a moment jest za duży. Weź profil z szerszymi pasami.',
  },
  {
    przekroj: 'scinanieZ', id: 'stal-scinanie', nazwa: 'Ścinanie', punkt: '6.2.6 (6.17)', jednostka: 'kN', skala: KN, sila: ({ sily }) => Math.abs(sily.Vz), nosnosc: ({ wynik }) => wynik.scinanieZ.VRd,
    dobrze: 'Środnik przeniesie siłę poprzeczną.', zle: `Siła poprzeczna jest większa niż nośność środnika. ${PROFIL_ALBO_STAL}`,
  },
  {
    przekroj: 'scinanieY', id: 'stal-scinanie-bok', nazwa: 'Ścinanie w bok', punkt: '6.2.6 (6.17)', jednostka: 'kN', skala: KN, sila: ({ sily }) => Math.abs(sily.Vy), nosnosc: ({ wynik }) => wynik.scinanieY.VRd,
    dobrze: 'Pasy przeniosą siłę działającą w bok.', zle: 'Siła w bok jest większa niż nośność pasów. Weź profil z szerszymi pasami.',
  },
  {
    przekroj: 'skrecanie', id: 'stal-skrecanie', nazwa: 'Skręcanie', punkt: '6.2.7 (6.23)', jednostka: 'MPa', skala: 1, sila: ({ wynik: { skrecanie: s } }) => s.swobodne + s.spaczeniowe, nosnosc: ({ wynik }) => wynik.skrecanie.granica,
    dobrze: 'Naprężenia styczne od skręcania mieszczą się w granicy.', zle: 'Dwuteownik źle znosi skręcanie. Przyłóż obciążenie w osi albo weź profil zamknięty.',
  },
] as const satisfies readonly Opis[];

type SprawdzenieStali = Sprawdzenie & { id: IdSprawdzeniaStali };

type Policzone = SprawdzenieRachunku & { id: IdSprawdzeniaStali };

const zId = (id: IdSprawdzeniaStali, { zeroJedynkowe: tylkoTakNie = false, ...s }: Omit<Parameters<typeof sprawdzenie>[0], 'id' | 'warunek'> & { zeroJedynkowe?: boolean }) => ({ ...(tylkoTakNie ? zeroJedynkowe : sprawdzenie)({ ...s, id, warunek: 'max' }), id });

function punktPrzekroju({ klasa: { klasa } }: PrzekrojPreta['wynik']): string {
  if (klasa === 4) return '6.2.9.3 (6.44)';

  return klasa === 3 ? '6.2.9.2 (6.42)' : '6.2.9.1 (6.41)';
}

export function sprawdzenieSrodnika({ smuklosc, granica }: Pick<WyboczenieSrodnika, 'smuklosc' | 'granica'>, { wytezenie, xM, scinany }: { wytezenie: number; xM: number; scinany: boolean }): Policzone[] {
  if (smuklosc <= granica) return [zId('stal-srodnik', { nazwa: 'Smukłość środnika', grupa: 'konstrukcja', punkt: '6.2.6(6) (6.22)', jednostka: '', wartosc: smuklosc, granica, x: null, opis: { dobrze: 'Środnik jest na tyle gruby, że nie pofałduje się od ścinania.', zle: '' }, zeroJedynkowe: true })];

  return scinany ? [zId('stal-srodnik', {
    nazwa: 'Smukły środnik przy ścinaniu', grupa: 'nosnosc', punkt: 'EN 1993-1-5, 5.2(1) (5.2), 7.1(1) (7.1)', jednostka: '', wartosc: wytezenie, granica: 1, x: xM,
    opis: { dobrze: 'Środnik jest smukły, ale nie pofałduje się pod tą siłą.', zle: 'Smukły środnik pofałduje się od ścinania. Weź profil z grubszym środnikiem albo dodaj żebra.' },
  })] : [];
}

export function sprawdzenieDocisku(d: DociskPreta | null): Policzone[] {
  if (!d) return [];
  const [gdzie, rada] = d.nadPodpora ? ['nad podporą', 'Poszerz oparcie albo dodaj żebro nad podporą.'] : ['pod siłą skupioną', 'Rozłóż siłę na dłuższym odcinku albo dodaj żebro pod nią.'];
  const samaSila = d.wytezenie === d.eta2;

  return [zId('stal-docisk', {
    nazwa: `Środnik ${gdzie}`, grupa: 'nosnosc', punkt: samaSila ? 'EN 1993-1-5, 6.6(1) (6.14)' : 'EN 1993-1-5, 7.2(1) (7.2)', jednostka: samaSila ? 'kN' : '', wartosc: samaSila ? d.silaN / KN : d.wytezenie, granica: samaSila ? d.FRdN / KN : 1, x: d.xM,
    opis: { dobrze: `Środnik nie zgniecie się ani nie pofałduje ${gdzie}.`, zle: `Nacisk ${gdzie} zgniecie środnik. ${rada}` },
  })];
}

export function sprawdzenieDrgan(drgania: DrganiaStropu | undefined, dlugoscM: number): Policzone[] {
  if (!drgania || drgania.prawieStaleMm <= ZNIKOME) return [];
  const f = czestotliwoscHz(drgania.prawieStaleMm);
  const wspolne = { id: 'stal-drgania', nazwa: 'Drgania stropu', grupa: 'uzytkowalnosc', punkt: 'NA.24', warunek: 'min', jednostka: 'Hz' } as const;

  if (!trzebaSprawdzic(drgania, dlugoscM)) return [{ ...nieDotyczy({ ...wspolne, opis: `Strop drga ${pl(f, 1)} razy na sekundę. Norma wymaga ${NAJMNIEJ_HZ} razy dopiero w pomieszczeniu publicznym dłuższym niż ${DLUZSZE_NIZ_M} m, i to przy ugięciu ponad ${BEZ_SPRAWDZANIA_MM} mm.` }), id: 'stal-drgania' }];

  return [{ ...sprawdzenie({ ...wspolne, wartosc: f, granica: NAJMNIEJ_HZ, x: dlugoscM / 2, opis: { dobrze: 'Strop jest na tyle sztywny, że ludzie nie poczują drgań od kroków.', zle: 'Strop będzie drżał pod krokami. Pomoże wyższy profil, a nie mocniejsza stal.' } }), id: 'stal-drgania' }];
}

export function sprawdzeniaPreta({ dlugoscM }: PretStalowy, { przekroje, srodnik, statecznosc: s, docisk }: WynikPreta, ugiecie: UgieciePreta): SprawdzenieStali[] {
  const { N, My, Mz, bimoment } = s.sily;
  const dzialaRazem = [Math.abs(przekroje.sila.sily.N), My, Mz, bimoment].filter((v) => v > ZNIKOME).length > 1;
  const { lacznie } = przekroje;
  const zostaje = s.zwichrzenie ? `Pręt może uciec w bok, dlatego z nośności przekroju zostaje ${pl(100 * s.zwichrzenie.chiMod)}%.` : 'Pręt uplastyczni się, zanim ucieknie w bok.';
  const NbRd = N / Math.max(s.wyboczenie, Number.MIN_VALUE);

  const zPrzekrojow = OPISY.flatMap((o) => {
    const q = przekroje[o.przekroj];

    return o.sila(q) <= ZNIKOME ? [] : [zId(o.id, { nazwa: o.nazwa, grupa: 'nosnosc', punkt: o.punkt, jednostka: o.jednostka, wartosc: o.sila(q) / o.skala, granica: o.nosnosc(q) / o.skala, x: q.xM, opis: { dobrze: o.dobrze, zle: o.zle } })];
  });

  return wgNormy('EC3-1-1:2006', [
    ...zPrzekrojow,
    ...(dzialaRazem ? [zId('stal-przekroj', {
      nazwa: 'Wszystkie siły w przekroju', grupa: 'nosnosc', punkt: punktPrzekroju(lacznie.wynik), jednostka: '', wartosc: lacznie.wytezenie, granica: 1, x: lacznie.xM,
      opis: { dobrze: 'Najgorszy przekrój przeniesie wszystkie siły naraz.', zle: `Każda siła osobno mogłaby się zmieścić, ale razem to za dużo. ${PROFIL_ALBO_STAL}` },
    })] : []),
    ...(N > ZNIKOME ? [zId('stal-wyboczenie', {
      nazwa: 'Wyboczenie', grupa: 'nosnosc', punkt: '6.3.1.1 (6.46)', jednostka: 'kN', wartosc: N / KN, granica: NbRd / KN, x: null,
      opis: { dobrze: 'Pręt nie wyboczy się pod tą siłą.', zle: 'Pręt wyboczy się, zanim wyczerpie się przekrój. Skróć go, stęż w środku albo weź profil z szerszymi pasami.' },
    })] : []),
    ...(My > ZNIKOME ? [zId('stal-zwichrzenie', {
      nazwa: 'Zwichrzenie', grupa: 'nosnosc', punkt: '6.3.2.1 (6.54)', jednostka: 'kNm', wartosc: My / KNM, granica: My / Math.max(s.zwichrzenieWytezenie, Number.MIN_VALUE) / KNM, x: przekroje.zginanieY.xM,
      opis: { dobrze: zostaje, zle: `${zostaje} Przytrzymaj górny pas gęściej albo weź profil z szerszymi pasami.` },
    })] : []),
    ...([N, My, Mz, bimoment].filter((v) => v > ZNIKOME).length > 1 ? [zId('stal-interakcja', {
      nazwa: 'Wyboczenie i zwichrzenie razem', grupa: 'nosnosc', punkt: bimoment > ZNIKOME ? 'EN 1993-6, załącznik A' : '6.3.3 (6.61), (6.62)', jednostka: '', wartosc: s.metodaDruga.wytezenie + s.spaczenie.wytezenie, granica: 1, x: null,
      opis: { dobrze: 'Siły, które wypychają pręt w bok, razem też się mieszczą.', zle: 'Ściskanie i zginanie razem wypchną pręt w bok. Stęż go, skróć albo weź większy profil.' },
    })] : []),
    ...(srodnik ? sprawdzenieSrodnika(srodnik, { wytezenie: przekroje.srodnik.wytezenie, xM: przekroje.srodnik.xM, scinany: Math.abs(przekroje.srodnik.sily.Vz) > ZNIKOME }) : []),
    ...sprawdzenieDocisku(docisk),
    zId('stal-ugiecie', {
      nazwa: 'Ugięcie', grupa: 'uzytkowalnosc', punkt: 'NA.22', jednostka: 'mm', wartosc: ugiecie.mm, granica: ugiecie.graniczneMm, x: Math.min(ugiecie.xM, dlugoscM),
      opis: { dobrze: `Pręt ugnie się o ${pl(ugiecie.mm, 1)} mm, a wolno mu o L/${ugiecie.mianownik}.`, zle: 'Pręt ugina się za bardzo. Tu nie pomoże mocniejsza stal, tylko wyższy profil.' },
    }),
    ...sprawdzenieDrgan(ugiecie.drgania, dlugoscM),
  ]);
}
