/**
 * Metoda przemieszczeń, klasycznie i macierzowo, nośność graniczna i drgania na belce i na ramie, myszą, palcem i z klawiatury. Oczekiwane liczby liczy ten sam pakiet, a jego sprawdzają zadania
 * z zajęć i Python.
 */
import type { Locator, Page } from '@playwright/test';
import { czteryCyfry, drgania, liniaWplywuUkladu, odpowiedz, wartoscLinii, wzajemnosc, metodaMacierzowa, metodaPrzemieszczen, nosnoscStatyczna, przygotujNosnosc, reakcjeBlokad, rownaniaPrzemieszczen, silyKoncowe, stalaNosnosc, statecznosc, zredukowany, type MetodaPrzemieszczen } from '@strzemie/metody';
import type { Uklad } from '@strzemie/uklady';
import { PRZYKLADY } from '../src/przemieszczenia/zadania.ts';
import { expect, poKlatkach, przeciagnij, test, zMenu } from './zaplecze.ts';

const W = '\u202f';
const tekst = (v: number) => czteryCyfry(v);

async function wybierz(page: Page, lista: string, opcja: string): Promise<void> {
  await page.getByRole('combobox', { name: lista, exact: true }).click();
  await page.getByRole('option', { name: opcja, exact: true }).click();
  await expect(page.getByRole('option')).toHaveCount(0);
}
async function otworz(page: Page, metoda: string, uklad: string): Promise<void> {
  await page.goto('/');
  await zMenu(page, 'Mechanika budowli');
  await wybierz(page, 'Układ', uklad);
  await wybierz(page, 'Metoda', metoda);
}
const zdanie = (page: Page) => page.getByRole('region', { name: 'Odpowiedź' }).getByRole('heading');

const odpowiedzMetody = (page: Page) => page.getByRole('region', { name: 'Odpowiedź' });

const krok = (page: Page, id: string) => page.locator(`[data-krok-metody="${id}"]`);
async function otworzKrok(page: Page, id: string): Promise<Locator> {
  const naglowek = krok(page, id).locator('h3 button');
  if ((await naglowek.getAttribute('aria-expanded')) !== 'true') await naglowek.click();
  await expect(naglowek).toHaveAttribute('aria-expanded', 'true');
  return krok(page, id);
}
/** Uchwyt jest ostatnim kółkiem w swojej grupie. */
const uchwyt = (suwak: Locator): Locator => suwak.locator('circle').last();
const wartosc = async (suwak: Locator): Promise<number> => Number(await suwak.getAttribute('aria-valuenow'));

function metoda(uklad: Uklad): MetodaPrzemieszczen {
  const w = metodaPrzemieszczen(uklad);
  if (!w.ok) throw new Error(w.powod);
  return w.metoda;
}

test('belka: obracana blokada idzie za ręką, a jej moment maleje do zera', async ({ page }) => {
  await otworz(page, 'Metoda przemieszczeń', 'Belka na trzech podporach');
  const m = metoda(PRZYKLADY.belka.uklad());
  const { z } = rownaniaPrzemieszczen(m, ['sily']);
  await expect(zdanie(page)).toHaveText(`Blokada w B trzyma ${tekst(Math.abs(reakcjeBlokad(m, ['sily'], [0])[0]!))}${W}kNm`);
  const blokada = page.getByRole('slider', { name: 'Blokada obrotu w B' });
  // Wynik jest ujemny, więc ramię nad węzłem idzie w lewo.
  await przeciagnij(page, uchwyt(blokada), -8, 0);
  const wReku = await wartosc(blokada);
  expect(wReku).toBeLessThan(0);
  expect(wReku).toBeGreaterThan(1000 * z[0]!);
  await expect(blokada).toHaveAttribute('aria-valuetext', /trzyma [\d,]+\u202fkNm$/);
  expect(Math.abs(reakcjeBlokad(m, ['sily'], [wReku / 1000])[0]!)).toBeLessThan(Math.abs(reakcjeBlokad(m, ['sily'], [0])[0]!));
  await blokada.press('End');
  await expect(blokada).toHaveAttribute('aria-valuetext', `z₁ = ${tekst(1000 * z[0]!)}${W}mrad, nic nie trzyma`);
  await expect(zdanie(page)).toHaveText('Blokada nic już nie trzyma');
  await blokada.press('ArrowRight');
  await expect(zdanie(page)).toHaveText(/^Blokada w B trzyma/);
});

