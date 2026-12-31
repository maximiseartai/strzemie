import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { dwieDrogi, wykazStopy, zakotwieniePretowSlupa, zbierzStrop } from '@strzemie/silnik';
import { stropHali } from '@strzemie/strop';
import { policzStopeUkladu, type Uklad } from '@strzemie/uklady';
import type { Sekcja } from '../src/notka/Strony.tsx';
import { lukiStropu } from '../src/opis/brakuje.ts';
import { doDopisania } from '../src/opis/koniec.tsx';
import { dokladnie, uproszczenie } from '../src/obliczenia/drogi.ts';
import { sekcjePozycji } from '../src/opis/pozycja.tsx';
import { lukiRamy } from '../src/opis/rama/brakuje.ts';
import { kartkaRamy } from '../src/opis/rama/pozycje.tsx';
import { obciazeniaZeStropow } from '../src/opis/rama/stropy.tsx';
import { opisRamy, type OpisRamy } from '../src/opis/rama/tresc.ts';
import { wymiaryWstepneRamy } from '../src/opis/rama/wstepne.tsx';
import { wstepneRygle } from '../src/opis/rama/wstepne-rygle.ts';
import { kartkaStropu } from '../src/opis/strop.tsx';
import { opisStropu } from '../src/opis/tresc.ts';
import { czescZestawienia, zestawienieElementow } from '../src/opis/zestawienie.tsx';
import { zmienZbrojenie, zSlupem } from '@strzemie/edycja/slup';
import { zeStopaRamy } from '../src/stopa/model.ts';
import { otwartyPret } from '../src/uklad/otwarty-pret.ts';
import { rola, wWezle, zmienObciazenie, zWartoscia } from '@strzemie/edycja/uklad';
import { stropyRamy } from '@strzemie/edycja/stropy-ramy';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';

const SZEROKOSC = 700;

const tekst = (html: string): string => html.replaceAll(/<[^>]+>/g, ' ').replaceAll(/\s+/g, ' ');

const wydruk = (sekcje: readonly Sekcja[]): string => tekst(renderToStaticMarkup(createElement(Fragment, null, ...sekcje.map((s) => s.tresc))));

function zRyglem(u: Uklad, id: string): Uklad {
  const o = otwartyPret(u, id);

  return o.doUkladu({ ...o.poczatek, zbrojenie: { ...o.poczatek.zbrojenie, prety: o.poczatek.zbrojenie.prety.map((g) => ({ ...g, liczba: g.liczba + 1 })) } });
}

const zeSlupem = (u: Uklad): Uklad => zmienZbrojenie(u, 'BE', (z) => ({ ...z, otulina: z.otulina + 5 }));

const RAMA = zeStopaRamy(zeSlupem(zRyglem(zbudujZaczatek('projekt'), 'DE')), 'B');

function pozycjaRamy(o: OpisRamy, rodzaj: 'belka' | 'slup' | 'stopa'): string {
  const p = o.pozycje.find((q) => q.element.rodzaj === rodzaj)!;

  return wydruk(sekcjePozycji({ p: kartkaRamy(o, p, false), pelne: false, zapisLiter: 'mi', szerokosc: SZEROKOSC }));
}

const naKoncu = (u: Uklad): string => doDopisania(lukiRamy(opisRamy(u), new Set((u.elementy ?? []).map((e) => e.id)))).flatMap((d) => d.punkty).join(' ');

