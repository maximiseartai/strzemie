import type { PolaJson } from '@strzemie/edycja/json';
import { zObwiednia } from '@strzemie/edycja/schematy';
import { dodajOsiadanie } from '@strzemie/edycja/osiadanie';
import { dodajTemperature } from '@strzemie/edycja/wymuszenia';
import { cechyMaterialu, type Uklad } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';
import { nowyDokument } from '../src/nowy.ts';
import { rozmowa } from './pomoc.ts';

const rama = (): Uklad => nowyDokument('rama', {}, undefined) as Uklad;

const zReki = (u: Uklad): Uklad => dodajOsiadanie(dodajTemperature(u, ['CD']).u, 'B').u;

function zRama(u: Uklad = rama()) {
  const k = rozmowa(u);
  const uklad = () => k.okno.tresc() as Uklad;
  const pretZ = (id: string) => uklad().prety.find((p) => p.id === id)!;
  const materialZ = (id: string) => uklad().materialy.find((m) => m.id === pretZ(id).material)!;

  return { ...k, uklad, pretZ, materialZ, odmowa: async (dzialanie: PolaJson) => k.blad('zmien', { wersja: await k.wersja(), dzialania: [dzialanie] }) };
}

describe.each([['zwykła', zReki(rama())], ['z obwiednią', zReki(zObwiednia(rama()))]])('temperatura i osiadanie postawione ręką człowieka, rama %s', (_, u) => {
  it('agent widzi je w częściach, a jego inna zmiana ich nie rusza', async () => {
    const { wolaj, zmien, uklad } = zRama(u);
    const swoje = u.obciazenia.filter((o) => o.rodzaj === 'temperatura' || o.rodzaj === 'osiadanie');
    const { czesci } = await wolaj('stan');

    for (const o of swoje) expect(czesci.find((c) => c.id === o.id)?.co).toContain(`"rodzaj":"${o.rodzaj}"`);
    await zmien({ co: 'dodaj', rodzaj: 'obciazenie', dane: { pret: 'CD', q: 5 } }, { co: 'ustaw', gdzie: 'prety.CD.dlugosc', wartosc: 7 });
    expect(uklad().obciazenia.filter((o) => swoje.some((q) => q.id === o.id))).toEqual(swoje);
  });
  it('zmieniona wartość ma w śladzie stopnie i milimetry', async () => {
    const { zmien } = zRama(u);
    const [t, os] = (['temperatura', 'osiadanie'] as const).map((r) => u.obciazenia.find((o) => o.rodzaj === r)!.id);
    const { zmiany } = await zmien({ co: 'ustaw', gdzie: `obciazenia.${t}.rownomierna`, wartosc: 35 }, { co: 'ustaw', gdzie: `obciazenia.${os}.ruch.y`, wartosc: -25 });
    expect(zmiany).toEqual([expect.stringMatching(/20 → 35 °C$/), expect.stringMatching(/przesunięcie podpory w górę −10 → −25 mm$/)]);
  });
});

describe('temperatura i osiadanie od agenta', () => {
  it('trafiają na własne schematy, z wartościami z polecenia', async () => {
    const { zmien, uklad } = zRama(zObwiednia(rama()));
    await zmien({ co: 'dodaj', rodzaj: 'obciazenie', dane: { prety: ['AC', 'CD'], rownomierna: 25, roznica: 10 } }, { co: 'dodaj', rodzaj: 'obciazenie', dane: { wezel: 'A', ruch: { x: 5, y: -12 } } });

    const dzialanie = (rodzaj: string) => { const o = uklad().obciazenia.find((q) => q.rodzaj === rodzaj)!;

 return { o, z: uklad().przypadki.find((p) => p.id === o.przypadek)!.dzialanie }; };

    expect(dzialanie('temperatura')).toMatchObject({ z: 'temperatura', o: { prety: ['AC', 'CD'], rownomierna: 25, roznica: 10 } });
    expect(dzialanie('osiadanie')).toMatchObject({ z: 'G', o: { wezel: 'A', ruch: { x: 5, y: -12 } } });
  });
  it('siła nie wchodzi na schemat temperatury, a podpora nie rusza się tam, gdzie nie trzyma', async () => {
    const { odmowa, zmien, uklad } = zRama(zObwiednia(rama()));
    await zmien({ co: 'dodaj', rodzaj: 'obciazenie', dane: { prety: ['CD'], rownomierna: 25 } });
    const [schemat] = uklad().przypadki.filter((p) => p.dzialanie === 'temperatura').map((p) => p.id);
    expect(await odmowa({ co: 'dodaj', rodzaj: 'obciazenie', dane: { pret: 'CD', q: 5, schemat } })).toMatch(/tylko na temperaturę albo osiadanie/);
    await zmien({ co: 'ustaw', gdzie: 'wezly.B.podpora', wartosc: 'przegubowaPrzesuwna' });
    expect(await odmowa({ co: 'dodaj', rodzaj: 'obciazenie', dane: { wezel: 'B', ruch: { x: 5 } } })).toMatch(/trzyma tylko w kierunkach y,|trzyma tylko w kierunkach y\b/);
    expect(await odmowa({ co: 'dodaj', rodzaj: 'obciazenie', dane: { wezel: 'C', ruch: { y: -5 } } })).toMatch(/Osiada podpora, a w węźle C jej nie ma/);
  });
});

