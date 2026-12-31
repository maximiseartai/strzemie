/** Podpory i przeguby: każdy rodzaj zmienia wynik tak, jak liczy silnik, a wszystko da się zrobić myszą, palcem i klawiaturą. */
import type { Locator, Page } from '@playwright/test';
import { analizuj, RODZAJE_PODPOR, RODZAJE_PRZEGUBOW, type IdRodzajuPodpory, type IdRodzajuPrzegubu, type Projekt, type RodzajPodpory } from '@strzemie/silnik';
import { ile, jestObok, odczytaj } from './lista.ts';
import { pl, policz, STARTOWA, szczyt } from './silnik.ts';
import { dane, expect, odpowiedz, otworzGrupe, otworzWidok, przeciagnij, test, wpisz, wykres, zamknijGrupe, zapisana, zMenu } from './zaplecze.ts';

const telefon = (page: Page): boolean => page.viewportSize()!.width < 768;
const rodzajPodpory = (page: Page): Locator => page.getByRole('group', { name: 'Rodzaj podpory' });
const rodzajPrzegubu = (page: Page): Locator => page.getByRole('group', { name: 'Rodzaj przegubu' });

/** Rozwija wiersz podpory albo przegubu w danych. */
async function rozwin(page: Page, nazwa: RegExp): Promise<void> {
  // Na telefonie pod wykresami danych nie ma, bo wykresy zajmują cały ekran.
  if (telefon(page)) await otworzWidok(page, '3D');
  await otworzGrupe(page, 'Długość i podpory');
  const wiersz = dane(page).getByRole('button', { name: nazwa });
  if ((await wiersz.getAttribute('aria-expanded')) !== 'true') await wiersz.click();
}
/** Znak i nazwa jednego rodzaju. Rzadsze czekają pod przyciskiem. */
async function wybierzPodpore(page: Page, rodzaj: IdRodzajuPodpory): Promise<void> {
  const { nazwa, inaczej }: RodzajPodpory = RODZAJE_PODPOR[rodzaj];
  const opcja = rodzajPodpory(page).getByRole('button', { name: inaczej ? `${nazwa}, ${inaczej}` : nazwa, exact: true });
  if (!(await jestObok(rodzajPodpory(page), opcja))) await page.getByRole('button', { name: 'Rzadsze podpory' }).click();
  await opcja.click();
  await expect(opcja).toHaveAttribute('aria-pressed', 'true');
}
async function wykresyPokazuja(page: Page, p: Projekt): Promise<void> {
  if (telefon(page)) {
    if (await jestObok(page.getByRole('banner'), page.locator('[aria-keyshortcuts][aria-expanded="true"]'))) await zamknijGrupe(page);
    await otworzWidok(page, 'Wykresy');
  }
  const { analiza } = policz(p);
  const { sily, ugiecie } = analiza.stany.teraz;
  await expect(wykres(page, 'Moment zginający')).toHaveAccessibleName(new RegExp(szczyt(analiza, sily.M, 'kNm')));
  // Przy łyżwie na lewym końcu siła poprzeczna ma wszędzie jeden znak, więc nazwa wykresu mówi tylko o ujemnej.
  const V = Math.max(...sily.V) > 0.05 ? szczyt(analiza, sily.V, 'kN') : szczyt(analiza, sily.V.map((v) => -v), 'kN');
  await expect(wykres(page, 'Siła poprzeczna')).toHaveAccessibleName(new RegExp(V));
  await expect(wykres(page, 'Ugięcie')).toHaveAccessibleName(new RegExp(szczyt(analiza, ugiecie, 'mm')));
}
const zPodpora = (p: Projekt, id: string, rodzaj: IdRodzajuPodpory): Projekt =>
  ({ ...p, belka: { ...p.belka, podpory: p.belka.podpory.map((s) => (s.id === id ? { ...s, wiezy: RODZAJE_PODPOR[rodzaj].wiezy } : s)) } });

