import { describe, expect, it } from 'vitest';
import { analizuj, nowyProjekt, PRZYKLADY, type Projekt, type Sprawdzenie, type SprawdzenieRachunku } from '@strzemie/silnik';
import { opisKruszywa } from '../src/dane/opisy.ts';
import { betonZOdwiertow, danePrzyjete, kombinacje, miarodajne, skrotWarunkow, wniosek } from '../src/notka/tresc.ts';
import { pozaZakresem } from '../src/notka/zakres.ts';
import { nazwaOceny } from '../src/powloka/werdykt.ts';

const s = (id: string, nazwa: string, wytezenie: number, reszta: Partial<SprawdzenieRachunku> = {}): Sprawdzenie => ({
  id, nazwa, grupa: 'nosnosc', punkt: '6.1', norma: 'EC2-1-1:2008', wartosc: wytezenie, granica: 1, warunek: 'max', rosnieZObciazeniem: true, jednostka: '', wytezenie, x: 3, opis: '',
  status: wytezenie > 1 ? 'przekroczone' : wytezenie > 0.9 ? 'blisko' : 'spelnione', ...reszta,
});
const brakSkrecania = s('skrecanie', 'Skręcanie', 0, { status: 'nieDotyczy', x: null });
const zapas = (mnoznik: number) => ({ mnoznik, przyczyna: 'zginanie' as const, x: 3 });

describe('wniosek na pierwszej stronie', () => {
  const p = nowyProjekt();
  it('przy spełnionych warunkach mówi, które obciążenia mogą wzrosnąć, o ile i co wyczerpie się pierwsze', () => {
    expect(wniosek([s('zginanie', 'Zginanie', 0.8), brakSkrecania], zapas(1.25), p, undefined))
      .toBe('Belka spełnia wszystkie sprawdzane warunki. Wszystkie obciążenia razem z ciężarem belki mogą naraz wzrosnąć o 25%. Potem wyczerpie się zginanie w\u00a0x\u00a0=\u00a03,00\u202fm.');
  });
  it('przekroczone wymienia od nośności, choćby inny warunek był przekroczony mocniej, i pomija te, które nie dotyczą belki', () => {
    const otulina = s('otulina', 'Otulina', 2, { grupa: 'konstrukcja', x: null });
    const bezStrzemion = s('stopien', 'Najmniej strzemion', Number.POSITIVE_INFINITY, { grupa: 'konstrukcja', x: null });
    expect(wniosek([otulina, bezStrzemion, s('zginanie', 'Zginanie', 1.1, { x: null }), brakSkrecania], zapas(0.9), p, undefined))
      .toBe('Belka nie wytrzyma. Nie spełnia 3 z 3 warunków: zginanie 110%, najmniej strzemion i otulina 200%.');
  });
  it('to samo pytanie z kilku przęseł wymienia raz, z najgorszego miejsca', () => {
    const ugiecie = (nr: number, w: number) => s(`sgu-ugiecie-${nr}`, `Ugięcie, przęsło ${nr}`, w, { grupa: 'uzytkowalnosc', x: nr });
    expect(wniosek([ugiecie(1, 1.2), ugiecie(2, 1.4)], zapas(1.1), p, undefined)).toBe('Belka wytrzyma, ale za bardzo się ugnie. Nie spełnia 2 z 2 warunków: ugięcie 140% w\u00a0x\u00a0=\u00a02,00\u202fm.');
  });
  it('dla belki bez obciążeń nie podaje nieskończonego zapasu', () => {
    expect(wniosek([s('zginanie', 'Zginanie', 0)], zapas(Number.POSITIVE_INFINITY), p, undefined)).not.toMatch(/∞|–|NaN|Infinity/);
  });
});

describe('pytanie o ścianki', () => {
  const { projekt } = PRZYKLADY.find((q) => q.id === 'B1')!;
  const sprawdzenia = (p: Projekt) => { const w = analizuj(p); if (!w.ok) throw new Error(p.nazwa); return w.analiza.sprawdzenia; };
  it('stoi w notce, w skrócie i w załącznikach, ale nie jest przekroczeniem', () => {
    const lista = sprawdzenia(projekt);
    const pytanie = skrotWarunkow(lista).wiersze.find((w) => w.id.startsWith('sgu-przyrost'))!;
    expect(nazwaOceny(pytanie)).toBe('Pytanie');
    expect(pytanie.opis).toMatch(/^Jeśli staną na niej ścianki, mogą popękać/);
    expect(miarodajne(lista)).toContain(pytanie.id);
    expect(wniosek(lista, zapas(1.2), projekt, undefined)).toMatch(/^Belka spełnia wszystkie sprawdzane warunki.* Do ustalenia zostaje ugięcie po wykonaniu ścianek\.$/s);
  });
  it('znika, gdy ktoś na nie odpowie', () => {
    const lista = sprawdzenia({ ...projekt, belka: { ...projekt.belka, przyrostGraniczny: null } });
    expect(miarodajne(lista).filter((id) => id.startsWith('sgu-przyrost'))).toEqual([]);
    expect(wniosek(lista, zapas(1.2), projekt, undefined)).not.toContain('Do ustalenia');
  });
});

