// Ersatz für next/* in den Tests der Aktionen und Schnittstellen: Umleitungen werfen, after läuft gleich.
// Vor dem Import der Aktionen laden. Angemeldet wird mit anmelden(id).
import {registerHooks} from 'node:module';

const zustand = globalThis.__next = {kopf: {}, danach: []};
export const kopf = zustand.kopf;
// Testnutzer von pforte-auth, unter localhost und mit passendem Origin. null: abgemeldet.
export const anmelden = (id, role = 'user') => {
	Object.assign(kopf, {host: 'localhost:3000', origin: 'http://localhost:3000'});
	process.env.PFORTE_TEST_USER = id ? JSON.stringify({id, name: `Name ${id}`, role}) : '';
};
// Wartet, bis alles fertig ist, was die Aktionen mit after angestoßen haben.
export const danachFertig = async () => { while (zustand.danach.length) await zustand.danach.shift(); };

const ERSATZ = {
	'next/navigation': `const weg = (ziel) => { throw Object.assign(new Error('Umleitung'), {ziel}); };
		export const redirect = weg; export const notFound = () => weg('404'); export const RedirectType = {push: 'push', replace: 'replace'};`,
	'next/cache': `export const revalidatePath = () => {};`,
	'next/headers': `export const headers = async () => new Headers(globalThis.__next.kopf);
		export const cookies = async () => ({get: (name) => {
			const wert = (globalThis.__next.kopf.cookie ?? '').split('; ').find((c) => c.startsWith(name + '='))?.slice(name.length + 1);
			return wert === undefined ? undefined : {name, value: decodeURIComponent(wert)};
		}, set: () => {}, delete: () => {}});`,
	'next/server': `export const after = (fn) => { globalThis.__next.danach.push(Promise.resolve().then(fn)); };`,
};
registerHooks({
	resolve: (name, kontext, weiter) => ERSATZ[name]
		? {url: `data:text/javascript,${encodeURIComponent(ERSATZ[name])}`, shortCircuit: true} : weiter(name, kontext),
});
