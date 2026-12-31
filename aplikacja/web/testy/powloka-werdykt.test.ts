import { describe, expect, it } from 'vitest';
import { nowyProjekt, type Projekt, type Sprawdzenie, type SprawdzenieRachunku } from '@strzemie/silnik';
import { coZmienic, przyczyna } from '../src/powloka/dzialania.ts';
import { odpowiedz, oPrecie, warunkiBelki } from '../src/powloka/werdykt.ts';

const s = (id: string, wytezenie: number, zmiany: Partial<SprawdzenieRachunku> = {}): Sprawdzenie => ({
  id, nazwa: id, grupa: 'nosnosc', punkt: '6.1', norma: 'EC2-1-1:2008', wartosc: wytezenie, granica: 1, warunek: 'max', rosnieZObciazeniem: true, jednostka: 'kNm', wytezenie, x: 3, opis: '',
  status: wytezenie > 1 ? 'przekroczone' : wytezenie > 0.9 ? 'blisko' : 'spelnione', ...zmiany,
});
const zapas = (mnoznik: number) => ({ mnoznik, przyczyna: 'zginanie' as const, x: 3 });

describe('odpowiedź', () => {
  it('odróżnia belkę, która nie spełnia normy, od belki, która pęknie', () => {
    const zdanie = (sprawdzenia: Sprawdzenie[], niePeka: boolean) => odpowiedz({ sprawdzenia, zapas: zapas(0.8), niePeka, pominiete: undefined }).zdanie;
    expect(zdanie([s('zginanie', 1.25)], true)).toBe('Belka nie spełnia normy, choć by nie pękła');
    expect(zdanie([s('zginanie', 1.25)], false)).toBe('Belka nie wytrzyma');
    // Próba nie bada zakotwienia, więc nie wolno jej uspokajać.
    expect(zdanie([s('zginanie', 1.25), s('zakotwienieWUtwierdzeniu', 1.1)], true)).toBe('Belka nie wytrzyma');
    expect(zdanie([s('sgu-ugiecie', 1.2, { grupa: 'uzytkowalnosc' })], true)).toBe('Belka wytrzyma, ale za bardzo się ugnie');
  });
  it('o ryglu ramy mówi jego nazwą i w rodzaju męskim', () => {
    const zdanie = (sprawdzenia: Sprawdzenie[], mnoznik: number) => oPrecie(odpowiedz({ sprawdzenia, zapas: zapas(mnoznik), niePeka: true, pominiete: undefined }).zdanie, 'Rygiel BC');
    expect(zdanie([s('zginanie', 1.25)], 0.8)).toBe('Rygiel BC nie spełnia normy, choć by nie pękł');
    expect(zdanie([s('zginanie', 0)], Number.POSITIVE_INFINITY)).toBe('Rygiel BC nie jest obciążony');
    expect(zdanie([s('zginanie', 0.8)], 1.25)).toBe('Rygiel BC wytrzyma, zapas 25%');
  });
  it('przy spełnionych warunkach mówi, że belka wytrzyma, i podaje zapas', () => {
    expect(odpowiedz({ sprawdzenia: [s('zginanie', 0.8)], zapas: zapas(1.25), pominiete: undefined })).toEqual({ zdanie: 'Belka wytrzyma, zapas 25%', przekroczony: null });
    expect(odpowiedz({ sprawdzenia: [s('zginanie', 0.2)], zapas: zapas(5), pominiete: undefined }).zdanie).toBe('Belka wytrzyma, 5-krotny zapas');
  });
  it('nośność jest ważniejsza niż użytkowanie, nawet gdy naprężenia są przekroczone bardziej', () => {
    const w = odpowiedz({ sprawdzenia: [s('sgu-stal', 2.4, { grupa: 'uzytkowalnosc' }), s('zginanie', 1.1), s('scinanie', 1.6)], zapas: zapas(0.6), pominiete: undefined });
    expect(w.zdanie).toBe('Belka nie wytrzyma');
    expect(w.przekroczony?.id).toBe('scinanie');
  });
  it('nie mówi, że belka się zniszczy, gdy tylko za bardzo się ugina albo nie spełnia przepisu', () => {
    const zdanie = (id: string, grupa: Sprawdzenie['grupa']) => odpowiedz({ sprawdzenia: [s(id, 1.3, { grupa })], zapas: zapas(1.2), pominiete: undefined }).zdanie;
    expect(zdanie('sgu-ugiecie-1', 'uzytkowalnosc')).toBe('Belka wytrzyma, ale za bardzo się ugnie');
    expect(zdanie('rozstawRamion', 'konstrukcja')).toBe('Belka wytrzyma, ale nie spełnia normy');
  });
  it('gdy rama pominęła część obciążenia, podaje liczbę, ale nie mówi, że belka wytrzyma', () => {
    const pominiete = [{ poziom: 'ostrzezenie', pole: 'obciazenia.0', tresc: 'Śnieg: część obciążenia leży poza prętem i nie jest liczona.' }] as const;
    const zdanie = (sprawdzenia: Sprawdzenie[], mnoznik: number) => oPrecie(odpowiedz({ sprawdzenia, zapas: zapas(mnoznik), pominiete }).zdanie, 'Rygiel DE');

    expect(zdanie([s('zginanie', 0.8)], 1.25)).toBe('Rygiel DE bez pominiętego obciążenia ma zapas 25%');
    expect(zdanie([s('zginanie', 0.2)], 5)).toBe('Rygiel DE bez pominiętego obciążenia ma 5-krotny zapas');
    expect(zdanie([s('zginanie', 0)], Number.POSITIVE_INFINITY)).toBe('Rygiel DE nie ma policzonego obciążenia');
    expect(zdanie([s('zginanie', 1.25)], 0.8)).toBe('Rygiel DE nie wytrzyma');
    expect(zdanie([s('sgu-ugiecie', 1.2, { grupa: 'uzytkowalnosc' })], 1.1)).toBe('Rygiel DE bez pominiętego obciążenia wytrzyma, ale za bardzo się ugnie');
  });
  it('nie pokazuje nieskończoności dla belki bez obciążeń', () => {
    expect(odpowiedz({ sprawdzenia: [s('zginanie', 0)], zapas: zapas(Number.POSITIVE_INFINITY), pominiete: undefined }).zdanie).toBe('Belka nie jest obciążona');
  });
  it('podaje warunek, stopień i miejsce przekroczenia, a na liście, gdzie nazwa i procent już stoją, radę', () => {
    const zginanie = s('zginanie', 2.02, { nazwa: 'Zginanie', x: 2.55, opis: 'Dodaj w x = 2,55 m pręty dolne: brakuje 2,1 cm², czyli 1 pręt fi 20. Możesz też zwiększyć belkę.' });
    expect(przyczyna(zginanie, nowyProjekt())).toBe('Zginanie 202% w\u00a0x\u00a0=\u00a02,55\u202fm');
    expect(przyczyna(s('otulina', 1.2, { x: null, opis: 'Zwiększ otulinę do co najmniej 25 mm. Wymaga tego klasa XC1.' }), nowyProjekt())).toBe('Zwiększ otulinę do co najmniej 25\u202fmm');
  });
  it('gdy metoda nie pasuje do belki, mówi o tym, choćby inny warunek był przekroczony mocniej', () => {
    expect(odpowiedz({ sprawdzenia: [s('zginanie', 9), s('smukloscBoczna', 1.1)], zapas: zapas(0.1), pominiete: undefined })).toMatchObject({ zdanie: 'Tą metodą nie da się jej policzyć', przekroczony: { id: 'smukloscBoczna' } });
  });
  it('brak prętów tłumaczy zginaniem, a nie nieskończonym ścinaniem, które z niego wynika', () => {
    const scinanie = s('scinanie', Number.POSITIVE_INFINITY, { wartosc: 50, granica: 0 });
    expect(odpowiedz({ sprawdzenia: [scinanie, s('zginanie', 19)], zapas: zapas(0), pominiete: undefined }).przekroczony?.id).toBe('zginanie');
  });
});

