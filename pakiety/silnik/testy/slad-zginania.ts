import { Liczba, zbudujModel, zrodlaKroku, zrodlaLiczby, type Model, type Projekt } from '../src/index.ts';
import { sladSprawdzenia } from '../src/sgn/index.ts';
import { przypadkiPodstawowe } from '../src/statyka/belka.ts';
import { obwiedniaSgn } from '../src/statyka/kombinacje.ts';
import { zmniejszNadPodporami } from '../src/statyka/moment-podporowy.ts';
import type { Krok } from '../src/wyniki.ts';
import { jakPracuje } from './jak-pracuje.ts';

export interface SladZginania {
  readonly projekt: Projekt;
  readonly model: Model;
  readonly kroki: readonly Krok[];
}

export function sladZginania(projekt: Projekt, model: Model = zbudujModel(projekt)): SladZginania | null {
  const { dlugosc, podpory } = projekt.belka;

  if (podpory.some((p) => p.x > dlugosc)) return null;
  const przypadki = przypadkiPodstawowe(model);

  if (!przypadki.ok) return null;

  return { projekt, model, kroki: sladSprawdzenia(model, zmniejszNadPodporami(model, przypadki.wartosc, obwiedniaSgn(model, przypadki.wartosc)), 'zginanie', przypadki.wartosc) };
}

const nazwa = ({ pochodzenie }: Liczba): string => ('nazwa' in pochodzenie ? pochodzenie.nazwa : '');

const liczby = (zrodla: ReturnType<typeof zrodlaLiczby>): readonly Liczba[] => (zrodla ?? []).filter((q) => q instanceof Liczba);

export function miejsceZginania({ projekt, model, kroki }: SladZginania): string | null {
  const zrodla = liczby(zrodlaKroku(kroki.find((k) => k.symbol === 'M_{Ed}') ?? {}));
  const przekroj = zrodla.find((l) => nazwa(l).startsWith('Przekrój'));

  if (!przekroj) return null;
  const { wartosc: x } = przekroj;
  const gdzie = nazwa(przekroj);
  const wPolu = /(?:w przęśle|na wsporniku)$/u.test(gdzie) ? ((x / projekt.belka.dlugosc) * 1e4).toFixed(0) : '';
  const strona = kroki.some((k) => k.symbol === 'A_{s1}' && k.opis.includes('(dół')) ? 'dol' : 'gora';
  const sekcja = model.sekcje.find((s) => s.odX <= x && x <= s.doX)!;
  const uklad = zrodla.flatMap((l) => [nazwa(l), ...(nazwa(l).startsWith('Moment od obciążeń') ? liczby(zrodlaLiczby(l)).map(nazwa) : [])]).map((n) => n.replace(/ w x = .*$/u, ''));

  return JSON.stringify([gdzie, wPolu, strona, jakPracuje(model, sekcja, strona), uklad.toSorted()]);
}
