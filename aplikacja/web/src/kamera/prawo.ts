import { wPare } from '@strzemie/silnik/krotki';

export interface P2 {
  x: number;
  y: number;
}

export interface P3 extends P2 {
  z: number;
}

export interface Katy {
  obrot: number;
  wzniesienie: number;
}

const KRAWEDZIE = ['lewo', 'prawo', 'dol'] as const;

export type Krawedzie = Record<(typeof KRAWEDZIE)[number], number>;

export interface Okno extends Krawedzie {
  szer: number;
  wys: number;
}

export interface Pole {
  lewa: number;
  gora: number;
  szer: number;
  wys: number;
}

const STRONY = ['lewo', 'prawo', 'gora', 'dol'] as const;

export type Marginesy = Record<(typeof STRONY)[number], number>;

export interface Kadr {
  skala: number;
  srodek: P2;
  px: P2;
}

interface KadrCalosci extends Kadr {
  polowa: P2;
  pole: Pole;
}

export interface Ogladane<O extends Okno = Okno> {
  readonly punkty: readonly P3[];
  readonly srodek: P3;
  readonly jednostekNaMetr: number;
  readonly szerokoscZBoku: number;
  readonly najwiekszaSkala: number;
  readonly najmniejszyWycinek: number;
  rzut(k: Katy, p: P3): P2;
  wolne(okno: O, k: Katy): Pole;
  podpisy?(okno: O, k: Katy): Marginesy;
  naciagniecie(okno: O): number;
  przyciagnij(k: Katy, p: P3, luz: number): P3;
  naLinii(k: Katy, gdzie: P2, luz: number): P3;
}

const NAJWYZEJ_WIEKSZA_NIZ_Z_BOKU = 2;

const OSTROSC_NORMY = 12;

const PELNE_SKUPIENIE = 2;

const NAJWYZEJ_ODSTEPOW = 0.6;

const NAJWYZEJ_PODPISOW = 0.75;

const KAT_PROSTY = Math.PI / 2;

const PELNY_OBROT = 2 * Math.PI;

export const ogranicz = (v: number, od: number, dokad: number): number => Math.min(Math.max(v, od), dokad);

const miedzy = (a: number, b: number, t: number): number => a + (b - a) * t;

export function odejmij({ lewa, gora, szer, wys }: Pole, m: Marginesy, najwyzej = NAJWYZEJ_ODSTEPOW): Pole {
  const [poziomo, pionowo] = wPare([{ zajete: m.lewo + m.prawo, jest: szer }, { zajete: m.gora + m.dol, jest: wys }], ({ zajete, jest }) => Math.min(1, (najwyzej * jest) / Math.max(zajete, 1e-9)));

  return { lewa: lewa + m.lewo * poziomo, gora: gora + m.gora * pionowo, szer: szer - (m.lewo + m.prawo) * poziomo, wys: wys - (m.gora + m.dol) * pionowo };
}

