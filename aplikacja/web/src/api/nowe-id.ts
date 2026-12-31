const BAJTOW = 16;

export const idTakzeBezHttps = (): string => Array.from(crypto.getRandomValues(new Uint8Array(BAJTOW)), (b) => b.toString(16).padStart(2, '0')).join('');
