import { jestLista, jestPolami, type Json } from '@strzemie/edycja/json';
import type { Projekt } from '@strzemie/silnik';
import type { Okno, Podgladacz, Swiat, ZapisNaSerwerze } from './swiat.ts';

interface Stan {
  readonly tresc: string;
  readonly opis: string;
  readonly kto: string;
  readonly rodzice: Stan[];
}

interface StanBazy {
  readonly naSerwerze: ReadonlyMap<string, Stan>;
  readonly rewizje: ReadonlyMap<string, Stan>;
}

export interface WersjaZInnegoKomputera {
  readonly id: string;
  readonly rewizja: number;
  readonly projekt: Json;
}

interface Praca {
  sesja: number;
  readonly stany: Stan[];
}

function uporzadkowane(v: Json): Json {
  if (jestLista(v)) return v.map(uporzadkowane);

  return jestPolami(v) ? Object.fromEntries(Object.entries(v).toSorted(([a], [b]) => (a < b ? -1 : 1)).map(([k, w]) => [k, uporzadkowane(w)])) : v;
}

const jakoTekst = (p: Json | Projekt): string => JSON.stringify(uporzadkowane(JSON.parse(JSON.stringify(p)) as Json));

const jakoOpis = (tresc: string): string => {
  const { nazwa, przekroj } = JSON.parse(tresc) as Projekt;

  return `${nazwa} h=${przekroj.h}`;
};

function jestPrzodkiem(x: Stan, y: Stan): boolean {
  const widziane = new Set<Stan>();
  const doSprawdzenia = [y];

  for (let q = doSprawdzenia.pop(); q; q = doSprawdzenia.pop()) {
    if (q === x) return true;

    if (widziane.has(q)) continue;
    widziane.add(q);
    doSprawdzenia.push(...q.rodzice);
  }

  return false;
}

function droga(x: Stan, y: Stan): string | null {
  const skad = new Map<Stan, Stan | null>([[y, null]]);

  for (const q of skad.keys()) for (const r of q.rodzice) if (!skad.has(r)) skad.set(r, q);

  if (!skad.has(x)) return null;
  const kroki: string[] = [];

  for (let q: Stan | null | undefined = x; q; q = skad.get(q)) kroki.push(`${q.kto}:${q.opis}`);

  return kroki.join(' > ');
}

const KOPIA = ' (kopia)';

const zawiera = (x: Stan, y: Stan): boolean => x.tresc === y.tresc || jestPrzodkiem(x, y);

export class Pochodzenie implements Podgladacz {
  readonly problemy: string[] = [];
  readonly slad: string[] = [];
  falszywePytania = 0;
  pytania = 0;
  odmowy = 0;
  private readonly s: Swiat;
  private readonly prace = new Map<number, Praca[]>();
  private readonly kopie = new Map<string, Stan>();
  private readonly odlozone: Stan[] = [];
  private readonly naSerwerze = new Map<string, Stan>();
  private readonly rewizje = new Map<string, Stan>();
  private readonly porzucone = new Set<Stan>();
  private readonly widziane = new Map<number, Stan>();
  private readonly naZyczenie = new Set<string>();
  private readonly numery = new Map<string, Stan>();
  private readonly wyniesione = new Set<Stan>();
  private readonly dawneWersje: { readonly klucz: string; readonly stan: Stan }[] = [];
  private kopiaBazy: StanBazy = { naSerwerze: new Map(), rewizje: new Map() };
  private readonly start: number;

  constructor(s: Swiat) {
    this.s = s;
    this.start = s.teraz;
    s.podglada = this;
  }

  powiedz(co: string): void {
    this.slad.push(`${((this.s.teraz - this.start) / 1000).toFixed(2)} ${co}`);
  }

  private zle(co: string): void {
    this.powiedz(`ŹLE: ${co}`);
    this.problemy.push(co);
  }

  private nowy(tresc: string, rodzice: readonly (Stan | undefined)[], kto = 'serwer'): Stan {
    return { tresc, opis: jakoOpis(tresc), kto, rodzice: rodzice.filter((r) => r !== undefined) };
  }

  private teraz(okno: number): Stan {
    return this.prace.get(okno)!.at(-1)!.stany.at(-1)!;
  }