test('każdy rodzaj podpory zmienia wykresy, reakcje i zapis tak, jak liczy silnik', async ({ page, serwer }) => {
  await page.goto('/');
  if (!telefon(page)) await otworzWidok(page, 'Wykresy');
  for (const rodzaj of Object.keys(RODZAJE_PODPOR) as IdRodzajuPodpory[]) {
    await rozwin(page, /^Podpora A,/);
    await wybierzPodpore(page, rodzaj);
    const p = zPodpora(STARTOWA, 'A', rodzaj);
    const [r] = policz(p).analiza.obwiednieReakcji.sgn;
    const { reakcje }: RodzajPodpory = RODZAJE_PODPOR[rodzaj];
    const wartosci = dane(page).getByRole('listitem').filter({ has: rodzajPodpory(page) });
    if (reakcje.includes('V')) await expect(wartosci).toContainText(new RegExp(`Reakcja V.*${pl(r!.Rmin, 1)} do ${pl(r!.Rmax, 1)}\\skN`));
    else await expect(wartosci).not.toContainText('Reakcja V');
    if (reakcje.includes('M')) await expect(wartosci).toContainText(new RegExp(`Moment M.*${pl(r!.Mmin, 1)} do ${pl(r!.Mmax, 1)}\\skNm`));
    else await expect(wartosci).not.toContainText('Moment M');
    await expect(page.getByRole('img', { name: RODZAJE_PODPOR[rodzaj].opis })).toBeVisible();
    await wykresyPokazuja(page, p);
  }
  expect((await zapisana(page, serwer)).belka.podpory[0]!.wiezy).toEqual(RODZAJE_PODPOR.utwierdzenieSprezyste.wiezy);
});

/** Belka na trzech podporach: ma jedną więź na zapas, więc z jednym przegubem dalej stoi. */
async function trzyPodpory(page: Page): Promise<void> {
  await page.goto('/');
  await otworzGrupe(page, 'Długość i podpory');
  await dane(page).getByRole('button', { name: 'Dodaj: Podpora' }).click();
  await expect(dane(page).getByRole('button', { name: /^Podpora C,/ })).toBeVisible();
}

test('każdy rodzaj przegubu zmienia wykresy i zapis, cofa się i wraca z listy projektów', async ({ page, serwer }) => {
  await trzyPodpory(page);
  await rozwin(page, /^Podpora C,/);
  await wybierzPodpore(page, 'utwierdzenie');
  const bez = await zapisana(page, serwer);
  if (!telefon(page)) await otworzWidok(page, 'Wykresy');
  await otworzGrupe(page, 'Długość i podpory');
  await dane(page).getByRole('button', { name: 'Dodaj: Przegub' }).click();
  await expect(rodzajPrzegubu(page)).toBeVisible();
  let ostatnia: Projekt = bez;
  for (const rodzaj of Object.keys(RODZAJE_PRZEGUBOW) as IdRodzajuPrzegubu[]) {
    await rozwin(page, /^Przegub 1,/);
    await rodzajPrzegubu(page).getByRole('button', { name: RODZAJE_PRZEGUBOW[rodzaj].nazwa, exact: true }).click();
    const x = Number((await page.getByRole('textbox', { name: 'Położenie przegubu 1, m' }).inputValue()).replace(',', '.'));
    ostatnia = { ...bez, belka: { ...bez.belka, przeguby: [{ id: '1', x, zwalnia: RODZAJE_PRZEGUBOW[rodzaj].zwalnia }] } };
    await wykresyPokazuja(page, ostatnia);
  }
  expect((await zapisana(page, serwer)).belka).toEqual(ostatnia.belka);
  await page.reload();
  await otworzWidok(page, 'Wykresy');
  await wykresyPokazuja(page, ostatnia);
  await rozwin(page, /^Przegub 1,/);
  await dane(page).getByRole('button', { name: 'Usuń przegub' }).click();
  await expect(dane(page).getByRole('button', { name: /^Przegub 1,/ })).toHaveCount(0);
  await wykresyPokazuja(page, bez);
  await page.getByRole('button', { name: /^Cofnij/ }).click();
  await wykresyPokazuja(page, ostatnia);
});

test('przegub przeciąga się na bryle i na schemacie, a jedno przeciągnięcie to jeden krok cofania', async ({ page }) => {
  await trzyPodpory(page);
  await dane(page).getByRole('button', { name: 'Dodaj: Przegub' }).click();
  await zamknijGrupe(page);
  const przegub = page.getByRole('slider', { name: /^Przegub 1/ });
  for (const widok of ['3D', 'Wykresy'] as const) {
    await otworzWidok(page, widok);
    if (widok === '3D') {
      // Etykieta jest na stronie, zanim bryła się wczyta. Chwycić da się ją dopiero wtedy, gdy stoi na niej też uchwyt przekroju.
      await expect(page.getByRole('slider', { name: 'Miejsce przekroju' })).toBeVisible();
      // Etykieta na bryle pokazuje się dopiero po wskazaniu albo z fokusem.
      await przegub.focus();
    }
    const przed = Number(await przegub.getAttribute('aria-valuenow'));
    await przeciagnij(page, przegub, telefon(page) ? 30 : 60, 0);
    await expect(przegub).not.toHaveAttribute('aria-valuenow', String(przed));
    expect(Number(await przegub.getAttribute('aria-valuenow'))).toBeGreaterThan(przed);
    await page.getByRole('button', { name: /^Cofnij/ }).click();
    await expect(przegub).toHaveAttribute('aria-valuenow', String(przed));
  }
});

