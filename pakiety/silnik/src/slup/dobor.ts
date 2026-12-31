/**
 * Dobór prętów słupa: od najlżejszego układu w górę, aż któryś spełni wszystko. Każdy kandydat przechodzi pełne sprawdzenie, bo mocniejsze
 * zbrojenie zmienia też smukłość graniczną i drugi rząd. Program niczego nie zmienia sam, oddaje gotowe zbrojenia do wyboru.
 */
import { zakotwieniePelne } from '../wykaz/zaklad.ts';
import { strzemionaNaZakladzie } from './zaklad.ts';
import { poleKola } from '../przekroj/prety.ts';
import type { DaneSlupa, ZbrojenieSlupa } from './dane.ts';
import { granicePretow } from './konstrukcja.ts';
import { ocenSlup, rysujeSieZaBardzo } from './ocena.ts';
import { geometriaSlupa } from './przekroj.ts';

export interface PropozycjaSlupa {
  zbrojenie: ZbrojenieSlupa;
  /** mm² i część przekroju. */
  As: number;
  rho: number;
  liczba: number;
  wytezenie: number;
  /** Dlaczego warto ją rozważyć. */
  powod: 'najmniejStali' | 'najmniejPretow';
}

export interface DoborSlupa {
  propozycje: PropozycjaSlupa[];
  /** Dlaczego nic nie pasuje. null = coś pasuje. */
  uwaga: string | null;
}

const SREDNICE = [12, 14, 16, 20, 25, 28, 32] as const;
const STRZEMIONA = [6, 8, 10, 12] as const;
const NAJWIECEJ_W_RZEDZIE = 8;
/** Tyle razy cięższe zbrojenie jest jeszcze wyborem, gdy ma mniej prętów. */
const ZA_CIEZKIE = 1.3;
const razem = (z: ZbrojenieSlupa): number => (z.prety.uklad === 'okrag' ? z.prety.liczba : z.prety.dol.liczba + z.prety.gora.liczba + z.prety.przod.liczba + z.prety.tyl.liczba);

/** @param symetria `obie` = tyle samo prętów na przeciwnych bokach, `brak` = `dol` i `gora` osobno, gdy moment ma zawsze ten sam znak */
export function dobierzSlup(dane: DaneSlupa, symetria: 'obie' | 'brak' = 'obie'): DoborSlupa {
  const NEd = Math.max(...dane.zestawy.map((z) => z.N));
  const kandydaci = SREDNICE.flatMap((srednica) => ukladyPretow(dane, srednica, symetria).map((prety) => zeStrzemionami(dane, prety, srednica)))
    .map((zbrojenie) => ({ zbrojenie, liczba: razem(zbrojenie), As: geometriaSlupa({ przekroj: dane.przekroj, zbrojenie }).As }))
    .sort((a, b) => a.As - b.As || a.liczba - b.liczba);
  const sprawdz = (k: (typeof kandydaci)[number]): PropozycjaSlupa | null => {
    const probny = { ...dane, zbrojenie: k.zbrojenie };

    if (rysujeSieZaBardzo(probny, geometriaSlupa(probny))) return null;

    const { geometria: g, sprawdzenia, zestawy, miarodajny } = ocenSlup(probny);
    // Otuliny i wymiarów przekroju dobór nie zmienia, więc ich błędów nie zrzuca na pręty.
    if (sprawdzenia.some((s) => s.status === 'przekroczone' && s.id !== 'otulinaSlupa' && s.id !== 'slupCzySciana' && s.id !== 'skrocenieSlupa')) return null;
    return { ...k, rho: k.As / g.A, wytezenie: zestawy[miarodajny]!.wytezenie, powod: 'najmniejStali' };
  };
  const mozliwe = kandydaci.filter((k) => {
    const g = geometriaSlupa({ przekroj: dane.przekroj, zbrojenie: k.zbrojenie });
    const { AsMin, AsMax } = granicePretow({ ...dane, zbrojenie: k.zbrojenie }, g, NEd);
    return k.As >= AsMin && k.As <= AsMax;
  });
  let najlzejsza: PropozycjaSlupa | null = null;
  for (const k of mozliwe) if ((najlzejsza = sprawdz(k))) break;
  if (!najlzejsza) return { propozycje: [], uwaga: 'Żadne zbrojenie do 4% przekroju nie wystarcza. Powiększ przekrój albo weź mocniejszy beton.' };
  const { As, liczba } = najlzejsza;
  for (const k of mozliwe.filter((q) => q.liczba < liczba && q.As >= As && q.As <= ZA_CIEZKIE * As).sort((a, b) => a.liczba - b.liczba || a.As - b.As)) {
    const p = sprawdz(k);
    if (p) return { propozycje: [najlzejsza, { ...p, powod: 'najmniejPretow' }], uwaga: null };
  }
  return { propozycje: [najlzejsza], uwaga: null };
}

