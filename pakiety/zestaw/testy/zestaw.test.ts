import { describe, expect, it } from 'vitest';
import { analizuj, zProjekt, type Projekt } from '@strzemie/silnik';
import { csvNaRekordy, FORMATY, jsonNaMeta, jsonNaZestaw, projektNaDane, rekordNaProjekt, UPROSZCZENIA_ZESTAWU, type Zestaw } from '../src/index.ts';
import { generujZestaw, kluczPrzekroju } from '../src/node.ts';
import { policzPorcje, ziarnoCzesci } from '../src/losowanie.ts';

const mieszany = (ziarno: number): Promise<Zestaw> =>
  generujZestaw({ zbior: 'pokazowy', ziarno, czesci: [{ zakres: 'podstawowy', liczba: 216 }, { zakres: 'trudny', liczba: 24 }] });
const [zestaw, powtorka] = await Promise.all([mieszany(7), mieszany(7)]);

describe('losowanie belek', () => {
  it('to samo ziarno daje bajt w bajt te same pliki, a inne ziarno inne belki', async () => {
    for (const f of Object.values(FORMATY)) expect(f.zapisz(powtorka)).toBe(f.zapisz(zestaw));
    const inny = await generujZestaw({ zbior: 'pokazowy', ziarno: 8, czesci: [{ zakres: 'podstawowy', liczba: 20 }] });
    expect(inny.rekordy.map(kluczPrzekroju)).not.toEqual(zestaw.rekordy.slice(0, 20).map(kluczPrzekroju));
  });

  it('kilka wątków daje te same belki co liczenie po kolei', async () => {
    const watki = await generujZestaw({ zbior: 'wlasny', ziarno: 3, czesci: [{ zakres: 'podstawowy', liczba: 320 }] });
    const poKolei = policzPorcje({ zakres: 'podstawowy', ziarno: ziarnoCzesci(3, 'wlasny', 0), od: 0, ile: 900, pomin: new Set() })
      .filter((w) => typeof w !== 'string').slice(0, 320);
    expect(watki.rekordy).toEqual(poKolei.map((r, i) => ({ id: `W-${String(i + 1).padStart(6, '0')}`, zbior: 'wlasny', ...r })));
  });

  it('każde kolejne 60 belek zbioru pokazowego ma 6 dołożonych, w których stal nie płynie', () => {
    const nieplynie = zestaw.rekordy.map((r) => r.stal_plynie === 0);
    for (let i = 0; i < 240; i += 60) expect(nieplynie.slice(i, i + 60).filter(Boolean).length).toBeGreaterThanOrEqual(6);
    expect(zestaw.losowanie.map((l) => l.przyjete)).toEqual([216, 24]);
  });

  it('przepuszcza tylko belki wykonalne według wzorów z normy policzonych tu osobno', () => {
    for (const r of zestaw.rekordy) {
      const odstep = (n: number, fi: number) => (r.b_mm - 2 * (r.c_nom_mm + r.fi_strz_mm) - n * fi) / (n - 1);
      expect(odstep(r.n_dol_szt, r.fi_dol_mm)).toBeGreaterThanOrEqual(Math.max(r.fi_dol_mm, 21));
      expect(odstep(r.n_gora_szt, r.fi_gora_mm)).toBeGreaterThanOrEqual(Math.max(r.fi_gora_mm, 21));
      const fctm = 0.3 * r.f_ck_mpa ** (2 / 3);
      expect(r.as_dol_mm2 * 1.0001).toBeGreaterThanOrEqual(Math.max((0.26 * fctm) / 500, 0.0013) * r.b_mm * r.d_mm);
      expect(r.as_dol_mm2).toBeLessThanOrEqual(0.04 * r.b_mm * r.h_mm);
      expect(r.s_strz_mm).toBeLessThanOrEqual(0.75 * r.d_mm);
      expect((r.asw_s_mm2_m / 1000 / r.b_mm) * 1.0001).toBeGreaterThanOrEqual((0.08 * Math.sqrt(r.f_ck_mpa)) / 500);
      expect(r.h_mm / r.b_mm).toBeGreaterThanOrEqual(1);
      expect(r.h_mm / r.b_mm).toBeLessThanOrEqual(3);
      expect(r.l_eff_mm / r.d_mm).toBeGreaterThanOrEqual(8);
      expect(r.l_eff_mm / r.d_mm).toBeLessThanOrEqual(22);
    }
  });

  it('nie powtarza przekrojów, które kazano pominąć', async () => {
    const pierwszy = await generujZestaw({ zbior: 'testowy', ziarno: 5, czesci: [{ zakres: 'podstawowy', liczba: 30 }] });
    const pomin = new Set(pierwszy.rekordy.slice(0, 10).map(kluczPrzekroju));
    const drugi = await generujZestaw({ zbior: 'testowy', ziarno: 5, czesci: [{ zakres: 'podstawowy', liczba: 20 }], pomin });
    expect(drugi.rekordy.map(kluczPrzekroju)).toEqual(pierwszy.rekordy.slice(10).map(kluczPrzekroju));
    expect(drugi.losowanie[0]!.odrzucone.powtorzona).toBe(10);
  });
});

