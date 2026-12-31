export const zWielkiej = (tekst: string): string => tekst.replace(/^[a-ząćęłńóśźż]/u, (litera) => litera.toUpperCase());