test('rama przesuwna: dwie blokady, zwolnienie i momenty z obiema kontrolami', async ({ page }) => {
  await otworz(page, 'Metoda przemieszczeń', 'Rama ze słupem i ryglem');
  const m = metoda(PRZYKLADY.rama.uklad());
  const { z } = rownaniaPrzemieszczen(m, ['sily']);
  await expect(krok(page, 'skn')).toContainText('przesuw węzła C w prawo');
  const podpora = page.getByRole('slider', { name: 'Dodana podpora w C' });
  await przeciagnij(page, uchwyt(podpora), -12, 0);
  const raz = await wartosc(podpora);
  await przeciagnij(page, uchwyt(podpora), -12, 0);
  // Ręka i węzeł idą razem, więc ta sama droga dokłada tyle samo przesuwu.
  expect((await wartosc(podpora)) / raz).toBeCloseTo(2, 1);
  await page.getByRole('button', { name: 'Zwolnij blokady' }).click();
  await expect(zdanie(page)).toHaveText('Blokady nic już nie trzymają');
  await expect(podpora).toHaveAttribute('aria-valuetext', `z₂ = ${tekst(1000 * z[1]!)}${W}mm, nic nie trzyma`);
  await page.getByRole('button', { name: 'Pokaż momenty' }).click();
  const momenty = krok(page, 'momenty');
  await expect(momenty.getByRole('row')).toHaveCount(5);
  await expect(momenty.getByRole('row').nth(1)).toContainText(tekst(silyKoncowe(m, ['sily'], z).prety[0]!.M.od));
  await expect(momenty.getByRole('row').nth(1)).toContainText('lewa');
  await expect(await otworzKrok(page, 'statyczna')).toContainText('siły są w równowadze');
  await expect(await otworzKrok(page, 'kontrola')).toContainText('Do 1% największego składnika to zaokrąglenie');
});

test('stany i reakcje: wzór z podstawieniem, praca na łańcuchu i to samo z dwóch równań', async ({ page }) => {
  await otworz(page, 'Metoda przemieszczeń', 'Rama z ukośnym słupem');
  await expect(await otworzKrok(page, 'lancuch')).toContainText('ψ');
  const stany = await otworzKrok(page, 'stany');
  await stany.getByRole('button', { name: 'Stan od przyczyny: sily' }).click();
  await expect(stany.getByRole('group', { name: 'Momenty w stanie sily' })).toBeVisible();
  const reakcje = await otworzKrok(page, 'wspolczynniki');
  await reakcje.getByRole('button', { name: /^r14/ }).click();
  await expect(reakcje).toContainText('Gdyby nie wyszło, któryś stan ma błąd.');
  await reakcje.getByRole('button', { name: /^R4 od obciążenia/ }).click();
  await expect(reakcje.getByRole('columnheader', { name: 'Praca' })).toBeVisible();
});

test('kratownica nie ma czego blokować i mówi, co zrobić', async ({ page }) => {
  await otworz(page, 'Metoda przemieszczeń', 'Kratownica');
  await expect(zdanie(page)).toHaveText('Ta metoda tu nie pasuje');
});

const MACIERZOWO = 'Metoda przemieszczeń, macierzowo';

