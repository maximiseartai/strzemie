import { afterEach, describe, expect, it } from 'vitest';
import { przekrojKlockow, sigmaKlockow, skrajneSigma, zPrzekrojZKlockow } from '@strzemie/silnik';
import type { PrzekrojUkladu, Uklad } from '@strzemie/uklady';
import { schowajPret, useKlocki, zmienMaterial as zmienMaterialKlockow } from '../src/klocki/stan.ts';
import { zmienMaterial } from '@strzemie/edycja/material';
import { dodajPret, dodajSile, pret, pustyUklad } from '@strzemie/edycja/uklad';
import { klockiPreta, maNaprezenia, naprezeniePreta, type Ogladane } from '@strzemie/edycja/naprezenia-preta';
import { otworzNaprezenia } from '../src/uklad/naprezenia.ts';
import { obwiednie } from '../src/uklad/obwiednia.ts';
import { ustawPodpore } from '@strzemie/edycja/podpory';
import { zObwiednia } from '@strzemie/edycja/schematy';
import type { Pokaz } from '../src/uklad/stan.ts';
import { jestObliczona, widziany, wynikRamy } from '../src/uklad/wynik.ts';
import { ZACZATKI, zbudujZaczatek, type IdZaczatku } from '@strzemie/edycja/zaczatki';
import { useWidok } from '../src/stan/widok.ts';

const zaczatki = Object.keys(ZACZATKI) as IdZaczatku[];

const zJednegoMaterialu = (u: Uklad): Uklad => zmienMaterial(u, new Set(u.prety.map((p) => p.id)), (c) => c);

function ogladane(u: Uklad, co: Pokaz = 'razem'): Ogladane {
  const w = widziany(u, wynikRamy(u), co, co === 'obwiednia' ? obwiednie(u, 'sgn') : null);

  if (!jestObliczona(w)) throw new Error('Konstrukcja się nie policzyła.');

  return { u, w, co };
}

const wspornik = (koniec: { z: number } = { z: 0 }): Uklad => zJednegoMaterialu(ustawPodpore(
  dodajPret(pustyUklad(), { x: 0, y: 0, z: 0 }, { x: 4, y: 0, z: koniec.z }).u, new Set(['A']), { rodzaj: 'utwierdzenie', kat: 0, wBok: false },
));

const najwiekszeW = (n: NonNullable<ReturnType<typeof naprezeniePreta>>, o: Ogladane, id: string): number => {
  const { min, max } = skrajneSigma(przekrojKlockow(klockiPreta(o.u, pret(o.u, id))!)!, n.sily);

  return Math.max(Math.abs(min.sigma), Math.abs(max.sigma));
};

const zPrzekrojem = (przekroj: PrzekrojUkladu): Uklad => ({ ...wspornik(), przekroje: [przekroj], prety: wspornik().prety.map((p) => ({ ...p, przekroj: przekroj.id })) });

const klockiZ = (przekroj: PrzekrojUkladu) => klockiPreta(zPrzekrojem(przekroj), zPrzekrojem(przekroj).prety[0]!);

afterEach(() => {
  useWidok.setState({ strona: 'belka' });
  schowajPret();
});

