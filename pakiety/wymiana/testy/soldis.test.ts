/**
 * Klient MCP bez modelu językowego na atrapie serwera Soldisa. Protokół, nazwy narzędzi i znak momentu są takie jak w materiałach producenta.
 * Język skryptów jest zmyślony, więc test dowodzi drogi, a nie tego, że prawdziwy Soldis zrozumie te skrypty.
 */
import { OGRANICZENIA, policzUklad, zUklad, type Uklad } from '@strzemie/uklady';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { losowyUklad } from '../../uklady/testy/losowy-uklad.ts';
import { polaczMcp, policzWSoldisie, silyUkladu, sprawdzSily, wykonajSkrypt, type KlientMcp } from '../src/index.ts';
import { uruchomSerwer } from '../src/node.ts';
import { dialektAtrapy } from './dialekt-atrapy.ts';
import { ATRAPY, maPythona } from './python.ts';

const atrapa = () => polaczMcp(uruchomSerwer('python3', ['-B', `${ATRAPY}/soldis_mcp.py`]));

/**
 * Belka z rysunku w instrukcji Soldisa: 7 m, 6 kN/m i 20 kN. Rysunek nie podaje miejsca siły. Zmierzone na nim daje 4,34 m, a 4,3374 m to
 * miejsce, przy którym moment ma tyle cyfr, ile na wykresie. Dowodem jest znak i rząd wielkości, nie ostatnia cyfra.
 */
const zInstrukcji: Uklad = zUklad.parse({
  rodzaj: 'uklad', wersja: 2, nazwa: 'Belka z instrukcji', ruchy: [...OGRANICZENIA.plaski],
  wezly: [
    { id: 'A', x: 0, y: 0, z: 0, podpora: { wiezy: { x: 'zablokowany', y: 'zablokowany', z: 'zablokowany', wokolX: 'zablokowany', wokolY: 'wolny', wokolZ: 'wolny' } } },
    { id: 'B', x: 7, y: 0, z: 0, podpora: { wiezy: { x: 'wolny', y: 'zablokowany', z: 'zablokowany', wokolX: 'wolny', wokolY: 'wolny', wokolZ: 'wolny' } } },
  ],
  materialy: [{ id: 'S235', rodzaj: 'wlasny', E: 210000 }], przekroje: [{ id: 'IPE200', rodzaj: 'wlasny', A: 28.5, I: 1943 }], prety: [{ id: 'AB', od: 'A', do: 'B', przekroj: 'IPE200', material: 'S235' }],
  przypadki: [{ id: 'G-5', nazwa: 'Użytkowe', dzialanie: 'A' }],
  obciazenia: [{ id: 'q', przypadek: 'G-5', rodzaj: 'liniowe', prety: ['AB'], x1: 0, x2: 7, q1: 6, q2: 6 }, { id: 'P', przypadek: 'G-5', rodzaj: 'sila', prety: ['AB'], x: 4.3374, P: 20 }],
} satisfies Uklad);

describe.skipIf(!maPythona)('Soldis przez MCP, bez modelu językowego', () => {
  let klient: KlientMcp;
  beforeAll(async () => { klient = await atrapa(); });
  afterAll(() => klient.zamknij());

  it('przedstawia się, pyta o narzędzia stronami i odmawia udawania modelu', () => {
    expect(klient.serwer.name).toBe('soldis-mcp');
    expect(klient.narzedzia.map((n) => n.name)).toEqual(expect.arrayContaining(['execute', 'get-specification', 'get-next-output-page']));
    expect(klient.narzedzia).toHaveLength(6);
  });

  it('belka z instrukcji ma w Soldisie −67,642 kNm, a u nas +67,642', async () => {
    const w = await policzWSoldisie(klient, dialektAtrapy, zInstrukcji);
    if (!w.ok) throw new Error(JSON.stringify(w.uwagi));
    const surowe = await wykonajSkrypt(klient, dialektAtrapy, 'wypisz(sily_w_punkcie("AB", "G-5", 4.3374 / 7))');
    expect((JSON.parse(surowe) as [{ My: number }])[0].My / 1000).toBeCloseTo(-67.642, 2);
    const nasz = policzUklad(zInstrukcji);
    if (!nasz.ok) throw new Error('nie stoi');
    expect(Math.max(...silyUkladu(nasz).map((s) => s.M!))).toBeCloseTo(67.642, 2);
    expect(sprawdzSily(zInstrukcji, w.wartosc)!.every((z) => z.roznica < 1e-9 && !z.odwrotnyZnak)).toBe(true);
  });

  it('100 losowych ram płaskich: siły z serwera zgadzają się z naszymi', async () => {
    let [zrobione, najgorsza, wiersze] = [0, 0, 0];
    for (let ziarno = 5000; zrobione < 100; ziarno++) {
      const los = losowyUklad(ziarno, { przestrzen: false });
      // Zostaje to, co ma przykład producenta: ramy, przeguby, podpory i sprężyny, siły i obciążenia liniowe na prętach.
      const u: Uklad = {
        ...los, scinanie: false, wezly: los.wezly.map(({ podpora, ...q }) => ({ ...q, ...(podpora && { podpora: { wiezy: podpora.wiezy } }) })), przypadki: los.przypadki.map((c) => ({ ...c, ciezarWlasny: false })),
        prety: los.prety.map(({ id, od, do: dokad, przekroj, material, koniecOd, koniecDo }) => ({ id, od, do: dokad, przekroj, material: material!, ...(koniecOd?.obrot && { koniecOd: { obrot: 'wolny' as const } }), ...(koniecDo?.obrot && { koniecDo: { obrot: 'wolny' as const } }) })),
        obciazenia: los.obciazenia.filter((o) => o.rodzaj === 'sila' || o.rodzaj === 'liniowe'),
      };
      if (u.obciazenia.length === 0 || !policzUklad(u).ok) continue;
      const w = await policzWSoldisie(klient, dialektAtrapy, u);
      expect(w.ok, JSON.stringify(w.uwagi)).toBe(true);
      if (!w.ok) return;
      for (const z of sprawdzSily(u, w.wartosc)!) {
        expect(z.odwrotnyZnak, `ziarno ${ziarno}, ${z.wielkosc}`).toBe(false);
        expect(z.roznica, `ziarno ${ziarno}, ${z.wielkosc}`).toBeLessThan(1e-6);
        najgorsza = Math.max(najgorsza, z.roznica);
      }
      wiersze += w.wartosc.length;
      zrobione++;
    }
    console.log(`Soldis (atrapa): ${zrobione} układów, ${wiersze} miejsc, największa różnica ${najgorsza.toExponential(1)}`);
  });

  it('błąd skryptu, brak programu i cisza kończą się zdaniem, a nie zawieszeniem', async () => {
    await expect(wykonajSkrypt(klient, dialektAtrapy, 'nie_ma_takiego()')).rejects.toThrow('nie_ma_takiego');
    await expect(polaczMcp(uruchomSerwer('nie-ma-takiego-programu', []))).rejects.toThrow('Nie da się uruchomić');
    await expect(polaczMcp(uruchomSerwer('python3', ['-c', 'import time; time.sleep(9)']), 300)).rejects.toThrow('nie odpowiedział');
  });
});
