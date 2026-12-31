export const title = 'Otwieram belkę ze stropu, zmieniam ją, wracam i cofam';

const ile = (s) => Object.keys(s).length;
const ILE = ['bez zmian', 'jedna zmiana', 'dwie zmiany'];
const DO_PONOWIENIA = ['', ', jedna do ponowienia', ', dwie do ponowienia'];

export const state = ({ element, dok }) => `${element === '' ? 'Strop' : 'Belka otwarta'}: ${ILE[ile(dok.przed)]}${DO_PONOWIENIA[ile(dok.po)]}`;

export const group = ({ element }) => (element === '' ? 'Strop' : 'Belka');

export const colors = { Belka: 'teal', Strop: 'blue' };

const SLOWA = { Zmieniasz: 'zmieniasz', OtwieraszElement: 'otwierasz belkę', WracaszZElementu: 'wracasz', Cofasz: 'cofasz', Ponawiasz: 'ponawiasz' };

export const step = (akcja) => SLOWA[akcja];
