export const liczbaZTekstu = (tekst: string): number => Number(tekst.replaceAll(/\s/g, '').replace(',', '.').replace('−', '-'));