  otworz(sesja?: Map<string, string>): Okno {
    const kopia = this.s.kopiaDla(sesja ?? new Map());
    const okno = this.s.otworz(sesja);
    const { tresc, sesja: numer } = okno.strona.dokument();
    const { zrodlo } = okno.strona.dokument();
    const znana = zrodlo && this.rewizje.get(`${zrodlo.id} ${zrodlo.rewizja}`);

    if (znana) this.widziane.set(okno.nr, znana);
    this.prace.set(okno.nr, [{ sesja: numer, stany: [this.zKopii(kopia, jakoTekst(tresc))] }]);
    this.powiedz(`okno ${okno.nr} otwarte: ${this.teraz(okno.nr).opis}`);
    okno.strona.useProjekt.subscribe((po, przed) => this.zmiana(okno, po, przed));
    okno.strona.useZapis.subscribe((po, przed) => { if (po.konflikt && po.konflikt !== przed.konflikt) this.pytanie(okno, po.konflikt.id, po.konflikt.rewizja); });

    return okno;
  }

  private zKopii(kopia: string | undefined, tresc: string): Stan {
    const wKopii = kopia === undefined ? undefined : this.kopie.get(kopia);

    return wKopii?.tresc === tresc ? wKopii : this.nowy(tresc, [wKopii]);
  }

  private zmiana(okno: Okno, po: ReturnType<Okno['strona']['useProjekt']['getState']>, przed: ReturnType<Okno['strona']['useProjekt']['getState']>): void {
    const prace = this.prace.get(okno.nr)!;
    const zSerwera = po.zrodlo ? this.rewizje.get(`${po.zrodlo.id} ${po.zrodlo.rewizja}`) : undefined;

    if (po.sesja !== przed.sesja) {
      const tresc = jakoTekst(po.projekt);
      prace.push({ sesja: po.sesja, stany: [this.nowy(tresc, [zSerwera?.tresc === tresc ? zSerwera : undefined])] });
      this.powiedz(`okno ${okno.nr} inny dokument: ${this.teraz(okno.nr).opis}`);
    } else if (po.projekt !== przed.projekt) {
      const { stany } = prace.at(-1)!;
      stany.push(this.nowy(jakoTekst(po.projekt), [stany.at(-1)], `okno ${okno.nr}`));
      this.powiedz(`okno ${okno.nr} zmiana: ${this.teraz(okno.nr).opis}`);
    }

    if (po.zrodlo === przed.zrodlo || !po.zrodlo || !po.zapisany) return;
    const zapisane = jakoTekst(po.zapisany);

    if (po.zrodlo.rewizja === 0) {
      const wTyle = prace.at(-1)!.stany.findLast((q) => q.tresc === zapisane)!;

      if (![this.naSerwerze.get(po.zrodlo.id)!, ...this.porzucone].some((q) => jestPrzodkiem(wTyle, q))) this.zle(`okno ${okno.nr} uważa się za starsze od serwera, a ma coś, czego tam nie ma: ${wTyle.opis}`);

      return;
    }

    const zPodmienionejBazy = this.dawneWersje.find((w) => w.klucz === `${po.zrodlo?.id} ${po.zrodlo?.rewizja}` && w.stan.tresc === zapisane);

    if (zSerwera?.tresc !== zapisane && zPodmienionejBazy) return void this.teraz(okno.nr).rodzice.push(zPodmienionejBazy.stan);

    if (zSerwera?.tresc !== zapisane) return this.zle(`okno ${okno.nr} uważa ${jakoOpis(zapisane)} za zapisane w wersji ${po.zrodlo.rewizja}, a na serwerze jest ${zSerwera?.opis}`);
    const moj = prace.at(-1)!.stany.findLast((q) => q.tresc === zapisane);

    this.widziane.set(okno.nr, zSerwera);

    if (moj) this.taSamaTrescJuzTamJest(moj, zSerwera);
    else this.teraz(okno.nr).rodzice.push(zSerwera);
  }

  odlozono(okno: number, klucz: string, tekst: string): void {
    const stan = this.prace.has(okno) ? this.teraz(okno) : undefined;

    if (!stan) return;
    this.wyniesione.add(stan);
    const { odmiana } = (JSON.parse(tekst) as { praca?: { odmiana?: string } | null } | null)?.praca ?? {};

    const znany = this.numery.get(odmiana ?? '');

    if (znany && znany.tresc !== stan.tresc) this.zle(`jeden numer mają dwa stany: ${znany.opis} i ${stan.opis}`);

    if (znany) this.taSamaTrescJuzTamJest(stan, znany);
    else if (odmiana !== undefined) this.numery.set(odmiana, stan);

    if (klucz === 'strzemie.roboczy') this.kopie.set(tekst, stan);
    else if (klucz.startsWith('strzemie.czeka.')) this.odlozone.push(stan);
  }

