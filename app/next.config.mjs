// Nur eigene Quellen, nicht in fremde Seiten einbettbar. Next schreibt seine Startdaten als Skript in die Seite, deshalb
// 'unsafe-inline'; eval braucht nur der Entwicklungsserver.
// Die Pforte erneuert den Zugang im Hintergrund. PFORTE_URL gibt es nur lokal und in Tests.
const PFORTE = process.env.PFORTE_URL || 'https://login.040labs.de';
const CSP = [
	"default-src 'self'",
	`script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''}`,
	"style-src 'self' 'unsafe-inline'",
	"img-src 'self' data: blob:",
	`connect-src 'self' ${PFORTE}${process.env.NODE_ENV === 'development' ? ' ws:' : ''}`,
	"object-src 'none'",
	"base-uri 'self'",
	"form-action 'self'",
	"frame-ancestors 'none'",
].join('; ');

export default {
	// PGlite ist nur die lokale Testdatenbank und darf nicht mitgebündelt werden.
	serverExternalPackages: ['@electric-sql/pglite', 'web-push'],
	poweredByHeader: false,
	// Unter *.vercel.app gibt es keinen Login: Der Browser schickt den Zugang nur an *.040labs.de. Vorläufig (307), damit der
	// Rückweg offen bleibt. Die Schnittstellen bleiben erreichbar, für den Zeitgeber und ältere Kurzbefehle.
	redirects: async () => [{
		source: '/:pfad((?!api/).*)', has: [{type: 'host', value: 'weichenlotse.vercel.app'}],
		destination: 'https://weichenlotse.040labs.de/:pfad', permanent: false,
	}],
	headers: async () => [{
		source: '/:path*',
		headers: [
			{key: 'Content-Security-Policy', value: CSP},
			{key: 'X-Frame-Options', value: 'DENY'},
			{key: 'X-Content-Type-Options', value: 'nosniff'},
			// Adressen können den Text einer Reise tragen (/neu?text=…): Sie gehen nicht an andere Seiten.
			{key: 'Referrer-Policy', value: 'same-origin'},
			{key: 'Strict-Transport-Security', value: 'max-age=63072000'},
		],
	}],
};
