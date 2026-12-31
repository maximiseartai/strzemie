import { daSieOtworzyc } from '@strzemie/edycja/rygiel';
import { daSieOtworzycSlup } from '@strzemie/edycja/slup';
import type { Uklad } from '@strzemie/uklady';

export const maCoBronic = (u: Uklad): boolean => u.prety.some((p) => daSieOtworzyc(u, p) || daSieOtworzycSlup(u, p));