describe('materiał i profil pręta', () => {
  it('profil z katalogu daje stal i wraca do betonu, a nieznany wymienia serie', async () => {
    const { zmien, pretZ, materialZ, odmowa, wolaj } = zRama();
    const przed = pretZ('BD');
    const { zmiany } = await zmien({ co: 'ustaw', gdzie: 'prety.BD.profil', wartosc: 'HEB 200' });
    expect(zmiany).toEqual(['pręt BD, profil stalowy HEB 200']);
    expect(materialZ('BD')).toMatchObject({ rodzaj: 'wlasny', E: 210_000 });
    expect((await wolaj('stan')).werdykt.niesprawdzone.join(' ')).not.toContain('BD: ');
    await zmien({ co: 'ustaw', gdzie: 'prety.BD.stal.gatunek', wartosc: 'S355' });
    await zmien({ co: 'ustaw', gdzie: 'prety.BD.stal.gornyPas', wartosc: { trzyma: 'plyta' } });
    const { kroki } = await wolaj('policz', { pytanie: { o: 'kroki', zrodlo: 'BD/przekroj' } });
    expect(kroki?.find((k) => k.symbol === 'f_y')?.wynik).toBe(355);
    expect(await odmowa({ co: 'ustaw', gdzie: 'prety.BD.profil', wartosc: 'HEB 205' })).toMatch(/Serie: .*HEB.*„HEB 205”/);
    await zmien({ co: 'ustaw', gdzie: 'prety.BD.profil', wartosc: null });
    expect(materialZ('BD').rodzaj).toBe('beton');
    expect(pretZ('BD')).toMatchObject({ od: przed.od, do: przed.do });
  });
  it('samo E zmienia G w tym samym stosunku, stan mówi o własnym materiale, a null wraca do zwykłego', async () => {
    const { zmien, materialZ, wolaj } = zRama();
    const przed = cechyMaterialu(materialZ('AC'));
    const { zmiany } = await zmien({ co: 'ustaw', gdzie: 'prety.AC.material.E', wartosc: 12_000 });
    expect(zmiany).toEqual([expect.stringMatching(/^pręt AC, moduł sprężystości .* → 12\s?000 MPa$/)]);
    const po = cechyMaterialu(materialZ('AC'));
    expect(po.gMPa / po.eMPa).toBeCloseTo(przed.gMPa / przed.eMPa, 9);
    expect(((await wolaj('stan')).dane.prety as string[]).find((p) => p.startsWith('AC'))).toMatch(/własny materiał: E = 12/);
    await zmien({ co: 'ustaw', gdzie: 'prety.AC.material', wartosc: null });
    expect(materialZ('AC').rodzaj).toBe('beton');
  });
  it('nowy pręt z profilem jest stalowy', async () => {
    const { zmien, uklad } = zRama();
    await zmien({ co: 'dodaj', rodzaj: 'pret', dane: { od: 'D', do: { x: 9, y: 4 }, profil: 'IPE 300' } });
    const p = uklad().prety.at(-1)!;
    expect(uklad().przekroje.find((s) => s.id === p.przekroj)).toMatchObject({ rodzaj: 'wlasny', nazwa: 'IPE 300' });
  });
});
