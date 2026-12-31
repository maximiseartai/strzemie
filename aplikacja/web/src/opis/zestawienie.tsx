import type { ReactNode } from 'react';
import { najwiecejPretow, type GrupaPretow, type Projekt, type Sklad } from '@strzemie/silnik';
import { opisPretaStalowego } from '@strzemie/uklady';
import { liczba, zapis, zJednostka } from '../format.ts';
import notka from '../notka/notka.module.css';
import { Kawalki, type Sekcja } from '../notka/Strony.tsx';
import { TabelaNaKartki } from '../notka/TabelaNaKartki.tsx';
import { opisPretow } from '@strzemie/edycja/slup';
import { ktoTrzymaSlowem, masaNaMetr } from '../stal/slowa.ts';
import type { CzescDokumentu } from './Dokument.tsx';
import type { Rachunek } from './tresc.ts';

export interface PozycjaZestawienia {
  readonly id: string;
  readonly nr: number;
  readonly nazwa: string;
  readonly wymiary: string;
  readonly sztuk: number;
  readonly rachunek: Rachunek;
}

type Rodzaj = Rachunek['rodzaj'];

const TABELE = [
  { rodzaj: 'plyta', nazwa: 'Płyty', wymiary: 'Grubość', kolumny: ['Pręty dolne', 'Pręty górne', 'Rozdzielcze'] },
  { rodzaj: 'belka', nazwa: 'Belki i rygle', wymiary: 'Przekrój', kolumny: ['Pręty dolne', 'Pręty górne', 'Strzemiona'] },
  { rodzaj: 'belkaStalowa', nazwa: 'Belki stalowe', wymiary: 'Profil', kolumny: ['Stal', 'Górny pas trzyma', 'Masa, kg'] },
  { rodzaj: 'slup', nazwa: 'Słupy', wymiary: 'Przekrój', kolumny: ['Pręty', 'Strzemiona', 'Przy końcach'] },
  { rodzaj: 'stopa', nazwa: 'Stopy', wymiary: 'Wymiary', kolumny: ['Pręty wzdłuż B', 'Pręty wzdłuż L', 'Spód'] },
] as const satisfies readonly { rodzaj: Rodzaj; nazwa: string; wymiary: string; kolumny: readonly string[] }[];

const BEZ_PRETOW = 'bez prętów';

const skladSlowami = (sklad: Sklad): string => (sklad.length > 0 ? sklad.map((q) => `${q.liczba}⌀${liczba(q.srednica, 'wymiar')}`).join(' i ') : '–');

const coIle = (srednica: number, rozstaw: number): string => `⌀${liczba(srednica, 'wymiar')} co ${liczba(rozstaw, 'wymiar')}`;

const bezPowtorzen = (co: readonly string[]): string => [...new Set(co)].join(' i ') || '–';

function strzemionaBelki({ zbrojenie: { strzemiona } }: Projekt): string {
  const srednice = [...new Set(strzemiona.map((z) => z.srednica))];

  return srednice.map((srednica) => {
    const rozstawy = strzemiona.flatMap((z) => (z.srednica === srednica ? [z.rozstaw] : []));
    const [od, dokad] = [Math.min(...rozstawy), Math.max(...rozstawy)];

    return od === dokad ? coIle(srednica, od) : `${coIle(srednica, od)} do ${liczba(dokad, 'wymiar')}`;
  }).join(' i ') || '–';
}

function pretyPlyty({ plyta: { zbrojenie: { prety, rozdzielcze } } }: Extract<Rachunek, { rodzaj: 'plyta' }>): string[] {
  const strona = (polozenie: GrupaPretow['polozenie']): string => bezPowtorzen(prety.flatMap((g) => (g.polozenie === polozenie ? [coIle(g.srednica, g.rozstaw)] : [])));

  return [strona('dol'), strona('gora'), coIle(rozdzielcze.srednica, rozdzielcze.rozstaw)];
}

function zbrojenie(r: Rachunek): string[] {
  if (!r.wynik?.ok) return [r.rodzaj === 'belkaStalowa' ? '–' : BEZ_PRETOW, '–', '–'];

  switch (r.rodzaj) {
    case 'plyta': return pretyPlyty(r);
    case 'belka': return [skladSlowami(najwiecejPretow(r.wynik.model, 'dol')), skladSlowami(najwiecejPretow(r.wynik.model, 'gora')), strzemionaBelki(r.projekt)];
    case 'slup': { const { prety: p, strzemiona: s } = r.wynik.dane.zbrojenie;

      return [opisPretow(p), coIle(s.srednica, s.rozstaw), coIle(s.srednica, s.rozstawPrzyKoncach)]; }

    case 'stopa': { const { wynik: { prety: p }, dane } = r.wynik;

      return [...(['B', 'L'] as const).map((k) => `${p[k].liczba}⌀${liczba(p[k].srednica, 'wymiar')} co ${liczba(p[k].rozstaw, 'wymiar')}`), zJednostka(dane.stopa.glebokosc, 'polozenie')]; }

    case 'belkaStalowa': { const pret = opisPretaStalowego(r.wynik);

      return [pret.gatunek, ktoTrzymaSlowem(pret), zapis(masaNaMetr(pret.przekroj) * pret.dlugoscM, 0)]; }

    default: return r satisfies never;
  }
}

const DOPISEK: Partial<Record<Rodzaj, string>> = {
  belka: 'Prętów jest tyle w miejscu, w którym jest ich najwięcej. Gdzie się kończą, mówi pozycja.', stopa: 'Spód jest mierzony od terenu.',
};

export function zestawienieElementow(pozycje: readonly PozycjaZestawienia[]): ReactNode[] {
  return TABELE.flatMap(({ rodzaj, nazwa, wymiary, kolumny }) => {
    const swoje = pozycje.filter((p) => p.rachunek.rodzaj === rodzaj);
    const zeSztukami = swoje.some((p) => p.sztuk > 1);

    return swoje.length === 0 ? [] : [
      <TabelaNaKartki
        key={rodzaj}
        nazwa={nazwa}
        naglowek={<tr><th scope="col">Poz.</th><th scope="col" className={notka.doLewej}>Element</th>{zeSztukami ? <th scope="col">Sztuk</th> : null}<th scope="col">{wymiary}</th>{kolumny.map((k) => <th key={k} scope="col">{k}{rodzaj !== 'belkaStalowa' && (k.startsWith('Pręty') || rodzaj !== 'stopa') ? ', mm' : ''}</th>)}</tr>}
        wiersze={swoje.map((p) => <tr key={p.nr}><td>{p.nr}</td><th scope="row" className={notka.doLewej}>{p.nazwa}</th>{zeSztukami ? <td>{p.sztuk}</td> : null}<td>{p.wymiary}</td>{zbrojenie(p.rachunek).map((q, i) => <td key={kolumny[i]}>{q}</td>)}</tr>)}
        dopisek={DOPISEK[rodzaj] ?? ''}
      />,
    ];
  });
}

const TYTUL = 'Zestawienie elementów';

export const czescZestawienia = (pozycje: readonly PozycjaZestawienia[]): CzescDokumentu[] => (pozycje.length < 2 ? [] : [{
  id: 'zestawienie', nazwa: TYTUL,
  sekcje: ({ wybrane }): Sekcja[] => {
    const wOpisie = pozycje.filter((p) => wybrane.has(p.id));

    return wOpisie.length < 2 ? [] : [{ klucz: 'zestawienie', tytul: TYTUL, tresc: <Kawalki>{zestawienieElementow(wOpisie)}</Kawalki> }];
  },
}]);
