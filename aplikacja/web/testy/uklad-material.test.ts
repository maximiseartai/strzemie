import { describe, expect, it } from 'vitest';
import { cechyMaterialu, ruchWezla, zUklad, type Uklad } from '@strzemie/uklady';
import { STAL, dodajMoment, dodajPret, dodajSile, pret, pustyUklad, ustawMaterial, ustawProfil, zCiezarem } from '@strzemie/edycja/uklad';
import { jestWlasny, materialPreta, opisMaterialu, POLA_MATERIALU, zmienMaterial, zZwyklegoMaterialu } from '@strzemie/edycja/material';
import { ustawPodpore } from '@strzemie/edycja/podpory';
import { dodajTemperature } from '@strzemie/edycja/wymuszenia';
import { jestObliczona, wynikRamy, type Obliczona } from '../src/uklad/wynik.ts';
import { ZACZATKI, zbudujZaczatek, type IdZaczatku } from '@strzemie/edycja/zaczatki';

const zaczatki = Object.keys(ZACZATKI) as IdZaczatku[];

const L = 4;

const [B_M, H_M] = [0.3, 0.5];

const wszystkie = (u: Uklad): ReadonlySet<string> => new Set(u.prety.map((p) => p.id));

function obliczona(u: Uklad): Obliczona {
  const w = wynikRamy(u);

  if (!jestObliczona(w)) throw new Error('Konstrukcja się nie policzyła.');

  return w;
}

const wspornik = (): Uklad => ustawPodpore(dodajPret(pustyUklad(), { x: 0, y: 0, z: 0 }, { x: L, y: 0, z: 0 }).u, new Set(['A']), { rodzaj: 'utwierdzenie', kat: 0, wBok: false });

const koniec = (u: Uklad) => {
  const w = obliczona(u);

  return ruchWezla(w.teraz, w.policzony.model.numerWezla.get('B')!).przesuniecie;
};

const wlasny = (u: Uklad, nazwa: string, v: number): Uklad => zmienMaterial(u, wszystkie(u), (c) => POLA_MATERIALU.find((p) => p.nazwa === nazwa)!.zmien(c, v));

describe('własny materiał pręta: wzory zamknięte na wsporniku 300 × 500 mm', () => {
  const [E_GPA, P, CIEZAR, ALFA, T] = [20, 30, 12, 7, 20];
  const EI = (E_GPA * 1e6 * B_M * H_M ** 3) / 12;

  it('moduł E: siła na końcu ugina o PL³/3EI', () => {
    const u = dodajSile(wlasny(wspornik(), 'Moduł E', E_GPA), { wezel: 'B' }, P, 'dol').u;

    expect(-koniec(u)[1]).toBeCloseTo((1000 * P * L ** 3) / (3 * EI), 6);
  });

  it('ciężar: sam pręt ugina się o γbh·L⁴/8EI', () => {
    const u = zCiezarem(wlasny(wlasny(wspornik(), 'Moduł E', E_GPA), 'Ciężar', CIEZAR), true);

    expect(-koniec(u)[1]).toBeCloseTo((1000 * CIEZAR * B_M * H_M * L ** 4) / (8 * EI), 6);
  });

  it('rozszerzalność: ogrzany wydłuża się o αtL', () => {
    const u = dodajTemperature(wlasny(wspornik(), 'Rozszerzalność', ALFA), ['AB']).u;

    expect(koniec(u)[0]).toBeCloseTo(1000 * ALFA * 1e-6 * T * L, 9);
  });

  it('moduł G: skręcanie rośnie odwrotnie do G, a zmieniony E zostawia stosunek G/E', () => {
    const skrecony = (g: number) => {
      const plaski = wlasny(wspornik(), 'Moduł G', g);
      const { u, id } = dodajMoment(plaski, { wezel: 'B' }, 10);
      const w = obliczona({ ...u, ruchy: undefined, obciazenia: u.obciazenia.map((o) => (o.id === id ? { ...o, pochylenie: 90 } : o)) } as Uklad);

      return Math.hypot(...ruchWezla(w.teraz, w.policzony.model.numerWezla.get('B')!).obrot);
    };

    expect(skrecony(5) / skrecony(10)).toBeCloseTo(2, 6);

    const przed = cechyMaterialu(wspornik().materialy[0]!);
    const po = cechyMaterialu(wlasny(wspornik(), 'Moduł E', E_GPA).materialy[0]!);

    expect(po.gMPa / po.eMPa).toBeCloseTo(przed.gMPa / przed.eMPa, 12);
  });
});

const zRyglemObok = (u: Uklad): Uklad => dodajPret(u, { x: 6, y: 4, z: 0 }, { x: 10, y: 4, z: 0 }).u;

