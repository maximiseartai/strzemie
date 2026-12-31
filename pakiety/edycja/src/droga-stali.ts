import { ciezarWarstwy, coZmienia, Liczba, liczbyW, Wybor, zbierzStrop, type Dokument, type SkadDana, type Strop, type ZrodloLiczby } from '@strzemie/silnik';
import { zbierzBelkeStropowa, type BelkaStalowaUkladu, type Uklad, type ZebranaBelka } from '@strzemie/uklady';
import { rozpietoscBelki } from './belka-stalowa.ts';
import { zrodlaUkladu } from './zrodla-rygla.ts';

type Zrodla = readonly ZrodloLiczby[];

type Sciezka = readonly string[];

const TA_SAMA = 1e-6;

const Z_ELEMENTU: ReadonlySet<string> = new Set(['gatunek', 'metoda', 'obciazenieNa', 'ugiecieGraniczne']);

function wartoscW(dokument: Dokument | null, sciezka: Sciezka): number {
  const liczba = dokument && Liczba.zMiejsca({ dokument, sciezka });

  return liczba instanceof Liczba ? liczba.wartosc : Number.NaN;
}

function dalejRownomierna(inny: Uklad, u: Uklad): Uklad {
  const obciazenia = inny.obciazenia.map((o, nr) => {
    const przed = u.obciazenia[nr];

    if (o.rodzaj !== 'liniowe' || przed?.rodzaj !== 'liniowe') return o;
    const q = o.q1 === przed.q1 ? o.q2 : o.q1;

    return { ...o, x2: rozpietoscBelki(inny), q1: q, q2: q };
  });

  return { ...inny, obciazenia };
}

const jednoPrzeslo = (u: Uklad) => ({ dlugosc: rozpietoscBelki(u), podpory: [] });

function stropW({ obciazenia }: Uklad, nr: number): Strop | null {
  const o = obciazenia[nr];

  return o?.rodzaj === 'liniowe' && o.zeStropu ? o.zeStropu.strop : null;
}

interface StropBelki {
  readonly naM2: Liczba;
  readonly rozstaw: Zrodla;
}

function stropObciazenia(u: Uklad, nr: number): StropBelki | null {
  const o = u.obciazenia[nr];

  if (o?.rodzaj !== 'liniowe' || !o.zeStropu) return null;
  const { czesc, strop } = o.zeStropu;
  const zebrany = zbierzStrop(strop, jednoPrzeslo(u));
  const [naM2, razem] = czesc === 'stale' ? [zebrany.g, zebrany.stale] : [zebrany.q, zebrany.zmienne];

  if (Math.abs(o.q1 - razem) > TA_SAMA) return null;
  const wzor = u.obciazenia.findLastIndex((_, i) => stropW(u, i)?.id === strop.id);
  const wStropie = ['obciazenia', String(wzor), 'zeStropu', 'strop'];
  const dana = (...sciezka: Sciezka): Zrodla => [Liczba.zMiejsca({ dokument: u, sciezka: [...wStropie, ...sciezka] }) ?? []].flat();
  const warstwy = strop.warstwy.map((w, i) => Liczba.zRachunku(`Warstwa „${w.nazwa}”`, ciezarWarstwy(w), 'kN/m²', () => ('g' in w ? dana('warstwy', String(i), 'g') : [...dana('warstwy', String(i), 'grubosc'), ...dana('warstwy', String(i), 'ciezar')])));

  const zUzytkowania = (): Zrodla => [...coZmienia(u, liczbyW(Liczba.dane(u)), (inny) => [zbierzStrop(stropW(inny, wzor) ?? strop, jednoPrzeslo(inny)).q]).flat(), ...dana('uzytkowanie')];

  return { naM2: czesc === 'stale' ? Liczba.zRachunku('Warstwy stropu', naM2, 'kN/m²', warstwy) : Liczba.zRachunku('Obciążenie użytkowe stropu', naM2, 'kN/m²', zUzytkowania), rozstaw: dana('rozklad', 'szerokosc') };
}

