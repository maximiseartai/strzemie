import { coZmienia, liczbyW } from '../co-zmienia.ts';
import { czlon, Liczba, nieDecyduje, podstaw, wpisz, zrodlaKroku, type Czlon } from '../liczba.ts';
import type { Model } from '../model.ts';
import type { Przypadek } from '../statyka/belka.ts';
import { momentUtwierdzenia, momentW, momentyWLicu, W_LICU, type StrefaPodpory, type ZrodlaNadPodpora } from '../statyka/moment-podporowy.ts';
import type { MomentPodpory } from '../wyniki.ts';
import { kotwica, przebuduj, type Kotwica } from './miejsce.ts';
import { MOMENT, najgorszyUklad, REAKCJA, rozloz, rozpisz, tyleSamo, type ObciazonaBelka, type Rozlozony, type Skutek } from './skutek-obciazen.ts';
import type { Strona } from './wspolne.ts';

type Bok = 'lewe' | 'prawe';

const CZESC_UTWIERDZENIA = Liczba.zNormy(W_LICU, { norma: 'EC2-1-1:2008', punkt: '5.3.2.2(3)' });

const KROK_SIATKI_M = 1e-6;

const NIC_NIE_UTWIERDZA = Liczba.przyjeta('Po obu stronach podpory są wsporniki, więc nie ma przęsła, które można by utwierdzić', 0, 'kNm');

export function momentWPrzekroju(gdzie: Kotwica, x: number, strona: Strona): Skutek {
  const znak = strona === 'dol' ? 1 : -1;

  return {
    wielkosc: MOMENT, przekroj: { gdzie, x }, udzial: null,
    wModelu: (m) => {
      const miejsce = gdzie.wModelu(m);

      return ({ sily }) => znak * momentW(m.x, sily.M, sily.V, miejsce);
    },
  };
}

function reakcjaW({ reakcje }: Przypadek, idPodpory: string): number {
  const reakcja = reakcje.find((r) => r.idPodpory === idPodpory);

  if (!reakcja) throw new Error(`Przypadek nie ma reakcji podpory ${idPodpory}.`);

  return reakcja.R;
}

const reakcjaPodpory = (idPodpory: string): Skutek => ({ wielkosc: REAKCJA, przekroj: null, udzial: null, wModelu: () => (p) => reakcjaW(p, idPodpory) });

export function momentSciety(nrStrefy: number, gdzie: Kotwica, x: number): Skutek {
  return {
    wielkosc: MOMENT, przekroj: { gdzie, x }, udzial: null,
    wModelu: (m) => {
      const strefa = m.strefyPodpor[nrStrefy];

      if (!strefa) return () => Number.NaN;
      const [t, miejsce] = [strefa.do - strefa.od, gdzie.wModelu(m)];
      const doKonca = Math.max(0, t / 2 - Math.abs(miejsce - strefa.x));

      return (p) => -(momentW(m.x, p.sily.M, p.sily.V, miejsce) + (reakcjaW(p, strefa.id) * doKonca ** 2) / (2 * t));
    },
  };
}

function momentUtwierdzonego(model: Model, nrStrefy: number, bok: Bok, udzial: Liczba | null): readonly Skutek[] {
  const przeslo = model.strefyPodpor[nrStrefy]?.[bok];

  if (!przeslo) return [];
  const lico = kotwica(model, przeslo.odLica);

  return [{
    wielkosc: MOMENT, udzial,
    przekroj: { gdzie: { ...lico, opis: `${lico.opis}, przy pełnym utwierdzeniu` }, x: przeslo.odLica },
    wModelu: (m) => {
      const nowe = m.strefyPodpor[nrStrefy]?.[bok];

      return ({ sily }) => (nowe ? -momentUtwierdzenia(m.x, sily, nowe) : Number.NaN);
    },
  }];
}

const wLicach = (model: Model, { od, do: dokad }: StrefaPodpory): readonly [Skutek, Skutek] => [momentWPrzekroju(kotwica(model, od), od, 'gora'), momentWPrzekroju(kotwica(model, dokad), dokad, 'gora')];

const przyUtwierdzeniu = (model: Model, nrStrefy: number, udzial: Liczba | null): readonly Skutek[] => (['lewe', 'prawe'] as const).flatMap((bok) => momentUtwierdzonego(model, nrStrefy, bok, udzial));

export function momentyStrefyWLicu(model: Model, nrStrefy: number, strefa: StrefaPodpory): readonly Skutek[] {
  return [...wLicach(model, strefa), ...przyUtwierdzeniu(model, nrStrefy, CZESC_UTWIERDZENIA)];
}

const rozciagaGore = ({ razem }: Rozlozony): number => Math.max(0, razem);

function jakoLiczba(belka: ObciazonaBelka, rozlozony: Rozlozony, nazwa: string): Liczba | null {
  const rozpisany = rozpisz(belka, rozlozony);
  const zrodla = rozpisany && zrodlaKroku(podstaw`${rozpisany}`);

  return zrodla && Liczba.zRachunku(nazwa, rozlozony.razem, rozlozony.skutek.wielkosc.jednostka, zrodla);
}

