import type { Uklad } from '@strzemie/uklady';
import { laczySame, powiel, pretyZaznaczonego, wytnij } from '@strzemie/edycja/powiel';
import { powtorzone, type Przeksztalcenie } from '@strzemie/edycja/przeksztalcenie';
import { ktoryKierunekWektora, KIERUNKI, odleglosc, OSIE, type IdKierunku, type Os, type Punkt } from '@strzemie/edycja/uklad';
import { GRANICE } from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/krotki';
import { podnies, postawNiesiona, type Niesiona } from '../gest/w-reku.ts';
import { poleRysunku, useKamera } from '../kamera/ekran.ts';
import { naWprost, rzut, zUkosa, type Px } from '../kamera/rzut.ts';
import { useUklad, zmienUklad } from '../stan/uklad.ts';
import { oddajFokusRysunkowi } from './fokus.ts';
import { elementRysunku } from './gesty.ts';
import { bezZer } from './rozmieszczenie.ts';
import { rysowanie, ustaw, type Cel, type KopiaWReku, type SposobKopii, type Wpis } from './stan.ts';
import { patrz, podjedzGdyTrzeba } from './widok.ts';
import { czytajLiczby, plaszczyznaWpisu, zamknijWpis } from './wpisy.ts';
import { slowami, zLiczb } from './wspolrzedne.ts';

interface WReku {
  readonly kopia: KopiaWReku | null;
  readonly od: Punkt | null;
  readonly cel: Cel | null;
  readonly wpis: Wpis | null;
}

const NAJWIECEJ_KOPII = GRANICE.ileKopii.zakres[1];

const TO_SAMO_MIEJSCE_M = 1e-3;

const KAT_CO_STOPNI = 15;

const ROZSTAW_NA_START_M = 6;

const NAD_KOPIA_PX = 40;

const POLE_OD_BRZEGU_PX = 90;

const KURSOR_RUSZA_KOPIE_PX = 12;

const ZERO: Punkt = { x: 0, y: 0, z: 0 };

const RAZY = /^\s*(\d+)\s*[x×*]\s*(.*)$/iu;

const PROWADZI_KOPIE = /^(?:[0-9,nN-]|Tab)$/u;

const KIERUNEK_STRZALKI = new Map<string, IdKierunku>([['ArrowRight', 'prawo'], ['ArrowLeft', 'lewo'], ['ArrowUp', 'gora'], ['ArrowDown', 'glab']]);

const ODKLADA = new Set(['Delete', 'Backspace']);

let ostatnia: { readonly o: Punkt; readonly prety: string } | null = null;

const roznica = (a: Punkt, b: Punkt): Punkt => ({ x: b.x - a.x, y: b.y - a.y, z: b.z - a.z });

const razem = (a: Punkt, b: Punkt, razy = 1): Punkt => ({ x: a.x + razy * b.x, y: a.y + razy * b.y, z: a.z + razy * b.z });

const dlugoscWektora = ({ x, y, z }: Punkt): number => Math.hypot(x, y, z);

function odKursora(kursor: Px | null, p: Punkt): number {
  if (!kursor) return 0;
  const [x, y] = rzut(useKamera.getState())(p);

  return Math.hypot(x - kursor[0], y - kursor[1]);
}

function punktChwytu({ wezly }: Uklad, kursor: Px | null): Punkt {
  const najblizszy = wezly.toSorted((a, b) => odKursora(kursor, a) - odKursora(kursor, b) || a.y - b.y || a.x - b.x || b.z - a.z)[0];
  const { x, y, z } = wymagane(najblizszy, 'węzeł kopii');

  return { x, y, z };
}

const rozpietosc = ({ wezly }: Uklad, os: Os): number => Math.max(...wezly.map((w) => w[os])) - Math.min(...wezly.map((w) => w[os]));

function obok(kawalek: Uklad): Punkt {
  const w = rozpietosc(kawalek, 'x');

  return w > TO_SAMO_MIEJSCE_M ? { ...ZERO, x: w } : { ...ZERO, y: rozpietosc(kawalek, 'y') || ROZSTAW_NA_START_M };
}

const idPretow = (prety: Uklad['prety']): string => prety.map((q) => q.id).toSorted().join();

const niesiona: Niesiona = {
  odloz: () => ustaw({ kopia: null, od: null, cel: null, blokada: null, wpis: null }),
  klawisz: (key, skrot) => {
    if (skrot) return key.toLowerCase() === 'z' ? 'tylko odklada' : 'odklada';

    if (ODKLADA.has(key)) return 'tylko odklada';

    if (key === 'Enter') return { co: 'zamiast', zrob: () => postawKopie() };
    const kierunek = KIERUNEK_STRZALKI.get(key);

    if (kierunek) return { co: 'zamiast', zrob: () => skierujKopie(kierunek, rysowanie().kursor) };

    return PROWADZI_KOPIE.test(key) ? 'zostaje' : 'odklada';
  },
};

