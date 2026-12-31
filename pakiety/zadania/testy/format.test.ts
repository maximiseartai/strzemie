import { describe, expect, it } from 'vitest';
import { csvKlucza, daneZWyboru, kolejka, oblicz, pola, wyborZDanych, wielkosciZadania, zadanieZTekstu, zapiszZadanie, type Zadanie } from '../src/index.ts';
import { NAZWY_TEMATOW, temat, warianty } from './pomoc.ts';
import { TEMATY } from './zbuduj.ts';

const zebro = temat('zebro');
const powod = (zmiany: object): string => {
  const w = zadanieZTekstu(JSON.stringify({ ...zebro, ...zmiany }));
  return w.ok ? 'przyjęte' : w.powod;
};
const zDanymi = (dane: object, parametry: object = {}) => powod({ dane: { ...zebro.dane, ...dane }, parametry: { ...zebro.parametry, ...parametry } });

describe('wzory', () => {
  it('liczy działania i nawiasy i zaokrągla do tego, co stoi na kartce', () => {
    expect(['2*L', '-(L-1)/2', 'L/3', '1.5+2*(L+q)'].map((w) => oblicz(w, { L: 5, q: 0.25 }))).toEqual([10, -2, 1.667, 12]);
  });

  it.each(['', '2*', '(L', 'L)', 'L L', '2L', 'L**2', 'L^2', 'L;alert(1)', 'alert(1)', 'L.constructor', 'this', '`${L}`', 'L=3', '1e9', 'constructor', '__proto__', '1/0', 'L/(L-5)', `${'('.repeat(150)}L${')'.repeat(150)}`])('odmawia: %s', (wzor) => {
    expect(() => oblicz(wzor, { L: 5 })).toThrow();
  });
});

describe('plik od obcej osoby', () => {
  it('nie uruchamia niczego i nie sięga poza belkę', () => {
    const slad = globalThis as { wlamanie?: boolean };
    for (const kod of ['=globalThis.wlamanie=true', '=(()=>1)()', '=L[0]', '=constructor.constructor("wlamanie=true")()']) expect(zDanymi({ 'przekroj.b': kod })).toMatch(/Nie rozumiem|symbolu/);
    for (const sciezka of ['__proto__.wlamanie', 'constructor.prototype.wlamanie', 'belka.__proto__.wlamanie', 'obciazenia.constructor']) expect(zDanymi({ [sciezka]: true })).toMatch(/Nie ma takiego|błędne pole/);
    expect(powod({ parametry: JSON.parse('{"__proto__": {"nazwa": "x", "od": 1, "do": 2, "co": 1}}') as object })).not.toBe('przyjęte');
    expect(slad.wlamanie).toBeUndefined();
    expect(({} as { wlamanie?: boolean }).wlamanie).toBeUndefined();
  });

  it.each<[string, () => string, RegExp]>([
    ['nie JSON', () => { const w = zadanieZTekstu('<script>'); return w.ok ? '' : w.powod; }, /nie jest plik JSON/],
    ['zwykły projekt', () => { const w = zadanieZTekstu(JSON.stringify(zebro.wzor)); return w.ok ? '' : w.powod; }, /nie jest zadanie/],
    ['za duży', () => { const w = zadanieZTekstu(' '.repeat(600_000)); return w.ok ? '' : w.powod; }, /za duży/],
    ['nowsza wersja', () => powod({ wersja: 3 }), /nowszej wersji/],
    ['nieznany element', () => powod({ element: 'most' }), /element/],
    ['zepsuta belka', () => powod({ wzor: { ...zebro.wzor, przekroj: { ksztalt: 'prostokat', b: -1, h: 500 } } }), /przekroj/],
    ['obce pole pliku', () => powod({ skrypt: 'x' }), /błędne pole/],
    ['obce pole belki', () => zDanymi({ 'przekroj.szerokosc': 300 }), /nie ma pola przekroj\.szerokosc/],
    ['pole poza listą', () => zDanymi({ 'obciazenia.9.q1': 3 }), /nie ma pola obciazenia\.9/],
    ['nieznany symbol', () => zDanymi({ 'przekroj.b': '=x' }), /symbolu „x”/],
    ['zmienna bez skutku', () => zDanymi({}, { z: { nazwa: 'Zbędna', od: 1, do: 2, co: 1 } }), /„z” niczego/],
    ['zbyt drobny krok', () => zDanymi({}, { L: { nazwa: 'L', od: 5, do: 7, co: 0.001 } }), /Zwiększ krok/],
    ['krok zerowy', () => zDanymi({}, { L: { nazwa: 'L', od: 5, do: 7, co: 0 } }), /co/],
    ['koniec przed początkiem', () => zDanymi({}, { L: { nazwa: 'Rozpiętość', od: 7, do: 5, co: 1 } }), /Rozpiętość: Koniec/],
    ['nieznane pytanie', () => powod({ pytania: [{ wielkosc: 'N_Ed', tolerancja: 0.02, punkty: 1 }] }), /zapytać o „N_Ed”/],
    ['pytanie dwa razy', () => powod({ pytania: [zebro.pytania[0], zebro.pytania[0]] }), /dwa razy/],
    ['błąd ze złą ścieżką', () => powod({ typoweBledy: [{ nazwa: 'x', zmiana: { 'parametry.gamma': 1 } }] }), /parametry\.gamma/],
  ])('odmawia i mówi dlaczego: %s', (_, zrob, wzor) => expect(zrob()).toMatch(wzor));

  it('miliard kombinacji to za dużo', () => {
    const p = { nazwa: 'p', od: 1, do: 199, co: 1 };
    const symbole = ['a', 'b', 'c', 'd', 'e'];
    expect(zDanymi({ 'przekroj.b': `=${symbole.join('+')}` }, Object.fromEntries(symbole.map((s) => [s, p])))).toMatch(/miliard/);
  });
});