describe('materiał na ekranie ramy', () => {
  it.each(zaczatki)('%s: przepisanie tych samych liczb do własnego materiału niczego nie zmienia, a powrót oddaje poprzedni', (id) => {
    const u = zbudujZaczatek(id);
    const wlasne = zmienMaterial(u, wszystkie(u), (c) => c);
    const [przed, po] = [obliczona(u), obliczona(wlasne)];
    const wrocony = zZwyklegoMaterialu(wlasne, wszystkie(wlasne));

    expect(po.naj.M.wartosc).toBeCloseTo(przed.naj.M.wartosc, 9);
    expect(po.naj.N.wartosc).toBeCloseTo(przed.naj.N.wartosc, 9);
    expect(po.ruch).toBeCloseTo(przed.ruch, 9);
    expect(wlasne.materialy).toHaveLength(1);
    expect(jestWlasny(wlasne.materialy[0]!)).toBe(true);
    expect(wrocony.materialy.map(cechyMaterialu)).toEqual(u.materialy.map(cechyMaterialu));
    expect(wrocony.materialy.some(jestWlasny)).toBe(false);
    expect(zUklad.safeParse(wlasne).success).toBe(true);
  });

  it('nowy pręt dziedziczy materiał ramy: własny i inną klasę betonu', () => {
    const rama = zbudujZaczatek('rama');
    const drewno = wlasny(rama, 'Moduł E', 11);
    const slabszy = ustawMaterial(rama, wszystkie(rama), { rodzaj: 'beton', beton: 'C20/25', kruszywo: 16, ciezar: 25 });

    for (const u of [rama, drewno, slabszy]) {
      const nowa = zRyglemObok(u);

      expect(nowa.prety).toHaveLength(u.prety.length + 1);
      expect(nowa.materialy).toHaveLength(1);
    }

    const jeden = zmienMaterial(rama, new Set(['CD']), (c) => ({ ...c, eMPa: 11_000 }));

    expect(materialPreta(zRyglemObok(jeden), pret(zRyglemObok(jeden), 'DE'))).toMatchObject({ rodzaj: 'beton' });
  });

  it('wspólny materiał ramy ma pierwszeństwo, dopóki ktoś w piórze nie wybierze czegoś innego', () => {
    const [od, dokad] = [{ x: 6, y: 4, z: 0 }, { x: 10, y: 4, z: 0 }];

    const nowy = (u: Uklad, profil: string | null, jakRama = true) => {
      const po = dodajPret(u, od, dokad, false, profil, jakRama).u;
      const p = pret(po, 'DE');

      return [materialPreta(po, p)!.id, po.przekroje.find((s) => s.id === p.przekroj)!.rodzaj];
    };

    const rama = zbudujZaczatek('rama');
    const slabszy = ustawMaterial(rama, wszystkie(rama), { rodzaj: 'beton', beton: 'C20/25', kruszywo: 16, ciezar: 25 });
    const drewno = wlasny(rama, 'Moduł E', 11);
    const stalowa = ustawProfil(rama, wszystkie(rama), 'IPE 300');
    const lepszaStal = wlasny(stalowa, 'Ciężar', 80);
    const [idBetonu, idDrewna, idStali] = [slabszy, drewno, lepszaStal].map((u) => u.materialy[0]!.id);

    expect(nowy(slabszy, null)).toEqual([idBetonu, 'ksztalt']);
    expect(nowy(slabszy, null, false)).toEqual([idBetonu, 'ksztalt']);
    expect(nowy(slabszy, 'HEB 200')).toEqual(['stal', 'wlasny']);
    expect(nowy(drewno, null)).toEqual([idDrewna, 'ksztalt']);
    expect(nowy(drewno, null, false)).toEqual(['beton', 'ksztalt']);
    expect(nowy(stalowa, 'IPE 300')).toEqual(['stal', 'wlasny']);
    expect(nowy(stalowa, null)).toEqual(['beton', 'ksztalt']);
    expect(nowy(lepszaStal, 'HEB 200')).toEqual([idStali, 'wlasny']);
    expect(nowy(lepszaStal, 'HEB 200', false)).toEqual(['stal', 'wlasny']);
  });

  it('inny profil w pręcie z własną stalą zostawia ją, a „Stal” oddaje zwykłą', () => {
    const rama = zbudujZaczatek('rama');
    const u = wlasny(ustawProfil(rama, wszystkie(rama), 'IPE 300'), 'Ciężar', 80);
    const id = u.materialy[0]!.id;

    expect(ustawProfil(u, wszystkie(u), 'HEB 200', true).materialy.map((m) => m.id)).toEqual([id]);
    expect(ustawProfil(u, wszystkie(u), 'HEB 200').materialy.map((m) => m.id)).toEqual(['stal']);
  });

  it('ten sam materiał wpisany w dwóch prętach jest jeden, a wydruk podaje wszystkie cztery liczby', () => {
    const rama = zbudujZaczatek('rama');
    const drewno = { eMPa: 11_000, gMPa: 690, ciezarKNm3: 4.2, alfaT: 5e-6 };
    const u = [...wszystkie(rama)].reduce((v, id) => zmienMaterial(v, new Set([id]), () => drewno), rama);

    expect(u.materialy).toHaveLength(1);
    expect(opisMaterialu(u.materialy[0]!)).toBe('E = 11\u202fGPa, G = 0,69\u202fGPa, ciężar 4,2\u202fkN/m³, α_t = 5·10⁻⁶/°C');
    expect(opisMaterialu(STAL)).toBe('Stal');
  });
});
