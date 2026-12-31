/** Menu aplikacji. Skróty, które zna też strona, działają raz: strona odbiera klawisz pierwsza i menu już go nie dostaje. */
import { app, Menu, type MenuItemConstructorOptions } from 'electron';
import type { Polecenie } from '../../web/src/api/pulpit-umowa.ts';

export interface Dzialania {
  polecenie(p: Polecenie): void;
  otworzPlik(): void;
  otworzLinkZeSchowka(): void;
  dodajZInnejBazy(): void;
  pokazDane(): void;
}

export function ustawMenu(d: Dzialania): void {
  const mac = process.platform === 'darwin';
  const kreska: MenuItemConstructorOptions = { type: 'separator' };
  const doStrony = (label: string, p: Polecenie, accelerator?: string): MenuItemConstructorOptions => ({ id: p, label, click: () => d.polecenie(p), ...(accelerator ? { accelerator } : {}) });
  const oProgramie: MenuItemConstructorOptions = { label: 'O programie Strzemię', click: () => app.showAboutPanel() };

  const program: MenuItemConstructorOptions = {
    label: 'Strzemię',
    submenu: [
      oProgramie, kreska,
      { role: 'hide', label: 'Ukryj Strzemię' }, { role: 'hideOthers', label: 'Ukryj pozostałe' }, { role: 'unhide', label: 'Pokaż wszystkie' }, kreska,
      { role: 'quit', label: 'Zakończ Strzemię' },
    ],
  };
  const plik: MenuItemConstructorOptions = {
    label: '&Plik',
    submenu: [
      doStrony('Nowa belka', 'nowaBelka', 'CmdOrCtrl+N'),
      doStrony('Nowa konstrukcja…', 'nowaKonstrukcja', 'CmdOrCtrl+Shift+N'),
      kreska,
      doStrony('Projekty…', 'projekty', 'CmdOrCtrl+Shift+O'),
      doStrony('Przykładowe belki…', 'przyklady'),
      { id: 'otworzPlik', label: 'Otwórz plik…', accelerator: 'CmdOrCtrl+O', click: d.otworzPlik },
      { id: 'otworzLink', label: 'Otwórz link ze schowka', click: d.otworzLinkZeSchowka },
      kreska,
      doStrony('Zapisz do pliku…', 'zapiszDoPliku', 'CmdOrCtrl+Shift+S'),
      doStrony('Skopiuj link', 'skopiujLink'),
      kreska,
      doStrony('Notka z obliczeniami', 'notka'),
      doStrony('Zapisz jako PDF…', 'zapiszPdf'),
      doStrony('Drukuj…', 'drukuj', 'CmdOrCtrl+P'),
      kreska,
      { id: 'dodajZInnejBazy', label: 'Dodaj projekty z innej bazy…', click: d.dodajZInnejBazy },
      ...(mac ? [] : [kreska, { role: 'quit', label: 'Zakończ' } as const]),
    ],
  };
  const edycja: MenuItemConstructorOptions = {
    label: '&Edycja',
    submenu: [
      doStrony('Cofnij', 'cofnij', 'CmdOrCtrl+Z'), doStrony('Ponów', 'ponow', 'CmdOrCtrl+Shift+Z'), kreska,
      { role: 'cut', label: 'Wytnij' }, { role: 'copy', label: 'Kopiuj' }, { role: 'paste', label: 'Wklej' }, { role: 'selectAll', label: 'Zaznacz wszystko' },
    ],
  };
  const widok: MenuItemConstructorOptions = {
    label: '&Widok',
    submenu: [
      { role: 'zoomIn', label: 'Powiększ' }, { role: 'zoomIn', label: 'Powiększ', accelerator: 'CmdOrCtrl+=', visible: false }, { role: 'zoomOut', label: 'Pomniejsz' }, { role: 'resetZoom', label: 'Prawdziwy rozmiar' }, kreska,
      { role: 'togglefullscreen', label: 'Pełny ekran' },
      ...(app.isPackaged ? [] : [kreska, { role: 'toggleDevTools', label: 'Narzędzia programisty' } as const]),
    ],
  };
  const okno: MenuItemConstructorOptions = { role: 'windowMenu', label: 'Okno', submenu: [{ role: 'minimize', label: 'Zminimalizuj' }, { role: 'zoom', label: 'Zmień rozmiar' }, kreska, { role: 'close', label: 'Zamknij' }] };
  const pomoc: MenuItemConstructorOptions = {
    role: 'help',
    label: 'Pomo&c',
    submenu: [doStrony('Agent', 'agent'), doStrony('Dokładność programu', 'dokladnosc'), { id: 'pokazDane', label: 'Pokaż folder z danymi', click: d.pokazDane }, ...(mac ? [] : [kreska, oProgramie])],
  };
  Menu.setApplicationMenu(Menu.buildFromTemplate([...(mac ? [program] : []), plik, edycja, widok, ...(mac ? [okno] : []), pomoc]));
}

/** Menu pod prawym przyciskiem. Electron sam go nie ma, a bez niego nie da się wkleić liczby myszą. */
export function menuPola(params: Electron.ContextMenuParams): Menu | null {
  const { canCut, canCopy, canPaste } = params.editFlags;
  if (params.isEditable) {
    return Menu.buildFromTemplate([
      { role: 'cut', label: 'Wytnij', enabled: canCut }, { role: 'copy', label: 'Kopiuj', enabled: canCopy }, { role: 'paste', label: 'Wklej', enabled: canPaste },
      { type: 'separator' }, { role: 'selectAll', label: 'Zaznacz wszystko' },
    ]);
  }
  return params.selectionText.trim() === '' ? null : Menu.buildFromTemplate([{ role: 'copy', label: 'Kopiuj' }]);
}