describe('zapis i odczyt', () => {
  it('plik prowadzącego niesie rozdane wersje, a starszy program prosi wtedy o aktualizację, zamiast je zgubić', () => {
    const poprawione: Zadanie = { ...zebro, ziarno: zebro.ziarno + 1 };
    const zapisane = zapiszZadanie(poprawione, [zebro]);
    expect(zadanieZTekstu(zapisane)).toEqual({ ok: true, zadanie: poprawione, rozdane: [zebro] });
    expect([zapisane, zapiszZadanie(poprawione)].map((plik) => /^ {2}"wersja": (\d)/mu.exec(plik)?.[1])).toEqual(['2', '1']);
  });

  it('zepsute rozdane dane nie giną po cichu, tylko odmawiają otwarcia', () => {
    expect(powod({ wersja: 2, rozdane: [{ ...zebro, wzor: {} }] })).toMatch(/^Rozdane wcześniej dane są zapisane z błędem\./);
  });

  it.each(NAZWY_TEMATOW)('%s: plik w repo to dokładnie to, co powstaje z układania', (nazwa) => {
    const z = TEMATY[nazwa]();
    expect(temat(nazwa)).toEqual(z);
    const drugi = zadanieZTekstu(zapiszZadanie(temat(nazwa)));
    expect(drugi.ok && drugi.zadanie).toEqual(z);
  });
});

it('ta sama belka wczytana drugi raz nie liczy się od nowa, a inna liczy się osobno', () => {
  const inna = temat('teowa');
  expect(wielkosciZadania(structuredClone(zebro))).toBe(wielkosciZadania(zebro));
  expect(wielkosciZadania(inna)).not.toBe(wielkosciZadania(zebro));
});