export function skadDaneBelki(u: Uklad, { element, belka, obciazenie, pas }: BelkaStalowaUkladu): SkadDana {
  const nrElementu = (u.elementy ?? []).findIndex((e) => e.id === element.id);
  const nrPrzekroju = u.przekroje.findIndex((p) => u.prety.some((q) => element.prety.includes(q.id) && q.przekroj === p.id));
  const stropy = new Map(u.obciazenia.flatMap((_, nr) => [stropObciazenia(u, nr) ?? []].flat().map((s) => [nr, s] as const)));

  const policz = (inny: Uklad): ZebranaBelka | null => {
    const zebrana = zbierzBelkeStropowa(dalejRownomierna(inny, u), element.id);

    return zebrana.ok ? zebrana : null;
  };

  const rama = zrodlaUkladu(u, policz);
  const wElemencie = (pole: string): Zrodla => [Liczba.zMiejsca({ dokument: u, sciezka: ['elementy', String(nrElementu), ...pole.split('.')] }) ?? []].flat();
  const alboPrzyjete = (pole: string, przyjete: string): Zrodla => (wElemencie(pole).length > 0 ? wElemencie(pole) : [Wybor.zMiejsca({ dokument: u, sciezka: ['elementy', String(nrElementu), pole] }, przyjete)]);

  const odStropu = (z: ZrodloLiczby): Zrodla => {
    const [grupa, nr, pole] = z instanceof Liczba && z.pochodzenie.rodzaj === 'dane' ? z.pochodzenie.sciezka : [];
    const strop = grupa === 'obciazenia' && (pole === 'q1' || pole === 'q2') ? stropy.get(Number(nr)) : undefined;

    return strop ? [strop.naM2, ...strop.rozstaw] : [z];
  };

  const zUkladu = (czesc: 'belka' | 'obciazenie', sciezka: Sciezka): Zrodla => {
    const wartosc = (b: ZebranaBelka | null): number => wartoscW(b && b[czesc], sciezka);

    return [...rama.coZmienia(null, wartosc).flatMap(odStropu), ...coZmienia(u, liczbyW(Liczba.dane(u).elementy?.[nrElementu] ?? []), (inny) => [wartosc(policz(inny))]).flat()];
  };

  const zPasa = (pole: string | undefined): Zrodla => {
    const [stale, zmienne] = (['stale', 'zmienne'] as const).map((czesc) => [...stropy].find(([nr]) => {
      const o = u.obciazenia[nr];

      return o?.rodzaj === 'liniowe' && o.zeStropu?.czesc === czesc;
    })?.[1]);

    if (pole === 'rozstawM') return stale?.rozstaw ?? zmienne?.rozstaw ?? [];

    return [(pole === 'staleKNm2' ? stale : zmienne)?.naM2 ?? []].flat();
  };

  const zBelki = (sciezka: Sciezka): Zrodla => {
    const [pole = '', nizej] = sciezka;

    if (pole === 'przekroj') return [Liczba.zMiejsca({ dokument: u, sciezka: ['przekroje', String(nrPrzekroju), 'nazwa'] }) ?? []].flat();

    if (Z_ELEMENTU.has(pole)) return alboPrzyjete(pole, String(Liczba.zMiejsca({ dokument: belka, sciezka })?.wartosc ?? ''));

    if (pole === 'ktoTrzyma' && nizej === 'rodzaj') return wElemencie('gornyPas.trzyma');
    const znalezione = zUkladu('belka', sciezka);

    return pole === 'oparcie' && znalezione.length === 0 ? alboPrzyjete(pole, `${wartoscW(belka, sciezka)}\u202fmm`) : znalezione;
  };

  const znajdz = new Map<Dokument, (sciezka: Sciezka) => Zrodla>([[belka, zBelki], [obciazenie, (sciezka) => zUkladu('obciazenie', sciezka)], ...(pas ? [[pas, ([pole]: Sciezka) => zPasa(pole)] as const] : [])]);
  const znane = new Map<string, Zrodla>();

  return ({ dokument, sciezka }) => {
    const wyzej = znajdz.get(dokument);

    if (!wyzej) return null;
    const klucz = `${dokument === belka ? 'belka' : dokument === pas ? 'pas' : 'obciazenie'}.${sciezka.join('.')}`;
    const jest = znane.get(klucz) ?? wyzej(sciezka);
    znane.set(klucz, jest);

    return jest;
  };
}