test('macierzowo na belce: pręt zapala swoje pola, podpory znikają, a rozwiązanie jest jak z rachunku', async ({ page }) => {
  await otworz(page, MACIERZOWO, 'Belka na trzech podporach');
  await expect(zdanie(page)).toHaveText('Macierz K ma 6 × 6 pól');
  const mapa = page.getByRole('img', { name: /^Macierz K/ });
  const pret = page.getByRole('button', { name: 'Element 2, pręt BC' });
  await pret.press('Enter');
  await expect(pret).toHaveAttribute('aria-pressed', 'true');
  await expect(mapa.locator('[data-zapalone]')).toHaveCount(16);
  await expect(mapa).toHaveAttribute('aria-label', /przemieszczenia 3, 4, 5, 6/);
  // Ten sam wybór widać w tablicy powiązań.
  await expect(krok(page, 'powiazania').getByRole('button', { name: '2, BC' })).toHaveAttribute('aria-pressed', 'true');
  const agregacja = await otworzKrok(page, 'agregacja');
  await expect(agregacja.locator('td[data-zapalone]')).toHaveCount(16);
  await page.getByRole('button', { name: 'Skreśl podpory' }).click();
  await expect(zdanie(page)).toHaveText('Zostają 2 równania');
  await expect(agregacja.locator('tr[data-skreslone]')).toHaveCount(4);
  await page.getByRole('button', { name: 'Rozwiąż' }).click();
  const w = metodaMacierzowa(PRZYKLADY.belka.uklad());
  if (!w.ok) throw new Error(w.powod);
  const { q } = zredukowany(w.metoda, ['sily']);
  await expect((await otworzKrok(page, 'rozwiazanie')).getByRole('row').nth(1)).toContainText(tekst(q[0]! * w.metoda.porownawcza));
  await page.getByRole('button', { name: 'Pokaż siły' }).click();
  await expect(krok(page, 'silyElementow').getByRole('group', { name: 'Wykres M po nałożeniu' })).toBeVisible();
  await expect(await otworzKrok(page, 'kontrola')).toContainText('Do 1% największego składnika to zaokrąglenie');
});

test('macierzowo na ramie: wskazane pole mówi, z których prętów jest suma', async ({ page }) => {
  await otworz(page, MACIERZOWO, 'Rama ze słupem i ryglem');
  const mapa = page.getByRole('img', { name: /^Macierz K/ });
  await mapa.scrollIntoViewIfNeeded();
  const r = (await mapa.boundingBox())!;
  // Pole 6,6 to obrót węzła B, w którym spotykają się oba pręty.
  const bok = (r.width - 18) / 9;
  await mapa.click({ position: { x: 18 + 5.5 * bok, y: 18 + 5.5 * bok } });
  await expect(page.getByText('1 + 0,8, pręty 1 i 2')).toBeVisible();
  await expect(await otworzKrok(page, 'elementy')).toContainText('Przyjęte EA = 100 EI');
  await expect(await otworzKrok(page, 'reakcje')).toContainText('zgodnie z zegarem');
});

test('macierz w kN i metrach, a obrót w przegubie jako niewiadoma, bez zmiany sił', async ({ page }) => {
  await otworz(page, 'Metoda przemieszczeń, macierzowo', 'Rama z przegubem');
  await otworzKrok(page, 'silyElementow');
  const sily = krok(page, 'silyElementow').getByRole('region', { name: 'Siły na końcach elementów' }).getByRole('table');
  const [przed, rozmiar] = [await sily.innerText(), await zdanie(page).innerText()];
  await page.getByRole('button', { name: 'W kN i m' }).click();
  await otworzKrok(page, 'agregacja');
  await expect(krok(page, 'agregacja')).toContainText('w kN/m, kN i kNm');
  await page.getByRole('button', { name: 'Z obrotem' }).click();
  await expect(zdanie(page)).not.toHaveText(rozmiar);
  await otworzKrok(page, 'numeracja');
  await expect(krok(page, 'numeracja')).toContainText('jego obrót ma własny numer');
  expect(await sily.innerText()).toBe(przed);
});

