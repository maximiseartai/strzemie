const PRZEDROSTEK = 'z-ramy-';

export const idZRamy = (co: string): string => PRZEDROSTEK + co;

export const jestZRamy = ({ id }: { id: string }): boolean => id.startsWith(PRZEDROSTEK);
