import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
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

const SPOKOJNIE = { widok: '3d', pytanieO: 'nic' } as const;

async function idz(...kroki: readonly Akcja[]): Promise<string> {
  let skutek = '';

  for (const akcja of kroki) ({ skutek } = await program.krok(akcja, SPOKOJNIE));

  return skutek;
}

const RAMA_NA_EKRANIE = ['ZaczynaszPustaKartke', 'RysujeszPret'] as const satisfies readonly Akcja[];

const powiedziano = () => vi.mocked(modulPowiadomien.powiadom).mock.calls.map(([p]) => p.tytul);

const nazwaElementu = (): string => dokument().tresc.nazwa;

const miejsce = () => {
  const { strona, widok } = useWidok.getState();

  return { strona, widok };
};

describe('powrót', () => {
  it('rygiel otwarty z rysunku, zakładka Próba, „Wróć”: znowu widać rysunek ramy', async () => {
    await idz(...RAMA_NA_EKRANIE, 'OtwieraszRygielZRysunku', 'KameraDojezdza');
    otworzZakladke('proba');
    await idz('WracaszZRygla');
    expect(miejsce()).toEqual({ strona: 'belka', widok: '3d' });
  });

  it('agent otwiera słup, gdy ktoś patrzy na Obliczenia ramy: „Wróć” oddaje Obliczenia', async () => {
    await idz(...RAMA_NA_EKRANIE);
    otworzZakladke('obliczenia');
    await idz('AgentOtwieraSlup', 'WracaszZeSlupa');
    expect(miejsce()).toEqual({ strona: 'belka', widok: 'obliczenia' });
  });

  it('z otwartego słupa na „Przed obroną”, stamtąd do stopy, „Wróć”: znowu widać pytanie', async () => {
    await idz(...RAMA_NA_EKRANIE, 'OtwieraszSlupZRysunku', 'KameraDojezdza', 'WchodziszDoObrony', 'ZObronyDoStopy', 'WracaszZeStopy');
    expect(miejsce().strona).toBe('obrona');
  });
});

async function probaRyglaIPrzedObrona(): Promise<void> {
  await idz(...RAMA_NA_EKRANIE, 'OtwieraszRygielZRysunku', 'KameraDojezdza');
  otworzZakladke('proba');
  await idz('WchodziszDoObrony');
}

describe('rama stoi na zakładce, którą ma', () => {
  it('Próba rygla, „Przed obroną”, rygiel z pytania, „Wróć” i wyjście', async () => {
    await probaRyglaIPrzedObrona();
    await idz('ZObronyDoRygla', 'WracaszZRygla', 'WychodziszZObrony');
    expect(miejsce()).toEqual({ strona: 'belka', widok: '3d' });
  });

  it('Próba rygla, „Przed obroną”, cofnięcie, które usuwa rygiel: strona się nie zmienia, a po wyjściu jest rysunek', async () => {
    await probaRyglaIPrzedObrona();
    await idz('Cofasz');
    expect(miejsce().strona).toBe('obrona');
    await idz('WychodziszZObrony');
    expect(miejsce()).toEqual({ strona: 'belka', widok: '3d' });
  });

  it('cofnięcie, które usuwa otwarty słup, oddaje rysunek i nie zostawia słupa w pamięci', async () => {
    await idz(...RAMA_NA_EKRANIE, 'OtwieraszSlupZRysunku', 'KameraDojezdza');
    otworzZakladke('proba');
    await idz('Cofasz');
    expect([miejsce(), useUklad.getState().slup]).toEqual([{ strona: 'belka', widok: '3d' }, null]);
  });
});

describe('otwarty element widać', () => {
  it('rygiel jest otwarty, a na „Przed obroną” ktoś klika obliczenia słupa: widać słup', async () => {
    await idz(...RAMA_NA_EKRANIE, 'OtwieraszRygielZRysunku', 'KameraDojezdza', 'WchodziszDoObrony', 'ZObronyDoSlupa');
    expect(slupNaEkranie(useUklad.getState())).not.toBeNull();
  });

  it.each([['słup', 'AgentOtwieraSlup', slupNaEkranie], ['stopa', 'AgentOtwieraStope', stopaNaEkranie]] as const)('rygiel jest otwarty, a agent otwiera inny element: na ekranie jest %s', async (_, akcja, naEkranie) => {
    await idz(...RAMA_NA_EKRANIE, 'AgentOtwieraRygiel', akcja);
    expect(naEkranie(useUklad.getState())).not.toBeNull();
  });
});