export function kadrCalosci<O extends Okno>(o: Ogladane<O>, okno: O, k: Katy, podpisy: Marginesy | null): KadrCalosci {
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];

  for (const p of o.punkty) {
    const { x, y } = o.rzut(k, p);
    [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
  }

  const wolne = o.wolne(okno, k);
  const pole = podpisy ? odejmij(wolne, podpisy, NAJWYZEJ_PODPISOW) : wolne;
  const potrzeby = [(x1 - x0) / pole.szer, (y1 - y0) / pole.wys, o.szerokoscZBoku / (NAJWYZEJ_WIEKSZA_NIZ_Z_BOKU * pole.szer), 1 / o.najwiekszaSkala];
  const naj = Math.max(...potrzeby);
  const skala = 1 / (naj * potrzeby.reduce((s, v) => s + (v / naj) ** OSTROSC_NORMY, 0) ** (1 / OSTROSC_NORMY));

  return {
    skala, srodek: { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, px: { x: pole.lewa + pole.szer / 2, y: pole.gora + pole.wys / 2 },
    polowa: { x: (x1 - x0) / 2, y: (y1 - y0) / 2 }, pole,
  };
}

const PRZEJSCIE_S = 0.4;

const POWROT_S = 0.3;

const PODPISY_S = 0.3;

const WYGASANIE_S = 0.2;

const ROZPED_NAJDALEJ = Math.PI;

const DOJAZD_S = 0.06;

const CISZA_PO_KOLKU_S = 0.14;

const GUMA_ODDALENIA = 0.1;

const NAJDALEJ = -0.6;

const PRAWIE_CALA = 0.06;

const OBOK_RZECZY = 0.15;

const NAJDALEJ_PRZY_RYSOWANIU = Math.log(0.4);

const OD_SRODKA_NAJDALEJ = 0.42;

const PRAWIE_NA_MIEJSCU = { px: 16, ln: 0.04 } as const;

const ZA_MALA = Math.log(0.5);

const LUZ_PX = 2;

const OBROT_ODDAJACY_TRZYMANE = 0.35;

const NIEWIDOCZNE_PX = 0.5;

function sprezyna(x: number, v: number, cel: number, dt: number, odpowiedz: number): [x: number, v: number] {
  const w = PELNY_OBROT / odpowiedz;
  const d = x - cel;
  const t = (v + w * d) * dt;
  const e = Math.exp(-w * dt);

  return [cel + (d + t) * e, (v - w * t) * e];
}

const guma = (v: number, granica: number) => (granica * v) / (granica + v);

const bezGumy = (v: number, granica: number) => (granica * v) / Math.max(granica - v, 1e-3);

const zDlugoscia = ({ x, y }: P2, f: (dl: number) => number): P2 => {
  const dl = Math.hypot(x, y);

  return dl < 1e-6 ? { x: 0, y: 0 } : { x: (x * f(dl)) / dl, y: (y * f(dl)) / dl };
};

const skupienie = (s: number) => ogranicz((1 - 1 / s) / (1 - 1 / PELNE_SKUPIENIE), 0, 1);

const krawedzie = ({ lewo, prawo, dol }: Krawedzie): Krawedzie => ({ lewo, prawo, dol });

interface Odchylka extends P2 {
  ln: number;
}

const BEZ_ODCHYLKI: Odchylka = { x: 0, y: 0, ln: 0 };

interface Cel extends Katy {
  z: number;
}

export interface Ujecie extends Katy {
  skala: number;
  srodek: P2;
}

export interface Zmiana {
  krawedzWReku?: boolean;
  plynnie?: boolean;
  obrazStoi?: boolean;
  przesuniety?: P2;
}

export interface RuchPaska {
  czas: number;
  krzywa: (t: number) => number;
}

export class RuchKamery<O extends Okno = Okno> {
  obiekt: Ogladane<O>;
  okno: O;
  bezRuchu = false;
  ruchPaska: RuchPaska = { czas: 0.24, krzywa: (t) => t };
  katy: Katy = { obrot: 0, wzniesienie: 0 };
  ustawionyRecznie = false;
  private predkosc: P2 = { x: 0, y: 0 };
  private z = 0;
  private vz = 0;
  private punkt: P3;
  private naciag: P2 = { x: 0, y: 0 };
  private vNaciagu: P2 = { x: 0, y: 0 };
  private rozped: P2 = { x: 0, y: 0 };
  private trzymane: Odchylka = BEZ_ODCHYLKI;
  private reszta = { x: 0, y: 0, ln: 0, vx: 0, vy: 0, vln: 0 };
  private podpisy: Marginesy | null = null;
  private vPodpisow: Marginesy = { lewo: 0, prawo: 0, gora: 0, dol: 0 };
  private paski: { od: Krawedzie; dokad: Krawedzie; t: number } | null = null;
  private cel: Cel | null = null;
  private dojazd: { z: number; px: P2; cisza: number } | null = null;
  private trzymana = false;
  private wracaZPustegoMiejsca = false;
  private zapasDoRysowania: number | null = null;
  private policzonaCalosc: { obiekt: Ogladane<O>; okno: O; katy: Katy; podpisy: Marginesy | null; kadr: KadrCalosci } | null = null;
  private policzonePodpisy: { obiekt: Ogladane<O>; okno: O; katy: Katy; marginesy: Marginesy | null } | null = null;

  constructor(obiekt: Ogladane<O>, okno: O) {
    this.obiekt = obiekt;
    this.okno = okno;
    this.punkt = obiekt.przyciagnij(this.katy, obiekt.srodek, 0);
    this.podpisy = this.podpisyNaMiejscu();
  }

  get przyblizenie(): number {
    const { najdalej } = this;

    return Math.exp(this.z >= najdalej ? this.z : najdalej - guma(najdalej - this.z, GUMA_ODDALENIA));
  }

  get czesc(): boolean {
    return this.dokadZ > PRAWIE_CALA || this.dokadZ + this.trzymane.ln < ZA_MALA || !this.miesciSie();
  }

  get wPrzejsciu(): boolean {
    return this.cel !== null;
  }

  get prawieNaMiejscu(): boolean {
    const { reszta: { x, y, ln }, cel, katy } = this;
    const doCelu = cel ? Math.abs(cel.obrot - katy.obrot) + Math.abs(cel.wzniesienie - katy.wzniesienie) + Math.abs(cel.z - this.z) : 0;

    return Math.hypot(x, y) < PRAWIE_NA_MIEJSCU.px && Math.abs(ln) + doCelu < PRAWIE_NA_MIEJSCU.ln;
  }

  miesciSie(): boolean {
    if (this.trzymane === BEZ_ODCHYLKI || this.dokadZ > PRAWIE_CALA) return this.dokadZ <= PRAWIE_CALA;
    const { polowa, skala, pole } = this.calosc();
    const poPuszczeniuGumy = ogranicz(this.dokadZ, this.najdalej, 0);
    const s = skala * Math.exp(this.trzymane.ln + poPuszczeniuGumy);

    return Math.abs(this.trzymane.x) + polowa.x * s <= pole.szer / 2 + LUZ_PX && Math.abs(this.trzymane.y) + polowa.y * s <= pole.wys / 2 + LUZ_PX;
  }

  private get dokadZ(): number {
    return this.cel?.z ?? this.dojazd?.z ?? this.z;
  }

  private get najdalej(): number {
    return this.zapasDoRysowania === null ? 0 : NAJDALEJ_PRZY_RYSOWANIU;
  }

  private get wSpoczynku(): Odchylka {
    return this.zapasDoRysowania === null || this.zapasDoRysowania === 1 ? BEZ_ODCHYLKI : { x: 0, y: 0, ln: Math.log(this.zapasDoRysowania) };
  }

  private calosc(): KadrCalosci {
    const { obiekt, okno, podpisy, policzonaCalosc: c } = this;

    if (c && c.obiekt === obiekt && c.okno === okno && c.podpisy === podpisy && teSameKaty(c.katy, this.katy)) return c.kadr;
    const kadr = kadrCalosci(obiekt, okno, this.katy, podpisy);
    this.policzonaCalosc = { obiekt, okno, podpisy, katy: { ...this.katy }, kadr };

    return kadr;
  }

  private podpisyNaMiejscu(): Marginesy | null {
    const { obiekt, okno, policzonePodpisy: p } = this;

    if (p && p.obiekt === obiekt && p.okno === okno && teSameKaty(p.katy, this.katy)) return p.marginesy;
    const marginesy = obiekt.podpisy?.(okno, this.katy) ?? null;
    this.policzonePodpisy = { obiekt, okno, katy: { ...this.katy }, marginesy };

    return marginesy;
  }

  kadr(): Kadr {
    const calosc = this.calosc();
    const s = this.przyblizenie;
    const u = skupienie(s);
    const a = this.obiekt.rzut(this.katy, this.punkt);
    const { reszta: r, trzymane: t, naciag } = this;

    return {
      skala: calosc.skala * s * Math.exp(r.ln + t.ln),
      srodek: { x: miedzy(calosc.srodek.x, a.x, u), y: miedzy(calosc.srodek.y, a.y, u) },
      px: { x: calosc.px.x + naciag.x + r.x + t.x, y: calosc.px.y + naciag.y + r.y + t.y },
    };
  }

  ujecie(): Ujecie {
    const { skala, srodek, px } = this.kadr();

    return { ...this.katy, skala, srodek: { x: srodek.x + (this.okno.szer / 2 - px.x) / skala, y: srodek.y - (this.okno.wys / 2 - px.y) / skala } };
  }

  private luz(ulamek: number): number {
    const { pole } = this.calosc();

    return (ulamek * Math.min(pole.szer, pole.wys)) / this.kadr().skala;
  }

  private skieruj(chciany: P2): P2 {
    const u = skupienie(this.przyblizenie);

    if (u > 0) {
      const { srodek } = this.calosc();
      this.punkt = this.obiekt.naLinii(this.katy, { x: srodek.x + (chciany.x - srodek.x) / u, y: srodek.y + (chciany.y - srodek.y) / u }, this.luz(OBOK_RZECZY));
    }

    const { srodek: jest, skala } = this.kadr();

    return { x: (jest.x - chciany.x) * skala, y: (chciany.y - jest.y) * skala };
  }

  private przyRzeczy(odsuniecie: P2): P2 {
    const { okno: { szer, wys, lewo, prawo, dol }, katy } = this;
    const [wolnaSzer, wolnaWys] = [szer - lewo - prawo, wys - dol];
    const { px } = this.calosc();
    const { srodek, skala } = this.kadr();
    const [x, y] = [lewo + wolnaSzer / 2 - px.x, wolnaWys / 2 - px.y];
    const naSrodku = { x: srodek.x + (x - odsuniecie.x) / skala, y: srodek.y - (y - odsuniecie.y) / skala };
    const przy = this.obiekt.rzut(katy, this.obiekt.naLinii(katy, naSrodku, (OD_SRODKA_NAJDALEJ * Math.min(wolnaSzer, wolnaWys)) / skala));
    const wolno = { x: x - (przy.x - srodek.x) * skala, y: y + (przy.y - srodek.y) * skala };

    return Math.hypot(wolno.x - odsuniecie.x, wolno.y - odsuniecie.y) < 1e-6 ? odsuniecie : wolno;
  }

  private odsunPodRysowanie(o: P2, najdalejNaraz: number): P2 {
    const { x, y, ln } = this.trzymane;
    const nowe = this.przyRzeczy({ x: x + o.x, y: y + o.y });

    if (Math.hypot(nowe.x - x, nowe.y - y) > najdalejNaraz) return o;
    this.trzymane = { x: nowe.x, y: nowe.y, ln };

    return { x: o.x - (nowe.x - x), y: o.y - (nowe.y - y) };
  }

  private pilnujPodPiorem(): void {
    if (this.zapasDoRysowania === null || this.wracaZPustegoMiejsca) return;

    if (!this.cel) this.odsunPodRysowanie({ x: 0, y: 0 }, Infinity);
    const { trzymane: { x, y }, reszta: r } = this;

    if (r.x === 0 && r.y === 0) return;
    const razem = this.przyRzeczy({ x: x + r.x, y: y + r.y });
    [r.x, r.y] = [razem.x - x, razem.y - y];
  }

  private zlapPodjezdzajacy(): void {
    if (this.zapasDoRysowania === null) return;
    const { x, y, ln } = this.reszta;
    this.trzymane = { x: this.trzymane.x + x, y: this.trzymane.y + y, ln: this.trzymane.ln + ln };
    this.reszta = { x: 0, y: 0, ln: 0, vx: 0, vy: 0, vln: 0 };
  }

  chwyc(): void {
    this.trzymana = true;
    this.zatrzymaj();
    this.zlapPodjezdzajacy();
  }

  private zatrzymaj(): void {
    this.cel = null;
    this.dojazd = null;
    this.predkosc = { x: 0, y: 0 };
    this.rozped = { x: 0, y: 0 };
    this.vNaciagu = { x: 0, y: 0 };
    this.vz = 0;
  }

  pusc(obrot?: P2, przesuniecie?: P2): void {
    this.trzymana = false;

    if (this.bezRuchu) return;

    if (obrot) {
      const k = this.radianowNaPiksel();
      this.predkosc = zDlugoscia({ x: -obrot.x * k, y: obrot.y * k }, (v) => Math.min(v, ROZPED_NAJDALEJ / WYGASANIE_S));
    }

    if (przesuniecie && (this.dokadZ > PRAWIE_CALA || this.zapasDoRysowania !== null)) this.rozped = { ...przesuniecie };
  }

  private radianowNaPiksel(): number {
    return (1.2 * Math.PI) / ogranicz(Math.min(this.okno.szer, this.okno.wys), 320, 800);
  }

  obroc(dx: number, dy: number): void {
    const k = this.radianowNaPiksel();
    this.obrocO(-dx * k, dy * k);
  }

  private obrocO(obrot: number, wzniesienie: number): void {
    if (this.zapasDoRysowania === null) this.skalujTrzymane(Math.exp(-(Math.abs(obrot) + Math.abs(wzniesienie)) / OBROT_ODDAJACY_TRZYMANE));
    this.katy = { obrot: this.katy.obrot + obrot, wzniesienie: ogranicz(this.katy.wzniesienie + wzniesienie, 0, KAT_PROSTY) };

    if (this.z > 0) this.punkt = this.obiekt.przyciagnij(this.katy, this.punkt, this.luz(OBOK_RZECZY));
    this.zmiescTrzymane();
  }

  przesun(dx: number, dy: number): void {
    const { skala, srodek } = this.kadr();
    const granica = this.obiekt.naciagniecie(this.okno);
    const nadmiar = zDlugoscia(this.naciag, (d) => bezGumy(d, granica));
    const chciany = (x: number, y: number) => ({ x: srodek.x - x / skala, y: srodek.y + y / skala });
    const przedtem = this.punkt;
    let zostalo = this.skieruj(chciany(nadmiar.x + dx, nadmiar.y + dy));
    const { srodek: jest } = this.kadr();

    if (Math.hypot(jest.x - srodek.x, jest.y - srodek.y) * skala > 2 * Math.hypot(dx, dy) + 1e-6) {
      this.punkt = przedtem;
      zostalo = this.skieruj(chciany(dx, dy));
    }

    if (this.zapasDoRysowania !== null) {
      this.ustawionyRecznie = true;
      zostalo = this.odsunPodRysowanie(zostalo, 2 * Math.hypot(dx, dy) + 1e-6);
    }

    this.naciag = zDlugoscia(zostalo, (d) => guma(d, granica));
  }

  przybliz(px: P2, ile: number): void {
    const przed = this.kadr();
    const wolnego = 1 - skupienie(this.przyblizenie);
    this.z = ogranicz(this.z + ile, this.najdalej + NAJDALEJ, this.najblizej());

    if (this.zapasDoRysowania === null) this.zmniejszTrzymane(wolnego);
    else this.ustawionyRecznie = true;
    const po = this.kadr();

    const zostalo = this.skieruj({
      x: przed.srodek.x + (px.x - przed.px.x) / przed.skala - (px.x - po.px.x) / po.skala,
      y: przed.srodek.y - (px.y - przed.px.y) / przed.skala + (px.y - po.px.y) / po.skala,
    });

    if (this.zapasDoRysowania !== null) this.odsunPodRysowanie(zostalo, Infinity);
  }

  private skalujTrzymane(f: number): void {
    if (this.trzymane === BEZ_ODCHYLKI) return;
    const { x, y, ln } = this.trzymane;
    this.trzymane = Math.hypot(x, y) * f < NIEWIDOCZNE_PX && Math.abs(ln) * f < 1e-3 ? BEZ_ODCHYLKI : { x: x * f, y: y * f, ln: ln * f };
  }

  private zmiescTrzymane(): void {
    if (this.zapasDoRysowania !== null || this.dokadZ > PRAWIE_CALA || this.miesciSie()) return;
    const { x, y, ln } = this.trzymane;
    let [wolno, zaDuzo] = [0, 1];

    for (let i = 0; i < 20; i++) {
      const f = (wolno + zaDuzo) / 2;
      this.trzymane = { x: x * f, y: y * f, ln: ln * f };

      if (this.miesciSie()) wolno = f;
      else zaDuzo = f;
    }

    this.trzymane = wolno === 0 ? BEZ_ODCHYLKI : { x: x * wolno, y: y * wolno, ln: ln * wolno };
  }

  private zmniejszTrzymane(wolnegoPrzedtem: number): void {
    if (this.trzymane === BEZ_ODCHYLKI) return;
    const wolnego = 1 - skupienie(this.przyblizenie);
    const f = wolnegoPrzedtem > 0 ? Math.min(wolnego / wolnegoPrzedtem, 1) : 0;
    const { x, y, ln } = this.trzymane;
    this.trzymane = f === 0 ? BEZ_ODCHYLKI : { x: x * f, y: y * f, ln: ln * f };
    this.z = Math.min(this.z + ln * (1 - f), this.najblizej());
  }

  kolko(px: P2, ile: number): void {
    if (this.bezRuchu) {
      this.przybliz(px, ile);
      this.z = Math.max(this.z, this.najdalej);

      return;
    }

    const z = this.dojazd?.z ?? this.z;
    this.zatrzymaj();
    this.zlapPodjezdzajacy();
    this.dojazd = { z: ogranicz(z + ile, this.najdalej + NAJDALEJ, this.najblizej()), px, cisza: 0 };
  }

  private najblizej(): number {
    const { skala, pole } = this.calosc();

    return Math.max(Math.log(pole.wys / (skala * this.obiekt.najmniejszyWycinek)), 0);
  }

  pokaz({ obrot, wzniesienie }: Katy, natychmiast = false): void {
    this.ustawionyRecznie = false;
    this.oddajTrzymane(this.wSpoczynku);
    this.jedz({ obrot: obrot + Math.round((this.katy.obrot - obrot) / PELNY_OBROT) * PELNY_OBROT, wzniesienie, z: 0 });

    if (natychmiast) this.stan();
  }

  private oddajTrzymane(nowe: Odchylka): void {
    const { x, y, ln } = this.trzymane;

    if (x === nowe.x && y === nowe.y && ln === nowe.ln) return;
    this.trzymane = nowe;

    if (this.bezRuchu) return;
    this.reszta.x += x - nowe.x;
    this.reszta.y += y - nowe.y;
    this.reszta.ln += ln - nowe.ln;
  }

  private jedz(cel: Cel): void {
    this.dojazd = null;
    this.rozped = { x: 0, y: 0 };
    this.cel = cel;
  }

  private stan(): void {
    if (!this.cel) return;
    this.katy = { obrot: this.cel.obrot, wzniesienie: this.cel.wzniesienie };
    this.z = this.cel.z;
    this.zatrzymaj();
  }

  wroc(): void {
    this.pokaz(this.cel ?? this.katy);
  }

  rysuj(zapas: number | null): void {
    const [bylo, przedtem] = [this.zapasDoRysowania, this.najdalej];

    if (bylo === zapas) return;
    this.zapasDoRysowania = zapas;

    if (bylo === null && this.z === 0 && this.trzymane === BEZ_ODCHYLKI) this.oddajTrzymane(this.wSpoczynku);

    if (zapas === null) this.ustawionyRecznie = false;

    if (zapas === null && this.z < 0) {
      this.trzymane = { ...this.trzymane, ln: this.trzymane.ln + Math.max(this.z, przedtem) };
      this.zatrzymaj();
      this.z = 0;
    }
  }

  krokObrotu(obrot: number, wzniesienie: number): void {
    const od = this.cel ?? { ...this.katy, z: this.z };
    this.oddajTrzymane(this.wSpoczynku);
    this.jedz({ ...od, obrot: od.obrot + obrot, wzniesienie: ogranicz(od.wzniesienie + wzniesienie, 0, KAT_PROSTY) });
  }

  krokPrzyblizenia(ile: number): void {
    this.kolko(this.calosc().px, ile);
  }

  ustaw(okno: O, obiekt: Ogladane<O>, { krawedzWReku = false, plynnie = false, obrazStoi = false, przesuniety = { x: 0, y: 0 } }: Zmiana = {}): void {
    const na = (): Odchylka => {
      const { skala, srodek, px } = this.kadr();
      const s = this.obiekt.rzut(this.katy, obiekt.srodek);

      return { x: px.x + (s.x - srodek.x) * skala, y: px.y - (s.y - srodek.y) * skala, ln: Math.log(skala * this.obiekt.jednostekNaMetr) };
    };

    const bylo = na();
    const przed = { ...bylo, x: bylo.x + przesuniety.x, y: bylo.y + przesuniety.y };
    const cel = this.paski?.dokad ?? this.okno;
    const inneKrawedzie = KRAWEDZIE.some((k) => cel[k] !== okno[k]);

    if (krawedzWReku || this.bezRuchu || (obrazStoi && inneKrawedzie)) this.paski = null;
    else if (inneKrawedzie) this.paski = { od: krawedzie(this.okno), dokad: krawedzie(okno), t: 0 };
    const { lewo, prawo, dol } = this.paski ? this.okno : okno;
    this.okno = { ...okno, lewo, prawo, dol };
    this.obiekt = obiekt;
    this.podpisy = this.podpisyNaMiejscu();
    this.punkt = obiekt.przyciagnij(this.katy, this.punkt, this.luz(OBOK_RZECZY));
    this.z = Math.min(this.z, this.najblizej());

    if (obrazStoi) return this.zostawObraz(przed, na);
    this.zmiescTrzymane();

    if (!plynnie || this.bezRuchu) return this.pilnujPodPiorem();
    this.reszta.ln += przed.ln - na().ln;
    const po = na();
    this.reszta.x += przed.x - po.x;
    this.reszta.y += przed.y - po.y;
  }

  private zostawObraz(przed: Odchylka, na: () => Odchylka): void {
    if (this.z > 0) this.z = ogranicz(this.z + przed.ln - na().ln, 0, this.najblizej());
    const t = this.trzymane;
    const ln = t.ln + przed.ln - na().ln;
    this.trzymane = { ...t, ln };
    const po = na();
    const nowe = { x: t.x + przed.x - po.x, y: t.y + przed.y - po.y, ln };
    this.trzymane = Math.hypot(nowe.x, nowe.y) < 1e-6 && Math.abs(ln) < 1e-9 ? BEZ_ODCHYLKI : nowe;

    if (this.trzymane === BEZ_ODCHYLKI) return;
    const przy = this.przyRzeczy(nowe);

    if (przy === nowe) return;
    this.wracaZPustegoMiejsca = true;
    this.oddajTrzymane({ x: przy.x, y: przy.y, ln });
  }

  wyrownaj(): void {
    this.oddajTrzymane(this.wSpoczynku);
  }

  dojedz(): void {
    this.stan();

    if (this.paski) this.okno = { ...this.okno, ...krawedzie(this.paski.dokad) };
    this.paski = null;
    this.reszta = { x: 0, y: 0, ln: 0, vx: 0, vy: 0, vln: 0 };
    this.wracaZPustegoMiejsca = false;
    this.podpisy = this.podpisyNaMiejscu();

    if (!this.trzymana) {
      this.naciag = { x: 0, y: 0 };
      this.z = Math.max(this.z, this.najdalej);

      if (this.zapasDoRysowania === null && this.z < PRAWIE_CALA) this.z = 0;
    }

    this.zatrzymaj();
  }

  krok(dt: number): boolean {
    if (this.bezRuchu) {
      this.dojedz();

      return false;
    }

    const trwa = [this.krokPaskow(dt), this.krokReszty(dt), this.cel ? this.krokPrzejscia(this.cel, dt) : this.krokRozpedu(dt), this.krokPowrotu(dt), this.krokPodpisow(dt)].some(Boolean);
    this.pilnujPodPiorem();

    return trwa;
  }

  private krokPaskow(dt: number): boolean {
    const p = this.paski;

    if (!p) return false;
    p.t += dt;
    const t = Math.min(p.t / this.ruchPaska.czas, 1);
    const u = t === 1 ? 1 : this.ruchPaska.krzywa(t);
    const teraz = (k: (typeof KRAWEDZIE)[number]) => miedzy(p.od[k], p.dokad[k], u);

    this.okno = { ...this.okno, lewo: teraz('lewo'), prawo: teraz('prawo'), dol: teraz('dol') };
    this.zmiescTrzymane();

    if (t === 1) this.paski = null;

    return t < 1;
  }

  private krokPodpisow(dt: number): boolean {
    const cel = this.podpisyNaMiejscu();
    const { podpisy } = this;

    if (!cel || !podpisy || STRONY.every((s) => cel[s] === podpisy[s])) {
      this.podpisy = cel;

      return false;
    }

    const nowe = { ...podpisy };

    for (const s of STRONY) [nowe[s], this.vPodpisow[s]] = sprezyna(nowe[s], this.vPodpisow[s], cel[s], dt, PODPISY_S);
    const juz = STRONY.every((s) => Math.abs(nowe[s] - cel[s]) < 0.05);
    this.podpisy = juz ? cel : nowe;

    if (juz) this.vPodpisow = { lewo: 0, prawo: 0, gora: 0, dol: 0 };

    return !juz;
  }

  private krokPrzejscia(cel: Cel, dt: number): boolean {
    const k = { ...this.katy };
    [k.obrot, this.predkosc.x] = sprezyna(k.obrot, this.predkosc.x, cel.obrot, dt, PRZEJSCIE_S);
    [k.wzniesienie, this.predkosc.y] = sprezyna(k.wzniesienie, this.predkosc.y, cel.wzniesienie, dt, PRZEJSCIE_S);
    this.katy = { ...k, wzniesienie: ogranicz(k.wzniesienie, 0, KAT_PROSTY) };
    [this.z, this.vz] = sprezyna(this.z, this.vz, cel.z, dt, PRZEJSCIE_S);

    if (Math.abs(this.katy.obrot - cel.obrot) + Math.abs(this.katy.wzniesienie - cel.wzniesienie) + Math.abs(this.z - cel.z) > 5e-4) return true;
    this.stan();

    return false;
  }

  private krokRozpedu(dt: number): boolean {
    let trwa = false;
    const e = Math.exp(-dt / WYGASANIE_S);
    const droga = WYGASANIE_S * (1 - e);

    if (Math.hypot(this.predkosc.x, this.predkosc.y) > 0.01) {
      this.obrocO(this.predkosc.x * droga, this.predkosc.y * droga);
      this.predkosc = { x: this.predkosc.x * e, y: this.predkosc.y * e };
      trwa = true;
    }

    if (Math.hypot(this.rozped.x, this.rozped.y) > 8) {
      const { naciag, trzymane } = this;
      const { srodek } = this.kadr();
      this.przesun(this.rozped.x * droga, this.rozped.y * droga);
      const { srodek: po } = this.kadr();
      const stoi = Math.hypot(po.x - srodek.x, po.y - srodek.y) < 1e-9 && Math.hypot(this.trzymane.x - trzymane.x, this.trzymane.y - trzymane.y) < 1e-6;
      this.rozped = stoi ? { x: 0, y: 0 } : { x: this.rozped.x * e, y: this.rozped.y * e };
      this.naciag = naciag;
      trwa = true;
    }

    const d = this.dojazd;

    if (d) {
      d.cisza += dt;
      const zostalo = Math.min(d.z, this.najblizej()) - this.z;
      this.przybliz(d.px, Math.abs(zostalo) < 1e-3 ? zostalo : zostalo * (1 - Math.exp(-dt / DOJAZD_S)));

      if (d.cisza > CISZA_PO_KOLKU_S && Math.abs(zostalo) < 1e-3) this.dojazd = null;
      trwa = true;
    }

    return trwa;
  }

  private krokPowrotu(dt: number): boolean {
    if (this.trzymana) return false;
    let trwa = false;

    if (Math.hypot(this.naciag.x, this.naciag.y) > 0.05) {
      [this.naciag.x, this.vNaciagu.x] = sprezyna(this.naciag.x, this.vNaciagu.x, 0, dt, POWROT_S);
      [this.naciag.y, this.vNaciagu.y] = sprezyna(this.naciag.y, this.vNaciagu.y, 0, dt, POWROT_S);
      trwa = true;
    } else this.naciag = { x: 0, y: 0 };
    const dokad = this.zapasDoRysowania !== null ? Math.max(this.z, this.najdalej) : this.z < PRAWIE_CALA ? 0 : this.z;

    if (!this.cel && !this.dojazd && this.z !== dokad) {
      [this.z, this.vz] = sprezyna(this.z, this.vz, dokad, dt, POWROT_S);

      if (Math.abs(this.z - dokad) < 1e-4) this.z = dokad;
      trwa = true;
    }

    return trwa;
  }

  private krokReszty(dt: number): boolean {
    const r = this.reszta;

    if (Math.abs(r.x) + Math.abs(r.y) < 0.05 && Math.abs(r.ln) < 1e-4) {
      this.wracaZPustegoMiejsca = false;
      this.reszta = { x: 0, y: 0, ln: 0, vx: 0, vy: 0, vln: 0 };

      return false;
    }

    [r.x, r.vx] = sprezyna(r.x, r.vx, 0, dt, PRZEJSCIE_S);
    [r.y, r.vy] = sprezyna(r.y, r.vy, 0, dt, PRZEJSCIE_S);
    [r.ln, r.vln] = sprezyna(r.ln, r.vln, 0, dt, PRZEJSCIE_S);

    return true;
  }
}

const teSameKaty = (a: Katy, b: Katy): boolean => a.obrot === b.obrot && a.wzniesienie === b.wzniesienie;
