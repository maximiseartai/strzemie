import { describe, expect, it } from 'vitest';
import { droga, Liczba, wymagane, type Krok } from '@strzemie/silnik/wspolne';
import { policzTex } from '../../silnik/testy/policz-tex.ts';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { krokiPreta } from '../src/pret-kroki.ts';
import { sprawdzeniaPreta, type UgieciePreta } from '../src/pret-sprawdzenia.ts';
import { policzPret, type PretStalowy, type WynikPreta } from '../src/pret.ts';
import { przekrojDwuteowy, przekrojeSerii, SERIE_BELEK } from '../src/przekroj.ts';

interface Opisany {
  pret: PretStalowy;
  wynik: WynikPreta;
  sprawdzenia: ReturnType<typeof sprawdzeniaPreta>;
  grupy: ReturnType<typeof krokiPreta>;
}

function opisz(pret: PretStalowy): Opisany {
  const ugiecie: UgieciePreta = { mm: 12.345, graniczneMm: (pret.dlugoscM * 1000) / 250, xM: pret.dlugoscM / 2, mianownik: 250 };
  const wynik = policzPret(pret);
  const sprawdzenia = sprawdzeniaPreta(pret, wynik, ugiecie);

  return { pret, wynik, sprawdzenia, grupy: krokiPreta(pret, wynik, ugiecie, sprawdzenia) };
}

const PROFILE = SERIE_BELEK.flatMap(przekrojeSerii);

const profil = (nazwa: string) => wymagane(przekrojDwuteowy(nazwa) ?? undefined, `profil ${nazwa}`);

function losowyPret(r: ReturnType<typeof losowe>): PretStalowy {
  const przekroj = r.z(PROFILE);
  const L = r.miedzy(1, 12);
  const gatunek = r.z(['S235', 'S275', 'S355', 'S460'] as const);
  const fy = 235;
  const czesc = (): number => r.z([0, 1, -1]) * r.miedzy(0.01, 0.35);
  const [NRd, MyRd, MzRd] = [(przekroj.A * fy) / 1e3, (przekroj.WplY * fy) / 1e6, (przekroj.WplZ * fy) / 1e6];
  const q = (8 * MyRd * czesc()) / L ** 2;
  const Mz = MzRd * czesc();
  const T = ((przekroj.It / przekroj.tf) * fy * czesc()) / 1e6;

  return {
    przekroj, gatunek, dlugoscM: L, ktoTrzyma: r.z([{ rodzaj: 'nikt' }, { rodzaj: 'plyta' }, { rodzaj: 'belki', gdzieM: [L / 3, (2 * L) / 3] }] as const), obciazenieNa: r.z(['gornyPas', 'os'] as const), metoda: r.z(['walcowane', 'ogolna'] as const),
    wyboczenieWPionie: { dlugoscM: L, przechylowe: false }, konce: r.z([['widelki', 'widelki'], ['utwierdzony', 'wolny']] as const),
    zestawy: [{ nazwa: 'Największy moment', przedzialy: [{ odM: 0, dlugoscM: L, sily: { N: [NRd * czesc()], Vz: [(q * L) / 2, -q], My: [0, (q * L) / 2, -q / 2], Vy: [-Mz / L], Mz: [Mz, -Mz / L], T: [T] } }] }],
  };
}

const LOSOWANIE = losowe(21);

const PRETY = Array.from({ length: 250 }, () => opisz(losowyPret(LOSOWANIE)));

const zPretem = ({ pret }: Opisany, k: Krok): string => `${pret.przekroj.nazwa} ${pret.gatunek}, ${JSON.stringify(pret.zestawy[0]?.przedzialy[0]?.sily)}: ${k.nazwa}, ${k.symbol}`;

describe('zapis obliczeń pręta stalowego', () => {
  it('liczby podstawione do wzoru dają wynik, który stoi pod nim', () => {
    for (const o of PRETY) {
      for (const k of o.grupy.flatMap((g) => g.kroki)) {
        const wartosc = policzTex(k.podstawienie);

        expect(Math.abs(wartosc - k.wynik), `${zPretem(o, k)} = ${k.podstawienie} = ${wartosc}, zapisano ${k.wynik}`).toBeLessThanOrEqual(Math.max(0.01 * Math.abs(k.wynik), 0.006));
      }
    }
  });

  it('od każdej liczby da się dojść do danych pręta albo do normy, a każdy krok ma źródło z wydaniem', () => {
    for (const o of PRETY.slice(0, 60)) {
      for (const k of o.grupy.flatMap((g) => g.kroki)) {
        expect(droga(Liczba.zKroku(k)).urwana.map((l) => l.pochodzenie), zPretem(o, k)).toEqual([]);
        expect(k.norma ?? k.skad, `${zPretem(o, k)}, ${k.punkt}`).toMatch(/^(?:EC3-1-1:2006|EC3-1-5:2008|EC3-6:2009|EC0:2004|mechanika)$/);
      }
    }
  });

  it('ostatnia liczba w dziale to granica albo wykorzystanie ze sprawdzenia', () => {
    for (const o of PRETY) {
      for (const s of o.sprawdzenia) {
        const { kroki } = wymagane(o.grupy.find((g) => g.id === s.id), `kroki do sprawdzenia ${s.id}`);
        const ostatni = wymagane(kroki.at(-1), 'ostatni krok');

        expect(ostatni.wynik / (s.granica === 1 ? s.wartosc : s.granica), `${zPretem(o, ostatni)} wobec ${s.nazwa}`).toBeCloseTo(1, 6);
      }
    }
  });

  it('każdy dział pojawia się w jakimś losowym pręcie, także klasa 4 i smukły środnik', () => {
    const symbole = new Set(PRETY.flatMap((o) => o.grupy.flatMap((g) => [g.id, ...g.kroki.map((k) => k.symbol)])));

    for (const id of ['stal-sila', 'stal-zginanie', 'stal-zginanie-bok', 'stal-scinanie', 'stal-scinanie-bok', 'stal-skrecanie', 'stal-przekroj', 'stal-wyboczenie', 'stal-zwichrzenie', 'stal-interakcja', 'interakcja-porownanie', 'A_{eff}', 'M_{N,y,Rd}', 'k_{zy}']) expect(symbole, id).toContain(id);
    const smukly = opisz({ ...losowyPret(losowe(1)), przekroj: { ...profil('IPE 600'), tw: 5 } });

    expect(smukly.grupy.find((g) => g.id === 'stal-srodnik')?.kroki.map((k) => k.punkt)).toContain('EN 1993-1-5, 7.1(1) (7.1)');
  });
});
