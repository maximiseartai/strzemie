import { describe, expect, it } from 'vitest';
import { wczytajTresc } from '@strzemie/dokumenty';
import {
  belkaStalowaNaStart, czescDlugosciZMetrow, elementStalowy, ID_BELKI_STALOWEJ, profilBelki, przesunStezenie, rozstawStezeniaRowno, rozstawBelek, rozpietoscBelki, stropBelki, ustawKtoTrzyma, ustawProfilBelki, ustawRozpietoscBelki, ustawRozstawBelek,
  usunStezenie, zmienElementStalowy,
} from '@strzemie/edycja/belka-stalowa';
import { czemuBezOceny, oceniaProgram, otwieraSieJakZelbet } from '@strzemie/edycja/ocena-pretow';
import { dodajRozlozone, uporzadkuj } from '@strzemie/edycja/uklad';
import { BEZ_WYTRZYMALOSCI } from '@strzemie/edycja/zastrzezenia';
import { belkaZProfilem, dobierzProfil, przekrojDwuteowy } from '@strzemie/stal';
import { bezCiezaruBelki, policzBelkeStalowa, policzBelkeStropowa, zbudujGotowy, type BelkaStalowaUkladu, type Uklad } from '@strzemie/uklady';
import { opisRamy } from '../src/opis/rama/tresc.ts';
import { odpowiedzStali } from '../src/stal/slowa.ts';
import { jestSamaBelkaStalowa } from '../src/stan/uklad.ts';

const START = belkaStalowaNaStart();

function policz(u: Uklad): BelkaStalowaUkladu {
  const w = policzBelkeStropowa(u, ID_BELKI_STALOWEJ);

  if (!w.ok) throw new Error(w.uwagi[0]!.tresc);

  return w;
}

describe('belka stalowa jako rama z jednym prętem', () => {
  it('zapisuje się, wraca taka sama i sprzątanie dokumentu jej nie gubi', () => {
    expect(wczytajTresc(JSON.parse(JSON.stringify(START)))).toEqual(START);
    expect(uporzadkuj(START).elementy).toEqual(START.elementy);
    expect(jestSamaBelkaStalowa(START)).toBe(true);
  });

  it('siły z ramy i z rachunku samej belki to te same liczby, więc dobór i sprawdzenie nie mogą się rozejść', () => {
    for (const u of [START, ustawRozpietoscBelki(ustawProfilBelki(START, 'HEB 220'), 7.35), ustawRozstawBelek(START, stropBelki(START)!, 3.1)]) {
      const w = policz(u);
      const { obciazenie } = belkaZProfilem({ ...w.belka, skladniki: bezCiezaruBelki(w.obciazenie), parametry: w.parametry }, przekrojDwuteowy(profilBelki(u))!);

      for (const k of ['ciezarBelkiKNm', 'staleKNm', 'zmienneKNm', 'obliczenioweKNm', 'charakterystyczneKNm'] as const) expect(w.obciazenie[k], k).toBeCloseTo(obciazenie[k], 9);
    }
  });

  it('kroki zaczynają się od kN na metr kwadratowy, gdy obciążenie jest ze stropu', () => {
    const { pas, kroki } = policz(START);

    expect(pas).toMatchObject({ rozstawM: 2.5, zmienneKNm2: 3 });
    expect(pas!.staleKNm2).toBeCloseTo(1.05 + 3, 9);
    expect(kroki.find((g) => g.id === 'obciazenie')!.kroki[0]!.podstawienie).toContain('4{,}05 \\cdot 2{,}5');
    expect(policz(dodajRozlozone(START, 'AB', 2, 'dol').u).pas).toBeNull();
  });

  it('gdy ktoś zmieni schemat, belka otwiera się jako konstrukcja i dalej ma liczby, takie jak z tablic', () => {
    const utwierdzona = { ...START, wezly: START.wezly.map((w, i) => (i === 0 ? { ...w, podpora: { wiezy: { ...w.podpora!.wiezy, wokolZ: 'zablokowany' as const } } } : w)) };
    const poPolowie = { ...START, przypadki: START.przypadki.map((p) => ({ ...p, ciezarWlasny: false })), obciazenia: START.obciazenia.map((o) => (o.rodzaj === 'liniowe' ? { ...o, x2: 3 } : o)) };
    const [q, bezCiezaru] = [policz(START).belka.obliczenioweKNm, policz({ ...START, przypadki: poPolowie.przypadki }).belka.obliczenioweKNm];

    for (const [u, moment] of [[utwierdzona, (q * 6 ** 2) / 8], [poPolowie, (9 * bezCiezaru * 6 ** 2) / 128]] as const) {
      const w = policzBelkeStalowa(u, ID_BELKI_STALOWEJ);

      expect(jestSamaBelkaStalowa(u)).toBe(false);

      if (!w.ok || w.rodzaj !== 'dowolna') throw new Error('Belka nie ma ogólnego wyniku.');
      expect(Math.abs(w.wynik.przekroje.zginanieY.sily.My) / 1e6 / moment).toBeCloseTo(1, 2);
      expect(odpowiedzStali(w).zdanie).toContain('IPE 300');
    }
  });

  it('przekroju, który kłóci się z tablicami, ani aluminium nie da się zapisać jako belki stalowej, a własny przekrój tak', () => {
    const zMiana = (zmiana: Partial<Uklad>) => () => wczytajTresc(JSON.parse(JSON.stringify({ ...START, ...zmiana })));
    const [profil] = START.przekroje;

    expect(zMiana({ przekroje: [{ ...profil!, nazwa: 'Blachownica' } as typeof profil & object] })).not.toThrow();
    expect(zMiana({ przekroje: [{ ...profil!, A: 60 } as typeof profil & object] })).toThrow('profilu');
    expect(zMiana({ materialy: [{ id: 'stal', rodzaj: 'wlasny', nazwa: 'Stal', E: 70_000 }] })).toThrow('stalowy');
    expect(() => zbudujGotowy('ramaPortalowa')).not.toThrow();
  });
});