test('nośność graniczna belki: przeguby z ręki, przesuwany przegub i dwa oszacowania, które się spotykają', async ({ page }) => {
  await otworz(page, 'Nośność graniczna', 'Belka na trzech podporach');
  await expect(zdanie(page)).toHaveText('Gdzie się złamie?');
  await expect(krok(page, 'praca')).toContainText('najpierw mechanizm');
  await page.getByRole('button', { name: 'Przegub plastyczny w A' }).press('Enter');
  await page.getByRole('button', { name: 'Przegub plastyczny w B' }).press('Enter');
  await expect(zdanie(page)).toHaveText('Jeszcze stoi');
  await page.getByRole('button', { name: /^Przegub plastyczny na AB/ }).press('Enter');
  const wPrzesle = page.getByRole('slider', { name: 'Przegub plastyczny na AB' });
  await expect(wPrzesle).toHaveAttribute('aria-valuenow', '2.5');
  await expect(zdanie(page)).toHaveText(/^Nośność graniczna/);
  await przeciagnij(page, uchwyt(wPrzesle), 40, 0);
  expect(await wartosc(wPrzesle)).toBeGreaterThan(2.6);
  // Przegub w złym miejscu zawyża obciążenie, a rozkład momentów mówi, ile jest na pewno.
  await expect(zdanie(page)).toHaveText(/^Najwyżej/);
  await expect(page.getByRole('img', { name: /^Nośność leży między/ })).toBeVisible();
  await page.getByRole('button', { name: 'Znajdź najmniejszy' }).click();
  const g = przygotujNosnosc(PRZYKLADY.belka.uklad(), [stalaNosnosc(60), stalaNosnosc(60)]);
  if (!g.ok) throw new Error(g.powod);
  await expect(zdanie(page)).toHaveText(`Nośność graniczna ${tekst(nosnoscStatyczna(g.zadanie)!.mnoznik)} razy obciążenie`);
  await expect(page.getByRole('img', { name: 'Oszacowania od dołu i od góry są równe' })).toBeVisible();
  await expect((await otworzKrok(page, 'praca')).getByRole('columnheader', { name: 'Załamanie' })).toBeVisible();
  // Drugi klik zabiera przegub i konstrukcja znowu stoi.
  await page.getByRole('button', { name: 'Przegub plastyczny w A' }).click();
  await expect(zdanie(page)).toHaveText('Jeszcze stoi');
});

test('nośność graniczna ramy: schemat z listy, ruch do zatrzymania i słabszy pręt', async ({ page }) => {
  await otworz(page, 'Nośność graniczna', 'Rama ze słupem i ryglem');
  const schematy = krok(page, 'mechanizmy').getByRole('group', { name: 'Schematy zniszczenia' }).getByRole('button');
  await schematy.nth(1).click();
  await expect(zdanie(page)).toHaveText(/^Najwyżej/);
  await schematy.first().click();
  await expect(zdanie(page)).toHaveText(/^Nośność graniczna/);
  const przed = await zdanie(page).textContent();
  const ruch = page.locator('[data-mechanizm]').first();
  const klatka = await ruch.getAttribute('d');
  await expect.poll(() => ruch.getAttribute('d')).not.toBe(klatka);
  await page.getByRole('button', { name: 'Zatrzymaj' }).click();
  await page.getByRole('button', { name: /^Nośność przekroju/ }).click();
  const pole = page.getByRole('textbox', { name: 'Pręt AB, kNm', exact: true });
  await pole.fill('30');
  await pole.press('Enter');
  await expect(zdanie(page)).not.toHaveText(przed!);
});

test('nośność graniczna belki żelbetowej zgadza się z Próbą', async ({ page }) => {
  await otworz(page, 'Nośność graniczna', 'Moja belka');
  await page.getByRole('button', { name: 'Znajdź najmniejszy' }).click();
  await expect(zdanie(page)).toHaveText(/^Nośność graniczna/);
  await expect(await otworzKrok(page, 'mpl')).toContainText('W żelbecie rolę');
  await expect(await otworzKrok(page, 'proba')).toContainText('Różnica jest mniejsza od 0,1%');
});

