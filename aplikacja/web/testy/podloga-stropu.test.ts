import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { assert, describe, expect, it } from 'vitest';
import type { Warstwa } from '@strzemie/silnik';
import { dwaWarianty, jednaLiczba, stropHali, teczkaZRzutu, zalozeniaDomyslne, zPodloga, type Teczka } from '@strzemie/strop';
import { lukiStropu } from '../src/opis/brakuje.ts';
import { ZebranieObciazen } from '../src/opis/Obciazenia.tsx';
import { doDopisania } from '../src/opis/koniec.tsx';
import { opisStropu } from '../src/opis/tresc.ts';
import { Warstwy } from '../src/strop/Pola.tsx';
import { uwagiPodlogi } from '../src/strop/uwagi.ts';

const POSADZKA: readonly Warstwa[] = [{ nazwa: 'Płytki', grubosc: 10, ciezar: 21 }, { nazwa: 'Jastrych', grubosc: 70, ciezar: 21 }];

const BETON = { nazwa: 'Beton', ciezar: 24 };

const nic = (): void => {};

function lista(warstwy: readonly Warstwa[], razem: string, otwarte: boolean): string {
  return renderToStaticMarkup(createElement(Warstwy, { nazwa: 'Warstwy podłogi', razem, naPlycie: true, warstwy, uwagi: uwagiPodlogi(warstwy), otwarte, onOtwarte: nic, onWpisz: nic, onWybierz: nic, onKoniec: nic })).replaceAll(/<[^>]+>/gu, '|');
}

const zalozenia = (t: Teczka): string => doDopisania(lukiStropu(opisStropu(t), new Set()))[0]!.punkty.join('\n');

describe('warstwy podłogi na ekranie stropu', () => {
  it('zwinięte podają sumę, a rozwinięte każdą warstwę i razem', () => {
    expect(lista(POSADZKA, '1,68 kN/m²', false)).toMatch(/Warstwy podłogi\|.*1,68 kN\/m²/u);
    expect(lista(POSADZKA, '1,68 kN/m²', true)).toMatch(/Płytki\|.*0,21\|.*Jastrych\|.*1,47\|.*Razem\|.*1,68 kN\/m²/u);
  });

  it('gruby beton w podłodze przypomina, że płyta liczy się osobno, a cienki podkład nie', () => {
    expect(uwagiPodlogi([POSADZKA[0]!, { ...BETON, grubosc: 100 }])).toEqual([expect.objectContaining({ warstwa: 1, poziom: 'informacja' })]);
    expect(uwagiPodlogi([{ ...BETON, grubosc: 40 }])).toEqual([]);
  });
});

describe('opis techniczny stropu', () => {
  it('prosi o warstwy tylko wtedy, gdy ciężar podłogi to jedna liczba', () => {
    const [rzut] = dwaWarianty({ dlugosc: 18, szerokosc: 12, brzeg: 'sciany' });
    const strop = teczkaZRzutu(rzut, { ...zalozeniaDomyslne(), warstwy: POSADZKA });

    expect(zalozenia(stropHali())).toContain('Warstwy podłogi.');
    expect(zalozenia(strop)).not.toContain('Warstwy podłogi.');
    expect(zalozenia(zPodloga(strop, { warstwy: jednaLiczba(2) })!)).toContain('Warstwy podłogi.');
  });

  it('drukuje każdą warstwę jako grubość razy ciężar, a suma zgadza się z listą na ekranie', () => {
    const [rzut] = dwaWarianty({ dlugosc: 18, szerokosc: 12, brzeg: 'sciany' });
    const o = opisStropu(teczkaZRzutu(rzut, { ...zalozeniaDomyslne(), warstwy: POSADZKA }));
    const plyta = o.pozycje.find((p) => p.element.rodzaj === 'plyta');
    assert(plyta);
    const tabela = renderToStaticMarkup(createElement(ZebranieObciazen, { o, p: plyta })).replaceAll(/<[^>]+>/gu, ' ').replaceAll(/\s+/gu, ' ');

    expect(tabela).toContain('Płytki 0,01 m · 21 kN/m³ 0,21');
    expect(tabela).toContain('Jastrych 0,07 m · 21 kN/m³ 1,47');
  });
});
