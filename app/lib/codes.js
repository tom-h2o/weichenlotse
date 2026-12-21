// Zugangscodes: erzeugen, hashen und die fest in Vercel eingetragenen lesen. Ohne Next, damit es sich testen lässt.
import {createHash, randomBytes} from 'node:crypto';

const MIN_LAENGE = 16;
export const hash = (s) => createHash('sha256').update(String(s)).digest();
export const hex = (s) => hash(s).toString('hex');
export const neuerCode = () => randomBytes(24).toString('base64url');
export const langGenug = (code) => String(code || '').length >= MIN_LAENGE;

export function personen() {
	const liste = String(process.env.ZUGANGSCODES || '').split(',').map((e) => e.trim()).filter(Boolean).map((e) => {
		const i = e.indexOf(':');
		return {name: e.slice(0, i).trim(), code: e.slice(i + 1).trim()};
	});
	if (process.env.PRUEFCODE) liste.push({name: 'pruefer', code: process.env.PRUEFCODE.trim()});
	return liste.filter((p) => p.name && langGenug(p.code));
}