describe('strop na ryglach ramy', () => {
  it('warstwy razy pasmo dają obciążenie, które stoi w ramie', () => {
    const stropy = stropyRamy(RAMA);
    expect(stropy.map((s) => [s.strop.nazwa, [...s.prety].toSorted()])).toEqual([['Strop', ['DE', 'EF']], ['Stropodach', ['GH', 'HI']]]);

    for (const { strop, prety } of stropy) {
      const zebrane = zbierzStrop(strop, { dlugosc: 6, podpory: [] });

      for (const pret of prety) {
        const wRamie = (czesc: 'stale' | 'zmienne'): number => RAMA.obciazenia.reduce((s, o) => (o.rodzaj === 'liniowe' && o.prety.includes(pret) && o.zeStropu?.czesc === czesc ? s + o.q1 : s), 0);
        expect([wRamie('stale'), wRamie('zmienne')].map((v) => v.toFixed(6))).toEqual([zebrane.stale, zebrane.zmienne].map((v) => v.toFixed(6)));
      }
    }
  });

  it('rama bez warstw nie ma tego rozdziału, a lista na końcu każe je dopisać', () => {
    const bez: Uklad = { ...RAMA, obciazenia: RAMA.obciazenia.map((o) => { if (o.rodzaj !== 'liniowe') return o;
      const { zeStropu: _, ...reszta } = o;

      return reszta; }) };

    expect(obciazeniaZeStropow(bez)).toEqual([]);
    expect(naKoncu(bez)).toContain('Skąd są obciążenia stałe w kN/m');
    expect(naKoncu(RAMA)).not.toContain('Skąd są obciążenia stałe');
  });
});

describe('obciążenie zmienione ręcznie po zebraniu ze stropu', () => {
  it('nie dostaje warstw, które dają inną liczbę, i wraca na listę rzeczy do dopisania', () => {
    const zmienione = RAMA.obciazenia.find((o) => o.rodzaj === 'liniowe' && o.prety.includes('DE') && o.zeStropu?.czesc === 'stale')!;
    const u = zmienObciazenie(RAMA, zmienione.id, (o) => zWartoscia(o, 30));
    const strop = stropyRamy(u).find((s) => s.strop.nazwa === 'Strop')!;
    expect(strop.obciazenia.map((o) => o.id)).not.toContain(zmienione.id);
    expect(naKoncu(u)).toMatch(/Skąd są te obciążenia stałe|Skąd są obciążenia stałe/);
  });
});

describe('wymiary wstępne', () => {
  it('rygiel DE: moment z samych obciążeń stropu, bez ciężaru rygla i bez wiatru', () => {
    const [de] = wstepneRygle(RAMA);
    expect([de!.g, de!.q, de!.l].map((v) => Math.round(v * 100) / 100)).toEqual([24, 15, 7.2]);
    expect(de!.MEd).toBeCloseTo((0.8 * 1.1 * (1.35 * 24 + 1.5 * 15) * 7.2 ** 2) / 8, 1);
  });

  it('każda pozycja stropu ma swoje, więc lista na końcu już o nie nie prosi', () => {
    const o = opisStropu(stropHali());
    expect(o.pozycje.filter((p) => !kartkaStropu(o, p).wstepne).map((p) => p.nazwa)).toEqual([]);
    expect(doDopisania(lukiStropu(o, new Set())).flatMap((d) => d.punkty).join(' ')).not.toContain('Skąd wzięły się wymiary');
  });
});

describe('rygiel ramy z siłą podłużną', () => {
  it('ma dobrane pręty nad oboma słupami i w przęśle, razem z siłą N', () => {
    const opis = pozycjaRamy(opisRamy(RAMA), 'belka');
    expect(opis).toMatch(/Pręty na zginanie Miejsce M Ed , kNm N Ed , kN/);

    for (const miejsce of ['Podpora D, góra', 'Przęsło, dół', 'Podpora E, góra']) expect(opis).toContain(miejsce);
  });
});

