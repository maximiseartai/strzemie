import { describe, expect, it } from 'vitest';
import { krokiSlupaUkladu, obwiedniaRamy, policzUklad, ramaWKombinacjach, reakcjaWezla, wykresPreta, zbudujGotowy, zUklad, type Uklad } from '@strzemie/uklady';
import { polozKlimat } from '@strzemie/klimat';
import { krokiStopy } from '@strzemie/silnik';
import { losowaRama } from '../../../pakiety/uklady/testy/losowa-rama.ts';
import { lukiRamy } from '../src/opis/rama/brakuje.ts';
import { doDopisania } from '../src/opis/koniec.tsx';
import { wartosciObciazen } from '../src/opis/podpisy.ts';
import { spisKombinacji } from '../src/opis/rama/spis.ts';
import { kombinacjeZestawien } from '../src/opis/rama/Tabele.tsx';
import { opisRamy } from '../src/opis/rama/tresc.ts';
import { KROKI_SLUPA, KROKI_STOPY } from '../src/opis/pozycja.tsx';
import { nieObejmuje, uwagiRachunku } from '../src/opis/tresc.ts';
import { zmienZbrojenie } from '@strzemie/edycja/slup';
import { zeStopaRamy } from '../src/stopa/model.ts';
import { PISMO, szerokoscTekstu } from '../src/ui/etykiety.ts';
import { otwartyPret } from '../src/uklad/otwarty-pret.ts';
import { KIERUNKI_KAMERY } from '../src/kamera/rzut.ts';
import { kadruj, rozmiesc } from '../src/uklad/rozmieszczenie.ts';
import { schematy } from '@strzemie/edycja/schematy';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { zestawienia } from '../src/uklad/zestawienia.ts';

const wszystkie = (u: Uklad) => new Set((u.elementy ?? []).map((e) => e.id));

const punkty = (u: Uklad, tytul: string): readonly string[] => doDopisania(lukiRamy(opisRamy(u), wszystkie(u))).find((d) => d.tytul === tytul)?.punkty ?? [];

function zeZbrojonymRyglem(u: Uklad, id: string): Uklad {
  const o = otwartyPret(u, id);

  return o.doUkladu({ ...o.poczatek, zbrojenie: { ...o.poczatek.zbrojenie, prety: o.poczatek.zbrojenie.prety.map((g) => ({ ...g, liczba: g.liczba + 1 })) } });
}

const zaprojektowana = (): Uklad => zeStopaRamy(zmienZbrojenie(zeZbrojonymRyglem(zbudujZaczatek('projekt'), 'DE'), 'BE', (z) => ({ ...z, otulina: z.otulina + 5 })), 'B');

const W_DRUGA_STRONE = 'w drugą stronę';

interface Wyraz {
  mnoznik: number;
  przypadek: string;
  prety: string[] | null;
}

function zTekstu(u: Uklad, opis: string): Wyraz[] {
  const symbole = new Map(schematy(u).map(({ p, symbol }) => [symbol, p.id]));

  return [...opis.matchAll(/([\d,]+)·([^\s,]+)(?: \(([^)]+)\))?/g)].map(([, mnoznik, symbol, wNawiasie]) => {
    const slowa = wNawiasie?.split(', ') ?? [];
    const prety = slowa.filter((s) => s !== W_DRUGA_STRONE);

    return { mnoznik: Number(mnoznik!.replace(',', '.')) * (prety.length < slowa.length ? -1 : 1), przypadek: symbole.get(symbol!)!, prety: prety.length > 0 ? prety : null };
  });
}

function silaZWyrazow(u: Uklad, wyrazy: readonly Wyraz[], pret: string, x: number, co: 'M' | 'V' | 'N'): number {
  return wyrazy.reduce((suma, w) => {
    const obciazenia = u.obciazenia.filter((o) => o.przypadek === w.przypadek && (!w.prety || ('prety' in o && o.prety.some((p) => w.prety!.includes(p)))));
    const sam = policzUklad({ ...u, elementy: [], przypadki: u.przypadki.filter((p) => p.id === w.przypadek), obciazenia });

    if (!sam.ok) throw new Error('Rama się nie trzyma.');
    const nr = sam.model.numerPreta.get(pret)!;
    const { x: stacje, sily } = wykresPreta(sam, sam.stany[0]!, nr, 400);
    const i = stacje.findIndex((v) => v >= x - 1e-9);
    const j = Math.max(i - 1, 0);
    const t = i === j ? 0 : (x - stacje[j]!) / (stacje[i]! - stacje[j]!);

    return suma + w.mnoznik * (sily[co][j]! + t * (sily[co][i]! - sily[co][j]!));
  }, 0);
}

