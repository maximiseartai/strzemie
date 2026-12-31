import { nieDotyczy, pl, sprawdzenie, wgNormy, zeroJedynkowe, type Sprawdzenie, type SprawdzenieRachunku } from '@strzemie/silnik/wspolne';
import type { BelkaStalowa, WynikBelki } from './belka.ts';

export type IdSprawdzeniaStali = 'stal-zginanie' | 'stal-scinanie' | 'stal-srodnik' | 'stal-zginanie-scinanie' | 'stal-zwichrzenie' | 'stal-ugiecie';

type Policzone = SprawdzenieRachunku & { id: IdSprawdzeniaStali };

const GRUBSZY = 'Weź większy profil albo mocniejszą stal.';

function zwichrzenie({ MEdKNm, MbRdKNm, zwichrzenie: z }: WynikBelki, { ktoTrzyma, rozpietoscM }: BelkaStalowa): Policzone {
  const wspolne = { id: 'stal-zwichrzenie', nazwa: 'Zwichrzenie', grupa: 'nosnosc', warunek: 'max', jednostka: 'kNm' } as const;

  if (!z) {
    const powod = ktoTrzyma.rodzaj === 'plyta' ? 'Płyta trzyma górny pas na całej długości, więc belka nie ucieknie w bok.' : 'Belka jest tak krótka i sztywna z boku, że uplastyczni się, zanim ucieknie.';

    return { ...nieDotyczy({ ...wspolne, punkt: '6.3.2.1(2)', opis: powod }), id: 'stal-zwichrzenie' };
  }

  const zostaje = `Belka może uciec w bok, dlatego z nośności przekroju zostaje ${pl(100 * z.chiMod)}%.`;

  return {
    ...sprawdzenie({
      ...wspolne, punkt: '6.3.2.1 (6.54)', wartosc: MEdKNm, granica: MbRdKNm, x: rozpietoscM / 2,
      opis: { dobrze: zostaje, zle: `${zostaje} Przytrzymaj górny pas gęściej albo weź profil z szerszymi pasami.` },
    }), id: 'stal-zwichrzenie',
  };
}

function zeScinaniem({ zeScinaniem: naj }: WynikBelki): Policzone {
  const wspolne = { id: 'stal-zginanie-scinanie', nazwa: 'Zginanie ze ścinaniem', grupa: 'nosnosc', warunek: 'max', jednostka: 'kNm' } as const;

  if (!naj) return { ...nieDotyczy({ ...wspolne, punkt: '6.2.8(2)', opis: 'Siła poprzeczna nie przekracza połowy nośności, więc nie osłabia belki przy zginaniu.' }), id: 'stal-zginanie-scinanie' };

  return {
    ...sprawdzenie({
      ...wspolne, punkt: '6.2.8(5) (6.30)', wartosc: naj.MEdKNm, granica: naj.MVRdKNm, x: naj.xM,
      opis: { dobrze: 'Siła poprzeczna zabiera środnikowi część wytrzymałości, a reszta wystarcza na moment.', zle: `Środnik ma przenieść naraz siłę poprzeczną i moment, a na oba nie wystarcza. ${GRUBSZY}` },
    }), id: 'stal-zginanie-scinanie',
  };
}

export function sprawdzeniaBelki(belka: BelkaStalowa, w: WynikBelki): (Sprawdzenie & { id: IdSprawdzeniaStali })[] {
  const { rozpietoscM: L, ugiecieGraniczne } = belka;

  const lista: Policzone[] = [
    {
      ...sprawdzenie({
        id: 'stal-zginanie', nazwa: 'Zginanie', grupa: 'nosnosc', punkt: '6.2.5 (6.12)', wartosc: w.MEdKNm, granica: w.McRdKNm, warunek: 'max', jednostka: 'kNm', x: L / 2,
        opis: { dobrze: 'Przekrój przeniesie największy moment.', zle: `Moment jest większy niż nośność przekroju. ${GRUBSZY}` },
      }), id: 'stal-zginanie',
    },
    zwichrzenie(w, belka),
    {
      ...sprawdzenie({
        id: 'stal-scinanie', nazwa: 'Ścinanie', grupa: 'nosnosc', punkt: '6.2.6 (6.17)', wartosc: w.VEdKN, granica: w.VplRdKN, warunek: 'max', jednostka: 'kN', x: 0,
        opis: { dobrze: 'Środnik przeniesie siłę przy podporze.', zle: `Siła przy podporze jest większa niż nośność środnika. ${GRUBSZY}` },
      }), id: 'stal-scinanie',
    },
    zeScinaniem(w),
    {
      ...zeroJedynkowe({
        id: 'stal-srodnik', nazwa: 'Smukłość środnika', grupa: 'konstrukcja', punkt: '6.2.6(6) (6.22)', wartosc: w.srodnik.jest, granica: w.srodnik.granica, warunek: 'max', jednostka: '', x: null,
        opis: { dobrze: 'Środnik jest na tyle gruby, że nie pofałduje się od ścinania.', zle: 'Środnik jest tak cienki, że może się pofałdować od ścinania. Tego program jeszcze nie liczy, więc weź profil z grubszym środnikiem.' },
      }), id: 'stal-srodnik',
    },
    {
      ...sprawdzenie({
        id: 'stal-ugiecie', nazwa: 'Ugięcie', grupa: 'uzytkowalnosc', punkt: 'NA.22', wartosc: w.ugiecieMm, granica: w.ugiecieGraniczneMm, warunek: 'max', jednostka: 'mm', x: L / 2,
        opis: { dobrze: `Belka ugnie się o ${pl(w.ugiecieMm, 1)} mm, a wolno jej o L/${ugiecieGraniczne}.`, zle: 'Belka ugina się za bardzo. Tu nie pomoże mocniejsza stal, tylko wyższy profil.' },
      }), id: 'stal-ugiecie',
    },
  ];

  return wgNormy('EC3-1-1:2006', lista);
}

export const NIE_SPRAWDZA = [
  'Połączeń belki z podciągiem albo ze słupem.',
  'Środnika nad podporą i pod siłą skupioną, PN-EN 1993-1-5, rozdział 6.',
  'Drgań stropu.',
  'Montażu: dopóki płyta nie zwiąże, górnego pasa nic nie trzyma.',
  'Słupów stalowych i belek spawanych z blach.',
] as const;