  zamknij(okno: Okno): void {
    this.powiedz(`okno ${okno.nr} zamknięte: ${this.teraz(okno.nr).opis}${okno.strona.jestZapisany(okno.strona.dokument()) ? '' : ', niezapisane'}`);
    const { stany } = this.prace.get(okno.nr)!.at(-1)!;
    const { zrodlo } = okno.strona.dokument();
    const podstawa = zrodlo ? this.rewizje.get(`${zrodlo.id} ${zrodlo.rewizja}`) : stany[0];

    if (podstawa && this.cofnieteZanimKtosZobaczyl(stany, podstawa)) this.porzucone.add(stany.at(-1)!);

    this.s.zamknij(okno);
  }

  private naKoniec(okno: Okno): void {
    const { zrodlo } = okno.strona.dokument();
    const moj = this.teraz(okno.nr);
    const naLiscie = zrodlo && this.naSerwerze.get(zrodlo.id);

    if (!naLiscie || okno.strona.useZapis.getState().konflikt || zawiera(moj, naLiscie) || this.zostalSamPorzucony(moj)) return;
    this.zle(okno.strona.jestZapisany(okno.strona.dokument()) ? `okno ${okno.nr} pokazuje „${moj.opis}” jako zapisane, a na liście jest „${naLiscie.opis}”` : `okno ${okno.nr} zostało z niezapisanym „${moj.opis}”`);
  }

  private zostalSamPorzucony(stan: Stan): boolean {
    return [...this.porzucone].some((q) => zawiera(stan, q));
  }

  private cofnieteZanimKtosZobaczyl(stany: readonly Stan[], podstawa: Stan): boolean {
    const poprzedni = stany.slice(0, -1).findLastIndex((q) => q.tresc === podstawa.tresc);

    return stany.at(-1)!.tresc === podstawa.tresc && poprzedni >= 0 && !stany.slice(poprzedni + 1, -1).some((q) => this.wyniesione.has(q));
  }

  private wszyscy(okno: number, tresc: string): Stan[] {
    return [...this.prace.get(okno)!.flatMap((p) => p.stany), ...this.odlozone].filter((q) => q.tresc === tresc);
  }

  private kto(okno: number, tresc: string): Stan | undefined {
    const swoje = this.prace.get(okno)!.flatMap((p) => p.stany).findLast((q) => q.tresc === tresc);

    return swoje ?? this.odlozone.findLast((q) => q.tresc === tresc);
  }

  odmowiono(okno: number): void {
    this.odmowy++;
    this.powiedz(`okno ${okno} dostało odmowę 409`);
  }

  private taSamaTrescJuzTamJest(moj: Stan | undefined, zapisany: Stan): void {
    if (!moj || moj === zapisany || moj.tresc !== zapisany.tresc) return;
    moj.rodzice.push(zapisany);
    zapisany.rodzice.push(moj);
  }

  zapisano({ okno, id, rewizja, projekt, odmiana }: ZapisNaSerwerze): void {
    const tresc = jakoTekst(projekt);
    const zNumeru = this.numery.get(odmiana ?? '');
    const gotowa = this.rewizje.get(`${id} ${rewizja}`);

    if (gotowa) return this.taSamaTrescJuzTamJest(zNumeru ?? this.kto(okno, tresc), gotowa);
    const bylo = this.naSerwerze.get(id);
    const { nazwa } = JSON.parse(tresc) as Projekt;
    const pierwowzory = nazwa.endsWith(KOPIA) ? this.wszyscy(okno, jakoTekst({ ...(projekt as object), nazwa: nazwa.slice(0, -KOPIA.length) })) : [];
    const kopiaZUkrycia = !bylo && odmiana === undefined && pierwowzory.length > 0;
    const jest = zNumeru ?? (kopiaZUkrycia ? undefined : this.kto(okno, tresc)) ?? this.nowy(tresc, pierwowzory);
    this.powiedz(`okno ${okno} zapisało ${id.slice(0, 4)} w wersji ${rewizja}: ${jest.opis}`);

    if (!bylo && pierwowzory.length > 0) this.naZyczenie.add(id);
    const toSamoCoWidziala = bylo?.tresc === this.widziane.get(okno)?.tresc;

    if (bylo && !toSamoCoWidziala && !zawiera(bylo, jest)) this.zle(`okno ${okno} po cichu zastąpiło „${bylo.opis}” przez „${jest.opis}”`);
    this.naSerwerze.set(id, jest);
    this.rewizje.set(`${id} ${rewizja}`, jest);
  }