describe('zmiany belki', () => {
  it('dłuższa belka zachowuje strop na całej długości i stężenie w tej samej części', () => {
    const u = ustawRozpietoscBelki(ustawKtoTrzyma(START, 'belki'), 8);

    expect(rozpietoscBelki(u)).toBe(8);
    expect(policz(u).belka.ktoTrzyma).toEqual({ rodzaj: 'belki', gdzieM: [4] });
    expect(rozstawBelek(stropBelki(u)!)).toBe(2.5);
  });

  it('stężenie da się przesunąć, dostawić i zabrać, a zabrane ostatnie zostawia pas wolny', () => {
    const wCwiartce = przesunStezenie(ustawKtoTrzyma(START, 'belki'), 0, czescDlugosciZMetrow(1.52, 6));

    expect(policz(wCwiartce).belka.ktoTrzyma).toMatchObject({ gdzieM: [1.5] });
    expect(elementStalowy(rozstawStezeniaRowno(START, 2)).gornyPas).toEqual({ trzyma: 'belki', czescDlugosci: [1 / 3, 2 / 3] });
    expect(elementStalowy(usunStezenie(wCwiartce, 0)).gornyPas).toEqual({ trzyma: 'nikt' });
    expect([czescDlugosciZMetrow(-1, 6), czescDlugosciZMetrow(9, 6)].map((t) => t * 6)).toEqual([0.05, 5.95]);
  });
});

const zdanie = (u: Uklad) => odpowiedzStali(policz(u)).zdanie;