export function wezDoReki(kawalek: Uklad): void {
  const element = elementRysunku();

  if (element === null) return;
  podnies(element, niesiona);
  const { kursor } = rysowanie();
  const od = punktChwytu(kawalek, kursor);
  const dalejOTyleSamo = ostatnia?.prety === idPretow(kawalek.prety) ? ostatnia.o : null;

  ustaw({
    kopia: { kawalek, sposob: 'przesun', razy: 1, polacz: 'samo', osLustra: 'x', stoi: kursor, wpisane: '' },
    narzedzie: null, od, cel: razem(od, dalejOTyleSamo ?? obok(kawalek)), blokada: null, wpis: null, wskazane: null,
  });
  podjedzGdyTrzeba();
  oddajFokusRysunkowi();
}

export function zaznaczonyKawalek(): Uklad | null {
  const { uklad } = useUklad.getState();
  const { zaznaczone: z } = rysowanie();

  if (!uklad || (z && z.co !== 'wezly' && z.co !== 'prety')) return null;

  return wytnij(uklad, pretyZaznaczonego(uklad, z && { co: z.co, ids: z.ids }));
}

export function powielZaznaczone(): void {
  const kawalek = zaznaczonyKawalek();

  if (!kawalek) return;
  wezDoReki(kawalek);
  ustaw({ zaznaczone: { co: 'prety', ids: kawalek.prety.map((p) => p.id) } });
}

export function zmienKopie(zmiana: Partial<Omit<KopiaWReku, 'kawalek'>>): void {
  const { kopia } = rysowanie();

  if (kopia) ustaw({ kopia: { ...kopia, ...zmiana } });
}

export function zPanelu(zmiana: Partial<Pick<KopiaWReku, 'razy' | 'polacz'>>): void {
  zmienKopie({ ...zmiana, stoi: 'z panelu' });
  podjedzGdyTrzeba();
}

export function kopiaStoi([x, y]: Px, dotyk: boolean): boolean {
  const stoi = rysowanie().kopia?.stoi ?? null;

  if (stoi === null || stoi === 'z panelu') return stoi !== null;

  return !dotyk && Math.hypot(x - stoi[0], y - stoi[1]) < KURSOR_RUSZA_KOPIE_PX;
}

export function celujKopia(cel: Cel | null): void {
  const { kopia, od } = rysowanie();

  if (!kopia || !od || !cel) return;
  const kat = KAT_CO_STOPNI * Math.round(katKopii(od, cel) / KAT_CO_STOPNI);
  ustaw({ cel: kopia.sposob === 'obroc' ? naKacie(od, kat, odleglosc(od, cel)) : cel, wskazane: null });
  zmienKopie({ stoi: null });
}

export function skierujKopie(kierunek: IdKierunku, stoi: KopiaWReku['stoi']): void {
  const { kopia, od, cel } = rysowanie();

  if (!kopia || !od) return;
  const [x, y, z] = KIERUNKI[kierunek];
  const os = wymagane(OSIE.find((_, i) => KIERUNKI[kierunek][i] !== 0), 'oś kierunku');
  const bylo = cel ? odleglosc(od, cel) : 0;
  const wTejOsi = cel !== null && Math.abs(Math.abs(cel[os] - od[os]) - bylo) < TO_SAMO_MIEJSCE_M;
  const L = wTejOsi && bylo > TO_SAMO_MIEJSCE_M ? bylo : rozpietosc(kopia.kawalek, os) || ROZSTAW_NA_START_M;

  ustaw({ cel: razem(od, { x, y, z }, L), blokada: os });
  zmienKopie({ osLustra: os, stoi });

  if (os === 'z' && !zUkosa(useKamera.getState())) patrz('start');
  else podjedzGdyTrzeba();
}

export function odsunKopie(L: number): void {
  const { kopia, od, cel } = rysowanie();

  if (!kopia || !od || L <= 0) return;
  ustaw({ cel: razem(od, wStrone(kopia, od, cel), L) });
  zPanelu({});
}

export const rozstawKopii = ({ sposob, osLustra: os }: KopiaWReku, od: Punkt, cel: Punkt): number => (sposob === 'odbij' ? Math.abs(cel[os] - od[os]) : odleglosc(od, cel));