function szerokoscPodpory({ model, model: { projekt } }: ObciazonaBelka, nrStrefy: number, { id, od, do: dokad }: StrefaPodpory): Liczba {
  const szerokosc = (m: Pick<Model, 'strefyPodpor'>): number => {
    const strefa = m.strefyPodpor[nrStrefy];

    return strefa ? strefa.do - strefa.od : Number.NaN;
  };

  return Liczba.prostoZDanych(`Szerokość podpory ${id}`, dokad - od, 'm', () => coZmienia(projekt, liczbyW(Liczba.dane(projekt).belka), (p) => [szerokosc(przebuduj(model, p))]).flat());
}

function zeScietymWierzcholkiem(belka: ObciazonaBelka, nrStrefy: number, strefa: StrefaPodpory, p: MomentPodpory): ZrodlaNadPodpora {
  const gdzie = kotwica(belka.model, strefa.x);
  const mnozniki = najgorszyUklad(belka, momentSciety(nrStrefy, gdzie, strefa.x));
  const wOsi = rozloz(belka, momentWPrzekroju(gdzie, strefa.x, 'gora'), mnozniki);
  const reakcja = rozloz(belka, reakcjaPodpory(strefa.id), mnozniki);
  const tenSamUklad = p.reakcja !== null && tyleSamo(reakcja.razem, p.reakcja) && Math.abs(wOsi.razem - p.przyjety - (p.reakcja * (p.do - p.od)) / 8) <= Math.abs(p.reakcja) * KROK_SIATKI_M;
  const rozpisany = tenSamUklad ? rozpisz(belka, wOsi) : null;

  return {
    wOsi: rozpisany && podstaw`${rozpisany}`, lico: null,
    przyjety: (kroki) => {
      const F = jakoLiczba(belka, reakcja, `Reakcja podpory ${strefa.id} w tym samym układzie`);

      return F && rozpisany && podstaw`${wpisz(kroki.wOsi, 2)} - \frac{${wpisz(F, 2)} \cdot ${wpisz(szerokoscPodpory(belka, nrStrefy, strefa), 3)}}{8}`;
    },
  };
}

function wieksze(belka: ObciazonaBelka, lica: readonly [Rozlozony, Rozlozony], lico_kNm: number): Czlon | null {
  const decyduje = lica.find((r) => tyleSamo(r.razem, lico_kNm));
  const rozpisany = decyduje && rozpisz(belka, decyduje);

  if (!rozpisany) return null;
  const [lewe, prawe] = lica.map((r) => (r === decyduje ? rozpisany : nieDecyduje(Liczba.zRachunku('Moment w drugim licu', rozciagaGore(r), 'kNm', () => []), 2)));

  return lewe && prawe ? czlon`\max(${lewe}; ${prawe})` : null;
}

function wLicuPodpory(belka: ObciazonaBelka, nrStrefy: number, strefa: StrefaPodpory, p: MomentPodpory): ZrodlaNadPodpora {
  const osiowy = rozloz(belka, momentWPrzekroju(kotwica(belka.model, strefa.x), strefa.x, 'gora'));
  const wOsi = tyleSamo(osiowy.razem, p.wOsi) ? rozpisz(belka, osiowy) : null;
  const [lewe, prawe] = wLicach(belka.model, strefa);
  const { lico_kNm, najmniej_kNm } = momentyWLicu(p);
  const lico = wieksze(belka, [rozloz(belka, lewe), rozloz(belka, prawe)], lico_kNm);

  return {
    wOsi: wOsi && podstaw`${wOsi}`, lico: lico && podstaw`${lico}`,
    przyjety: (kroki) => {
      const utwierdzone = przyUtwierdzeniu(belka.model, nrStrefy, null).map((skutek) => rozloz(belka, skutek)).toSorted((a, b) => b.razem - a.razem)[0];
      const utw = utwierdzone ? jakoLiczba(belka, utwierdzone, 'Moment w licu przy pełnym utwierdzeniu') : NIC_NIE_UTWIERDZA;

      if (!utw || !kroki.lico) return null;
      const najmniej = czlon`${wpisz(CZESC_UTWIERDZENIA, 2)} \cdot ${wpisz(utw, 2)}`;

      return najmniej_kNm > lico_kNm ? podstaw`\max(${nieDecyduje(kroki.lico, 2)}; ${najmniej})` : podstaw`\max(${wpisz(kroki.lico, 2)}; ${nieDecyduje(najmniej)})`;
    },
  };
}

export function zrodlaNadPodpora(belka: ObciazonaBelka, p: MomentPodpory): ZrodlaNadPodpora | null {
  const nrStrefy = belka.model.strefyPodpor.findIndex((s) => s.id === p.idPodpory);
  const strefa = belka.model.strefyPodpor[nrStrefy];

  if (!strefa) return null;

  return p.zasada === 'lico' ? wLicuPodpory(belka, nrStrefy, strefa, p) : zeScietymWierzcholkiem(belka, nrStrefy, strefa, p);
}