describe('skrót warunków', () => {
  const konstrukcja = { grupa: 'konstrukcja' } as const;
  const uzytkowalnosc = { grupa: 'uzytkowalnosc' } as const;
  const lista = [
    s('zginanie', 'Zginanie', 0.8), brakSkrecania,
    s('otulina', 'Otulina', 0.95, konstrukcja), s('odstepPretow', 'Odstęp prętów', 1.3, konstrukcja),
    s('sgu-ugiecie-1', 'Ugięcie, przęsło 1', 0.4, uzytkowalnosc), s('sgu-ugiecie-2', 'Ugięcie, przęsło 2', 0.7, uzytkowalnosc),
    s('sgu-beton-quasi-stala', 'Ściskanie betonu', 0, { ...uzytkowalnosc, status: 'nieDotyczy' }),
  ];
  it('ma te same wiersze co lista na ekranie: najgorsze przęsło i przekroczoną zasadę konstrukcyjną', () => {
    const { wiersze, konstrukcja: k, niepelny } = skrotWarunkow(lista);
    expect(wiersze.map((w) => [w.id, w.ile])).toEqual([['zginanie', 1], ['sgu-ugiecie-2', 2], ['odstepPretow', 1]]);
    expect([k, niepelny]).toEqual([{ spelnione: 1, wszystkie: 2 }, true]);
  });
  it('miarodajne to najgorszy w nośności, najgorszy w użytkowalności i każdy przekroczony', () => {
    expect(miarodajne(lista)).toEqual(['zginanie', 'odstepPretow', 'sgu-ugiecie-2']);
  });
});

describe('dane przyjęte i zakres obliczeń', () => {
  it('beton z odwiertów podaje to, co zmierzono, i to, co z tego wchodzi do obliczeń', () => {
    // f_ck = f_cm − 8, tablica 3.1.
    expect(betonZOdwiertow({ srednia: 22 })).toBe('beton z odwiertów, średnio f_cm = 22,0\u202fMPa, do obliczeń f_ck = 14,0\u202fMPa');
    expect(betonZOdwiertow({ charakterystyczna: 14 })).toBe('beton z odwiertów, f_ck = 14,0\u202fMPa');
  });
  it('rodzaj kruszywa podaje tylko wtedy, gdy zmienia sztywność betonu', () => {
    const { materialy } = nowyProjekt();
    expect((['kwarcyt', 'wapien', 'piaskowiec', 'bazalt'] as const).map((rodzajKruszywa) => opisKruszywa({ ...materialy, rodzajKruszywa }))).toEqual(['', 'kruszywo z wapienia', 'kruszywo z piaskowca', 'kruszywo z bazaltu']);
    expect(opisKruszywa(materialy)).toBe('');
  });
  it('odróżnia to, co podał projekt, od tego, co przyjął program', () => {
    const p = nowyProjekt();
    const skad = (q: Projekt, nazwa: string) => danePrzyjete(q).find((d) => d.nazwa === nazwa);
    expect(skad(p, 'Ugięcie po wykonaniu ścianek')).toMatchObject({ wartosc: 'do L/500, jeśli będą ścianki', podana: false });
    expect(skad({ ...p, belka: { ...p.belka, przyrostGraniczny: null } }, 'Ugięcie po wykonaniu ścianek')).toMatchObject({ podana: true });
    // Podpora 250 mm, otulina 25 mm.
    expect(skad(p, 'Pręty za licem podpory A')).toMatchObject({ wartosc: '225\u202fmm', podana: false });
  });
  it('pożar i przechylanie na bok są na liście tylko wtedy, gdy obliczenia ich nie obejmują', () => {
    const p = nowyProjekt();
    const nazwy = (q: Projekt, sprawdzenia: Sprawdzenie[] = []) => pozaZakresem(q, sprawdzenia).map((n) => n.nazwa);
    expect(nazwy(p)).toContain('Pożar');
    expect(nazwy({ ...p, pozar: { wymagana: 60, strony: 'trzy', kruszywo: 'krzemionkowe', stalNaZimno: null, wilgotnosc: 1.5, oslona: 0 } })).not.toContain('Pożar');
    expect([nazwy(p).includes('Przechylenie na bok'), nazwy(p, [s('smukloscBoczna', 'Smukłość', 1.3)]).includes('Przechylenie na bok')]).toEqual([false, true]);
  });
});

it('wzory kombinacji mają współczynniki z projektu, także zmienione', () => {
  const p = nowyProjekt();
  const wzor = (punkt: string, parametry: Partial<typeof p.parametry>) => kombinacje({ ...p, parametry: { ...p.parametry, ...parametry } }).find((k) => k.punkt === punkt)?.wzor;
  expect(wzor('6.10b', { ksi: 0.9 })).toContain('0{,}90 \\cdot 1{,}35\\,G');
  expect(wzor('6.10', { kombinacja: '6.10', gammaQ: 1.6 })).toContain('1{,}60\\,Q_1');
  expect(wzor('6.10a', { kombinacja: '6.10' })).toBeUndefined();
});