export function obrocKopie(stopnie: number): void {
  const { od, cel } = rysowanie();

  if (!od) return;
  ustaw({ cel: naKacie(od, stopnie, (cel && odleglosc(od, cel)) || ROZSTAW_NA_START_M) });
  zPanelu({});
}

export function wybierzSposob(sposob: SposobKopii): void {
  zmienKopie({ sposob });

  ustaw({ blokada: null });

  if (sposob === 'obroc') obrocKopie(90);
  else podjedzGdyTrzeba();
}

function wStrone({ sposob, osLustra: os }: KopiaWReku, od: Punkt, cel: Punkt | null): Punkt {
  const w = cel ? roznica(od, cel) : ZERO;

  if (sposob === 'odbij') return { ...ZERO, [os]: w[os] < 0 ? -1 : 1 };
  const L = dlugoscWektora(w);

  return L < TO_SAMO_MIEJSCE_M ? { ...ZERO, x: 1 } : razem(ZERO, w, 1 / L);
}

export const kierunekKopii = ({ od, cel }: Pick<WReku, 'od' | 'cel'>): IdKierunku | null => (od && cel ? ktoryKierunekWektora(roznica(od, cel)) : null);

const wokolCzego = (): Os => (zUkosa(useKamera.getState()) ? 'y' : naWprost(useKamera.getState()));

export function katKopii(od: Punkt, cel: Punkt): number {
  const { x, y, z } = roznica(od, cel);
  const wokol = wokolCzego();
  const rad = wokol === 'y' ? Math.atan2(-z, x) : wokol === 'z' ? Math.atan2(y, x) : Math.atan2(z, y);

  return Math.round((rad * 180e3) / Math.PI) / 1000 + 0;
}

function naKacie(od: Punkt, stopnie: number, L: number): Punkt {
  const rad = (stopnie * Math.PI) / 180;
  const [c, s] = [L * Math.cos(rad), L * Math.sin(rad)];
  const wokol = wokolCzego();

  return razem(od, wokol === 'y' ? { x: c, y: 0, z: -s } : wokol === 'z' ? { x: c, y: s, z: 0 } : { x: 0, y: c, z: s });
}

function dokadKopie({ sposob, osLustra }: KopiaWReku, { od, cel, razy }: { readonly od: Punkt; readonly cel: Punkt; readonly razy: number }): Przeksztalcenie[] {
  switch (sposob) {
    case 'przesun': return powtorzone({ rodzaj: 'przesuniecie', o: roznica(od, cel) }, razy);
    case 'odbij': return [{ rodzaj: 'lustro', os: osLustra, miejsce: cel[osLustra] }];
    case 'obroc': return powtorzone({ rodzaj: 'obrot', wokol: wokolCzego(), srodek: od, stopnie: katKopii(od, cel) }, razy);
  }
}

export function czytajRozstaw(tekst: string): number[] {
  const [, razy = '1', reszta = tekst] = RAZY.exec(tekst) ?? [];
  const liczby = czytajLiczby(reszta);

  return Number(razy) < 1 || (liczby.length === 0 && reszta.trim() !== '') || tekst.trim() === '' ? [] : [Math.min(Number(razy), NAJWIECEJ_KOPII), ...liczby];
}

function zRozstawu(kopia: KopiaWReku, { od, cel }: { readonly od: Punkt; readonly cel: Punkt | null }, [razy = 1, ...liczby]: readonly number[]): Przeksztalcenie[] {
  const [pierwsza] = liczby;

  if (pierwsza === undefined) return cel ? dokadKopie(kopia, { od, cel, razy }) : [];

  if (kopia.sposob === 'obroc') return powtorzone({ rodzaj: 'obrot', wokol: wokolCzego(), srodek: od, stopnie: pierwsza }, razy);

  if (kopia.sposob === 'przesun' && liczby.length > 1) return dokadKopie(kopia, { od, cel: zLiczb(od, liczby, plaszczyznaWpisu(), 'przesuniecie'), razy });

  return dokadKopie(kopia, { od, cel: razem(od, wStrone(kopia, od, cel), pierwsza), razy });
}

export function jakStanie({ kopia, od, cel, wpis }: WReku): Przeksztalcenie[] {
  if (!kopia || !od) return [];
  const wpisane = wpis?.rodzaj === 'rozstaw' ? czytajRozstaw(kopia.wpisane) : [];

  if (wpisane.length > 0) return zRozstawu(kopia, { od, cel }, wpisane);

  return cel ? dokadKopie(kopia, { od, cel, razy: kopia.razy }) : [];
}