describe('odpowiedź', () => {
  it('ta sama belka: nic nie trzyma, trzyma belka, trzyma płyta', () => {
    expect(zdanie(START)).toBe('IPE 300 nie wytrzyma, ucieknie w bok');
    expect(zdanie(ustawKtoTrzyma(START, 'belki'))).toMatch(/^IPE 300 wytrzyma, zapas \d+%$/);
    expect(zdanie(ustawKtoTrzyma(START, 'plyta'))).toMatch(/^IPE 300 wytrzyma, zapas \d+%$/);
    expect(zdanie(ustawRozpietoscBelki(ustawKtoTrzyma(START, 'plyta'), 7.5))).toBe('IPE 300 nie wytrzyma zginania');
    expect(zdanie(zmienElementStalowy(ustawRozpietoscBelki(ustawKtoTrzyma(START, 'plyta'), 7.5), { gatunek: 'S355' }))).toBe('IPE 300 wytrzyma, ale za bardzo się ugnie');
  });

  it('dobrany profil naprawdę wystarcza po wstawieniu do dokumentu', () => {
    const w = policz(START);
    const { wybrany } = dobierzProfil({ ...w.belka, skladniki: bezCiezaruBelki(w.obciazenie), parametry: w.parametry }, ['IPE', 'HEB']);
    const po = policz(ustawProfilBelki(START, wybrany!.przekroj.nazwa));

    expect(wybrany!.przekroj.nazwa).toBe('IPE 360');
    expect(odpowiedzStali(po).przekroczony).toBeNull();
    expect(Math.max(...po.sprawdzenia.map((s) => (s.grupa === 'konstrukcja' ? 0 : s.wytezenie)))).toBeCloseTo(wybrany!.decyduje!.wytezenie, 9);
  });

  it('kartka do oddania ma jedną pozycję, tę belkę, i mówi to samo co ekran', () => {
    const { pozycje, samodzielny } = opisRamy(START);

    expect(samodzielny).toBe(true);
    expect(pozycje.map((p) => [p.nazwa, p.zle, p.wymiary])).toEqual([['Belka stalowa', true, 'IPE 300']]);
    expect(pozycje[0]!.zdanie).toContain(zdanie(START));
  });
});

function ocena(u: Uklad) {
  const [p] = u.prety as [Uklad['prety'][number]];

  return { ocenia: oceniaProgram(u, p), jakZelbet: otwieraSieJakZelbet(u, p), czemuNie: czemuBezOceny(u, p) };
}

describe('kto ocenia pręt', () => {
  it('belkę stalową ocenia program, ale nie otwiera się ona jak belka żelbetowa', () => {
    expect(ocena(START)).toEqual({ ocenia: true, jakZelbet: false, czemuNie: null });
  });

  it('belkę o innym schemacie też ocenia, a gdy rama pominęła obciążenie, mówi, które', () => {
    const utwierdzona = { ...START, wezly: START.wezly.map((w) => ({ ...w, podpora: { wiezy: { ...w.podpora!.wiezy, wokolZ: 'zablokowany' as const } } })) };
    const skrecana: Uklad = { ...START, obciazenia: [...START.obciazenia, { id: 't', przypadek: 'G', rodzaj: 'skrecajacy', prety: ['AB'], x: 3, T: 5 }] };

    expect(ocena(utwierdzona)).toEqual({ ocenia: true, jakZelbet: false, czemuNie: null });
    expect(ocena(skrecana)).toEqual({ ocenia: false, jakZelbet: false, czemuNie: expect.stringContaining('ten układ się nie rusza') });
  });

  it('sam profil stalowy, bez żadnych ustawień, też ma ocenę, a pręt z samą sztywnością mówi, co mu dać', () => {
    const naLiterach: Uklad = { ...START, elementy: [], przekroje: START.przekroje.map(({ id }) => ({ id, rodzaj: 'sztywnosc', EI: 1000 })) };

    expect(ocena({ ...START, elementy: [] })).toEqual({ ocenia: true, jakZelbet: false, czemuNie: null });
    expect(ocena(naLiterach)).toEqual({ ocenia: false, jakZelbet: false, czemuNie: BEZ_WYTRZYMALOSCI });
  });
});