test('drgania belki: masa do szarpnięcia, postacie, masa przesuwana po pręcie i nowa częstość', async ({ page }) => {
  await otworz(page, 'Drgania z masami', 'Belka na trzech podporach');
  const w = drgania(PRZYKLADY.belka.uklad(), [{ punkt: { pret: 'AB', x: 2.5 }, m: 200 }, { punkt: { pret: 'BC', x: 2 }, m: 200 }]);
  if (!w.ok) throw new Error(w.powod);
  await expect(zdanie(page)).toHaveText(`ω1 = ${tekst(w.drgania.postacie[0]!.omega)}${W}rad/s`);
  const ksztalt = page.locator('[data-drgania]');
  await page.getByRole('button', { name: 'Zatrzymaj' }).click();
  const stoi = await ksztalt.getAttribute('d');
  await page.getByRole('button', { name: 'Postać 2' }).click();
  await expect(zdanie(page)).toHaveText(`ω2 = ${tekst(w.drgania.postacie[1]!.omega)}${W}rad/s`);
  await expect(ksztalt).not.toHaveAttribute('d', stoi!);
  // Szarpnięcie rusza konstrukcję także wtedy, gdy przed chwilą stała.
  await page.getByRole('button', { name: 'Szarpnij' }).click();
  const klatka = await ksztalt.getAttribute('d');
  await expect.poll(() => ksztalt.getAttribute('d')).not.toBe(klatka);
  await page.getByRole('button', { name: 'Zatrzymaj' }).click();
  await przeciagnij(page, page.locator('[data-masa="1"] circle').last(), 0, 24);
  const miejsce = page.getByRole('slider', { name: 'Miejsce masy 1' });
  await miejsce.press('Shift+ArrowLeft');
  await expect(miejsce).toHaveAttribute('aria-valuenow', '2');
  await expect(zdanie(page)).not.toHaveText(`ω2 = ${tekst(w.drgania.postacie[1]!.omega)}${W}rad/s`);
});

test('drgania ramy: częstość siły dochodzi do rezonansu, a kroki to liczą', async ({ page }) => {
  await otworz(page, 'Drgania z masami', 'Rama ze słupem i ryglem');
  await page.getByRole('button', { name: 'Siła', exact: true }).click();
  await expect(zdanie(page)).toHaveText(/^Masa 1 wychyla się o/);
  const czestosc = page.getByRole('slider', { name: 'Częstość siły' });
  const przed = await wartosc(czestosc);
  // Na telefonie krzywa jest niżej niż ekran.
  await czestosc.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await przeciagnij(page, uchwyt(czestosc), 12, 0);
  expect(await wartosc(czestosc)).toBeGreaterThan(przed);
  await page.getByRole('button', { name: /^Siła wymuszająca/ }).click();
  const obroty = page.getByRole('textbox', { name: 'Obroty maszyny, obr/min' });
  // 116,8 rad/s to 1115 obrotów na minutę.
  await obroty.fill('1100');
  await obroty.press('Enter');
  await expect(zdanie(page)).toHaveText('Rezonans');
  await expect(odpowiedzMetody(page)).toContainText('p/ω1 = 0,986, a strefa rezonansu sięga od 0,75 do 1,25');
  await expect(await otworzKrok(page, 'rezonans')).toContainText('w strefie');
  await obroty.fill('1366');
  await obroty.press('Enter');
  await expect(zdanie(page)).toHaveText('Rezonans');
  await expect(odpowiedzMetody(page)).toContainText('p/ω1 = 1,22');
  await wybierz(page, 'Strefa rezonansu', 'p/ω od 0,8 do 1,2');
  await expect(zdanie(page)).toHaveText('Blisko rezonansu');
  await expect(odpowiedzMetody(page)).toContainText('Szersza, p/ω od 0,75 do 1,25, już tę siłę obejmuje.');
  await wybierz(page, 'Strefa rezonansu', 'ω/p od 0,8 do 1,2');
  await expect(odpowiedzMetody(page)).toContainText('ω1/p = 0,817, a strefa rezonansu sięga od 0,8 do 1,2');
  await obroty.fill('1600');
  await obroty.press('Enter');
  await expect(zdanie(page)).toHaveText(/^Masa 1 wychyla się o/);
  await expect((await otworzKrok(page, 'amplitudy')).getByRole('columnheader', { name: 'A, mm' })).toBeVisible();
  await expect((await otworzKrok(page, 'momenty')).getByRole('group', { name: 'Obwiednia momentów dynamicznych' })).toBeVisible();
  await page.getByRole('button', { name: /^Masy/ }).click();
  await page.getByRole('button', { name: 'Dodaj: Masa' }).click();
  await expect(krok(page, 'stopnie')).toContainText('masa 3');
});

