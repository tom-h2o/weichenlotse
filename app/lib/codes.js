// Der Code für den Kurzbefehl: erzeugen und hashen.
import {createHash, randomBytes} from 'node:crypto';

const MIN_LAENGE = 16;
export const hash = (s) => createHash('sha256').update(String(s)).digest();
export const hex = (s) => hash(s).toString('hex');
export const neuerCode = () => randomBytes(24).toString('base64url');
export const langGenug = (code) => String(code || '').length >= MIN_LAENGE;
