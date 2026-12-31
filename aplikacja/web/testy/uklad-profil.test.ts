import { describe, expect, it } from 'vitest';
import { profileSerii } from '@strzemie/silnik';
import { wczytajDokument, type Uklad } from '@strzemie/uklady';
import { dodajPret, jestKratownica, pustyUklad, ustawKratownice, ustawProfil, type Punkt } from '@strzemie/edycja/uklad';
import { naSlupach, podeprzyjNaDole } from '../src/uklad/podparcie.ts';
import { najblizszyWSerii, obrysProfilu, przekrojProfilu, SERIE_PRETOW, wspolnyProfil } from '@strzemie/edycja/profil-stalowy';
import { wynikRamy } from '../src/uklad/wynik.ts';

const p = (x: number, y: number, z = 0): Punkt => ({ x, y, z });

const portal = (profil: string | null, kratownica = false): Uklad => [[p(0, 0), p(0, 4)], [p(0, 4), p(6, 4)], [p(6, 4), p(6, 0)]].reduce((u, [a, b]) => dodajPret(u, a!, b!, kratownica, profil).u, pustyUklad());

const przekroje = (u: Uklad) => u.prety.map((q) => u.przekroje.find((s) => s.id === q.przekroj)!);

describe('profil stalowy w ramie', () => {
  it.each([
    ['IPE 300', 53.8, 8356, 604, 20.1],
    ['HEB 200', 78.1, 5696, 2003, 59.3],
    ['HEA 200', 53.8, 3692, 1336, 21],
  ])('%s ma pole i momenty bezwładności z tablic EN 10365', (nazwa, A, I, Ibok, J) => {
    const s = przekrojProfilu(nazwa);

    expect(s.A / A).toBeCloseTo(1, 2);
    expect(s.I / I).toBeCloseTo(1, 2);
    expect(s.Ibok! / Ibok).toBeCloseTo(1, 2);
    expect(Math.abs(s.J! / J - 1)).toBeLessThan(0.06);
  });
  it('każdy profil z listy daje poprawny dokument, a jego obrys ma to samo pole, jeśli nie jest rurą', () => {
    for (const seria of SERIE_PRETOW) {
      const nazwa = profileSerii(seria)[0]!.nazwa;
      const u = portal(nazwa);
      const s = przekrojProfilu(nazwa);
      const obrys = obrysProfilu(s)!;

      const pole = obrys.reduce((suma, [x, y], i) => {
        const [x2, y2] = obrys[(i + 1) % obrys.length]!;

        return suma + (x * y2 - x2 * y) / 2;
      }, 0) * 1e4;

      expect(() => wczytajDokument(JSON.parse(JSON.stringify(u)))).not.toThrow();
      expect(wspolnyProfil(u)).toBe(nazwa);

      if (!seria.startsWith('R')) expect(pole / s.A, nazwa).toBeCloseTo(1, 1);
    }
  });
  it('następny pręt, słupy i podpory biorą profil z tego, co już stoi', () => {
    const [u, rygiel] = [portal('IPE 300'), dodajPret(pustyUklad(), p(0, 4), p(6, 4), false, 'HEB 200').u];

    expect(przekroje(dodajPret(u, p(6, 4), p(9, 4)).u).every((s) => s.rodzaj === 'wlasny' && s.nazwa === 'IPE 300')).toBe(true);
    expect(wspolnyProfil(naSlupach(rygiel)!.postaw()!)).toBe('HEB 200');
    expect(wynikRamy(podeprzyjNaDole(u)!).stan).toBe('bezObciazen');
  });
  it('zmiana na stal i z powrotem, a kratownica zostawia profil', () => {
    const beton = portal(null);
    const ids = new Set(beton.prety.map((q) => q.id));
    const stal = ustawProfil(beton, ids, 'HEA 200');

    expect([wspolnyProfil(beton), wspolnyProfil(stal), stal.materialy.map((m) => m.id)]).toEqual([null, 'HEA 200', ['stal']]);
    expect(ustawProfil(stal, ids, null).przekroje).toMatchObject(beton.przekroje.map(({ id: _id, ...s }) => s));

    const krata = ustawKratownice(stal, true);

    expect(ustawProfil(krata, ids, null)).toMatchObject({ przekroje: [{ id: 'rura' }], materialy: [{ id: 'stal' }] });
    expect([jestKratownica(krata), wspolnyProfil(krata), wspolnyProfil(ustawKratownice(krata, false))]).toEqual([true, 'HEA 200', 'HEA 200']);
  });
  it('w nowej serii zostaje najbliższa wysokość', () => expect([najblizszyWSerii('IPE 300', 'HEB'), najblizszyWSerii('HEB 200', 'IPE')]).toEqual(['HEB 300', 'IPE 200']));
});
