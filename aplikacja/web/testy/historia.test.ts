import { beforeEach, describe, expect, it } from 'vitest';
import { nowyProjekt, type Projekt } from '@strzemie/silnik';
import { cofnij, otworzProjekt, ponow, potwierdzZapis, useProjekt, zakonczGest, zmienProjekt } from '../src/stan/projekt.ts';

const nazwij = (nazwa: string) => (p: Projekt): Projekt => ({ ...p, nazwa });
const nazwa = () => useProjekt.getState().projekt.nazwa;

beforeEach(() => otworzProjekt({ ...nowyProjekt(), nazwa: 'start' }, null));

describe('historia zmian', () => {
  it('cofa całe przeciągnięcie jednym krokiem, a osobne przeciągnięcia osobno', () => {
    for (const n of ['1a', '1b', '1c']) zmienProjekt(nazwij(n), 'przesun:P');
    zakonczGest();
    for (const n of ['2a', '2b']) zmienProjekt(nazwij(n), 'przesun:P');
    zakonczGest();
    cofnij();
    expect(nazwa()).toBe('1c');
    cofnij();
    expect(nazwa()).toBe('start');
    ponow();
    ponow();
    expect(nazwa()).toBe('2b');
  });

  it('nowa zmiana po cofnięciu kasuje możliwość ponowienia', () => {
    zmienProjekt(nazwij('a'));
    cofnij();
    zmienProjekt(nazwij('b'));
    ponow();
    expect(nazwa()).toBe('b');
  });

  it('zmiana zrobiona podczas zapisu zostaje oznaczona jako niezapisana', () => {
    zmienProjekt(nazwij('wysłana'));
    const wyslany = useProjekt.getState().projekt;
    zmienProjekt(nazwij('nowsza'));
    potwierdzZapis(wyslany, { id: 'p1', rewizja: 1 });
    const { projekt, zapisany } = useProjekt.getState();
    expect(projekt === zapisany).toBe(false);
    cofnij();
    expect(useProjekt.getState().projekt === zapisany).toBe(true);
  });
});
