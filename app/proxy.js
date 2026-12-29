// Erste Schranke vor jeder Seite. Jede Seite, Aktion und Schnittstelle prüft den Zugang außerdem selbst.
import {NextResponse} from 'next/server';
import {pruefeZugang, absage} from './lib/pforte.js';

export default async function proxy(anfrage) {
	const {pathname} = anfrage.nextUrl;
	const zugang = await pruefeZugang(anfrage);
	if (zugang.ok || pathname === '/anmelden') return NextResponse.next();

	// Aktionen prüfen selbst und antworten mit keinZugang. Eine Absage hier sähe im Browser wie ein Funkloch aus.
	if (anfrage.method === 'POST' && anfrage.headers.has('next-action')) return NextResponse.next();

	// Kein Redirect: Die Adresse bleibt stehen, und der Login führt genau dorthin zurück.
	if (anfrage.method === 'GET' && anfrage.headers.get('accept')?.includes('text/html')) {
		const antwort = NextResponse.rewrite(new URL('/anmelden', anfrage.url));
		// Der Zugangscode des früheren Logins gilt nicht mehr.
		if (anfrage.cookies.has('zugang')) antwort.cookies.delete('zugang');
		return antwort;
	}

	// Schnittstellen und Seitenwechsel in der App. Beim Seitenwechsel lädt Next daraufhin die ganze Seite.
	return absage(zugang);
}

// Ausgenommen: Dateien ohne Daten, /api/me (damit beginnt der Login) und was kein Browser aufruft: der Zeitgeber
// (/api/takt) und der Kurzbefehl (/api/reise), beide mit eigenem Geheimnis.
export const config = {
	matcher: ['/((?!_next/static/|_next/image$|api/me$|api/takt$|api/reise$|sw\\.js$|manifest\\.webmanifest$|icon\\.svg$|icon-192\\.png$|icon-512\\.png$|apple-icon\\.png$).*)'],
};