test('przegub da się postawić, przesunąć i usunąć samą klawiaturą, na schemacie i na bryle', async ({ page }) => {
  await trzyPodpory(page);
  await zamknijGrupe(page);
  for (const widok of ['Wykresy', '3D'] as const) {
    await otworzWidok(page, widok);
    const start = widok === 'Wykresy' ? page.getByRole('slider', { name: /^Podpora A/ }) : page.getByRole('group', { name: 'Belka w trzech wymiarach' });
    // Bryła słucha klawiszy od chwili, w której stoi na niej uchwyt przekroju.
    if (widok === '3D') await expect(page.getByRole('slider', { name: 'Miejsce przekroju' })).toBeVisible();
    await start.focus();
    await page.keyboard.press('g');
    const przegub = page.getByRole('slider', { name: /^Przegub 1/ });
    await expect(przegub).toHaveCount(1);
    await przegub.focus();
    const x = Number(await przegub.getAttribute('aria-valuenow'));
    await page.keyboard.press('ArrowRight');
    await expect(przegub).toHaveAttribute('aria-valuenow', String(Math.round((x + 0.05) * 100) / 100));
    await page.keyboard.press('Delete');
    await expect(przegub).toHaveCount(0);
  }
});

test('rodzaj podpory wybiera się klawiaturą, a cofnięcie wraca do poprzedniego', async ({ page }) => {
  await page.goto('/');
  await rozwin(page, /^Podpora B,/);
  const [przesuwna, utwierdzenie] = ['Przegubowa przesuwna', 'Utwierdzenie'].map((name) => rodzajPodpory(page).getByRole('button', { name, exact: true })) as [Locator, Locator];
  await expect(przesuwna).toHaveAttribute('aria-pressed', 'true');
  await przesuwna.focus();
  await page.keyboard.press('ArrowRight');
  await expect(utwierdzenie).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(utwierdzenie).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(przesuwna).toHaveAttribute('aria-pressed', 'true');
});

test('belka, która nie stoi, rusza się, a każdy przycisk z poprawką ją naprawia', async ({ page, serwer }) => {
  await page.goto('/');
  await otworzGrupe(page, 'Długość i podpory');
  await dane(page).getByRole('button', { name: 'Dodaj: Przegub' }).click();
  await zamknijGrupe(page);
  await expect(odpowiedz(page)).toHaveText('Nie da się policzyć');
  const alarm = page.getByRole('alert');
  await expect(alarm).toContainText('Belka obróci się pod obciążeniem.');
  await expect(alarm).not.toContainText('Układ jest geometrycznie zmienny');
  await alarm.getByRole('button', { name: 'Więcej o tym' }).click();
  await expect(alarm).toContainText('Układ jest geometrycznie zmienny: brakuje mu jednej więzi.');
  // Etykieta siły jedzie razem z belką.
  const sila = page.getByRole('slider', { name: 'Słup na belce, położenie' });
  const wysokosci = new Set<number>();
  await expect.poll(async () => wysokosci.add(Math.round((await sila.boundingBox())!.y)).size).toBeGreaterThan(3);
  await otworzWidok(page, 'Wykresy');
  const czesc = page.locator('[data-mechanizm] path').first();
  const ruchy = () => czesc.evaluate((e) => e.getAnimations().filter((a) => a.playState === 'running').length);
  expect(await ruchy()).toBe(1);
  await page.getByRole('button', { name: 'Zatrzymaj ruch' }).click();
  await expect.poll(ruchy).toBe(0);
  const poprawki = alarm.getByRole('button').filter({ hasNotText: /ruch|Więcej|Mniej/ });
  const ilePoprawek = await ile(poprawki, 2);
  for (let i = 0; i < ilePoprawek; i++) {
    await poprawki.nth(i).click();
    await expect(alarm).toHaveCount(0);
    expect(analizuj(await zapisana(page, serwer)).ok).toBe(true);
    await page.getByRole('button', { name: /^Cofnij/ }).click();
    await expect(odpowiedz(page)).toHaveText('Nie da się policzyć');
  }
});

