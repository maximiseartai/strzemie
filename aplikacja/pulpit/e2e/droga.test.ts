/** Droga studenta na nietkniętej paczce: otwiera, zmienia, zamyka, wraca, otwiera plik. */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, nazwaBelki, otworzObciazenia, projekt, test, wpiszSile, zacznijOdBelki } from './aplikacja.ts';
import { katalogProgramu, plikProgramu } from './paczka.ts';

test('belka zapisuje się sama i jest na miejscu po zamknięciu programu', async ({ otworz }) => {
  const pierwszy = await otworz();
  await zacznijOdBelki(pierwszy.okno);
  await wpiszSile(pierwszy.okno, '41');
  await expect(pierwszy.okno.getByText('Zapisano', { exact: true })).toBeAttached();
  await pierwszy.zamknij();

  const { okno, zamknij } = await otworz();
  await expect(await otworzObciazenia(okno)).toHaveValue(/^41/);
  await nazwaBelki(okno).click();
  await okno.getByRole('menuitem', { name: 'Projekty', exact: true }).click();
  await expect(okno.getByRole('dialog').getByRole('listitem')).toHaveCount(1);
  await zamknij();
});

test('zmiana sprzed zamknięcia nie ginie, choć zapis jeszcze nie ruszył', async ({ otworz }) => {
  const pierwszy = await otworz();
  await zacznijOdBelki(pierwszy.okno);
  await wpiszSile(pierwszy.okno, '43');
  await pierwszy.zamknij();

  const { okno, zamknij } = await otworz();
  await expect(await otworzObciazenia(okno)).toHaveValue(/^43/);
  await expect(okno.getByText('Zapisano', { exact: true })).toBeAttached();
  await zamknij();
});

test('po wyrwaniu wtyczki wraca ostatnia zapisana zmiana', async ({ otworz }) => {
  const pierwszy = await otworz();

  await zacznijOdBelki(pierwszy.okno);
  await wpiszSile(pierwszy.okno, '50');
  await expect(pierwszy.okno.getByText('Zapisano', { exact: true })).toBeAttached();
  await pierwszy.zamknij();

  const drugi = await otworz();

  const zapis = drugi.okno.waitForResponse((odpowiedz) => odpowiedz.request().method() === 'PUT' && odpowiedz.ok());

  await wpiszSile(drugi.okno, '51');
  await zapis;
  await drugi.wyrwijWtyczke();

  const trzeci = await otworz();

  await expect(await otworzObciazenia(trzeci.okno)).toHaveValue(/^51/u);
  await trzeci.zamknij();
});

test('drugie uruchomienie oddaje plik pierwszemu oknu i samo się kończy', async ({ otworz, miejsce }) => {
  const [jeden, dwa] = ['Z dwukliku', 'Z drugiego dwukliku'].map((nazwa) => ({ nazwa, plik: join(miejsce.dom, `${nazwa}.json`) }));
  for (const { nazwa, plik } of [jeden!, dwa!]) await writeFile(plik, JSON.stringify(projekt(nazwa)));

  const { okno, zamknij } = await otworz([jeden!.plik]);
  await expect(nazwaBelki(okno)).toHaveText(jeden!.nazwa);
  await expect(okno.getByText('Zapisano', { exact: true })).toBeAttached();

  const drugi = spawn(plikProgramu(katalogProgramu()), [dwa!.plik], { env: miejsce.env, stdio: 'ignore' });
  await once(drugi, 'exit');
  await expect(nazwaBelki(okno)).toHaveText(dwa!.nazwa);
  await zamknij();
});
