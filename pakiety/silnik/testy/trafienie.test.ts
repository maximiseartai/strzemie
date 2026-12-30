import { describe, expect, it } from 'vitest';
import { nowyProjekt, probaModelu, PRZYKLADY, trafienie, zbudujModel, type Projekt } from '../src/index.ts';

const sila = (x: number, P: number) => ({ id: `P${x}`, nazwa: 'P', dzialanie: 'A' as const, rodzaj: 'sila' as const, x, P, mimosrod: 0 });

function sprawdz(zmien: (p: Projekt) => void, projekt = nowyProjekt()) {
  zmien(projekt);
  const model = zbudujModel(projekt);
  const w = probaModelu(model, { materialy: 'srednie' });
  if (!w.ok) throw new Error(w.powod);
  return { proba: w.proba, w: (x: number) => trafienie(model, w.proba, x) };
}

describe('trafienie', () => {
  it('przy jednej sile uznaje miejsce do pół wysokości belki od pęknięcia', () => {
    // Belka 6 m, h = 500 mm, siła w środku: pęka w 3,00 m, a na 97% momentu wystarcza 9 cm od siły.
    const { w } = sprawdz((p) => { p.obciazenia = [sila(3, 100)]; p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 6, srednica: 10, ramiona: 2, rozstaw: 100 }]; });
    expect([2.4, 2.8, 3, 3.24, 3.6].map(w)).toEqual(['obok', 'tutaj', 'tutaj', 'tutaj', 'obok']);
  });
  it('między dwiema równymi siłami każde miejsce jest tak samo dobre, chyba że ma inne pręty', () => {
    const dwieSily = (p: Projekt) => {
      p.obciazenia = [sila(2, 100), sila(4, 100)];
      p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 6, srednica: 10, ramiona: 2, rozstaw: 80 }];
    };
    const { w } = sprawdz(dwieSily);
    expect([1.2, 2.2, 3.8, 5].map(w)).toEqual(['obok', 'takze', 'takze', 'obok']);
    const inne = sprawdz((p) => {
      dwieSily(p);
      p.zbrojenie.prety.push({ id: 'd2', polozenie: 'dol', warstwa: 2, liczba: 2, srednica: 16, odX: 3.6, doX: 6 });
    });
    expect(inne.w(3.8)).toBe('obok');
  });
  it('ukośną rysę uznaje na całej długości, a przy sile w środku także po drugiej stronie', () => {
    const { w, proba: { zniszczenie: z } } = sprawdz((p) => { p.zbrojenie.strzemiona = []; p.zbrojenie.prety[0]!.srednica = 25; p.obciazenia = [sila(3, 200)]; });
    if (z.rodzaj !== 'rysaUkosna') throw new Error(z.rodzaj);
    expect(w(z.x1)).toBe('tutaj');
    expect(w(z.x2)).toBe('tutaj');
    // Ciężar własny też ścina, więc bierzemy lustrzane miejsce, w którym siła poprzeczna jest ta sama.
    expect(w(6 - z.xSrodka)).toBe('takze');
  });
  it('na wspornikowej belce wskazanie wolnego końca to pudło', () => {
    const { w } = sprawdz(() => {}, structuredClone(PRZYKLADY.find((p) => p.id === 'B4')!.projekt));
    expect(w(0.1)).toBe('tutaj');
    expect(w(1.8)).toBe('obok');
  });
});
