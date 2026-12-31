import { nowyProjekt } from '@strzemie/silnik';
import { zapiszZadanie } from '@strzemie/zadania';
import { vi } from 'vitest';
import { z } from 'zod';
import { belkaNumeru, chwila, coWidziAgent, klopot, NA_CISZE_MS, naKartce, noweOkno, nowaKarta, piszLiczbe, pustaPrzegladarka, pustaStrona, TYTUL, WERSJE, wersjaDlaAgenta, wPolu, wersjeNiezastapione, wpiszLiczbe, wyjdzZPola, zapisane, zWersja, type Karta, type Okno } from './okno-zadania.ts';
import { PamiecPrzegladarki } from './pamiec-przegladarki.ts';

const BELKA_AGENTA = 'Belka agenta';

const zNaglowek = z.object({ wersja: z.number(), numer: z.number() });

const zKartka = zNaglowek.extend({ liczby: z.array(z.string()) }).nullable();

export const zWidac = z.object({
  dane: z.number(), rozdane: z.array(z.number()), zapisany: z.object({ dane: z.number(), rozdane: z.array(z.number()) }), okna: z.array(zKartka), czyta: z.array(z.boolean()), klopot: z.array(z.object({ zapis: z.boolean(), odczyt: z.boolean() })),
  naglowek: zNaglowek.nullable(), pamiec: z.array(z.string()), pole: z.array(z.string()).optional(),
  zZadania: z.boolean().optional(), agentZna: z.boolean().optional(), zaslonil: z.boolean().optional(),
});

export type Widac = z.infer<typeof zWidac>;

const zNrOkna = z.literal([1, 2]);

const zNrWersji = z.literal([1, 2]);

export const zKrok = z.discriminatedUnion('krok', [
  z.object({ krok: z.literal(['Rozdaje', 'WracaDoRozdanych', 'WszyscyMajaTeDane', 'MijaCisza', 'ZamykaIWracaDoUkladu', 'OtwieraZadanieZPliku', 'DrugieOknoPokazujeListe', 'OtwieraZDawnejListy', 'OtwieraBelkeWProgramie', 'OtwieraSwojaBelke', 'AgentCzyta', 'AgentZaczynaOtwierac', 'AgentOtwiera']) }),
  z.object({ krok: z.literal('ZmieniaDane'), wersja: zNrWersji }),
  z.object({ krok: z.literal('OtwieraLink'), okno: zNrOkna, wersja: zNrWersji, numer: z.number(), zlyOdczyt: z.boolean().optional() }),
  z.object({ krok: z.literal('WracaDoZaczetego'), okno: zNrOkna, zlyOdczyt: z.boolean().optional() }),
  z.object({ krok: z.literal('PokazujeZadanie'), okno: zNrOkna, bezMiejsca: z.boolean().optional() }),
  z.object({ krok: z.literal('WpisujeNumer'), okno: zNrOkna, numer: z.number(), bezMiejsca: z.boolean().optional() }),
  z.object({ krok: z.literal('WpisujeLiczbe'), okno: zNrOkna, pytanie: z.literal(['M', 'A']), bezMiejsca: z.boolean().optional() }),
  z.object({ krok: z.literal(['OdswiezaOkno', 'WychodziZZadania', 'Oddaje', 'PiszeWPolu', 'ZatwierdzaPole']), okno: zNrOkna }),
]);

export type Krok = z.infer<typeof zKrok>;

const zRozdane = z.array(zWersja).transform((wersje) => wersje.toSorted((a, b) => a - b));

const zZapisany = z.object({ zadanie: zWersja, rozdane: zRozdane, zmieniono: z.string() });

interface MiejsceStudenta {
  readonly karta: Karta;
  okno: Okno | null;
  oddajOdczyt: (() => void) | null;
  zlyOdczyt: boolean;
}

interface OknoStudenta extends MiejsceStudenta {
  okno: Okno;
}

const pamiec = new PamiecPrzegladarki();

let oknoZPoprzedniejDrogi: Okno | null = null;

export class Zajecia {
  private prowadzacy: Okno;
  private drugie: Okno | null = null;
  private readonly studenci: readonly MiejsceStudenta[];
  private czekaSiec: PromiseWithResolvers<void> | null = null;
  private agentZna = false;
  private zaslonil = false;

  private constructor(prowadzacy: Okno, ileOkien: number) {
    this.prowadzacy = prowadzacy;
    this.studenci = Array.from({ length: ileOkien }, () => ({ karta: nowaKarta(), okno: null, oddajOdczyt: null, zlyOdczyt: false }));
  }