describe('kamera podjeżdża do rygla, a w tej chwili zmienia się dokument', () => {
  it('plik otwarty z systemu zostaje na ekranie', async () => {
    await idz(...RAMA_NA_EKRANIE, 'OtwieraszRygielZRysunku', 'OtwieraszPlik', 'KameraDojezdza');
    expect(dokument().tresc.nazwa).toBe(Z_PLIKU);
  });

  it('cofnięta zmiana nie wraca z pierwszą zmianą w ryglu', async () => {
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
    const moja = await zmienionaStopa();
    await idz('WracaszZOsobnego', 'NieMaDokadZapisac');
    expect([...program.pamiec.wpisy.values()].filter((w) => w.includes(moja))).toHaveLength(1);
    expect(vi.mocked(modulPowiadomien.powiadom).mock.lastCall?.[0]).toMatchObject({ opis: `W „${moja}” zostały niezapisane zmiany.`, przycisk: 'Wróć do tamtej' });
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
  beforeEach(() => { vi.mocked(modulPowiadomien.powiadom).mockClear(); });

  it('Cofnij z menu opróżnia rysunek przy otwartym opisie: podgląd się zamyka i mówi dlaczego', async () => {
    await idz(...RAMA_NA_EKRANIE, 'KlikaszDrukujWNaglowku', 'CofaszPodKartkami');
    expect([useWidok.getState().notka, wydruk(), powiedziano()]).toEqual([false, null, ['Zamknięto podgląd']]);
  });

  it('Drukuj z menu na pytaniu „Co chcesz policzyć?” nie układa belki, której nikt nie wybrał', async () => {
    await idz('MenuDrukuje');
    expect([useWidok.getState().notka, powiedziano()]).toEqual([false, ['Najpierw wybierz, co chcesz policzyć']]);
  });

  const OTWARTE_KARTKI = ['WybieraszBelke', 'KlikaszDrukujWNaglowku'] as const satisfies readonly Akcja[];

  it('Drukuj, zanim kartki są gotowe, i zamknięcie podglądu: nic się nie drukuje, a program to mówi', async () => {
    await idz(...OTWARTE_KARTKI, 'KlikaszDrukuj', 'KartkiUlozone', 'ZamykaszKartki');
    vi.runAllTimers();
    expect([program.widac().wyszlo, powiedziano()]).toEqual([['zdanie'], ['Nic nie wydrukowano']]);
  });

  it('Drukuj, a potem PDF z menu, zanim kartki są gotowe: powstaje jedno i drugie', async () => {
    await idz(...OTWARTE_KARTKI, 'KlikaszDrukuj', 'ZapisujeszPdf', 'KartkiUlozone', 'RuszajaZlecenia');
    expect(program.widac().wyszlo).toEqual(['druk']);
    await idz('PdfWPamieci', 'WybieraszMiejsceNaPdf');
    expect(program.widac().wyszlo).toEqual(['pdf']);
  });

  it('dokument zmienia się, zanim kartki są gotowe: żadne zlecenie nie bierze nowej wersji, a program to mówi', async () => {
    await idz(...OTWARTE_KARTKI, 'KlikaszDrukuj', 'ZapisujeszPdf');
    vi.mocked(modulPowiadomien.powiadom).mockClear();
    await idz('ZmieniaszZakres');
    expect(powiedziano()).toEqual(['Nic nie wydrukowano', 'Plik PDF nie powstał']);
    await idz('KartkiUlozone', 'RuszajaZlecenia');
    expect(program.widac().wyszlo).toEqual([]);
  });

  it.each([['agent zmienia dokument', 'AgentZmieniaDokument'], ['ktoś zamyka podgląd', 'ZamykaszKartki']] as const)('PDF powstaje, a w tym czasie %s: w pliku jest to, co było w podglądzie', async (_, akcja) => {
    await idz(...OTWARTE_KARTKI, 'KartkiUlozone', 'RuszajaZlecenia', 'ZapisujeszPdf', akcja, 'PdfWPamieci', 'WybieraszMiejsceNaPdf');
    expect(program.widac().wyszlo).toEqual(['pdf']);
  });
});

it('Mechanika budowli: „Cofnij” w nagłówku cofa zmianę zadania, a nie belkę, której nie widać', async () => {
  await idz('WybieraszBelke');
  zmienProjekt((p) => ({ ...p, nazwa: 'Zmieniona wcześniej' }));
  zakonczGest();
  useWidok.setState({ strona: 'przemieszczenia' });
  const { projekt } = useProjekt.getState();
  zmienZadanie(zadanieZBelki(projekt), (z) => ({ ...z }), null, projekt);
  historia().cofnij();
  expect([useProjekt.getState().projekt.nazwa, usePrzemieszczenia.getState().przeszlosc.length]).toEqual(['Zmieniona wcześniej', 0]);
  historia().ponow();
  expect(usePrzemieszczenia.getState().przeszlosc).toHaveLength(1);
});