test('drgania z siłą obok masy: p w hercach, postacie z pierwszą amplitudą 1, naprężenia z profilu', async ({ page }) => {
  const uklad = PRZYKLADY.rama.uklad();
  const masy = [{ punkt: { pret: 'AB', x: 2 }, m: 200 }, { punkt: { pret: 'BC', x: 2.5 }, m: 200 }];
  const wynik = drgania(uklad, masy, { pret: 'BC', x: 1.25 });

  if (!wynik.ok) throw new Error(wynik.powod);

  const d = wynik.drgania;
  const wymuszenie = { masa: 'obok', kierunek: 'y', P: 2, p: 2 * Math.PI * 8 } as const;
  const o = odpowiedz(d, wymuszenie)!;

  await otworz(page, 'Drgania z masami', 'Rama ze słupem i ryglem');
  await page.getByRole('button', { name: /^Siła wymuszająca/ }).click();
  await wybierz(page, 'Gdzie działa siła', 'Obok masy, w pionie');
  await page.getByRole('button', { name: 'Hz', exact: true }).click();
  const czestosc = page.getByRole('textbox', { name: 'Częstość siły, Hz' });
  await czestosc.fill('8');
  await czestosc.press('Enter');
  await expect(zdanie(page)).toContainText(`${tekst(1000 * Math.max(...o.A.map(Math.abs)))}${W}mm`);
  await expect(await otworzKrok(page, 'podatnosci')).toContainText(`${tekst(d.podSila!.y[0]!.razem * d.EI)} przez EI`);

  const postacie = await otworzKrok(page, 'postacie');
  await expect(postacie.getByRole('group', { name: 'Postacie drgań' }).getByRole('button').first()).toContainText('1 : ');
  await postacie.getByRole('button', { name: 'Największa = 1' }).click();
  await expect(postacie.getByRole('group', { name: 'Postacie drgań' }).getByRole('button').first()).toContainText(' : 1 : ');
  await expect((await otworzKrok(page, 'ortogonalnosc')).getByRole('region')).toHaveCount(3);
  await expect(krok(page, 'naprezeniaDrgan')).toContainText('Moment do naprężeń');

  const sila = page.getByRole('slider', { name: 'Miejsce siły' });
  const przed = await wartosc(sila);
  await sila.press('ArrowRight');
  expect(await wartosc(sila)).toBeCloseTo(przed + 0.1, 6);

  await page.getByRole('button', { name: /^Sztywność prętów/ }).click();
  await page.getByRole('button', { name: 'Profile', exact: true }).click();
  await expect(await otworzKrok(page, 'naprezeniaDrgan')).toContainText('MPa');
});

test('stateczność ramy: siła krytyczna, coraz większe wychylenie i kroki do równania', async ({ page }) => {
  const wynik = statecznosc(PRZYKLADY.ramaSciskana.uklad());

  if (!wynik.ok) throw new Error(wynik.powod);

  const s = wynik.statecznosc;

  await otworz(page, 'Stateczność ramy', PRZYKLADY.ramaSciskana.nazwa);
  await expect(zdanie(page)).toHaveText(`Pkr = ${tekst(s.lambda2Krytyczne)} EI`);
  const ksztalt = page.locator('[data-wyboczenie]');
  const klatka = await ksztalt.getAttribute('d');
  await expect.poll(() => ksztalt.getAttribute('d')).not.toBe(klatka);
  await page.getByRole('button', { name: 'Zatrzymaj' }).click();

  const obciazenie = page.getByRole('slider', { name: 'Obciążenie' });
  await obciazenie.press('Home');
  await expect(obciazenie).toHaveAttribute('aria-valuetext', /, 1 razy większe wychylenie$/);
  const bezSciskania = await ksztalt.getAttribute('d');
  await obciazenie.press('End');
  await expect(obciazenie).toHaveAttribute('aria-valuetext', `P = ${tekst(s.lambda2Krytyczne)} EI, rama wyboczona`);
  await expect(ksztalt).not.toHaveAttribute('d', bezSciskania!);

  await expect((await otworzKrok(page, 'normalne')).getByRole('row')).toHaveCount(4);
  await expect((await otworzKrok(page, 'wspolczynnikiStatecznosci')).getByRole('region')).toHaveCount(6);
  await expect((await otworzKrok(page, 'wyznacznik')).getByRole('row', { name: `${tekst(s.lambda2Krytyczne)} 0`, exact: true })).toBeVisible();
  await expect(await otworzKrok(page, 'dlugosci')).toContainText(tekst(s.prety[0]!.dlugoscWyboczeniowa!));

  await wybierz(page, 'Układ', 'Belka na trzech podporach');
  await expect(zdanie(page)).toHaveText('Tego się tu nie policzy');
  await page.getByRole('button', { name: 'Pokaż na ramie z siłami na słupach' }).click();
  await expect(zdanie(page)).toHaveText(/^Pkr = /);
});

