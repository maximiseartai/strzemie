/**
 * To, czego potrzeba, żeby rozrysować pręty pod obwiednią momentów: poziomy nośności opisane prętami, a dla każdego końca pręta miejsce,
 * w którym reszta prętów wystarcza już sama, i najkrótszy koniec, przy którym linia nośności nie wchodzi w obwiednię, 9.2.1.3.
 */
import type { Model, Sekcja } from '../model.ts';
import type { Analiza, Tablica } from '../wyniki.ts';
import { sekcjaW } from './wzdluz.ts';
import { zakotwieniaGrup } from './zakotwienie.ts';
import { nosnoscZginania, udzialZakotwienia, zakotwioneWMiejscu } from './zginanie.ts';
import { polozeniePreta, skladPretow, type Sklad, type Strona } from './wspolne.ts';

/** Odcinek, na którym wszystkie pręty tej strony są zakotwione, więc nośność jest stała. */
export interface PoziomNosnosci {
  strona: Strona;
  od: number;
  do: number;
  /** kNm. */
  MRd: number;
  /** Pręty tej strony, od najgrubszych. */
  sklad: Sklad;
}

export interface KoniecGrupy {
  /** Indeks w `projekt.zbrojenie.prety`. */
  indeksGrupy: number;
  strona: Strona;
  koniec: 'odX' | 'doX';
  /** Gdzie grupa kończy się teraz, m. */
  x: number;
  /** Gdzie przesunięta obwiednia schodzi do nośności pozostałych prętów, m, i ile wynosi tam moment, kNm. Dalej ten pręt nie jest już potrzebny. */
  zbedny: { x: number; M: number };
  /** Najkrótszy koniec, przy którym nośność mieści się jeszcze nad obwiednią, m. */
  najblizej: number;
  /** Długość zakotwienia przy pełnym naprężeniu, mm. */
  lbd: number;
}

export interface Rozrysowanie {
  poziomy: PoziomNosnosci[];
  /** Tylko końce, przy których jest co pokazać: pręt jest gdzieś potrzebny i przestaje być potrzebny przed końcem belki. */
  konce: KoniecGrupy[];
}

const STRONY = ['dol', 'gora'] as const;

/** null = belka zgina się w dwóch kierunkach, więc jej nośność nie zależy od samego momentu w pionie. */
export function rozrysujPrety(model: Model, analiza: Pick<Analiza, 'sgnPrzesunieta' | 'nosnosci'>): Rozrysowanie | null {
  if (model.przestrzen) return null;
  const lbd = zakotwieniaGrup(model);
  return { poziomy: STRONY.flatMap((s) => poziomyStrony(model, analiza, s, lbd)), konce: konceGrup(model, analiza, lbd) };
}

function poziomyStrony(model: Model, { nosnosci }: Pick<Analiza, 'nosnosci'>, strona: Strona, lbd: readonly number[]): PoziomNosnosci[] {
  const { x } = model;
  const MRd = strona === 'dol' ? nosnosci.MRdDol : nosnosci.MRdGora;
  const wynik: PoziomNosnosci[] = [];
  /** Stacja, na której kończy się ostatni poziom. */
  let koniec = -1;
  for (let i = 0; i < x.length; i++) {
    const wSekcji = new Set(sekcjaW(model, i).prety.filter((p) => polozeniePreta(model, p) === strona).map((p) => p.indeksGrupy));
    if (wSekcji.size === 0 || [...wSekcji].some((g) => udzialZakotwienia(model.kawalki[g]!, lbd[g]!, x[i]!) < 1)) continue;
    const ostatni = wynik.at(-1);
    if (ostatni && koniec === i - 1 && Math.abs(MRd[i]! - ostatni.MRd) <= 0.002 * ostatni.MRd) {
      ostatni.do = x[i]!;
      koniec = i;
      continue;
    }
    koniec = i;
    wynik.push({ strona, od: x[i]!, do: x[i]!, MRd: MRd[i]!, sklad: skladPretow(model, sekcjaW(model, i), strona) });
  }
  return wynik.filter((p) => p.do > p.od);
}