test('w przewiniętej grupie zdanie i poprawki same wychodzą na widok, ale nie spod pola, w którym ktoś pisze', async ({ page }) => {
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 640 });
  await page.goto('/');
  await rozwin(page, /^Podpora B,/);
  await dane(page).getByRole('button', { name: 'Dodaj: Przegub' }).click();
  await expect(dane(page).getByRole('button', { name: 'Zatrzymaj ruch' })).toBeInViewport();
  await expect(dane(page).getByText('Belka obróci się pod obciążeniem.')).toBeInViewport();
});

test.describe('gdy system prosi o mniej ruchu', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('belka, która nie stoi, od razu stoi wychylona', async ({ page }) => {
    await page.goto('/');
    await otworzGrupe(page, 'Długość i podpory');
    await dane(page).getByRole('button', { name: 'Dodaj: Przegub' }).click();
    await zamknijGrupe(page);
    await otworzWidok(page, 'Wykresy');
    const czesc = page.locator('[data-mechanizm] path').first();
    await expect(czesc).toBeVisible();
    expect(await czesc.evaluate((e) => [e.getAnimations().length, getComputedStyle(e).transform !== 'none'])).toEqual([0, true]);
    await expect(page.getByRole('alert').getByRole('button', { name: 'Pokaż ruch' })).toBeVisible();
  });
});

test('sztywność ze słupa: rachunek podaje dwie wartości i wpisuje wybraną', async ({ page, serwer }) => {
  await page.goto('/');
  await rozwin(page, /^Podpora B,/);
  await wybierzPodpore(page, 'utwierdzenieSprezyste');
  await page.getByRole('button', { name: 'Policz ze słupa' }).click();
  await wpisz(page.getByRole('textbox', { name: 'Słup wzdłuż belki, mm' }), '400');
  await wpisz(page.getByRole('textbox', { name: 'Wysokość słupa, m' }), '3,5');
  // c = 4·E·I/h, a E z klasy C30/37 to 22·(38/10)^0,3 GPa.
  const c = (4 * 22e6 * 3.8 ** 0.3 * ((0.3 * 0.4 ** 3) / 12)) / 3.5;
  const wyniki = page.getByRole('group', { name: /^Sztywność z rachunku/ }).getByRole('button');
  await expect(wyniki).toHaveText([`Beton cały${pl(Number(c.toPrecision(3)), 0)}`, `Zarysowany${pl(Number((c / 2).toPrecision(3)), 0)}`]);
  await wyniki.nth(1).click();
  await expect(wyniki.nth(1)).toHaveAttribute('aria-pressed', 'true');
  expect((await zapisana(page, serwer)).belka.podpory[1]!.wiezy.obrot).toEqual({ sztywnosc: Number((c / 2).toPrecision(3)) });
});

test('w najwęższym pasku żadna nazwa podpory ani przegubu nie jest ucięta', async ({ page }) => {
  test.skip(telefon(page), 'Na telefonie pasek ma całą szerokość okna.');
  await trzyPodpory(page);
  await page.getByRole('separator', { name: 'Szerokość danych' }).press('Home');
  await dane(page).getByRole('button', { name: 'Dodaj: Przegub' }).click();
  await expect(rodzajPrzegubu(page).getByRole('button')).toHaveCount(4);
  const uciete = (grupa: Locator) => odczytaj(grupa.getByRole('button'), (e) => e.filter((b) => b.scrollWidth > b.clientWidth + 1 || [...b.querySelectorAll('span')].some((s) => getComputedStyle(s).textOverflow === 'ellipsis')).map((b) => b.textContent));
  expect(await uciete(rodzajPrzegubu(page))).toEqual([]);
  await rozwin(page, /^Podpora B,/);
  await page.getByRole('button', { name: 'Rzadsze podpory' }).click();
  await expect(rodzajPodpory(page).getByRole('button')).toHaveCount(7);
  expect(await uciete(rodzajPodpory(page))).toEqual([]);
});

test('belka Gerbera otwiera się z galerii i od razu jest policzona', async ({ page }) => {
  await page.goto('/');
  await zMenu(page, 'Przykładowe belki');
  const belka = page.getByRole('button', { name: /Belka Gerbera/ });
  // Palec najpierw widzi opis, a otwiera przyciskiem w nim.
  if (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) {
    // Kliknięcie menu zostawia wskaźnik myszy nad listą, a ten otwierałby opis innej belki.
    await page.mouse.move(0, 0);
    await belka.tap();
    await page.getByRole('button', { name: 'Otwórz belkę' }).tap();
  } else await belka.click();
  await expect(odpowiedz(page)).toHaveText(/^Belka wytrzyma, zapas \d+%/);
  await expect(page.getByRole('slider', { name: /^Przegub \d/ })).toHaveCount(2);
});
