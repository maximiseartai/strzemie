import { nadaj, odejdzDoInnegoOkna, zabierzBledy, znajdz } from './rysowanie/atrapa-dom.ts';
import { dodajPret, dodajRozlozone, dodajSile, linie, pustyUklad, type Punkt } from '@strzemie/edycja/uklad';
import { ustawPodpore } from '@strzemie/edycja/podpory';
import type { Uklad } from '@strzemie/uklady';
import { flushSync } from 'react-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useKamera } from '../src/kamera/ekran.ts';
import { rzut } from '../src/kamera/rzut.ts';
import { otworzTresc } from '../src/stan/dokument.ts';
import { useUklad } from '../src/stan/uklad.ts';
import { jakStanie, podgladKopii, skierujKopie, wybierzSposob, zmienKopie } from '../src/uklad/kopia.ts';
import { rysowanie, zaznacz } from '../src/uklad/stan.ts';
import { nieMa, type Px } from './rysowanie/ekran.ts';
import { cofnij, klawisz, mysz, wpiszWPole, zCtrl } from './rysowanie/mysz.ts';
import { ekranRamy } from './rysowanie/rama.ts';
import { Czlowiek } from './rysowanie/sterownik.ts';

const [L, H] = [6, 4];

const p = (x: number, y: number, z = 0): Punkt => ({ x, y, z });

function portal(nazwa: string): Uklad {
  const goly = ([[p(0, 0), p(0, H)], [p(0, H), p(L, H)], [p(L, 0), p(L, H)]] as const).reduce((u, [a, b]) => dodajPret(u, a, b).u, pustyUklad());
  const naDole = goly.wezly.filter((w) => w.y === 0).map((w) => w.id);
  const podparty = ustawPodpore(goly, new Set(naDole), { rodzaj: 'utwierdzenie', kat: 0, wBok: false });
  const rygiel = podparty.prety.find((q) => podparty.wezly.filter((w) => w.y === H).every((w) => w.id === q.od || w.id === q.do)) ?? nieMa();

  return { ...dodajSile(dodajRozlozone(podparty, rygiel.id, 20, 'dol').u, { wezel: rygiel.od }, 10, 'prawo').u, nazwa };
}

const PORTAL = portal('Portal');

const uklad = (): Uklad => useUklad.getState().uklad ?? nieMa();

const ile = ({ prety, wezly, obciazenia }: Uklad) => ({ prety: prety.length, wezly: wezly.length, podpory: wezly.filter((w) => w.podpora).length, obciazenia: obciazenia.length });

const krokow = (): number => useUklad.getState().przeszlosc.length;

const naEkranie = (q: Punkt): Px => rzut(useKamera.getState())(q);

const plotno = () => znajdz('[data-rysunek]');

function kliknij(q: Punkt): void {
  mysz.najedz(plotno(), naEkranie(q));
  mysz.wcisnij(plotno(), naEkranie(q));
  mysz.pusc(plotno());
}

function wpisz(tekst: string): void {
  klawisz(tekst.slice(0, 1));
  wpiszWPole(tekst);
}

function schowek() {
  const tresc = new Map<string, string>();

  return { setData: (typ: string, v: string) => void tresc.set(typ, v), getData: (typ: string) => tresc.get(typ) ?? '' };
}

let czlowiek: Czlowiek | null = null;

beforeEach(() => {
  czlowiek = new Czlowiek({ ...ekranRamy, nowy: portal });
  ekranRamy.wybierz('brak');
});

afterEach(() => {
  expect(zabierzBledy()).toEqual([]);
  czlowiek?.odejdz();
});