  static async zacznij(ileOkien: number): Promise<Zajecia> {
    const zajecia = new Zajecia(oknoZPoprzedniejDrogi ?? (await noweOkno()), ileOkien);
    pustaStrona();
    vi.stubGlobal('indexedDB', pamiec.indexedDB);
    vi.stubGlobal('IDBKeyRange', pamiec.IDBKeyRange);
    vi.stubGlobal('fetch', async () => {
      await zajecia.czekaSiec?.promise;

      return Response.json([]);
    });

    await zajecia.prowadzacy.otworzWczytane(WERSJE[1]);
    await chwila();
    pustaPrzegladarka(pamiec);
    await zajecia.mijaCisza();

    return zajecia;
  }

  zakoncz(): void {
    oknoZPoprzedniejDrogi = this.prowadzacy;
  }

  private async student(nr: number): Promise<OknoStudenta> {
    const miejsce = this.studenci[nr - 1];

    if (!miejsce) throw new Error(`Nie ma okna ${nr}.`);

    if (!miejsce.okno) {
      miejsce.okno = await noweOkno(miejsce.karta);
      miejsce.okno.uruchomZapis();
    }

    return Object.assign(miejsce, { okno: miejsce.okno });
  }

  private ukladane() {
    const { ukladane } = this.prowadzacy.useZadania.getState();

    if (!ukladane) throw new Error('Prowadzący nie układa zadania.');

    return ukladane;
  }

  private async mijaCisza(): Promise<void> {
    vi.advanceTimersByTime(NA_CISZE_MS);
    await chwila();
  }

  private zListy(okno: Okno): Promise<void> {
    const [najnowsze] = okno.useZadania.getState().zapisane ?? [];

    if (!najnowsze) throw new Error('Na liście nie ma zadania.');

    return okno.otworzZapisane(najnowsze);
  }

  private async zatrzymaj({ okno, zlyOdczyt = false }: { readonly okno: number; readonly zlyOdczyt?: boolean | undefined }, odczytaj: () => void): Promise<void> {
    const student = await this.student(okno);
    pamiec.nieczytelna = zlyOdczyt;
    student.oddajOdczyt = await pamiec.zatrzymajOdczyt(odczytaj, chwila);
    student.zlyOdczyt = zlyOdczyt;
    pamiec.nieczytelna = false;
  }

  private async wPelnejPamieci(bezMiejsca: boolean | undefined, zrob: () => void): Promise<void> {
    pamiec.pelna = bezMiejsca === true;
    zrob();
    await chwila();
    pamiec.pelna = false;
  }

  async zrob(k: Krok): Promise<void> {
    vi.advanceTimersByTime(1);

    switch (k.krok) {
      case 'Rozdaje': return this.prowadzacy.rozdano();
      case 'ZmieniaDane': return this.prowadzacy.zmienZadanie(() => WERSJE[k.wersja]);
      case 'WracaDoRozdanych': return this.prowadzacy.wrocDoRozdanego();
      case 'WszyscyMajaTeDane': return this.prowadzacy.wszyscyMajaTeDane();
      case 'MijaCisza': return this.mijaCisza();
      case 'ZamykaIWracaDoUkladu':
        await this.prowadzacy.zniknij();
        this.prowadzacy = await noweOkno();
        await this.prowadzacy.wejdz();

        return this.zListy(this.prowadzacy);
      case 'OtwieraZadanieZPliku':
        await this.prowadzacy.otworzPlikZadania(new File([zapiszZadanie(this.ukladane().zadanie, this.ukladane().rozdane)], 'zadanie.json'));

        return chwila();
      case 'DrugieOknoPokazujeListe':
        this.drugie = await noweOkno();

        return this.drugie.wejdz();
      case 'OtwieraZDawnejListy':
        if (!this.drugie) throw new Error('Nie ma drugiego okna.');
        await this.prowadzacy.zniknij();
        this.prowadzacy = this.drugie;
        this.drugie = null;

        return this.zListy(this.prowadzacy);
      case 'OtwieraLink': {
        const { okno } = await this.student(k.okno);

        return this.zatrzymaj(k, () => void okno.otworzZadanie(okno.dlaStudenta(WERSJE[k.wersja], k.numer === 0 ? undefined : k.numer)));
      }

      case 'WracaDoZaczetego': {
        const { okno } = await this.student(k.okno);
        await okno.wejdz();
        const [zaczete] = okno.useZadania.getState().zaczete ?? [];

        if (!zaczete) throw new Error('Na liście nie ma zaczętego zadania.');

        return this.zatrzymaj(k, () => void okno.wrocDoZaczetego(zaczete));
      }

      case 'PokazujeZadanie': {
        const student = await this.student(k.okno);
        const { oddajOdczyt } = student;
        pamiec.nieczytelna = student.zlyOdczyt;
        Object.assign(student, { oddajOdczyt: null, zlyOdczyt: false });
        await this.wPelnejPamieci(k.bezMiejsca, () => oddajOdczyt?.());
        pamiec.nieczytelna = false;

        return;
      }

      case 'WpisujeNumer': {
        const { okno } = await this.student(k.okno);
        wyjdzZPola();

        return this.wPelnejPamieci(k.bezMiejsca, () => okno.zmienNumer(k.numer));
      }

      case 'WpisujeLiczbe': {
        const { okno } = await this.student(k.okno);

        return this.wPelnejPamieci(k.bezMiejsca, () => wpiszLiczbe(okno, k.pytanie));
      }

      case 'OdswiezaOkno': {
        const student = await this.student(k.okno);
        await student.okno.zniknij();
        Object.assign(student, { okno: null, oddajOdczyt: null, zlyOdczyt: false });
        this.czekaSiec = null;

        return;
      }

      case 'WychodziZZadania': {
        const { okno } = await this.student(k.okno);
        okno.useWidok.setState({ strona: 'belka' });
        okno.pokazStart();

        return chwila();
      }

      case 'PiszeWPolu': return piszLiczbe((await this.student(k.okno)).okno, 'M');
      case 'ZatwierdzaPole':
        wyjdzZPola();

        return chwila();

      case 'Oddaje': return;
      case 'OtwieraBelkeWProgramie': return this.otworzWProgramie();
      case 'OtwieraSwojaBelke': {
        const { okno } = await this.student(1);

        return this.obokAgenta(() => okno.nowaBelka());
      }

      case 'AgentCzyta': {
        const { nazwa } = await this.pytaAgent();
        this.agentZna ||= nazwa?.startsWith(TYTUL) === true;

        return;
      }

      case 'AgentZaczynaOtwierac': return this.agentZaczyna();
      case 'AgentOtwiera': {
        const { okno } = await this.student(1);
        this.czekaSiec?.resolve();
        this.czekaSiec = null;
        await chwila();
        this.zaslonil ||= naKartce(okno) !== null && okno.dokument().tresc.nazwa === BELKA_AGENTA;

        return;
      }

      default: return k satisfies never;
    }
  }