describe('opis ramy', () => {
  it('pozycje idą od rygla przez słup do stopy, a pręty bez zbrojenia są nazwane na końcu', () => {
    const u = zaprojektowana();
    const o = opisRamy(u);

    expect(o.pozycje.map((p) => `${p.nr} ${p.nazwa}`)).toEqual(['2 Rygiel DE', '3 Słup BE', '4 Stopa pod słupem B']);
    expect(o.bezPretow).toEqual({ rygle: ['EF', 'GH', 'HI'], slupy: ['AD', 'CF', 'DG', 'EH', 'FI'], stopy: ['A', 'C'] });
    expect(punkty(u, 'Poz. 1. Rama').join('\n')).toContain('rygle EF, GH i HI, słupy AD, CF, DG, EH i FI, stopy pod słupami A i C');
  });

  it('rama bez dobranego zbrojenia nie ma pozycji z wynikiem, tylko listę, co dobrać', () => {
    const o = opisRamy(zbudujZaczatek('projekt'));

    expect(o.pozycje).toEqual([]);
    expect(o.bezPretow.rygle).toHaveLength(4);
  });

  it('przykładowe zbrojenie jest nazwane przykładowym', () => {
    const u = zeZbrojonymRyglem(zbudujZaczatek('projekt'), 'DE');
    const o = otwartyPret(u, 'DE');
    const zPrzykladem = o.doUkladu({ ...o.poczatek, zbrojenie: otwartyPret(zbudujZaczatek('projekt'), 'DE').poczatek.zbrojenie });

    expect(opisRamy(zPrzykladem).pozycje[0]!.przyklad).toBe(true);
    expect(punkty(zPrzykladem, 'Poz. 2. Rygiel DE')[0]).toContain('przykładowe');
  });

  it('konstrukcja, która się nie trzyma, mówi to zamiast sił', () => {
    const u = zbudujZaczatek('projekt');
    const bezPodpor = zUklad.parse({ ...u, wezly: u.wezly.map((w) => ({ ...w, podpora: undefined })) });

    expect(opisRamy(bezPodpor)).toMatchObject({ powod: 'Rama nie ma podpór, więc nie ma w niej sił.', zestawienia: null, sily: null });
  });

  it('kratownica, belka i ruszt mają własną nazwę', () => {
    expect((['projekt', 'kratownica', 'ruszt'] as const).map((id) => opisRamy(zbudujZaczatek(id)).nazwa)).toEqual(['Rama', 'Kratownica', 'Ruszt']);
  });
});

describe('kombinacja wydrukowana przy liczbie', () => {
  const ramy = [...[1, 2, 3, 4, 5, 6, 7, 8].map((ziarno) => zUklad.parse(losowaRama(ziarno, {}))), zbudujGotowy('ramaWielopietrowa', { przesla: 3, pietra: 3 })];

  it.each(ramy)('$nazwa: przeczytana z kartki daje tę samą siłę', (u) => {
    const z = zestawienia(u, 'sgn')!;
    const spis = spisKombinacji(u, z.r, kombinacjeZestawien(z));
    const opis = new Map(spis.wpisy.map((w) => [w.symbol, w.opis]));

    for (const w of z.rygle) {
      for (const [co, k] of [['M', w.ML], ['M', w.Mmax], ['M', w.MP], ['V', w.VL], ['V', w.VP]] as const) {
        const { dane } = z.r.rama.model.prety[k.nr]!;
        const zKartki = silaZWyrazow(u, zTekstu(u, opis.get(spis.symbol(k.kombinacja))!), dane.id, k.x, co);

        expect(Math.abs(zKartki - k.wartosc)).toBeLessThan(0.002 * Math.max(Math.abs(k.wartosc), 20));
      }
    }
  });

  it('ma jeden numer w całym opisie, a dwie różne nigdy tego samego', () => {
    const u = zbudujZaczatek('projekt');
    const z = zestawienia(u, 'sgn')!;
    const uzyte = kombinacjeZestawien(z);
    const spis = spisKombinacji(u, z.r, uzyte);

    expect(new Set(spis.wpisy.map((w) => w.opis)).size).toBe(spis.wpisy.length);
    expect(uzyte.every((k) => spis.symbol(k) !== '')).toBe(true);
  });
});