test('linie wpływu: rama, belka i kratownica, siła w ręku i droga do wzoru', async ({ page }) => {
  const rama = PRZYKLADY.ramaPrzegub.uklad();
  const wynik = liniaWplywuUkladu(rama, ['BG', 'GC', 'CD'], { co: 'sila', pret: 'BG', x: 1, sila: 'M' });

  if (!wynik.ok) throw new Error(wynik.powod);

  await otworz(page, 'Linie wpływu', PRZYKLADY.ramaPrzegub.nazwa);
  await expect(zdanie(page)).toHaveText(`Rzędna ${tekst(wynik.linia.najwieksza.wartosc)}${W}m`);
  const sila = page.getByRole('slider', { name: 'Miejsce siły' });
  await sila.press('End');
  await expect(odpowiedzMetody(page)).toContainText('gdy siła 1 stoi w węźle D');
  await expect(zdanie(page)).toHaveText(`Rzędna ${tekst(wartoscLinii(wynik.linia, 'CD', 1.5)!)}${W}m`);
  await przeciagnij(page, sila.locator('circle').first(), -60, 0);
  await expect(odpowiedzMetody(page)).not.toContainText('w węźle D');
  await expect((await otworzKrok(page, 'czescBezSily')).getByRole('region')).toHaveCount(4);
  await expect(krok(page, 'reakcjeLinii')).toBeVisible();

  await wybierz(page, 'Układ', 'Belka na trzech podporach');
  await wybierz(page, 'Szukana wielkość', 'Reakcja pionowa w B');
  await expect(krok(page, 'podstawowyLinii')).toContainText('SSN');
  await expect((await otworzKrok(page, 'tablicaLinii')).getByRole('row')).toHaveCount(11);

  await wybierz(page, 'Szukana wielkość', 'Ugięcie punktu α');
  await expect((await otworzKrok(page, 'jedynkaWMiejscu')).getByRole('group', { name: /^Wykres od siły 1/ })).toBeVisible();
  await expect((await otworzKrok(page, 'ugiecieDrogi')).getByRole('region')).toHaveCount(2);

  await wybierz(page, 'Układ', 'Kratownica');
  await wybierz(page, 'Szukana wielkość', 'Siła w pręcie D2');
  await expect(zdanie(page)).toHaveText('Rzędna 0,8');
  await expect(await otworzKrok(page, 'ritterLinii')).toContainText('Siła 1 stoi w węźle 6');
});

