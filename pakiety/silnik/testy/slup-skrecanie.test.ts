import { describe, expect, it } from 'vitest';

import { krokiSlupa, policzSlup, stalGatunku, zapasSlupa, type Krok, type ZestawSil } from '../src/index.ts';
import { nosnoscSkrecania } from '../src/sgn/skrecanie.ts';
import { liniowe, policz, swobodna } from './pomoc.ts';
import { policzTex } from './policz-tex.ts';
import { boki, slup, zbrojenie, zestaw } from './slup-pomoc.ts';

const [B, H, OTULINA, STRZEMIE, PRET, ROZSTAW] = [400, 400, 40, 8, 20, 175];

const F_CTD = 2 / 1.4;

const DOKLADNOSC_TABLICY_3_1 = 0.02;

const F_CD = 30 / 1.4;

const F_YWD = 500 / 1.15;

const TEF = 2 * (OTULINA + STRZEMIE + PRET / 2);

const AK = (B - TEF) * (H - TEF);

const UK = 2 * (B + H - 2 * TEF);

const T_RDC = (2 * AK * TEF * F_CTD) / 1e6;

const RAMIE = (Math.PI * STRZEMIE ** 2) / 4;

const dane = (z: Partial<ZestawSil>, przekroj: Parameters<typeof slup>[0]['przekroj'] = { ksztalt: 'prostokat', b: B, h: H }) =>
  slup({ przekroj, prety: zbrojenie(przekroj.ksztalt === 'kolo' ? { uklad: 'okrag', liczba: 8, srednica: PRET } : boki(3, PRET, 1), OTULINA, STRZEMIE), zestawy: [zestaw(600, [20, -20], [0, 0], z)] });

function skrecanie(z: Partial<ZestawSil>, przekroj?: Parameters<typeof slup>[0]['przekroj']) {
  const d = dane(z, przekroj);
  const wynik = policzSlup(d);
  const [pierwszy] = wynik.zestawy;

  if (!pierwszy?.skrecanie) throw new Error('Słup nie jest skręcany.');

  return { d, wynik, w: pierwszy.skrecanie, scinanie: pierwszy.scinanie, warunek: wynik.sprawdzenia.find((s) => s.id === 'skrecanieSlupa') };
}

const wytezenia = (z: ZestawSil): string => policzSlup({ ...dane({}), zestawy: [z] }).sprawdzenia.map((s) => `${s.id} ${s.wytezenie}`).join();

const kroki = ({ d, wynik }: ReturnType<typeof skrecanie>): readonly Krok[] => krokiSlupa(d, wynik).find((r) => r.id === 'skrecanie')?.czesci.flatMap((c) => c.kroki) ?? [];

