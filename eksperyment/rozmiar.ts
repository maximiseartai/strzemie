/** Tabele i werdykt z eksperymentu z krótszą tabelą. Reguły odczytu są w `60-120/PLAN.md`, w rozdziale „Jak czytamy wynik”. */
import { join } from 'node:path';
import { WIELKOSCI, zOcena, type IdZbioru } from '@strzemie/zestaw';
import { KSIAZKA, MIARY, nazwa, pl, spelniaWszystkie, tabela, wierszeOceny, type Miara } from './tabele.ts';
import { czytaj, plik, przerwij, sha256, wczytajPlan, zKaryProb } from './wspolne.ts';
import { zZamrozenie } from './zamrozenie.ts';

const TYLE_SAMO = { od: 0.8, do: 1.25 } as const;
const PUNKTOW_NA_PRZYCZYNE = 23;
const NAJMNIEJ_PROB = 3;

export type Kod = 'tak samo dobry' | 'gorszy' | 'lepszy';
export interface Werdykt {
  /** null = za mało działających prób, żeby odpowiadać. */
  kod: Kod | null;
  zdanie: string;
}

/** Punkty prób z krótszą tabelą w parach z próbami porównawczymi. Mniejsza kara daje punkt, remis pół. */
export function punktyPar(krotsza: readonly (number | null)[], pelna: readonly (number | null)[]): number {
  const punkt = (a: number, b: number): number => (a === b ? 0.5 : Number(a < b));
  return krotsza.flatMap((a) => pelna.map((b) => punkt(a ?? Infinity, b ?? Infinity))).reduce((s, v) => s + v, 0);
}

export function werdykt(stosunek: number, krotsza: readonly (number | null)[], pelna: readonly (number | null)[]): Werdykt {
  const dzialajacych = krotsza.filter((k) => k !== null).length;
  if (dzialajacych < NAJMNIEJ_PROB) return { kod: null, zdanie: `działających prób było ${dzialajacych} z ${krotsza.length}, a to za mało, żeby ocenić jakość kodu` };
  const punkty = punktyPar(krotsza, pelna);
  const proby = punkty >= PUNKTOW_NA_PRZYCZYNE ? 'lepszy' : krotsza.length * pelna.length - punkty >= PUNKTOW_NA_PRZYCZYNE ? 'gorszy' : null;
  if (stosunek >= TYLE_SAMO.od && stosunek <= TYLE_SAMO.do) {
    return {
      kod: 'tak samo dobry',
      zdanie: proby === null ? 'nie widać różnicy, co nie dowodzi, że jej nie ma' : `wybrany kod jest tak samo dobry, ale zwykła próba wypada ${proby === 'gorszy' ? 'gorzej' : 'lepiej'}`,
    };
  }
  const kod = stosunek > 1 ? 'gorszy' : 'lepszy';
  if (proby === kod) return { kod, zdanie: `kod jest ${kod} z powodu liczby belek` };
  return { kod, zdanie: proby === null ? `wybrany kod jest ${kod}, ale mógł to być przypadek` : 'wyniki sobie przeczą, więc nie ma werdyktu' };
}

