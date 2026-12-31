import { osiePozaPretem } from '@strzemie/silnik';
import { LUZ_NA_KONCU_M, maWymiar, metry, type ObciazenieUkladu, type PrzekrojUkladu, type Uklad } from './schemat.ts';
import { zZapisanyKsztalt } from './wersje.ts';

export interface PoprawionyUklad {
  readonly uklad: Uklad;
  readonly zmiany: readonly string[];
}

interface PoPoprawce {
  readonly zostaje: readonly ObciazenieUkladu[];
  readonly zmiana?: string;
}

type Rodzaj<R extends ObciazenieUkladu['rodzaj']> = Extract<ObciazenieUkladu, { rodzaj: R }>;

const nazwa = (o: ObciazenieUkladu): string => o.nazwa || o.id;

const usuniete = (o: ObciazenieUkladu, gdzieM: number, dlugoscM: number): PoPoprawce => ({
  zostaje: [], zmiana: `Usunięto obciążenie ${nazwa(o)}: leżało ${metry(gdzieM)} od początku pręta, który ma ${metry(dlugoscM)}, więc na nic nie działało.`,
});

const miesciSie = (xM: number, dlugoscM: number): boolean => xM <= dlugoscM + LUZ_NA_KONCU_M;

function przytnij(o: Rodzaj<'liniowe' | 'skrecajace_liniowe'>, dlugoscM: number): PoPoprawce {
  if (miesciSie(o.x1, dlugoscM) && miesciSie(o.x2, dlugoscM)) return { zostaje: [o] };

  if (o.x1 >= dlugoscM) return usuniete(o, o.x1, dlugoscM);

  const czesc = (dlugoscM - o.x1) / (o.x2 - o.x1);
  const naKoncu = o.rodzaj === 'liniowe' ? { q2: o.q1 + (o.q2 - o.q1) * czesc } : { t2: o.t1 + (o.t2 - o.t1) * czesc };

  return { zostaje: [{ ...o, x2: dlugoscM, ...naKoncu }], zmiana: `Obciążenie ${nazwa(o)} wystawało poza pręt. Kończy się teraz razem z nim, na ${metry(dlugoscM)}.` };
}

function bezNieznanejKrzywizny(o: Rodzaj<'temperatura'>, przekroj: (idPreta: string) => PrzekrojUkladu | undefined): PoPoprawce {
  const naPretach = o.prety.map((idPreta) => {
    const s = przekroj(idPreta);

    return { idPreta, roznica: maWymiar(s, 'h') ? o.roznica : 0, roznicaBok: maWymiar(s, 'b') ? (o.roznicaBok ?? 0) : 0 };
  });

  const zmienione = naPretach.filter((p) => p.roznica !== o.roznica || p.roznicaBok !== (o.roznicaBok ?? 0));

  if (zmienione.length === 0) return { zostaje: [o] };

  const bezZmian = o.prety.filter((idPreta) => !zmienione.some((p) => p.idPreta === idPreta));

  const osobne = zmienione.filter((p) => p.roznica !== 0 || p.roznicaBok !== 0 || (o.rownomierna ?? 0) !== 0).map(({ idPreta, roznica, roznicaBok }) => ({
    ...o, id: o.prety.length === 1 ? o.id : `${o.id} ${idPreta}`, prety: [idPreta], roznica, ...(o.roznicaBok !== undefined && { roznicaBok }),
  }));

  return {
    zostaje: [...(bezZmian.length > 0 ? [{ ...o, prety: bezZmian }] : []), ...osobne],
    zmiana: `Nierówne ogrzanie ${nazwa(o)} zniknęło z pręta ${zmienione.map((p) => p.idPreta).join(', ')}: jego przekrój nie ma podanego wymiaru, więc nic tam nie zmieniało.`,
  };
}

function bezNieliczonegoPojazdu(u: Uklad, o: Rodzaj<'pojazd'>, dlugoscM: number): PoPoprawce {
  if (!o.przejazd) return osiePozaPretem(o, dlugoscM).length === o.osie.length ? usuniete(o, o.x, dlugoscM) : { zostaje: [o] };

  const naZmiane = u.przypadki.find((p) => p.id === o.przypadek)?.grupa !== undefined;
  const pierwszy = u.obciazenia.find((q) => q.rodzaj === 'pojazd' && q.przejazd && q.przypadek === o.przypadek);

  return !naZmiane || pierwszy === o ? { zostaje: [o] } : {
    zostaje: [{ ...o, przejazd: false }], zmiana: `Pojazd ${nazwa(o)} stoi tam, gdzie go postawiono. W schemacie, który działa na zmianę z innymi, przejeżdża jeden pojazd.`,
  };
}

function poprawObciazenie(u: Uklad, o: ObciazenieUkladu): PoPoprawce {
  if (!('prety' in o)) return { zostaje: [o] };

  const pret = new Map(u.prety.map((p) => [p.id, p]));

  if (o.rodzaj === 'temperatura') return bezNieznanejKrzywizny(o, (idPreta) => u.przekroje.find((s) => s.id === pret.get(idPreta)?.przekroj));

  const wezel = new Map(u.wezly.map((w) => [w.id, w]));

  const dlugoscM = o.prety.reduce((suma, idPreta) => {
    const p = pret.get(idPreta);
    const [a, b] = [p && wezel.get(p.od), p && wezel.get(p.do)];

    return a && b ? suma + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) : NaN;
  }, 0);

  if (Number.isNaN(dlugoscM)) return { zostaje: [o] };

  if (o.rodzaj === 'pojazd') return bezNieliczonegoPojazdu(u, o, dlugoscM);

  if ('x1' in o) return przytnij(o, dlugoscM);

  return miesciSie(o.x, dlugoscM) ? { zostaje: [o] } : usuniete(o, o.x, dlugoscM);
}

export type Zapisane = string | number | boolean | null | undefined | readonly Zapisane[] | { readonly [pole: string]: Zapisane };

export function poprawStaryUklad(json: Zapisane): PoprawionyUklad | null {
  const odczytany = zZapisanyKsztalt.safeParse(json);

  if (!odczytany.success) return null;

  const poprawione = odczytany.data.obciazenia.map((o) => poprawObciazenie(odczytany.data, o));

  return { uklad: { ...odczytany.data, obciazenia: poprawione.flatMap((p) => p.zostaje) }, zmiany: poprawione.flatMap((p) => p.zmiana ?? []) };
}