describe('z jednej ramy powstaje cała konstrukcja', () => {
  it('hala z sześciu ram: Ctrl D, strzałka w głąb, 5x6, Enter. To jeden krok cofania', () => {
    zCtrl('d');
    klawisz('ArrowDown');
    wpisz('5x6');
    klawisz('Enter');
    expect(ile(uklad())).toEqual({ prety: 6 * 3 + 5 * 2, wezly: 24, podpory: 12, obciazenia: 12 });
    expect(linie(uklad(), 'z')).toEqual([-30, -24, -18, -12, -6, 0]);
    expect([krokow(), rysowanie().kopia, rysowanie().wpis]).toEqual([1, null, null]);
    cofnij();
    expect(uklad().prety).toEqual(PORTAL.prety);
  });

  it('trzy piętra: Ctrl D, strzałka w górę, 2x, Enter. Rozstaw bierze się z wysokości ramy, a podpory zostają tylko na dole', () => {
    zCtrl('d');
    klawisz('ArrowUp');
    wpisz('2x');
    expect(rysowanie().wpis?.podczas?.('2x')).toBe('co 4\u202fm');
    klawisz('Enter');
    expect(ile(uklad())).toEqual({ prety: 9, wezly: 8, podpory: 2, obciazenia: 6 });
    expect(linie(uklad(), 'y')).toEqual([0, H, 2 * H, 3 * H]);
  });

  it('druga nawa stoi na słupie pierwszej, bo kopia sama staje obok, a następne Ctrl D idzie dalej o tyle samo', () => {
    zCtrl('d');
    klawisz('Enter');
    zaznacz(null);
    expect(ile(uklad())).toMatchObject({ prety: 5, wezly: 6, podpory: 3 });
    cofnij();
    zCtrl('d');
    wpisz('7,5');
    klawisz('Enter');
    zCtrl('d');
    klawisz('Enter');
    expect(linie(uklad(), 'x')).toEqual([0, L, 7.5, 7.5 + L, 15, 15 + L]);
  });

  it('połowa ramy odbita w osi daje całą, z jednym ryglem bez węzła podwójnego', () => {
    zCtrl('d');
    wybierzSposob('odbij');
    klawisz('ArrowRight');
    klawisz('Enter');
    expect(linie(uklad(), 'x')).toEqual([0, L, 2 * L]);
    expect(ile(uklad())).toMatchObject({ prety: 5, wezly: 6, podpory: 3, obciazenia: 4 });
  });

  it('obrót o 90° wokół chwyconego węzła: słup kładzie się poziomo', () => {
    zCtrl('d');
    wybierzSposob('obroc');
    klawisz('Enter');
    expect(linie(uklad(), 'x')).toEqual([-H, 0, L]);
    expect(Math.max(...uklad().wezly.map((w) => w.y))).toBe(L);
  });
});