export const laczyKopie = ({ polacz, sposob }: KopiaWReku, jak: readonly Przeksztalcenie[]): boolean => sposob === 'przesun' && (polacz === 'samo' ? laczySame(jak) : polacz === 'tak');

let policzona: { readonly klucz: readonly unknown[]; readonly wynik: ReturnType<typeof powiel> } | null = null;

function zKopia(u: Uklad, kopia: KopiaWReku, jak: readonly Przeksztalcenie[]): ReturnType<typeof powiel> {
  const polacz = laczyKopie(kopia, jak);
  const klucz = [u, kopia.kawalek, polacz, JSON.stringify(jak)];

  if (policzona?.klucz.every((v, i) => v === klucz[i])) return policzona.wynik;
  const wynik = powiel(u, { kawalek: kopia.kawalek, jak, polacz });
  policzona = { klucz, wynik };

  return wynik;
}

export function razemZKopia(u: Uklad): Uklad {
  const s = rysowanie();
  const jak = jakStanie(s);

  return s.kopia && jak.length > 0 ? zKopia(u, s.kopia, jak).u : u;
}

export function podgladKopii(u: Uklad, kopia: KopiaWReku, jak: readonly Przeksztalcenie[]): Uklad | null {
  if (jak.length === 0) return null;
  const staly = new Set(u.prety.map((p) => p.id));
  const { u: po, prety } = zKopia(u, kopia, jak);

  return wytnij(po, [...prety, ...po.prety.flatMap((p) => (staly.has(p.id) ? [] : [p.id]))]);
}

export function postawKopie(jak: readonly Przeksztalcenie[] = jakStanie(rysowanie())): void {
  const { kopia } = rysowanie();

  if (!kopia || jak.length === 0) return;
  let nowe: readonly string[] = [];

  zmienUklad((u) => {
    const po = zKopia(u, kopia, jak);
    nowe = po.prety;

    return po.u;
  });
  postawNiesiona();
  postawionaO = performance.now();
  const [pierwsze] = jak;
  ostatnia = pierwsze?.rodzaj === 'przesuniecie' ? { o: pierwsze.o, prety: nowe.toSorted().join() } : null;
  ustaw({ kopia: null, od: null, cel: null, blokada: null, wpis: null, zaznaczone: nowe.length > 0 ? { co: 'prety', ids: [...nowe] } : null });
}

const DWUKLIK_MS = 500;

let postawionaO = -Infinity;

export const wlasniePostawiona = (): boolean => performance.now() - postawionaO < DWUKLIK_MS;

const NAZWA_POLA: Record<SposobKopii, string> = { przesun: 'Rozstaw kopii', odbij: 'Odległość osi odbicia', obroc: 'Kąt obrotu' };

function slowamiRozstaw(tekst: string, jednostka: string): string {
  zmienKopie({ wpisane: tekst });
  podjedzGdyTrzeba();
  const [razy = 1, ...liczby] = czytajRozstaw(tekst);
  const { kopia, od, cel } = rysowanie();

  if (liczby.length === 0) return kopia && od && cel && kopia.sposob === 'przesun' ? `co ${bezZer(odleglosc(od, cel))}\u202f${jednostka}` : jednostka;
  const miara = liczby.length > 1 ? slowami(liczby, plaszczyznaWpisu()) : jednostka;

  return razy > 1 ? `${miara}, ${razy} razy` : miara;
}

export function otworzRozstaw(tekst: string): boolean {
  const { kopia, od, cel } = rysowanie();

  if (!kopia || !od) return false;
  const { x0, x1, y1 } = poleRysunku();
  const [cx, cy] = rzut(useKamera.getState())(cel ?? od);
  const x = Math.min(Math.max(cx, x0 + POLE_OD_BRZEGU_PX), x1 - POLE_OD_BRZEGU_PX);
  const y = Math.min(Math.max(cy - NAD_KOPIA_PX, NAD_KOPIA_PX), y1 - NAD_KOPIA_PX);
  const jednostka = kopia.sposob === 'obroc' ? '°' : 'm';

  ustaw({
    kopia: { ...kopia, wpisane: tekst },
    wpis: {
      rodzaj: 'rozstaw', klucz: '', x, y, tekst, bezZmian: false, jednostka, nazwa: NAZWA_POLA[kopia.sposob],
      czytaj: czytajRozstaw,
      podczas: (wpisane) => slowamiRozstaw(wpisane, jednostka),
      zatwierdz: (liczby) => {
        zamknijWpis();
        const { kopia: trzymana, od: skad, cel: dokad } = rysowanie();

        if (trzymana && skad) postawKopie(zRozstawu(trzymana, { od: skad, cel: dokad }, liczby));
      },
    },
  });

  return true;
}