describe('pręty słupa w stopie', () => {
  it('opis stopy podaje te same długości, co rysunek zbrojenia', () => {
    const o = opisRamy(RAMA);
    const p = o.pozycje.find((q) => q.element.rodzaj === 'stopa')!;

    if (p.rachunek.rodzaj !== 'stopa' || !p.rachunek.wynik?.ok) throw new Error('Stopa ma się policzyć.');
    const { slup } = p.rachunek.wynik.wynik.polaczenie;
    const [w] = zakotwieniePretowSlupa(p.rachunek.wynik.dane, slup);
    const { startowe, zaklad } = wykazStopy(p.rachunek.wynik.dane, slup);
    expect([w!.ramie, w!.zaklad]).toEqual([startowe[0]!.ramie, zaklad]);
    const wiersz = pozycjaRamy(o, 'stopa').split('Zakład ze słupem')[1]!.split('Pręty stoją')[0]!;
    expect(wiersz.replaceAll(/\D/g, '')).toBe([w!.srednica, Math.round(w!.lbd), w!.naProsto, w!.ramie, w!.zaklad].join(''));
  });

  it('opis podaje docisk, zakotwienie i zakład, i nigdzie nie mówi, że nikt ich nie liczy', () => {
    const zeStopa = `${naKoncu(RAMA)} ${pozycjaRamy(opisRamy(RAMA), 'stopa')}`;
    expect(zeStopa).not.toMatch(/nikt tu nie liczy|połączenia ze słupem/);

    for (const warunek of ['Docisk słupa do stopy', 'Rozszczepienie stopy pod słupem', 'Przejście sił ze słupa do stopy', 'Zakotwienie prętów słupa w stopie', 'Zakład prętów słupa z prętami ze stopy']) expect(zeStopa).toContain(warunek);
    expect(naKoncu(zeSlupem(zbudujZaczatek('projekt')))).not.toContain('nikt tu nie liczy');
  });

  it('pod słupem, którego prętów nikt nie dobrał, stopa ma te same przykładowe pręty, co ekran słupa, i mówi o tym', () => {
    const rama = zeStopaRamy(zbudujZaczatek('projekt'), 'B');
    const stopa = rama.elementy?.find((e) => e.rodzaj === 'stopa');
    const w = policzStopeUkladu(rama, stopa?.id ?? '');
    const [slup] = wWezle(rama, 'B').filter((p) => rola(rama, p) === 'slup');

    expect(w.ok && w.wynik.polaczenie.skadPrety).toBe('przykladowe');
    expect(w.ok && w.wynik.polaczenie.slup.dane.zbrojenie).toEqual(zSlupem(rama, slup?.id ?? '').e.zbrojenie);

    expect(pozycjaRamy(opisRamy(zeStopaRamy(zbudujZaczatek('projekt'), 'B')), 'stopa')).toContain('są przykładowe, bo nikt ich jeszcze nie dobrał');
    expect(pozycjaRamy(opisRamy(RAMA), 'stopa')).not.toContain('są przykładowe');
  });
});

describe('litery μ albo A₀', () => {
  it('kroki wymiarów wstępnych używają tych samych liter co reszta opisu', () => {
    const o = opisRamy(RAMA);
    const wLiterach = (zapisLiter: 'mi' | 'a0'): string => renderToStaticMarkup(createElement(Fragment, null, ...wymiaryWstepneRamy(RAMA, { pelne: true, zapisLiter }, new Set(o.pozycje.flatMap((p) => (p.element.rodzaj === 'belka' ? p.element.prety : []))))));
    expect(wLiterach('mi')).toContain(String.raw`\mu_{eff}`);
    expect(wLiterach('a0')).not.toContain(String.raw`\mu_{eff}`);
  });
});

describe('zestawienie elementów', () => {
  it('ma tylko wybrane pozycje, a przy jednej nie powstaje', () => {
    const { pozycje } = opisStropu(stropHali());
    const [czesc] = czescZestawienia(pozycje.map((p) => ({ id: p.element.id, nr: p.nr, nazwa: p.nazwa, wymiary: '–', sztuk: 1, rachunek: p.rachunek })));
    const sekcje = (ile: number): readonly Sekcja[] => czesc!.sekcje({ wybrane: new Set(pozycje.slice(0, ile).map((p) => p.element.id)), pelne: false, zapisLiter: 'mi' });
    expect(sekcje(1)).toEqual([]);
    expect(wydruk(sekcje(2))).not.toContain('Podciąg');
    expect(wydruk(sekcje(3))).toContain('Podciąg');
  });

  it('każda pozycja stropu stoi w nim raz, ze swoimi prętami', () => {
    const { pozycje } = opisStropu(stropHali());
    const html = renderToStaticMarkup(createElement(Fragment, null, ...zestawienieElementow(pozycje.map((p) => ({ id: p.element.id, nr: p.nr, nazwa: p.nazwa, wymiary: '–', sztuk: 1, rachunek: p.rachunek })))));
    const wiersze = [...html.matchAll(/<tr><td>(\d+)<\/td>.*?<\/tr>/g)].map(([calosc, nr]) => [Number(nr), tekst(calosc)] as const);
    expect(wiersze.map(([nr]) => nr).toSorted((a, b) => a - b)).toEqual(pozycje.map((p) => p.nr));

    for (const [, tresc] of wiersze) expect(tresc).toMatch(/⌀\d+/);
  });

  it('element bez prętów mówi to wprost', () => {
    const { pozycje: [plyta] } = opisStropu(stropHali());
    const html = renderToStaticMarkup(createElement(Fragment, null, ...zestawienieElementow([{ id: 's', nr: 1, nazwa: 'Słup', wymiary: '–', sztuk: 1, rachunek: { rodzaj: 'slup', wynik: null } }, { id: 'p', nr: 2, nazwa: plyta!.nazwa, wymiary: '–', sztuk: 1, rachunek: plyta!.rachunek }])));
    expect(tekst(html)).toContain('bez prętów');
  });
});

