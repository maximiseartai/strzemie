import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as modulPowiadomien from '../src/api/powiadomienia.tsx';
import { historia } from '../src/powloka/historia.ts';
import { usePrzemieszczenia, zmienZadanie } from '../src/przemieszczenia/stan.ts';
import { zadanieZBelki } from '../src/przemieszczenia/zadania.ts';
import { dokument } from '../src/stan/dokument.ts';
import { useProjekt, zakonczGest, zmienProjekt } from '../src/stan/projekt.ts';
import { stopaNaEkranie, slupNaEkranie, useUklad, zakonczGestUkladu, zmienUklad } from '../src/stan/uklad.ts';
import { otworzZakladke, useWidok } from '../src/stan/widok.ts';
import { wydruk } from '../src/stan/wydruk.ts';
import { Program, RAMA, Z_PLIKU, type Akcja } from './program-z-ekranem.ts';

const program = new Program();

beforeAll(() => program.uruchom());

afterAll(() => program.zamknij());

beforeEach(() => program.odNowa());

afterEach(() => vi.restoreAllMocks());

const SPOKOJNIE = { widok: '3d', pytanieO: 'nic' } as const;

async function idz(...kroki: readonly Akcja[]): Promise<string> {
  let skutek = '';

  for (const akcja of kroki) ({ skutek } = await program.krok(akcja, SPOKOJNIE));

  return skutek;
}

const RAMA_NA_EKRANIE = ['ZaczynaszPustaKartke', 'RysujeszPret'] as const satisfies readonly Akcja[];

const nazwaElementu = (): string => dokument().tresc.nazwa;

const miejsce = () => {
  const { strona, widok } = useWidok.getState();

  return { strona, widok };
};

describe('powrót', () => {
  it.fails('rygiel otwarty z rysunku, zakładka Próba, „Wróć”: znowu widać rysunek ramy', async () => {
    await idz(...RAMA_NA_EKRANIE, 'OtwieraszRygielZRysunku', 'KameraDojezdza');
    otworzZakladke('proba');
    await idz('WracaszZRygla');
    expect(miejsce()).toEqual({ strona: 'belka', widok: '3d' });
  });

  it.fails('agent otwiera słup, gdy ktoś patrzy na Obliczenia ramy: „Wróć” oddaje Obliczenia', async () => {
    await idz(...RAMA_NA_EKRANIE);
    otworzZakladke('obliczenia');
    await idz('AgentOtwieraSlup', 'WracaszZeSlupa');
    expect(miejsce()).toEqual({ strona: 'belka', widok: 'obliczenia' });
  });

  it.fails('z otwartego słupa na „Przed obroną”, stamtąd do stopy, „Wróć”: znowu widać pytanie', async () => {
    await idz(...RAMA_NA_EKRANIE, 'OtwieraszSlupZRamy', 'WchodziszDoObrony', 'ZObronyDoStopy', 'WracaszZeStopy');
    expect(miejsce().strona).toBe('obrona');
  });
});

describe('otwarty element widać', () => {
  it.fails('rygiel jest otwarty, a na „Przed obroną” ktoś klika obliczenia słupa: widać słup', async () => {
    await idz(...RAMA_NA_EKRANIE, 'OtwieraszRygielZRysunku', 'KameraDojezdza', 'WchodziszDoObrony', 'ZObronyDoSlupa');
    expect(slupNaEkranie(useUklad.getState())).not.toBeNull();
  });

  it.fails.each([['słup', 'AgentOtwieraSlup', slupNaEkranie], ['stopa', 'AgentOtwieraStope', stopaNaEkranie]] as const)('rygiel jest otwarty, a agent otwiera inny element: na ekranie jest %s', async (_, akcja, naEkranie) => {
    await idz(...RAMA_NA_EKRANIE, 'AgentOtwieraRygiel', akcja);
    expect(naEkranie(useUklad.getState())).not.toBeNull();
  });
});

describe('kamera podjeżdża do rygla, a w tej chwili zmienia się dokument', () => {
  it.fails('plik otwarty z systemu zostaje na ekranie', async () => {
    await idz(...RAMA_NA_EKRANIE, 'OtwieraszRygielZRysunku', 'OtwieraszPlik', 'KameraDojezdza');
    expect(dokument().tresc.nazwa).toBe(Z_PLIKU);
  });

  it.fails('cofnięta zmiana nie wraca z pierwszą zmianą w ryglu', async () => {
    await idz(...RAMA_NA_EKRANIE);
    zmienUklad((u) => ({ ...u, nazwa: 'Zmiana, którą zaraz cofnę' }));
    zakonczGestUkladu();
    await idz('OtwieraszRygielZRysunku');
    program.menu('cofnij');
    await idz('KameraDojezdza');
    useProjekt.setState(({ projekt }) => ({ projekt: { ...projekt, ciezarWlasny: !projekt.ciezarWlasny } }));
    expect(dokument().tresc.nazwa).toBe(RAMA.nazwa);
  });
});