describe('kopia w ręku', () => {
  it('staje dokładnie tam, gdzie pokazał ją podgląd: te same węzły, podpory i obciążenia', () => {
    zCtrl('d');
    mysz.najedz(plotno(), naEkranie(p(L + 2, 1)));
    const { kopia } = rysowanie();
    const podglad = kopia && podgladKopii(uklad(), kopia, jakStanie(rysowanie()));
    const { prety } = uklad();
    mysz.wcisnij(plotno(), naEkranie(p(L + 2, 1)));
    mysz.pusc(plotno());
    const nowe = uklad().prety.filter((q) => !prety.some((r) => r.id === q.id));
    expect(podglad?.prety.map((q) => q.id)).toEqual(nowe.map((q) => q.id));
    expect(podglad && ile(podglad)).toMatchObject({ obciazenia: 2, podpory: 2 });
    expect(rysowanie().zaznaczone).toEqual({ co: 'prety', ids: nowe.map((q) => q.id) });
  });

  it('strzałka ustala kierunek, a drgnięcie myszy go nie zmienia', () => {
    mysz.najedz(plotno(), naEkranie(p(1, 1)));
    zCtrl('d');
    klawisz('ArrowLeft');
    const [x, y] = mysz.gdzie();
    mysz.najedz(plotno(), [x + 5, y - 5]);
    wpisz('5');
    klawisz('Enter');
    expect(linie(uklad(), 'x')).toEqual([-5, 0, 1, L]);
  });

  it('wartości z panelu nie zmieniają się, gdy kursor przejeżdża przez rysunek, a klik stawia to, co widać', () => {
    zCtrl('d');
    skierujKopie('prawo', 'z panelu');
    zmienKopie({ razy: 3 });
    kliknij(p(-2, 5));
    expect(linie(uklad(), 'x')).toEqual([0, L, 2 * L, 3 * L, 4 * L]);
  });

  it.each([
    ['Esc', () => klawisz('Escape')],
    ['Cofnij', cofnij],
    ['Delete', () => klawisz('Delete')],
    ['przejście do innego okna', () => flushSync(odejdzDoInnegoOkna)],
    ['narzędzie z klawisza', () => klawisz('u')],
  ])('%s odkłada ją i niczego nie zmienia, także poprzedniego kroku', (_, zrob) => {
    zCtrl('d');
    klawisz('Enter');
    const [przed, kroki] = [uklad(), krokow()];
    zCtrl('d');
    zrob();
    expect(rysowanie()).toMatchObject({ kopia: null, od: null, cel: null });
    expect(uklad()).toBe(przed);
    expect(krokow()).toBe(kroki);
  });

  it('po otwarciu innego dokumentu klawisze należą już do niego, a nie do kopii', () => {
    zCtrl('d');
    flushSync(() => otworzTresc(portal('Druga'), null));
    ekranRamy.poOtwarciu(true);
    klawisz('Enter');
    expect(rysowanie()).toMatchObject({ kopia: null, wpis: { rodzaj: 'miejsce' } });
  });

  it('gdy obraz odjechał w bok, pole z rozstawem i tak staje na ekranie', () => {
    zCtrl('d');
    flushSync(() => useKamera.setState(({ cx, cy }) => ({ cx: cx - 1500, cy: cy - 900 })));
    klawisz('5');
    const wpis = rysowanie().wpis ?? nieMa();
    expect([naEkranie(rysowanie().cel ?? nieMa())[0] < 0, wpis.x > 60, wpis.y > 20]).toEqual([true, true, true]);
  });

  it('kopia wybrana klawiszami i liczbą mieści się cała na ekranie', () => {
    zCtrl('d');
    klawisz('ArrowDown');
    wpisz('5x6');
    const { kopia } = rysowanie();
    const podglad = (kopia && podgladKopii(uklad(), kopia, jakStanie(rysowanie()))) ?? nieMa();
    const [szer, wys] = [1200, 800];

    for (const [x, y] of podglad.wezly.map(naEkranie)) expect([x > 0 && x < szer, y > 0 && y < wys], `${x}, ${y}`).toEqual([true, true]);
  });

  it('dwuklik stawia jedną kopię i nie otwiera pręta jak belki', () => {
    zCtrl('d');
    skierujKopie('prawo', 'z panelu');
    kliknij(p(L / 2, H));
    const po = ile(uklad());
    kliknij(p(L / 2, H));
    const [clientX, clientY] = mysz.gdzie();
    flushSync(() => nadaj('dblclick', plotno(), { clientX, clientY }));
    expect(ile(uklad())).toEqual(po);
    expect([rysowanie().otwierany, useUklad.getState().pret]).toEqual([null, null]);
  });

  it('przesuwanie obrazu środkowym przyciskiem zostawia ją w ręku', () => {
    zCtrl('d');
    const [x, y] = naEkranie(p(2, 6));
    mysz.wcisnij(plotno(), [x, y], 4);
    mysz.najedz(plotno(), [x + 40, y + 40]);
    mysz.pusc(plotno());
    expect(rysowanie().kopia).not.toBeNull();
    expect(uklad().prety).toHaveLength(PORTAL.prety.length);
  });

  it('kopia w tym samym miejscu nic nie stawia i zostaje w ręku', () => {
    zCtrl('d');
    const { od } = rysowanie();
    kliknij(od ?? nieMa());
    expect(rysowanie().kopia).not.toBeNull();
    expect(krokow()).toBe(0);
  });

  it('Ctrl D przy samej sile nic nie bierze, bo nie ma czego postawić', () => {
    zaznacz({ co: 'obciazenie', ids: [uklad().obciazenia[0]?.id ?? nieMa()] });
    zCtrl('d');
    expect(rysowanie().kopia).toBeNull();
  });
});

describe('schowek', () => {
  it('skopiowana rama wkleja się do innej konstrukcji razem z podporami i obciążeniami', () => {
    const clipboardData = schowek();
    flushSync(() => nadaj('copy', plotno(), { clipboardData }));
    flushSync(() => otworzTresc({ ...pustyUklad(), ...dodajPret(pustyUklad(), p(-9, 0), p(-9, 3)).u, nazwa: 'Druga' }, null));
    flushSync(() => nadaj('paste', plotno(), { clipboardData }));
    expect(rysowanie().kopia?.kawalek.prety).toHaveLength(3);
    klawisz('Enter');
    expect(ile(uklad())).toEqual({ prety: 4, wezly: 6, podpory: 2, obciazenia: 2 });
  });

  it('cudzy tekst w schowku nic nie robi', () => {
    const clipboardData = schowek();
    clipboardData.setData('application/x-strzemie+json', '{"rodzaj":"uklad","prety":');
    flushSync(() => nadaj('paste', plotno(), { clipboardData }));
    expect(rysowanie().kopia).toBeNull();
  });
});