test('twierdzenia o wzajemności: dwa stany i ta sama liczba', async ({ page }) => {
  await otworz(page, 'Twierdzenia o wzajemności', 'Belka na trzech podporach');
  await wybierz(page, 'Stan 2', 'Opuść podporę B');
  const wynik = wzajemnosc(PRZYKLADY.belka.uklad(), { co: 'sila', pret: 'AB', x: 2.5, kierunek: 'pionowo' }, { co: 'podpora', wezel: 'B', ruch: 'y' });

  if (!wynik.ok) throw new Error(wynik.powod);

  await expect(zdanie(page)).toHaveText(`Obie liczby to ${tekst(Math.abs(wynik.wzajemnosc.stany[0].odpowiedz))}`);
  await expect(odpowiedzMetody(page)).toContainText('mają przeciwne znaki');
  await page.getByRole('slider', { name: 'Miejsce α' }).press('End');
  await expect(zdanie(page)).toHaveText('Obie liczby to 0');
  await page.getByRole('slider', { name: 'Miejsce α' }).press('Home');
  await wybierz(page, 'Stan 1', 'Moment w α');
  await wybierz(page, 'Stan 2', 'Siła pionowa w β');
  await expect(odpowiedzMetody(page)).toContainText('To twierdzenie Maxwella.');
  await expect((await otworzKrok(page, 'stanWzajemnosci2')).getByRole('region', { name: 'Równania kanoniczne' })).toBeVisible();
});

test.describe('mniej ruchu', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('konstrukcja stoi wychylona w obie strony, a blokady zwalniają się od razu', async ({ page }) => {
    await otworz(page, 'Drgania z masami', 'Belka na trzech podporach');
    const ksztalt = page.locator('[data-drgania]');
    const klatka = await ksztalt.getAttribute('d');
    await poKlatkach(page, 24);
    expect(await ksztalt.getAttribute('d')).toBe(klatka);
    await wybierz(page, 'Metoda', 'Metoda przemieszczeń');
    await page.getByRole('button', { name: 'Zwolnij blokadę' }).click();
    await expect(zdanie(page)).toHaveText('Blokada nic już nie trzyma', { timeout: 300 });
  });
});

test('narysowana rama jest zadaniem: „Moja konstrukcja” w każdej metodzie', async ({ page }) => {
  await page.goto('/');
  await zMenu(page, 'Nowa konstrukcja');
  await page.getByRole('button', { name: 'Rama', exact: true }).click();
  await zMenu(page, 'Mechanika budowli');
  await expect(page.getByRole('combobox', { name: 'Układ', exact: true })).toHaveText('Moja konstrukcja');
  await wybierz(page, 'Metoda', 'Metoda przemieszczeń');
  await expect(zdanie(page)).toHaveText(/trzyma/);
  await page.getByRole('button', { name: /^Zwolnij/ }).click();
  await expect(zdanie(page)).toHaveText(/nic już nie trzyma/);
  await wybierz(page, 'Metoda', MACIERZOWO);
  await expect(zdanie(page)).toHaveText(/^Macierz K ma/);
  await wybierz(page, 'Metoda', 'Nośność graniczna');
  await page.getByRole('button', { name: 'Znajdź najmniejszy' }).click();
  await expect(zdanie(page)).toHaveText(/^Nośność graniczna/);
  await wybierz(page, 'Metoda', 'Drgania z masami');
  await expect(zdanie(page)).toHaveText(/^ω1 = /);
});

const KROKI_ZE_SZTYWNOSCIA = [
  { metoda: 'Drgania z masami', kroki: ['podatnosci', 'wlasny', 'amplitudy'] },
  { metoda: 'Stateczność ramy', kroki: ['normalne', 'wspolczynnikiStatecznosci', 'wyznacznik'] },
  { metoda: 'Linie wpływu', kroki: ['podstawowyLinii', 'ugiecieOdX'] },
  { metoda: 'Twierdzenia o wzajemności', kroki: ['stanWzajemnosci1', 'porownanie'] },
];

test('drgania, stateczność, linie wpływu i wzajemność piszą sztywność literą wybranej uczelni', async ({ page }) => {
  await otworz(page, 'Drgania z masami', PRZYKLADY.ramaSciskana.nazwa);
  await wybierz(page, 'Oznaczenia z uczelni', 'Poznań, z tarczami');

  for (const { metoda: nazwa, kroki } of KROKI_ZE_SZTYWNOSCIA) {
    await wybierz(page, 'Metoda', nazwa);

    for (const id of kroki) {
      const otwarty = await otworzKrok(page, id);
      await expect(otwarty, `${nazwa}, ${id}`).toContainText('EJ');
      await expect(otwarty, `${nazwa}, ${id}`).not.toContainText('EI');
    }
  }
});
