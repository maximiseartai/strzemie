/** Jedyny most między programem a stroną. Strona dostaje trzy funkcje i nic z Electrona ani z Node. */
import { contextBridge, ipcRenderer } from 'electron';
import type { Pulpit, Wiadomosc } from '../../web/src/api/pulpit-umowa.ts';

contextBridge.exposeInMainWorld('pulpit', {
  sluchaj(odbierz) {
    ipcRenderer.removeAllListeners('pulpit');
    ipcRenderer.on('pulpit', (_zdarzenie, w: Wiadomosc) => odbierz(w));
    // Menu i pliki z systemu czekają, aż ktoś ich słucha.
    ipcRenderer.send('pulpit-slucha');
  },
  zapiszPdf: (nazwa) => ipcRenderer.invoke('pulpit-pdf', nazwa),
  zapisane: (wszystkoWBazie) => ipcRenderer.send('pulpit-zapisane', wszystkoWBazie),
} satisfies Pulpit);