describe('wyniki w rekordzie', () => {
  /** Projekt wpisany ręcznie, bez udziału `rekordNaProjekt`. Obciążenie 8·129,6/7,8² = 17,0414 kN/m. */
  const reczny: Projekt = zProjekt.parse({
    wersja: 1, nazwa: 'Ręcznie', ciezarWlasny: false,
    belka: { dlugosc: 7.8, podpory: [0, 7.8].map((x, i) => ({ id: 'AB'[i], x, rodzaj: 'przegubowa', blokujeSkrecanie: true, szerokosc: 250, osiadanie: 0 })) },
    przekroj: { ksztalt: 'prostokat', b: 300, h: 500 },
    materialy: { beton: 'C30/37', stalPodluzna: 'B500SP', stalStrzemion: 'B500SP', kruszywo: 16, ciezar: 25 },
    srodowisko: { ekspozycja: 'XC1', wilgotnosc: 50, wiekObciazenia: 28 },
    zbrojenie: {
      otulina: 40,
      prety: [
        { id: 'd', polozenie: 'dol', warstwa: 1, liczba: 4, srednica: 25, odX: 0, doX: 7.8 },
        { id: 'g', polozenie: 'gora', warstwa: 1, liczba: 4, srednica: 16, odX: 0, doX: 7.8 },
      ],
      strzemiona: [{ id: 's', odX: 0, doX: 7.8, srednica: 12, ramiona: 2, rozstaw: 100 }],
    },
    obciazenia: [{ id: 'q', nazwa: 'q', dzialanie: 'G', rodzaj: 'liniowe', x1: 0, x2: 7.8, q1: (8 * 129.6) / 7.8 ** 2, q2: (8 * 129.6) / 7.8 ** 2, mimosrod: 0 }],
    parametry: {
      gammaC: 1.4, gammaS: 1.15, alfaCC: 1, alfaCT: 1, cotThetaMin: 1, cotThetaMax: 2, cotTheta: null, kombinacja: '6.10ab', gammaGsup: 1.35, gammaGinf: 1,
      gammaQ: 1.5, ksi: 0.85, szachownica: true, wMax: 0.3, ugiecieGraniczne: 250,
    },
  });

  it('zgadzają się z bezpośrednim wywołaniem silnika', async () => {
    const { rekordBelki } = await import('../src/index.ts');
    const r = rekordBelki(projektNaDane(reczny)!, { id: 'x', zbior: 'wlasny' });
    const w = analizuj(reczny, UPROSZCZENIA_ZESTAWU);
    if (!w.ok) throw new Error('silnik');
    const { nosnosci: n, sprawdzenia } = w.analiza;
    const srodek = 80;
    const sprawdzenie = (id: string) => sprawdzenia.find((s) => s.id === id)!.wartosc;
    for (const [zRekordu, zSilnika] of [
      [r.m_rd_knm, n.MRdDol[srodek]!], [r.v_rd_kn, n.VRd[srodek]!], [r.ctg_v, n.cotTheta[srodek]!],
      [r.w_k_mm, sprawdzenie('sgu-rysa')], [r.f_mm, sprawdzenie('sgu-ugiecie-1')],
    ] as const) expect(Math.abs(zRekordu / zSilnika - 1)).toBeLessThan(5e-5);
    // Wzór (6.8) z najkorzystniejszym kątem: 2,2619·391,95·434,78·1,5657.
    expect(r.v_rd_kn).toBeCloseTo(603.5, 0);
    expect(r).toMatchObject({ d_mm: 435.5, d2_mm: 60, as_dol_mm2: 1963.5, as_gora_mm2: 804.25, asw_s_mm2_m: 2261.9, f_ck_mpa: 30 });
  });

  it('T_Rd jest największą nośnością na samo skręcanie, jaką daje dowolny kąt od 1 do 2', () => {
    for (const r of zestaw.rekordy.slice(0, 60)) {
      // Wzory 6.3.2 z przekrojem zastępczym, przeszukane co 0,001.
      const t = Math.max((r.b_mm * r.h_mm) / (2 * (r.b_mm + r.h_mm)), 2 * (r.h_mm - r.d_mm), 2 * r.d2_mm);
      const Ak = (r.b_mm - t) * (r.h_mm - t);
      const nuFcd = (0.6 * (1 - r.f_ck_mpa / 250) * r.f_ck_mpa) / 1.4;
      const fyd = 500 / 1.15;
      let kratownica = 0;
      for (let ctg = 1; ctg <= 2.0005; ctg += 0.001) {
        kratownica = Math.max(kratownica, Math.min(
          (r.asw_s_mm2_m / r.n_ciec_strz / 1000) * fyd * ctg,
          (2 * Math.min(r.as_dol_mm2, r.as_gora_mm2) * fyd) / (2 * (r.b_mm + r.h_mm - 2 * t)) / ctg,
          (nuFcd * t * ctg) / (1 + ctg ** 2)));
      }
      const zarysowanie = (t * 0.7 * 0.3 * r.f_ck_mpa ** (2 / 3)) / 1.4;
      expect(Math.abs(r.t_rd_knm / ((2 * Ak * Math.max(kratownica, zarysowanie)) / 1e6) - 1)).toBeLessThan(1e-3);
    }
  });

  it('każdą belkę da się otworzyć jako projekt i zamienić z powrotem', () => {
    for (const r of zestaw.rekordy) {
      const projekt = zProjekt.parse(rekordNaProjekt(r));
      expect(projektNaDane(projekt)).toEqual({
        b_mm: r.b_mm, h_mm: r.h_mm, l_eff_mm: r.l_eff_mm, beton: r.beton, c_nom_mm: r.c_nom_mm, n_dol_szt: r.n_dol_szt, fi_dol_mm: r.fi_dol_mm,
        n_gora_szt: r.n_gora_szt, fi_gora_mm: r.fi_gora_mm, fi_strz_mm: r.fi_strz_mm, n_ciec_strz: r.n_ciec_strz, s_strz_mm: r.s_strz_mm, m_qp_knm: r.m_qp_knm,
      });
    }
  });

  it('nie udaje, że format mieści projekt z inną normą, drugą warstwą prętów albo obciążeniem zmiennym', () => {
    expect(projektNaDane(reczny)).not.toBeNull();
    expect(projektNaDane({ ...reczny, parametry: { ...reczny.parametry, gammaC: 1.5 } })).toBeNull();
    const [dol, gora] = reczny.zbrojenie.prety as [Projekt['zbrojenie']['prety'][number], Projekt['zbrojenie']['prety'][number]];
    expect(projektNaDane({ ...reczny, zbrojenie: { ...reczny.zbrojenie, prety: [dol, gora, { ...dol, id: 'd2', warstwa: 2 }] } })).toBeNull();
    expect(projektNaDane({ ...reczny, obciazenia: reczny.obciazenia.map((o) => ({ ...o, dzialanie: 'A' as const })) })).toBeNull();
  });
});