export function blokiRozmiaru(): Record<string, () => string> {
  const katalog = plik('60-120');
  const tekst = czytaj(join(katalog, 'zamrozenie.json'));
  const zamrozenie = zZamrozenie.parse(JSON.parse(tekst));
  const ocena = zOcena.parse(JSON.parse(czytaj(join(katalog, 'wyniki', 'ocena.json'))));
  if (ocena.zamrozenie !== sha256(tekst)) przerwij('Ocena kodów z krótszą tabelą dotyczy innego zamrożenia.');
  const { plan, sha256: planSha } = wczytajPlan(katalog);
  if (zamrozenie.skroty.plan !== planSha) przerwij('Plan próby z krótszą tabelą zmienił się po zamrożeniu.');
  const kary = zKaryProb.parse(JSON.parse(czytaj(join(katalog, 'wyniki', 'proby.json'))));

  const wiersz = wierszeOceny(ocena);
  const liczba = (id: string): string => id.slice(1);
  const krotsze = Object.keys(plan.poprawek);
  const pelny = Object.keys(kary).find((id) => !krotsze.includes(id)) ?? przerwij('Brakuje prób, z którymi porównujemy.');
  /** Rozmiary z kodem do oceny. Bez działającego kodu nie ma czego testować. */
  const ocenione = [...krotsze.filter((id) => zamrozenie.algorytmy.some((a) => a.wariant === id)), pelny];
  const naglowki = ocenione.map((id) => `${liczba(id)} belek`);

  const karaWielkosci = (id: string, w: (typeof WIELKOSCI)[number]): number => wiersz('testowy', `llm-${id}`, w).miary.kara;
  const kara = (id: string): number => WIELKOSCI.reduce((s, w) => s + karaWielkosci(id, w), 0) / WIELKOSCI.length;
  const ocen = (id: string): Werdykt => (ocenione.includes(id) ? werdykt(kara(id) / kara(pelny), kary[id]!, kary[pelny]!) : { kod: null, zdanie: 'żadna próba nie dała działającego kodu' });

  const porownanie = (m: Miara, zbiory: readonly (readonly [IdZbioru, string])[]): string => tabela(
    ['Wielkość', 'Belki', 'Wzór z książki', ...naglowki],
    WIELKOSCI.flatMap((w) => zbiory.map(([zbior, opis]) => [
      nazwa(w), opis, ...[KSIAZKA[w], ...ocenione.map((id) => `llm-${id}`)].map((metoda) => m.zapis(m.wartosc(wiersz(zbior, metoda, w)))),
    ])), [2, ...ocenione.map((_, i) => i + 3)]);
  const ZBIORY = [['testowy', 'w zakresie'], ['poza_zakresem', 'poza zakresem'], ['trudny', 'beton miażdży się pierwszy']] as const;

  return {
    rozmiarWynik: () => krotsze.map((id) => `- **${liczba(id)} belek:** ${ocen(id).zdanie}.`).join('\n'),
    rozmiarKara: () => tabela(
      ['Tabela', 'Działających prób', 'Kara wybranego kodu w teście', 'Razy kara kodu z pełną tabelą', 'Punkty w 25 parach', 'Spełnione wymagania'],
      [...krotsze, pelny].map((id) => {
        const jest = ocenione.includes(id);
        const spelnione = WIELKOSCI.filter((w) => jest && spelniaWszystkie(wiersz, 'testowy', `llm-${id}`, w));
        return [
          `${liczba(id)} belek`, `${kary[id]!.filter((k) => k !== null).length} z ${plan.prob}`, jest ? pl(kara(id), 2) : 'brak',
          jest && id !== pelny ? pl(kara(id) / kara(pelny), 2) : '', id === pelny ? '' : String(punktyPar(kary[id]!, kary[pelny]!)).replace('.', ','),
          spelnione.map((w) => nazwa(w).toLowerCase()).join(', ') || 'żadne',
        ];
      }), [1, 2, 3, 4]),
    rozmiarSkladniki: () => tabela(['Kara w teście', ...naglowki], WIELKOSCI.map((w) => [nazwa(w), ...ocenione.map((id) => pl(karaWielkosci(id, w), 1))])),
    /** Poza planem, tylko opis: te same pary bez prób, które nie dały działającego kodu. */
    rozmiarDzialajace: () => {
      const dzialajace = (id: string): number[] => kary[id]!.filter((k) => k !== null);
      return krotsze.map((id) => {
        const par = dzialajace(id).length * dzialajace(pelny).length;
        return `- ${liczba(id)} belek: próby z ${liczba(pelny)} belek wygrywają w ${String(par - punktyPar(dzialajace(id), dzialajace(pelny))).replace('.', ',')} z ${par} par.`;
      }).join('\n');
    },
    rozmiarSrednia: () => porownanie(MIARY.srednia, ZBIORY),
    rozmiarNajgorsza: () => porownanie(MIARY.najgorsza, ZBIORY),
    rozmiarProby: () => tabela(['Próba', 'Pierwszy kod', 'Poprawka 1', 'Poprawka 2', 'Poprawka 3', 'Najlepsza runda na nowych belkach'], [
      ...krotsze.flatMap((id) => kary[id]!.map((nowa, i) => {
        const wybrany = zamrozenie.algorytmy.find((a) => a.wariant === id);
        return [`${id}-${i + 1}`, ...[0, 1, 2, 3].map((runda) => {
          const p = zamrozenie.proby.find((q) => q.wariant === id && q.proba === i + 1 && q.runda === runda);
          if (!p) return '';
          const v = p.kara === null ? 'nie działa' : pl(p.kara, 1);
          return wybrany?.proba === p.proba && wybrany.runda === runda ? `**${v}**` : v;
        }), nowa === null ? 'nie działa' : pl(nowa, 1)];
      })),
      ...kary[pelny]!.map((nowa, i) => [`${pelny}-${i + 1}`, '', '', '', '', nowa === null ? 'nie działa' : pl(nowa, 1)]),
    ]),
    rozmiarZapytania: () => {
      const zdarzenia = czytaj(join(katalog, 'zapytania.tsv')).trim().split('\n').map((w) => w.split('\t') as [string, string, string]);
      const ile = (zdarzenie: string, cel = ''): number => zdarzenia.filter(([, c, z]) => z === zdarzenie && c.startsWith(cel)).length;
      return `Zapytań było ${ile('start') - ile('odmowa')} z ${plan.zapytan} dozwolonych: ${ile('odpowiedź', 'kontrola')} kontrolne i ${ile('odpowiedź', 'A')} w próbach. Przerwanych sesji: ${ile('błąd')}. Odmów serwera, zanim model zaczął pisać: ${ile('odmowa')}.`;
    },
  };
}