describe('skręcanie słupa, 6.3.2', () => {
  it('rura zastępcza i moment rysujący z 6.3.2(1) i 6.3.2(5)', () => {
    const { w } = skrecanie({ T: 1 });

    expect(w.rura).toMatchObject({ tef: TEF, Ak: AK, uk: UK });
    expect(Math.abs(w.TRdc / T_RDC - 1)).toBeLessThan(DOKLADNOSC_TABLICY_3_1);
  });

  it('przy cienkiej otulinie ścianka to pole przez obwód', () => {
    const d = dane({ T: 1 });
    const [pierwszy] = policzSlup({ ...d, zbrojenie: { ...d.zbrojenie, otulina: 25 } }).zestawy;

    expect(pierwszy?.skrecanie?.rura.tef).toBeCloseTo((B * H) / (2 * (B + H)), 9);
  });

  it('liczy to samo co belka o tym przekroju i tych prętach', () => {
    const { model } = policz(swobodna(6, [liniowe('g', 'G', 10, 0, 6)], (p) => {
      p.materialy.beton = 'C30/37';
      p.zbrojenie.otulina = OTULINA;
    }));

    const [sekcja] = model.sekcje;

    if (!sekcja?.strzemiona) throw new Error('Belka nie ma strzemion.');
    const { srednica, rozstaw } = sekcja.strzemiona;
    const d = dane({ T: 20, N: 0 }, { ksztalt: 'prostokat', b: 300, h: 500 });
    const [pierwszy] = policzSlup({ ...d, stalStrzemion: stalGatunku('B500SP'), zbrojenie: { ...d.zbrojenie, strzemiona: { ...d.zbrojenie.strzemiona, srednica, rozstaw } } }).zestawy;
    const w = pierwszy?.skrecanie;

    if (!w) throw new Error('Słup nie jest skręcany.');
    const zBelki = nosnoscSkrecania(model, sekcja, w.kratownica.cotTheta);

    expect(w.rura).toMatchObject({ tef: zBelki.tef, Ak: zBelki.Ak, uk: zBelki.uk });
    expect(w.TRdc).toBeCloseTo(zBelki.TRdc, 9);
    expect(w.kratownica.TRdmax).toBeCloseTo(zBelki.TRdmax, 9);
    expect(w.kratownica.TRds).toBeCloseTo(zBelki.TRdsStrzemiona, 9);
  });

  it('koło: rura o średnicy D - t', () => {
    const { w } = skrecanie({ T: 1 }, { ksztalt: 'kolo', srednica: 500 });
    const tef = Math.max(500 / 4, TEF);

    expect(w.rura.tef).toBeCloseTo(tef, 9);
    expect(w.rura.Ak).toBeCloseTo((Math.PI * (500 - tef) ** 2) / 4, 6);
    expect(w.rura.uk).toBeCloseTo(Math.PI * (500 - tef), 6);
  });

  it('małe skręcanie przenosi beton, a wzór (6.31) dodaje do niego ścinanie z obu kierunków', () => {
    const { w, scinanie: { pion, bok }, warunek } = skrecanie({ T: 5, V: { pion: 10, bok: 8 } });

    expect(w.rysa).toBeCloseTo(5 / w.TRdc + 10 / pion.VRdc + 8 / bok.VRdc, 12);
    expect(w.rysa).toBeLessThan(1);
    expect(warunek).toMatchObject({ status: 'spelnione', granica: 1 });
  });

  it('powyżej granicy liczy krzyżulce (6.29), (6.30), strzemiona i rozciąganie (6.28), a nachylenie bierze z przedziału 6.2.3(2)', () => {
    const T = 30;
    const { w: { rysa, kratownica: k }, scinanie: { pion, bok } } = skrecanie({ T, V: { pion: 40, bok: 0 } });
    const doKata = k.cotTheta + 1 / k.cotTheta;
    const TRdmax = (2 * 0.6 * (1 - 30 / 250) * F_CD * AK * TEF) / doKata / 1e6;
    const TRds = (2 * AK * (RAMIE / ROZSTAW) * F_YWD * k.cotTheta) / 1e6;

    expect(rysa).toBeGreaterThan(1);
    expect(k.cotTheta).toBeGreaterThanOrEqual(1);
    expect(k.cotTheta).toBeLessThanOrEqual(2);
    expect(k.TRdmax).toBeCloseTo(TRdmax, 6);
    expect(k.TRds).toBeCloseTo(TRds, 6);
    expect(k.silaPodluzna).toBeCloseTo((T * 1e3 * UK * k.cotTheta) / (2 * AK), 6);
    expect(k.krzyzulce).toBeCloseTo(T / TRdmax + 40 / ((pion.VRdmax * (pion.cotTheta + 1 / pion.cotTheta)) / doKata), 9);
    expect(k.strzemiona).toBeCloseTo(T / TRds + 40 / ((pion.VRds * k.cotTheta) / pion.cotTheta), 9);
    expect(bok.VEd).toBe(0);
  });

  it('moment ponad nośność krzyżulców nie przechodzi, choćby był milion razy za duży', () => {
    for (const T of [200, 500, 1e6]) expect(skrecanie({ T }).warunek, String(T)).toMatchObject({ status: 'przekroczone' });
  });

  it('znikome skręcanie nie odbiera słupowi strzemion, które przenoszą dużą siłę poprzeczną', () => {
    const { w, scinanie: { pion }, warunek } = skrecanie({ T: 0.01, N: 200, V: { pion: 140, bok: 0 } });

    expect(pion.VEd).toBeGreaterThan(pion.VRdc);
    expect(w.rysa).toBeGreaterThan(1);
    expect(warunek?.wytezenie).toBeLessThan(1);
  });

  it('każda siła z zestawu osobno zmienia jakiś warunek', () => {
    const pelny = zestaw(600, [20, -30], [15, -10], { T: 12, V: { pion: 30, bok: 20 } });
    const bez = { N: { N: 0 }, T: { T: 0 }, V: { V: { pion: 0, bok: 20 } }, Vbok: { V: { pion: 30, bok: 0 } }, M: { pion: zestaw(0).pion }, Mbok: { bok: zestaw(0).bok } };

    for (const [sila, brak] of Object.entries(bez)) expect(wytezenia({ ...pelny, ...brak }), sila).not.toBe(wytezenia(pelny));
  });

  it('słup bez skręcania nie ma ani warunku, ani rozdziału', () => {
    const d = dane({ T: 0 });
    const wynik = policzSlup(d);

    expect(wynik.sprawdzenia.map((s) => s.id)).not.toContain('skrecanieSlupa');
    expect(krokiSlupa(d, wynik).map((r) => r.id)).not.toContain('skrecanie');
  });

  it('rozciągany słup pęka wcześniej, a zapas słupa liczy skręcanie', () => {
    expect(skrecanie({ T: 5, N: -100 }).w.TRdc).toBeLessThan(skrecanie({ T: 5 }).w.TRdc);
    const [bez, ze] = [zapasSlupa(dane({ T: 0 })), zapasSlupa(dane({ T: 25 }))];

    expect(ze.mnoznik).toBeLessThan(bez.mnoznik);
  });

  it.each([
    ['prostokąt, sam beton', { T: 5, V: { pion: 10, bok: 8 } }, undefined], ['prostokąt, kratownica', { T: 30, V: { pion: 40, bok: 25 } }, undefined], ['koło', { T: 40, V: { pion: 40, bok: 25 } }, { ksztalt: 'kolo', srednica: 450 }],
    ['rozciąganie', { T: 12, N: -80, V: { pion: 5, bok: 0 } }, undefined], ['sytuacja wyjątkowa', { T: 30, sytuacja: 'wyjatkowa' }, undefined],
  ] as const)('podstawienie każdego kroku daje jego wynik: %s', (_, z, przekroj) => {
    const wszystkie = kroki(skrecanie(z, przekroj));

    expect(wszystkie.length).toBeGreaterThan(4);

    for (const k of wszystkie) expect(Math.abs(policzTex(k.podstawienie) / k.wynik - 1), `${k.symbol}: ${k.podstawienie} = ${k.wynik}`).toBeLessThan(0.01);
  });
});
