import type { Sprawdzenie } from '@strzemie/silnik';
import type { IdSprawdzeniaStali } from '@strzemie/stal';
import type { BelkaStalowaUkladu } from '@strzemie/uklady';
import { zJednostka } from '../format.ts';
import { zapasSlowami } from '../powloka/werdykt.ts';
import { POWIEKSZENIE_UGIECIA, type KsztaltBelki } from './ksztalt.ts';

type SprawdzenieStali = Sprawdzenie & { id: IdSprawdzeniaStali };

const NIE_WYTRZYMA = {
  'stal-zwichrzenie': 'nie wytrzyma, ucieknie w bok',
  'stal-zginanie': 'nie wytrzyma zginania',
  'stal-scinanie': 'nie wytrzyma ścinania',
  'stal-zginanie-scinanie': 'nie wytrzyma zginania ze ścinaniem',
  'stal-srodnik': 'ma za cienki środnik, żeby go policzyć',
  'stal-ugiecie': 'wytrzyma, ale za bardzo się ugnie',
} as const satisfies Record<IdSprawdzeniaStali, string>;

const NAJPIERW = ['stal-srodnik', 'stal-zwichrzenie', 'stal-zginanie', 'stal-zginanie-scinanie', 'stal-scinanie', 'stal-ugiecie'] as const satisfies readonly IdSprawdzeniaStali[];

export interface OdpowiedzStali {
  zdanie: string;
  przekroczony: SprawdzenieStali | null;
}

const najwazniejszy = (lista: readonly SprawdzenieStali[]): SprawdzenieStali | null =>
  NAJPIERW.flatMap((id) => lista.filter((s) => s.id === id && s.status === 'przekroczone'))[0] ?? null;

export function odpowiedzStali({ sprawdzenia, belka }: Pick<BelkaStalowaUkladu, 'sprawdzenia' | 'belka'>): OdpowiedzStali {
  const przekroczony = najwazniejszy(sprawdzenia);
  const { nazwa } = belka.przekroj;

  if (przekroczony) return { zdanie: `${nazwa} ${NIE_WYTRZYMA[przekroczony.id]}`, przekroczony };
  const najwiecej = Math.max(...sprawdzenia.map((s) => (s.grupa === 'nosnosc' ? s.wytezenie : 0)));

  return { zdanie: `${nazwa} wytrzyma, ${zapasSlowami(1 / najwiecej)}`, przekroczony };
}

const GESTOSC_STALI_KG_M3 = 7850;

export const masaNaMetr = ({ A }: Pick<BelkaStalowaUkladu['belka']['przekroj'], 'A'>): number => (A / 1e6) * GESTOSC_STALI_KG_M3;

export function ktoTrzymaSlowem({ ktoTrzyma }: Pick<BelkaStalowaUkladu['belka'], 'ktoTrzyma'>): string {
  switch (ktoTrzyma.rodzaj) {
    case 'nikt': return 'nic między podporami';
    case 'plyta': return 'płyta na całej długości';
    case 'belki': return `belki poprzeczne w ${ktoTrzyma.gdzieM.length === 1 ? 'jednym miejscu' : `${ktoTrzyma.gdzieM.length} miejscach`}`;
    default: return ktoTrzyma satisfies never;
  }
}

export function coWidac({ pas }: Pick<KsztaltBelki, 'pas'>, ugiecieMm: number): string {
  if (!pas) return `Belka ugina się o ${zJednostka(ugiecieMm, 'ugiecie')}. Na rysunku ${POWIEKSZENIE_UGIECIA} razy bardziej.`;

  return pas.rodzaj === 'stoi'
    ? `Górny pas wychyla się w bok o ${zJednostka(pas.wBokMm, 'ugiecie')}. Kształt jest powiększony.`
    : 'Kształt jest z obliczeń. Jak daleko belka ucieknie, to już tylko pokaz.';
}