describe('rysy i ugięcie dwiema drogami', () => {
  it('żebro ma w opisie te same pary liczb, co na ekranie, dla rysy i dla każdego przęsła', () => {
    const o = opisStropu(stropHali());
    const p = o.pozycje.find((q) => q.nazwa === 'Żebro')!;

    if (p.rachunek.rodzaj !== 'belka' || !p.rachunek.wynik.ok) throw new Error('Żebro się nie liczy.');
    const drogi = dwieDrogi(p.rachunek.wynik);
    const opis = wydruk(sekcjePozycji({ p: kartkaStropu(o, p), pelne: false, zapisLiter: 'mi', szerokosc: SZEROKOSC }));
    expect(drogi.map((d) => d.rodzaj)).toEqual(['rysa', 'ugiecie', 'ugiecie', 'ugiecie']);

    for (const d of drogi) for (const napis of [uproszczenie(d), dokladnie(d)]) expect(opis).toContain(napis.replaceAll(/\s/g, ' ').replaceAll('>', '&gt;'));
  });
});

const opisZebra = (bf: number): string => {
  const t = stropHali();
  const o = opisStropu({ ...t, elementy: t.elementy.map((e) => (e.id === 'zebro' && e.rodzaj === 'belka' && e.projekt.przekroj.ksztalt === 'teowy' ? { ...e, projekt: { ...e.projekt, przekroj: { ...e.projekt.przekroj, bf } } } : e)) });

  return wydruk(sekcjePozycji({ p: kartkaStropu(o, o.pozycje.find((q) => q.nazwa === 'Żebro')!), pelne: false, zapisLiter: 'mi', szerokosc: SZEROKOSC }));
};

describe('szerokość współpracująca półki w opisie stropu', () => {
  it('żebro co 2,25 m: 1776 mm w skrajnym przęśle, 1630 w środkowym i 1059 nad podporą', () => {
    expect(opisZebra(1050)).toMatch(/Przęsło AB 5,63 m 1 ?776 mm .*Przęsło BC 4,90 m 1 ?630 mm .*Podpora B 2,04 m 1 ?059 mm/);
    expect(opisZebra(1050)).toContain('Nigdzie nie jest większa od współpracującej.');
  });

  it('za szeroka półka: opis mówi, gdzie tyle nie współpracuje', () => { expect(opisZebra(1700)).toContain('To więcej, niż współpracuje tu: przęsło BC, podpora B, podpora C.'); });
});

describe('siły z tablic w opisie stropu', () => {
  it('żebro i podciąg mają je obok sił z programu, a płyta z sześcioma przęsłami nie', () => {
    const o = opisStropu(stropHali());
    expect(o.pozycje.map((p) => [p.nazwa, Boolean(kartkaStropu(o, p).tablice)])).toEqual([['Płyta stropu', false], ['Żebro', true], ['Podciąg', true], ['Słup', false], ['Stopa', false]]);

    for (const p of o.pozycje) for (const w of kartkaStropu(o, p).tablice?.wiersze ?? []) expect(Math.abs(w.zTablic / w.zProgramu - 1), `${p.nazwa}, ${w.nazwa}`).toBeLessThan(0.15);
  });
});
