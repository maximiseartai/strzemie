import { describe, expect, it } from 'vitest';
import { decydujacy, type Sprawdzenie } from '../src/index.ts';

const warunek = (id: string, wytezenie: number, reszta: Partial<Pick<Sprawdzenie, 'grupa' | 'status' | 'przyjete' | 'rosnieZObciazeniem'>> = {}): Sprawdzenie => ({
  id, nazwa: id, grupa: 'nosnosc', norma: 'EC2-1-1:2008', punkt: '6.1', warunek: 'max', rosnieZObciazeniem: true, jednostka: 'kNm', x: null, wartosc: wytezenie, granica: 1, wytezenie, status: wytezenie > 1 ? 'przekroczone' : 'spelnione', opis: '', ...reszta,
});

describe('warunek, który decyduje', () => {
  it.each([
    ['spełniony przepis konstrukcyjny ma zawsze około 100%, więc nie wypiera zginania', [warunek('otulina', 1, { grupa: 'konstrukcja' }), warunek('zginanie', 0.6)], 'zginanie'],
    ['warunek, który nie rośnie z obciążeniem, nie wypiera zginania, także pod nazwą z elementem', [warunek('b/odrywanie', 0.95, { rosnieZObciazeniem: false }), warunek('zginanie', 0.6)], 'zginanie'],
    ['ale gdy jest przekroczony, decyduje', [warunek('odrywanie', 1.1, { rosnieZObciazeniem: false }), warunek('zginanie', 0.6)], 'odrywanie'],
    ['przekroczony przepis decyduje, bo trzeba go poprawić', [warunek('otulina', 1.2, { grupa: 'konstrukcja' }), warunek('zginanie', 0.6)], 'otulina'],
    ['pytanie do użytkownika nie jest przekroczeniem', [warunek('przyrost', 1.4, { grupa: 'uzytkowalnosc', przyjete: 'scianki', status: 'blisko' }), warunek('zginanie', 0.6)], 'zginanie'],
    ['spełniony mimo przyjętych ścianek liczy się jak każdy inny', [warunek('przyrost', 0.85, { grupa: 'uzytkowalnosc', przyjete: 'scianki' }), warunek('rysa', 0.8, { grupa: 'uzytkowalnosc' })], 'przyrost'],
    ['pręty, które program sam dobrał do siły, są zawsze prawie pełne, więc nie wypierają zginania', [warunek('stykSlupa', 0.94, { rosnieZObciazeniem: false }), warunek('zginanie', 0.6)], 'zginanie'],
    ['warunek, który nie dotyczy elementu, nie decyduje', [warunek('przesuw', 1.4, { status: 'nieDotyczy' }), warunek('zginanie', 0.6)], 'zginanie'],
  ] as const)('%s', (_, sprawdzenia, id) => {
    expect(decydujacy(sprawdzenia)?.id).toBe(id);
  });
});