function konceGrup(model: Model, { sgnPrzesunieta }: Pick<Analiza, 'sgnPrzesunieta'>, lbd: readonly number[]): KoniecGrupy[] {
  const { x, projekt: { belka: { dlugosc: L }, zbrojenie: { prety: grupy } } } = model;
  return grupy.flatMap((g, nr): KoniecGrupy[] => {
    if (g.polozenie === 'bok') return [];
    const strona = g.polozenie;
    const M: Tablica = strona === 'dol' ? sgnPrzesunieta.Mmax : sgnPrzesunieta.Mmin.map((v) => -v);
    const nosnosc = nosnosciBezGrupy(model, strona, nr, lbd);
    /** Moment, którego nie przeniosą pozostałe pręty, kNm. */
    const brakuje = Float64Array.from(x, (_, i) => M[i]! - nosnosc(i).bez);
    const najwiecej = M.reduce((a, v) => Math.max(a, v), 0);
    const potrzebny = (i: number) => brakuje[i]! > 1e-6 * najwiecej;

    const odcinki: [number, number][] = [];
    for (let i = 0; i < x.length; i++) {
      if (!potrzebny(i)) continue;
      const od = i;
      while (i + 1 < x.length && potrzebny(i + 1)) i++;
      odcinki.push([od, i]);
    }
    if (odcinki.length === 0) return [];
    // Obchodzą nas odcinki, na których pręt leży, razem z tym, co z nich wystaje. Pręt tak krótki, że nie sięga żadnego, dostaje najbliższy.
    const poza = ([od, k]: [number, number]) => Math.max(0, g.odX - x[k]!, x[od]! - g.doX);
    const lezyNa = odcinki.filter((o) => poza(o) === 0);
    const uzyte = lezyNa.length > 0 ? lezyNa : [odcinki.reduce((a, b) => (poza(b) < poza(a) ? b : a))];
    const [pierwsza, ostatnia] = [uzyte[0]![0], uzyte.at(-1)![1]];

    const koniec = (ktory: 'odX' | 'doX'): KoniecGrupy[] => {
      const lewy = ktory === 'odX';
      const [i, obok] = lewy ? [pierwsza, pierwsza - 1] : [ostatnia, ostatnia + 1];
      if (obok < 0 || obok >= x.length) return [];
      // Przecięcie obwiedni z nośnością reszty leży między stacjami.
      const t = brakuje[i]! / (brakuje[i]! - brakuje[obok]!);
      const zbedny = x[i]! + t * (x[obok]! - x[i]!);
      let najblizej = zbedny;
      for (let k = pierwsza; k <= ostatnia; k++) {
        const { bez, z } = nosnosc(k);
        const udzial = Math.min(1, Math.max(0, brakuje[k]!) / Math.max(z - bez, 1e-9));
        const potrzeba = (udzial * lbd[nr]!) / 1000;
        najblizej = lewy ? Math.min(najblizej, x[k]! - potrzeba) : Math.max(najblizej, x[k]! + potrzeba);
      }
      return [{
        indeksGrupy: nr, strona, koniec: ktory, x: g[ktory], lbd: lbd[nr]!, zbedny: { x: zbedny, M: M[i]! + t * (M[obok]! - M[i]!) },
        najblizej: Math.min(L, Math.max(0, najblizej)),
      }];
    };
    return [...koniec('odX'), ...koniec('doX')];
  });
}

/** Nośność w stacji bez jednej grupy i z nią w pełni zakotwioną, także tam, dokąd pręt teraz nie sięga. */
function nosnosciBezGrupy(model: Model, strona: Strona, nr: number, lbd: readonly number[]): (i: number) => { bez: number; z: number } {
  const policzone = new Map<string, { bez: number; z: number }>();
  return (i) => {
    const sekcja = sekcjaW(model, i);
    // Pręt, o który pytamy, sam nie zmienia nośności reszty, więc jego zakotwienie nie rozdziela stacji.
    const klucz = [sekcja.indeks, ...model.kawalki.map((k, g) => (g === nr ? 0 : udzialZakotwienia(k, lbd[g]!, model.x[i]!)))].join();
    let n = policzone.get(klucz);
    if (!n) {
      const { prety: reszta } = zakotwioneWMiejscu(model, { ...sekcja, prety: sekcja.prety.filter((p) => p.indeksGrupy !== nr) }, lbd, model.x[i]!);
      const MRd = (prety: Sekcja['prety']) => nosnoscZginania(model, { ...sekcja, prety }, strona).MRd;
      policzone.set(klucz, (n = { bez: MRd(reszta), z: MRd([...reszta, ...model.prety[nr]!]) }));
    }
    return n;
  };
}