describe('co zmienić', () => {
  const x = Float64Array.from([0, 3, 6]);
  const sgn = (M: number) => ({ Mmin: x.map(() => Math.min(M, 0)), Mmax: x.map(() => Math.max(M, 0)) }) as never;
  const p: Projekt = nowyProjekt();
  const [dolne, gorne] = [p.zbrojenie.prety.find((g) => g.polozenie === 'dol')!, p.zbrojenie.prety.find((g) => g.polozenie === 'gora')!];
  it('prowadzi do prętów po stronie rozciąganej', () => {
    expect(coZmienic(s('zginanie', 1.2), p, { x, sgn: sgn(80) })).toMatchObject({ etykieta: 'Zmień pręty dolne', element: { rodzaj: 'prety', id: dolne.id } });
    expect(coZmienic(s('zginanie', 1.2), p, { x, sgn: sgn(-80) })).toMatchObject({ etykieta: 'Zmień pręty górne', element: { rodzaj: 'prety', id: gorne.id } });
  });
  it('przy ścinaniu wskazuje strefę w tym miejscu, a gdy jej nie ma, każe dodać', () => {
    const strefa = p.zbrojenie.strzemiona.find((q) => q.odX <= 3 && 3 <= q.doX)!;
    expect(coZmienic(s('scinanie', 1.2), p, { x, sgn: sgn(80) }).element).toEqual({ rodzaj: 'strzemiona', id: strefa.id });
    const bez = { ...p, zbrojenie: { ...p.zbrojenie, strzemiona: [] } };
    expect(coZmienic(s('scinanie', 1.2), bez, { x, sgn: sgn(80) })).toMatchObject({ etykieta: 'Dodaj strzemiona', element: null });
  });
  it('przy ugięciu otwiera przekrój', () => {
    expect(coZmienic(s('sgu-ugiecie-1', 1.2), p, { x, sgn: sgn(80) }).grupa).toBe('przekroj');
  });
});

