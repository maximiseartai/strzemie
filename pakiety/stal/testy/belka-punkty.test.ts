import { KOMBINACJA_PL, wymagane } from '@strzemie/silnik/wspolne';
import { describe, expect, it } from 'vitest';
import { belkaZProfilem, krokiBelki, policzBelke, przekrojDwuteowy, sprawdzeniaBelki, type BelkaBezProfilu } from '../src/index.ts';

const [E, FY, L] = [210_000, 235, 6];

const IPE = wymagane(przekrojDwuteowy('IPE 300') ?? undefined, 'profil IPE 300');

const STROP: BelkaBezProfilu = {
  rozpietoscM: L, gatunek: 'S235', ktoTrzyma: { rodzaj: 'nikt' }, obciazenieNa: 'gornyPas', metoda: 'walcowane', ugiecieGraniczne: 250,
  skladniki: [{ dzialanie: 'G', kNm: 10 }, { dzialanie: 'B', kNm: 7.5 }], parametry: KOMBINACJA_PL,
};

function opisana(zmiany: Partial<BelkaBezProfilu> = {}) {
  const { belka, obciazenie } = belkaZProfilem({ ...STROP, ...zmiany }, IPE);
  const policzona = policzBelke(belka);

  if (!policzona.ok) throw new Error(policzona.powod);

  return { sprawdzenia: sprawdzeniaBelki(belka, policzona.wynik), grupy: krokiBelki(belka, policzona.wynik, { o: obciazenie, pas: { rozstawM: 2.5, staleKNm2: 4, zmienneKNm2: 3 }, parametry: KOMBINACJA_PL }) };
}

const ZWYKLA = opisana();

const krok = (symbol: string, dzial: string, { grupy } = ZWYKLA) => wymagane(grupy.find((g) => g.id === dzial)?.kroki.find((k) => k.symbol === symbol), `krok ${symbol}`);

const G = 4 * 2.5 + (IPE.A / 1e6) * 78.5;

const Q = 3 * 2.5;

const OBLICZENIOWE = Math.max(1.35 * G + 1.5 * 0.7 * Q, 0.85 * 1.35 * G + 1.5 * Q);

const M = (OBLICZENIOWE * L ** 2) / 8;

const MPL = (IPE.WplY * FY) / 1e6;

const TRZECIA_SRODNIKA = (2 / 3) * (IPE.h - 2 * IPE.tf);

const [I_PASA, A_PASA] = [(IPE.Iz - (TRZECIA_SRODNIKA * IPE.tw ** 3) / 12) / 2, (IPE.A - TRZECIA_SRODNIKA * IPE.tw) / 2];

const LAMBDA_PASA = (0.94 * L * 1000) / (Math.sqrt(I_PASA / A_PASA) * Math.PI * Math.sqrt(E / FY));

const FI = 0.5 * (1 + 0.49 * (LAMBDA_PASA - 0.2) + LAMBDA_PASA ** 2);

const CHI = 1 / (FI + Math.sqrt(FI ** 2 - LAMBDA_PASA ** 2));

const UPROSZCZONA = 'zwichrzenie-uproszczone';

const PUNKTY: readonly (readonly [string, string, number, string])[] = [
  ['EN 1990, 4.1.2: obciążenie stałe z pasa stropu i ciężaru belki', 'g_k', G, 'obciazenie'],
  ['EN 1990, 4.1.2: obciążenie użytkowe z pasa stropu', 'q_k', Q, 'obciazenie'],
  ['EN 1990, 6.4.3.2: gorsza z kombinacji 6.10a i 6.10b', 'q_{Ed}', OBLICZENIOWE, 'obciazenie'],
  ['z mechaniki', 'M_{Ed}', M, 'stal-zginanie'],
  ['6.3.2.4(1): moment bezwładności pasa', 'I_{f,z}', I_PASA / 1e4, UPROSZCZONA],
  ['6.3.2.4(1): pole pasa', 'A_{f,z}', A_PASA / 100, UPROSZCZONA],
  ['6.3.2.4(1) (6.59): smukłość pasa', String.raw`\bar\lambda_f`, LAMBDA_PASA, UPROSZCZONA],
  ['6.3.2.4(1) (6.59): smukłość bez sprawdzania', String.raw`\bar\lambda_{c0} \tfrac{M_{c,Rd}}{M_{Ed}}`, (0.4 * MPL) / M, UPROSZCZONA],
  ['6.3.1.2 (6.49): wielkość pomocnicza', String.raw`\Phi`, FI, UPROSZCZONA],
  ['6.3.1.2 (6.49): krzywa c', String.raw`\chi`, CHI, UPROSZCZONA],
  ['6.3.2.4(2) (6.60): nośność', 'M_{b,Rd}', Math.min(1, 1.1 * CHI) * MPL, UPROSZCZONA],
  ['EN 1990, 6.5.3 (6.14b): ugięcie', 'w', (5 * (G + Q) * (L * 1000) ** 4) / (384 * E * IPE.Iy), 'stal-ugiecie'],
];

describe('każdy punkt normy w belce stropowej daje liczbę policzoną obok', () => {
  it.each(PUNKTY)('%s', (_, symbol, ma, dzial) => {
    expect(krok(symbol, dzial).wynik / ma).toBeCloseTo(1, 6);
  });

  it('6.3.2.1(2): pasa, który trzyma płyta, nie trzeba sprawdzać na zwichrzenie', () => {
    const { sprawdzenia, grupy } = opisana({ ktoTrzyma: { rodzaj: 'plyta' } });

    expect(sprawdzenia.find((s) => s.id === 'stal-zwichrzenie')).toMatchObject({ status: 'nieDotyczy', punkt: '6.3.2.1(2)' });
    expect(grupy.map((g) => g.id)).not.toContain(UPROSZCZONA);
  });

  it('6.2.8(2): do połowy nośności ścinanie nie osłabia belki, a tam, gdzie siła spada dokładnie do połowy, zostaje cały moment', () => {
    expect(ZWYKLA.sprawdzenia.find((s) => s.id === 'stal-zginanie-scinanie')).toMatchObject({ status: 'nieDotyczy', punkt: '6.2.8(2)' });
    const krotka = opisana({ rozpietoscM: 1.2, skladniki: [{ dzialanie: 'G', kNm: 480 }] });

    expect(krok(String.raw`\rho`, 'stal-zginanie-scinanie', krotka)).toMatchObject({ wynik: 0, punkt: '6.2.8(2)' });
    expect(krok('M_{y,V,Rd}', 'stal-zginanie-scinanie', krotka).wynik).toBeCloseTo(MPL, 6);
  });
});
