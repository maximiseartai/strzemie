import type { SyntheticEvent } from 'react';

export const nieZDymka = ({ target, currentTarget }: SyntheticEvent): boolean => target instanceof Element && currentTarget.contains(target);