describe('lista warunków', () => {
  it('pomija to, co belki nie dotyczy, więc skręcania nie ma, dopóki nic jej nie skręca', () => {
    expect(warunkiBelki([s('zginanie', 0.5), s('skrecanie', 0, { status: 'nieDotyczy' })]).map((w) => w.nazwa)).toEqual(['Zginanie']);
    expect(warunkiBelki([s('zginanie', 0.5), s('skrecanie', 0.2)]).map((w) => w.nazwa)).toEqual(['Zginanie', 'Skręcanie']);
  });
  it('z kilku przęseł pokazuje najgorsze', () => {
    expect(warunkiBelki([s('sgu-ugiecie-1', 0.4), s('sgu-ugiecie-2', 0.7, { x: 9 })])).toMatchObject([{ id: 'sgu-ugiecie-2', nazwa: 'Ugięcie', x: 9 }]);
  });
  it('smukłość pokazuje dopiero wtedy, gdy trzeba coś zrobić', () => {
    expect(warunkiBelki([s('zginanie', 0.5), s('smukloscBoczna', 0.3)]).map((w) => w.id)).toEqual(['zginanie']);
    expect(warunkiBelki([s('zginanie', 0.5), s('smukloscBoczna', 1.2)]).map((w) => w.id)).toEqual(['smukloscBoczna', 'zginanie']);
  });
  it('pokazuje też warunek spełniony pod warunkiem, na przykład po zagięciu prętów', () => {
    expect(warunkiBelki([s('zakotwienieNaPodporze', 0.4, { grupa: 'konstrukcja', status: 'blisko' })]).map((w) => w.id)).toEqual(['zakotwienieNaPodporze']);
  });
  it('przepis konstrukcyjny pokazuje dopiero po przekroczeniu, a nieznane sprawdzenie nośności zawsze', () => {
    const lista = [s('otulina', 0.8, { grupa: 'konstrukcja' }), s('rozstawRamion', 1.1, { grupa: 'konstrukcja' }), s('zmeczenie-stal', 0.6, { nazwa: 'Zmęczenie prętów' })];
    expect(warunkiBelki(lista).map((w) => w.nazwa)).toEqual(['rozstawRamion', 'Zmęczenie prętów']);
  });
});