async function zmienionaStopa(): Promise<string> {
  await idz('WybieraszBelke', 'OtwieraszObok', 'ZapisanyPrzedPrzejsciem', 'OtwieraszObok', 'ZapisanyPrzedPrzejsciem', 'ZmieniaszOsobny');

  return nazwaElementu();
}

describe('powrót z osobnego dokumentu nie gubi pracy', () => {
  it('zmiana belki i od razu „Policz słup pod belką”: belka jest na liście', async () => {
    await idz('WybieraszBelke', 'ZmieniaszOsobny');
    const moja = nazwaElementu();
    await idz('OtwieraszObok', 'ZapisanyPrzedPrzejsciem');
    expect([nazwaElementu(), program.serwer.nazwy()]).toEqual([`Słup pod: ${moja}`, [moja]]);
  });

  it('zmiana słupa pod belką i od razu „Wróć”: słup jest na liście', async () => {
    await idz('WybieraszBelke', 'OtwieraszObok', 'ZapisanyPrzedPrzejsciem', 'ZmieniaszOsobny');
    const moja = nazwaElementu();
    await idz('WracaszZOsobnego', 'ZapisanyPrzedPrzejsciem');
    expect([nazwaElementu(), program.serwer.nazwy()]).toEqual(['Belka stropowa', [moja]]);
  });

  it('serwer nie odpowiada: po powrocie do słupa zmieniona stopa czeka odłożona, a program o niej mówi', async () => {
    const powiadomienia = vi.spyOn(modulPowiadomien, 'powiadom');
    const moja = await zmienionaStopa();
    await idz('WracaszZOsobnego', 'NieMaDokadZapisac');
    expect([...program.pamiec.wpisy.values()].filter((w) => w.includes(moja))).toHaveLength(1);
    expect(powiadomienia.mock.lastCall?.[0]).toMatchObject({ opis: `W „${moja}” zostały niezapisane zmiany.`, przycisk: 'Wróć do tamtej' });
  });

  it('zmiana stopy dopisana, gdy powrót czeka na zapis, też jest na liście', async () => {
    await zmienionaStopa();
    await idz('WracaszZOsobnego', 'ZmieniaszOsobny');
    const najnowsza = nazwaElementu();
    await idz('ZapisanyPrzedPrzejsciem', 'ZapisanyPrzedPrzejsciem');
    expect(nazwaElementu()).toMatch(/^Słup pod: /u);
    expect(program.serwer.nazwy()).toContain(najnowsza);
  });

  it.each([['ZostawiaszSwoja', (moja: string) => moja], ['BierzeszNowsza', () => 'Z innego okna']] as const)('ktoś zmienił stopę w drugim oknie, a powrót pyta o wersję: %s zapisuje stopę, a potem wraca do słupa', async (odpowiedz, naLiscie) => {
    const moja = await zmienionaStopa();
    await idz('WracaszZOsobnego', 'MaNowszaWersje');
    expect(nazwaElementu()).toBe(moja);
    await idz(odpowiedz, 'ZapisanyPrzedPrzejsciem');
    expect(nazwaElementu()).toMatch(/^Słup pod: /u);
    expect(program.serwer.nazwy()).toEqual([naLiscie(moja)]);
  });
});

describe('druk', () => {
  it.fails('Cofnij z menu przy otwartym opisie opróżnia rysunek: na kartkach nie ma innej belki', async () => {
    await idz(...RAMA_NA_EKRANIE, 'OtwieraszKartki', 'CofaszPodKartkami');
    expect([useWidok.getState().notka, wydruk(), useProjekt.getState().projekt.nazwa]).not.toEqual([true, null, 'Belka stropowa']);
  });

  it.fails('Drukuj z menu na pytaniu „Co chcesz policzyć?” nie układa belki, której nikt nie wybrał', async () => {
    await idz('MenuOtwieraKartki');
    expect(useWidok.getState().notka).toBe(false);
  });

  it.fails('Drukuj, zanim kartki są gotowe, i zamknięcie podglądu: nic się nie drukuje', async () => {
    expect(await idz('WybieraszBelke', 'OtwieraszKartki', 'KlikaszDrukuj', 'KartkiUlozone', 'ZamykaszKartki', 'RuszaZlecenie')).toBe('nic');
  });

  it.fails('Drukuj, a potem PDF z menu, zanim kartki są gotowe: powstaje jedno i drugie', async () => {
    expect(await idz('WybieraszBelke', 'OtwieraszKartki', 'KlikaszDrukuj', 'MenuZapisujePdf')).toBe('nic');
  });
});

it.fails('Mechanika budowli: „Cofnij” w nagłówku cofa zmianę zadania, a nie belkę, której nie widać', async () => {
  await idz('WybieraszBelke');
  zmienProjekt((p) => ({ ...p, nazwa: 'Zmieniona wcześniej' }));
  zakonczGest();
  useWidok.setState({ strona: 'przemieszczenia' });
  const { projekt } = useProjekt.getState();
  zmienZadanie(zadanieZBelki(projekt), (z) => ({ ...z }), null, projekt);
  historia().cofnij();
  expect([useProjekt.getState().projekt.nazwa, usePrzemieszczenia.getState().przeszlosc.length]).toEqual(['Zmieniona wcześniej', 0]);
});
