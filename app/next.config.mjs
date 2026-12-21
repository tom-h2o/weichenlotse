// Nur eigene Quellen, nicht in fremde Seiten einbettbar. Next schreibt seine Startdaten als Skript in die Seite, deshalb
// 'unsafe-inline'; eval braucht nur der Entwicklungsserver.
const CSP = [
	"default-src 'self'",
	`script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''}`,
	"style-src 'self' 'unsafe-inline'",
	"img-src 'self' data: blob:",
	"object-src 'none'",
	"base-uri 'self'",
	"form-action 'self'",
	"frame-ancestors 'none'",
].join('; ');

export default {
	// PGlite ist nur die lokale Testdatenbank und darf nicht mitgebündelt werden.
	serverExternalPackages: ['@electric-sql/pglite', 'web-push'],
	poweredByHeader: false,
	headers: async () => [{
		source: '/:path*',
		headers: [
			{key: 'Content-Security-Policy', value: CSP},
			{key: 'X-Frame-Options', value: 'DENY'},
			{key: 'X-Content-Type-Options', value: 'nosniff'},
			// Einladungslinks tragen ihr Geheimnis in der Adresse: Sie geht nicht an andere Seiten.
			{key: 'Referrer-Policy', value: 'same-origin'},
			{key: 'Strict-Transport-Security', value: 'max-age=63072000'},
		],
	}],
};