describe('klikanie liczb', () => {
  it('rozpiętość przesuwa wszystko, co leży dalej, a środek zostaje w środku', () => {
    const { wzor } = temat('gerbera');
    const zSila = { ...wzor, obciazenia: wzor.obciazenia.map((o) => (o.rodzaj === 'sila' ? { ...o, x: 3 } : o)) };
    const dane = daneZWyboru(zSila, { 'przeslo:0': 'L1', 'przeslo:1': 'L2' });
    expect(dane).toMatchObject({ 'belka.dlugosc': '=L1+L2', 'belka.podpory.1.x': '=L1', 'belka.podpory.2.x': '=L1+L2', 'belka.przeguby.0.x': '=L1+1.5', 'obciazenia.0.x2': '=L1+L2', 'obciazenia.1.x': '=0.5*L1', 'zbrojenie.prety.0.doX': '=L1+L2' });
  });

  it('z pliku wraca ten sam wybór', () => {
    const { wzor, dane, parametry } = temat('gerbera');
    expect(wyborZDanych(wzor, dane, parametry)).toEqual({
      wlasne: {}, wybor: { 'przeslo:0': 'L1', 'przeslo:1': 'L2', 'miejsce:belka.przeguby.0.x': 'a', 'miejsce:obciazenia.1.x': 'c', 'obciazenia.0.q1': 'q', 'obciazenia.1.P': 'P' },
    });
  });

  it('wzór napisany ręcznie zostaje, a jego część, którą da się kliknąć, jest rozpoznana', () => {
    const { wybor, wlasne } = wyborZDanych(zebro.wzor, zebro.dane, zebro.parametry);
    expect(wybor).toEqual({ 'przeslo:0': 'L', 'przeslo:1': 'L', 'przekroj.h': 'h', 'materialy.beton': 'beton' });
    expect(Object.keys(wlasne)).toEqual(['obciazenia.0.q1', 'obciazenia.0.q2', 'obciazenia.1.q1', 'obciazenia.1.q2']);
    const zlozone: Zadanie = { ...zebro, dane: { ...wlasne, ...daneZWyboru(zebro.wzor, wybor) } };
    expect(warianty(zlozone, 20).map((w) => w.dane)).toEqual(warianty(zebro, 20).map((w) => w.dane));
  });

  it('proponowany zakres każdego pola od razu daje różne belki', () => {
    for (const nazwa of NAZWY_TEMATOW) {
      const z = temat(nazwa);
      for (const p of pola(z.wzor)) {
        const jedno: Zadanie = { ...z, dopuszczalne: {}, typoweBledy: [], dane: daneZWyboru(z.wzor, { [p.id]: p.symbol }), parametry: { [p.symbol]: { nazwa: p.nazwa, ...p.propozycja } } };
        const wczytane = zadanieZTekstu(zapiszZadanie(jedno));
        expect(wczytane.ok ? '' : `${p.id}: ${wczytane.powod}`).toBe('');
        const k = kolejka(jedno);
        k.doNumeru(3);
        expect(k.warianty.length, p.id).toBeGreaterThanOrEqual(2);
      }
    }
  });
});

describe('klucz do arkusza', () => {
  it('otwiera się w polskim Excelu: znacznik, średniki, przecinki, litera T', () => {
    const csv = csvKlucza(zebro, warianty(zebro, 3));
    const [naglowek, pierwszy] = csv.slice(1).split('\r\n').map((r) => r.split(';'));
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(naglowek).toEqual(['Numer', 'L [m]', 's [m]', 'g [kN/m²]', 'p [kN/m²]', 'h [mm]', 'beton', 'M_Ed [kNm]', 'M_Ed,g [kNm]', 'T_Ed [kN]', 'ξ_eff', 'A_s1 [cm²]', 'ξ_eff,g', 'A_s1,g [cm²]']);
    expect(pierwszy).toHaveLength(naglowek!.length);
    expect(Number(pierwszy![7]!.replace(',', '.'))).toBeCloseTo(warianty(zebro, 1)[0]!.wyniki.M_Ed!, 4);
  });

  it('tekst z obcego pliku nie staje się formułą', () => {
    const zly: Zadanie = { ...zebro, parametry: { ...zebro.parametry, beton: { nazwa: 'Beton', z: ['=HYPERLINK("http://x";"y")', '@SUM(A1)'] } } };
    const [w] = warianty(zebro, 1);
    const csv = csvKlucza(zly, [{ ...w!, parametry: { ...w!.parametry, beton: '=HYPERLINK("http://x";"y")' } }]);
    expect(csv).toContain(`"'=HYPERLINK(""http://x"";""y"")"`);
  });
});