describe('naprężenia w pręcie ramy', () => {
  it('wspornik 300 × 500 mm z siłą na końcu: PL/W przy utwierdzeniu, u góry', () => {
    const [L, P, W_MM3] = [4, 30, (300 * 500 ** 2) / 6];
    const o = ogladane(dodajSile(wspornik(), { wezel: 'B' }, P, 'dol').u);
    const n = naprezeniePreta(o, 'AB', null)!;

    expect(n.x).toBeCloseTo(0, 9);
    expect(Math.abs(n.mpa)).toBeCloseTo((P * L * 1e6) / W_MM3, 9);
    expect(n.sily).toMatchObject({ N: 0, M: -P * L, V: P });

    const naGorze = sigmaKlockow(przekrojKlockow(klockiPreta(o.u, pret(o.u, 'AB'))!)!, n.sily)({ x: 150, y: 500 });

    expect(naGorze).toBeCloseTo((P * L * 1e6) / W_MM3, 9);
    expect(naprezeniePreta(o, 'AB', 3)!.mpa / n.mpa).toBeCloseTo(1 / 4, 9);
  });

  it('siła w bok, ku patrzącemu: rozciągana jest dalsza strona, na rysunku przekroju prawa', () => {
    const [L, P, WBOK_MM3] = [4, 10, (500 * 300 ** 2) / 6];
    const o = ogladane(dodajSile(wspornik(), { wezel: 'B' }, P, 'przod').u);
    const n = naprezeniePreta(o, 'AB', null)!;
    const sigma = sigmaKlockow(przekrojKlockow(klockiPreta(o.u, pret(o.u, 'AB'))!)!, n.sily);

    expect(sigma({ x: 300, y: 250 })).toBeCloseTo((P * L * 1e6) / WBOK_MM3, 6);
    expect(sigma({ x: 0, y: 250 })).toBeCloseTo(-(P * L * 1e6) / WBOK_MM3, 6);
  });

  it.each(zaczatki)('%s: naprężenie z ramy jest tym samym, które pokazuje „Dowolny przekrój”, w każdym pręcie i w obwiedni', (id) => {
    const u = zJednegoMaterialu(zbudujZaczatek(id));
    const [razem, obwiednia] = [ogladane(u), ogladane(zObwiednia(u), 'obwiednia')];

    for (const p of u.prety) {
      expect(maNaprezenia(u, p)).toBe(true);
      const n = naprezeniePreta(razem, p.id, null)!;

      expect(najwiekszeW(n, razem, p.id), p.id).toBeCloseTo(Math.abs(n.mpa), 4);
    }

    for (const p of u.prety.slice(0, 3)) {
      const n = naprezeniePreta(obwiednia, p.id, null)!;

      expect(najwiekszeW(n, obwiednia, p.id), p.id).toBeCloseTo(Math.abs(n.mpa), 4);
      expect(n.skad).toMatch(/^Kombinacja /);
    }
  });

  it.each(zaczatki)('%s: klocki mają to samo pole i momenty bezwładności co pręt w silniku', (id) => {
    const u = zbudujZaczatek(id);
    const { policzony: { model } } = ogladane(u).w;

    for (const p of u.prety) {
      const { cechy } = model.prety[model.numerPreta.get(p.id)!]!;
      const k = przekrojKlockow(klockiPreta(u, p)!)!;

      expect(k.A / 1e6).toBeCloseTo(cechy.A, 6);
      expect(k.Ix / (cechy.I * 1e12)).toBeCloseTo(1, 3);
      expect(k.Iy / (cechy.Ibok * 1e12)).toBeCloseTo(1, 3);
    }
  });

  it('profil z tablic i rura dorysowana w kratownicy też mają klocki, a przekrój z samych liczb ich nie ma', () => {
    const heb = { id: 'p', rodzaj: 'wlasny', nazwa: 'HEB 200', A: 78.1, I: 5696, Ibok: 2003, h: 200, b: 200 } as const;
    const dorysowana = dodajPret(pustyUklad(), { x: 0, y: 0, z: 0 }, { x: 2, y: 0, z: 0 }, true).u;

    expect(przekrojKlockow(klockiZ(heb)!)!.Ix / 1e4).toBeCloseTo(heb.I, -1);
    expect(przekrojKlockow(klockiPreta(dorysowana, dorysowana.prety[0]!)!)!.A / 100).toBeCloseTo(12.16, 6);
    expect(klockiZ({ ...heb, nazwa: 'Blachownica' })).toBeNull();
    expect(klockiZ({ id: 'e', rodzaj: 'sztywnosc', EI: 1000 })).toBeNull();
  });

  it('pręt z betonu ma własny widok ze zbrojeniem, więc nie udaje jednego materiału', () => {
    const u = zbudujZaczatek('rama');

    expect(u.prety.some((p) => maNaprezenia(u, p))).toBe(false);
  });
});

describe('przekrój użytkownika', () => {
  it('wraca nietknięty, gdy ktoś obejrzy pręt i wróci do ramy', () => {
    const przed = useKlocki.getState();
    const o = ogladane(zJednegoMaterialu(zbudujZaczatek('rama')));
    otworzNaprezenia(o, 'CD');

    const { pret: naEkranie, przekroj, spojrzenie } = useKlocki.getState();

    expect(naEkranie).toMatchObject({ nazwa: 'Rygiel CD', od: 'C', dlugoscM: 6, jestNajgorsze: true, nieznanaWytrzymalosc: true });
    expect(spojrzenie).toBe('naprezenia');
    expect(zPrzekrojZKlockow.safeParse(przekroj).success).toBe(true);
    naEkranie!.wMiejscu(1);
    expect(useKlocki.getState().pret).toMatchObject({ xM: 1, jestNajgorsze: false });
    otworzNaprezenia(o, 'AC');
    useWidok.setState({ strona: 'belka' });
    expect(useKlocki.getState()).toMatchObject({ pret: null, odlozone: null, przekroj: przed.przekroj, przeszlosc: przed.przeszlosc, spojrzenie: przed.spojrzenie });
  });

  it('ocena „wytrzyma” czeka na wytrzymałość własnego materiału, a stal ma ją od razu', () => {
    otworzNaprezenia(ogladane(zJednegoMaterialu(zbudujZaczatek('rama'))), 'CD');
    zmienMaterialKlockow((m) => ({ ...m, E: 12 }));
    expect(useKlocki.getState().pret!.nieznanaWytrzymalosc).toBe(true);
    zmienMaterialKlockow((m) => ({ ...m, f: 24 }));
    expect(useKlocki.getState().pret!.nieznanaWytrzymalosc).toBe(false);

    const kratownica = zbudujZaczatek('kratownica');
    otworzNaprezenia(ogladane(kratownica), kratownica.prety[0]!.id);
    expect(useKlocki.getState().pret!.nieznanaWytrzymalosc).toBe(false);
    expect(useKlocki.getState().przekroj.material).toMatchObject({ rodzaj: 'stal', f: 235 });
  });
});