describe('to, co mówi silnik, trafia do opisu', () => {
  const [, slup, stopa] = opisRamy(zaprojektowana()).pozycje.map((p) => p.rachunek);

  if (slup?.rodzaj !== 'slup' || !slup.wynik?.ok || stopa?.rodzaj !== 'stopa' || !stopa.wynik?.ok) throw new Error('Słup albo stopa się nie liczy.');
  const { wynik: s } = slup;
  const { dane, wynik } = stopa.wynik;

  it('każdy rozdział kroków słupa i stopy ma swoje miejsce', () => {
    expect(krokiSlupaUkladu(s).filter((r) => !(r.id in KROKI_SLUPA)).map((r) => r.id)).toEqual([]);
    expect(krokiStopy(dane, wynik).filter((r) => !(r.id in KROKI_STOPY)).map((r) => r.id)).toEqual([]);
  });

  it('ostrzeżenie stoi przy pozycji albo na końcu, nigdy w obu miejscach i nigdy nigdzie', () => {
    const [przyPozycji, naKoncu] = [uwagiRachunku(stopa).map((u) => u.tresc), nieObejmuje(stopa).map((u) => u.tresc)];

    expect(naKoncu).toEqual(wynik.nieObejmuje.map((u) => u.tresc));
    expect(przyPozycji.filter((t) => naKoncu.includes(t))).toEqual([]);
    expect(wynik.uwagi.every((u) => przyPozycji.includes(u.tresc) || naKoncu.includes(u.tresc))).toBe(true);
    expect(punkty(zaprojektowana(), 'Poz. 4. Stopa pod słupem B').join(' ')).toContain('Sąsiednie stopy mogą osiąść inaczej');
    expect(przyPozycji.join(' ')).toContain('Nie podano warstw gruntu, więc osiadanie');
  });
});

describe('schemat obciążeń na kartce', () => {
  const zKlimatem = polozKlimat(zbudujZaczatek('projekt'), { miejscowosc: 'Poznań', wysokoscNpm: 86, snieg: { strefa: 2, teren: 'normalny' }, wiatr: { strefa: 1, teren: 'II' }, hala: { dlugosc: 48, rozstaw: 6 } });

  if (!zKlimatem.ok) throw new Error('Klimat się nie liczy.');
  const { uklad } = zKlimatem;

  it.each(uklad.przypadki.map((p) => p.id))('%s: każda wartość jest podpisana i żadne dwie na siebie nie wchodzą', (id) => {
    const u = { ...uklad, obciazenia: uklad.obciazenia.filter((o) => o.przypadek === id) };
    const r = rozmiesc(u, kadruj(u, { szer: 315, wys: 236 }, KIERUNKI_KAMERY.bok, { waski: true, nalozone: 0, zWymiarami: false }), true);
    const podpisy = wartosciObciazen(r, 5);

    expect(podpisy.map((p) => p.klucz).toSorted()).toEqual(r.podpisy.flatMap((p) => (p.cel.co === 'wartosc' ? [p.klucz] : [])).toSorted());

    const pola = podpisy.map((p) => {
      const szer = szerokoscTekstu(p.tekst, PISMO);
      const lewy = p.x - { start: 0, middle: szer / 2, end: szer }[p.kotwica];

      return { lewy, prawy: lewy + szer, y: p.y };
    });

    for (const [i, a] of pola.entries()) {
      for (const b of pola.slice(i + 1)) expect(Math.abs(a.y - b.y) >= PISMO || a.prawy <= b.lewy || b.prawy <= a.lewy, (podpisy[i]!.tekst)).toBe(true);
    }
  });
});

describe('zebranie obciążeń stopy', () => {
  it('siła ze słupa, ciężar i grunt razy ich współczynnik dają wypadkową w spodzie', () => {
    const stopa = opisRamy(zaprojektowana()).pozycje.at(-1)!.rachunek;

    if (stopa.rodzaj !== 'stopa' || !stopa.wynik?.ok) throw new Error('Stopa się nie liczy.');
    const { kombinacje, ciezar } = stopa.wynik.wynik;

    for (const k of kombinacje) expect(k.obliczeniowe.slup.V + k.gammaCiezaru * (ciezar.beton + ciezar.slup + ciezar.zasypka + ciezar.naziom)).toBeCloseTo(k.obliczeniowe.calkowite.V, 6);
  });
});

it('obwiednia na rysunku nie jest mniejsza niż liczba w tabeli', () => {
  const u = zbudujZaczatek('projekt');
  const r = ramaWKombinacjach(u);

  if (!r.ok) throw new Error('Rama się nie trzyma.');
  const o = obwiedniaRamy(r);

  for (const w of zestawienia(u, 'sgn')!.rygle) expect(Math.min(...o.prety[w.ML.nr]!.sily.M!.min)).toBeLessThanOrEqual(w.ML.wartosc + 1e-6);
  expect(reakcjaWezla(r.rama.stany[0]!, 0).sila[1]).toBeGreaterThan(0);
});