  async pytaAgent(): ReturnType<typeof coWidziAgent> {
    return coWidziAgent((await this.student(1)).okno);
  }

  private async otworzWProgramie(): Promise<void> {
    const { okno } = await this.student(1);
    const na = naKartce(okno);
    const wersja = zNrWersji.safeParse(na?.wersja);

    if (!na || !wersja.success) throw new Error('Na ekranie nie ma zadania.');
    await this.obokAgenta(() => okno.otworzPrzyklad({ ...belkaNumeru(wersja.data, na.numer).dane, nazwa: `${TYTUL}, numer ${na.numer}`, zadanieOdProwadzacego: true }));
  }

  private async obokAgenta(otworz: () => Promise<void>): Promise<void> {
    const czekaSiecAgenta = this.czekaSiec;
    this.czekaSiec = null;
    await otworz();
    this.czekaSiec = czekaSiecAgenta;
  }

  private async agentZaczyna(): Promise<void> {
    const { okno } = await this.student(1);
    const wersja = await wersjaDlaAgenta(okno);
    this.czekaSiec = Promise.withResolvers();
    void okno.wykonaj({ kto: 'Agent', wazneDo: Date.now() + 15_000, polecenie: { co: 'otworz', wersja, tresc: { ...nowyProjekt(), nazwa: BELKA_AGENTA }, opis: 'nowa belka' } });
    await chwila();
  }

  async widac(zakres: string): Promise<Widac> {
    const { zadanie, rozdane } = this.ukladane();
    const zadania = wersjeNiezastapione(pamiec).map((w) => zZapisany.parse(w)).toSorted((a, b) => b.zmieniono.localeCompare(a.zmieniono));
    const [najnowsze] = zadania;

    const widac: Widac = {
      dane: zWersja.parse(zadanie), rozdane: zRozdane.parse(rozdane), zapisany: { dane: najnowsze?.zadanie ?? 0, rozdane: najnowsze?.rozdane ?? [] },
      okna: this.studenci.map(({ okno }) => (okno ? naKartce(okno) : null)), czyta: this.studenci.map((s) => s.oddajOdczyt !== null), 
      klopot: this.studenci.map(({ okno }) => (okno ? klopot(okno) : { zapis: false, odczyt: false })), ...zapisane(pamiec),
    };

    if (zakres === 'pole') return { ...widac, pole: wPolu() };

    if (zakres !== 'agent') return widac;
    const { okno } = await this.student(1);

    return { ...widac, zZadania: okno.dokument().tresc.nazwa.startsWith(TYTUL), agentZna: this.agentZna, zaslonil: this.zaslonil };
  }
}
