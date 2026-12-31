/** To, co rama oddaje prętowi na jego końcach. W belce są to obciążenia, ale zmienia je tylko rama. */
const PRZEDROSTEK = 'z-ramy-';

export const idZRamy = (co: string): string => PRZEDROSTEK + co;

export const jestZRamy = ({ id }: { id: string }): boolean => id.startsWith(PRZEDROSTEK);