  private pokazana(id: string, rewizja: number): Stan {
    const klucz = `${id} ${rewizja}`;
    const stan = this.rewizje.get(klucz) ?? this.dawneWersje.findLast((w) => w.klucz === klucz)?.stan;

    if (!stan) throw new Error(`Nikt nie widział wersji ${klucz}.`);

    return stan;
  }

  private pytanie(okno: Okno, id: string, rewizja: number): void {
    const obca = this.pokazana(id, rewizja);
    this.pytania++;
    const moja = this.teraz(okno.nr);
    const falszywe = zawiera(obca, moja) || jestPrzodkiem(moja, obca);

    if (falszywe) this.falszywePytania++;
    this.powiedz(`okno ${okno.nr} pyta: moja ${moja.opis}, na serwerze ${obca.opis}${falszywe ? ', NIEPOTRZEBNIE' : ''}`);
  }

  odpowiedz(okno: Okno, wybor: 'moja' | 'nowsza' | 'obie'): void {
    const { konflikt } = okno.strona.useZapis.getState();

    if (!konflikt) return;
    this.powiedz(`okno ${okno.nr} wybiera: ${wybor}`);

    if (wybor === 'moja') {
      const zastapiona = this.pokazana(konflikt.id, konflikt.rewizja);
      this.teraz(okno.nr).rodzice.push(zastapiona);
      this.porzucone.add(zastapiona);
    }

    if (wybor === 'nowsza') this.porzucone.add(this.teraz(okno.nr));
    void okno.strona.rozwiazKonflikt(wybor);
  }

  skopiowanoBaze(): void {
    this.kopiaBazy = { naSerwerze: new Map(this.naSerwerze), rewizje: new Map(this.rewizje) };
    this.powiedz('baza skopiowana na inny komputer');
  }

  podmienionoBaze(zmienione: readonly WersjaZInnegoKomputera[]): void {
    for (const stan of this.naSerwerze.values()) this.porzucone.add(stan);

    for (const [klucz, stan] of this.rewizje) this.dawneWersje.push({ klucz, stan });
    this.naSerwerze.clear();
    this.rewizje.clear();

    for (const [id, stan] of this.kopiaBazy.naSerwerze) this.naSerwerze.set(id, stan);

    for (const [klucz, stan] of this.kopiaBazy.rewizje) this.rewizje.set(klucz, stan);

    for (const { id, rewizja, projekt } of zmienione) {
      const stamtad = this.nowy(jakoTekst(projekt), [this.naSerwerze.get(id)], 'inny komputer');
      this.naSerwerze.set(id, stamtad);
      this.rewizje.set(`${id} ${rewizja}`, stamtad);
      this.powiedz(`baza z innego komputera: ${id.slice(0, 4)} w wersji ${rewizja} to ${stamtad.opis}`);
    }
  }

  podsumuj(): void {
    for (const okno of this.s.okna.filter((o) => o.zyje)) this.naKoniec(okno);
    const gdzies = [...this.naSerwerze.values(), ...this.s.okna.filter((o) => o.zyje).map((o) => this.teraz(o.nr))];
    const ostatnie = [...this.prace].flatMap(([nr, prace]) => prace.filter((q) => q.stany.length > 1).map((q) => ({ nr, stan: q.stany.at(-1)! })));

    for (const { nr, stan } of ostatnie) if (![...gdzies, ...this.porzucone].some((q) => zawiera(stan, q))) this.zle(`zginęło „${stan.opis}” z okna ${nr}`);
    const wpisy = [...this.naSerwerze].flatMap(([id, q]) => (this.naZyczenie.has(id) ? [] : [q]));

    for (const [i, a] of wpisy.entries()) for (const b of wpisy.slice(i + 1)) if (jestPrzodkiem(a, b) || jestPrzodkiem(b, a)) this.zle(`podwójny wpis: „${a.opis}” i „${b.opis}”, droga ${droga(a, b) ?? droga(b, a)}`);
  }
}