describe('formaty plików', () => {
  it('JSON i oba CSV wracają do tych samych rekordów', () => {
    expect(jsonNaZestaw(FORMATY.json.zapisz(zestaw))).toEqual(zestaw);
    expect(csvNaRekordy(FORMATY.csv.zapisz(zestaw))).toEqual(zestaw.rekordy);
    expect(csvNaRekordy(FORMATY['csv-excel'].zapisz(zestaw))).toEqual(zestaw.rekordy);
    expect({ ...jsonNaMeta(FORMATY.meta.zapisz(zestaw)), rekordy: zestaw.rekordy }).toEqual(zestaw);
  });

  it('mają uzgodnione kolumny, a wersja dla Excela średnik, przecinek dziesiętny i BOM', () => {
    const naglowek = 'id,zbior,b_mm,h_mm,l_eff_mm,beton,f_ck_mpa,f_yk_mpa,c_nom_mm,n_dol_szt,fi_dol_mm,n_gora_szt,fi_gora_mm,fi_strz_mm,n_ciec_strz,s_strz_mm,'
      + 'd_mm,d2_mm,as_dol_mm2,as_gora_mm2,asw_s_mm2_m,m_qp_knm,m_rd_knm,v_rd_kn,t_rd_knm,w_k_mm,f_mm,ctg_v,stal_plynie,zarysowana,ogranicza_v';
    expect(FORMATY.csv.zapisz(zestaw).split('\n')[0]).toBe(naglowek);
    const [pierwszy, drugi] = FORMATY['csv-excel'].zapisz(zestaw).split('\r\n');
    expect(pierwszy).toBe(`\uFEFF${naglowek.replaceAll(',', ';')}`);
    expect(drugi).toMatch(/^P-000001;pokazowy;\d+;\d+;\d+;C\d+\/\d+;/);
    expect(drugi).toMatch(/;\d+,\d+;/);
    expect(drugi).not.toMatch(/\d\.\d/);
  });

  it('odrzucają rekord z brakującą, obcą albo ujemną wartością', () => {
    const [naglowek, wiersz] = FORMATY.csv.zapisz(zestaw).split('\n') as [string, string];
    expect(() => csvNaRekordy(`${naglowek}\n${wiersz.split(',').slice(0, -1).join(',')}\n`)).toThrow();
    expect(() => csvNaRekordy(`${naglowek},obca\n${wiersz},1\n`)).toThrow();
    expect(() => csvNaRekordy(`${naglowek}\n${wiersz.replace(/^P-000001,pokazowy,\d+/, 'P-000001,pokazowy,-300')}\n`)).toThrow();
  });
});