function ukladyPretow({ przekroj }: DaneSlupa, srednica: number, symetria: 'obie' | 'brak'): ZbrojenieSlupa['prety'][] {
  const od = (a: number, b: number) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
  if (przekroj.ksztalt === 'kolo') return od(6, Math.min(40, Math.floor((Math.PI * przekroj.srednica) / (2 * srednica)))).map((liczba) => ({ uklad: 'okrag', liczba, srednica }));
  const w = (liczba: number) => ({ liczba, srednica });
  const wRzedzie = Math.min(NAJWIECEJ_W_RZEDZIE, Math.max(2, Math.floor(przekroj.b / (2 * srednica))));
  const naBoku = Math.min(NAJWIECEJ_W_RZEDZIE - 2, Math.max(0, Math.floor(przekroj.h / (2 * srednica)) - 2));
  return od(2, wRzedzie).flatMap((dol) => (symetria === 'obie' ? [dol] : od(2, wRzedzie)).flatMap((gora) => od(0, naBoku).map((bok) => ({ uklad: 'boki' as const, dol: w(dol), gora: w(gora), przod: w(bok), tyl: w(bok) }))));
}

function zeStrzemionami({ przekroj, zbrojenie, beton, stal, parametry }: DaneSlupa, prety: ZbrojenieSlupa['prety'], srednica: number): ZbrojenieSlupa {
  const [h, b] = przekroj.ksztalt === 'kolo' ? [przekroj.srednica, przekroj.srednica] : [przekroj.h, przekroj.b];
  const strzemie = STRZEMIONA.find((s) => s >= Math.max(zbrojenie.strzemiona.srednica, srednica / 4)) ?? zbrojenie.strzemiona.srednica;
  const najrzadziej = Math.min(20 * srednica, h, b, 400);
  const { odcinekPrzyKoncach: _, ...strzemiona } = zbrojenie.strzemiona;
  const naZakladzie = strzemionaNaZakladzie({ srednica, dlugosc: zakotwieniePelne({ beton, stal, parametry }, srednica).zaklad, najcienszeStrzemie: strzemie, rozstaw: najrzadziej, przyKoncach: 0.6 * najrzadziej });
  const bezSpinek: ZbrojenieSlupa = { ...zbrojenie, prety, strzemiona: { ...strzemiona, ...naZakladzie, spinki: false } };
  if (prety.uklad === 'okrag') return bezSpinek;
  const { prety: lista } = geometriaSlupa({ przekroj, zbrojenie: bezSpinek });
  const naroza = lista.filter((p) => p.narozny);
  const daleko = lista.some((p) => !p.narozny && Math.min(...naroza.map((q) => Math.hypot(p.y - q.y, p.z - q.z))) > 150);
  return { ...bezSpinek, strzemiona: { ...bezSpinek.strzemiona, spinki: daleko } };
}

/** Pole jednego pręta, mm², żeby ekran mógł zamienić potrzebne A_s na sztuki. */
export const ilePretowSlupa = (As: number, srednica: number): number => Math.max(1, Math.ceil(As / poleKola(srednica) - 1e-9));
