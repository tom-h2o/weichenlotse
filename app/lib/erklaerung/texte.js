// Die Texte der Erklärung „So funktioniert’s“. Was die App über die Beispielreise sagt (Kopf, Empfehlung, Zugbindung,
// Rückfrage, Vergleich), kommt nicht von hier, sondern aus den echten Funktionen (szenen.js); hier stehen nur die
// Worte der Erklärung selbst und die Sätze, die ein Screenreader je Szene vorliest.

const SCHRITTE = 6;
const satz = (text) => !text ? '' : /[.?!]$/.test(text) ? text : `${text}.`;

export const ERKLAERUNG_TEXTE = {
	seite: 'So funktioniert’s',
	szenen: {
		anlegen: {titel: 'Reise anlegen', untertitel: 'Einmal den Kurzbefehl einrichten – dann jede Verbindung aus dem DB Navigator teilen.'},
		unterwegs: {titel: 'Unterwegs', untertitel: 'Ein Blick genügt: ein klarer Satz, was zu tun ist.'},
		verspaetung: {titel: 'Verspätung', untertitel: 'Ehrlich, mit Trend – und woher die Angabe stammt.'},
		alternativen: {titel: 'Alternativen und Zugbindung', untertitel: 'Was du mit deinem Ticket fahren darfst.'},
		rueckfrage: {titel: 'Rückfrage', untertitel: 'Die App fragt nach, wenn die Daten nicht reichen.'},
		rueckblick: {titel: 'Rückblick', untertitel: 'Hinterher siehst du, ob sich das Umplanen gelohnt hat.'},
	},
	// Der DB Navigator, stilisiert: nur die Wörter, die man antippt.
	navigator: {teilen: 'Teilen', app: 'Weichenlotse', anlegen: 'Reise anlegen'},
	// Die Push-Meldung: Absender und Zeit über Titel und Text (die kommen aus lib/melden.js).
	push: {absender: 'Weichenlotse', wann: 'jetzt'},
	// Beschriftungen in den Bildern, wie die App sie zeigt: Seite „Neue Reise“ (app/neu), Reiseseite (app/reise/[id]),
	// Umstieg und „pünktlich“ (app/teile.js), „live“ (Startseite), „min Puffer“ (lib/deutung.js).
	bild: {
		neueReise: 'Neue Reise',
		ankunft: (ziel) => `Ankunft ${ziel}`,
		live: 'live',
		puenktlich: 'pünktlich',
		plan: 'Aktueller Plan',
		ab: 'ab',
		an: 'an',
		umstieg: 'Umstieg',
		min: 'min',
		tendenz: {wächst: 'Verspätung steigt', schrumpft: 'Verspätung sinkt'},
		// Alternativen und Ticket (app/reise/[id]/page.js): Gruppen, Weg einer Karte, Ticket mit aufgehobener Zugbindung.
		aussteigen: (halt) => `Aussteigen in ${halt}`,
		dann: ', dann ',
		fernzuegeFrei: 'Fernzüge frei',
		// Neben dem Zugnamen im aktuellen Plan, solange man darin sitzt.
		unterwegs: 'unterwegs',
	},
	// Der Schalter der Reiseseite (app/schalter.js, Bitte aus app/reise/[id]/page.js), dort im JSX.
	schalter: {
		titel: 'Bahn hat Zugbindung aufgehoben',
		bitte: 'Einschalten, wenn der DB Navigator bei deiner Verbindung „Zugbindung aufgehoben“ zeigt.',
	},
	// Die Zahl, die in Szene 6 hochzählt; min aus dem Vergleich (diffMin < 0: früher).
	frueher: (min) => `${min} min früher`,
	abschluss: {
		kurzbefehl: {text: 'Kurzbefehl einrichten', href: '/kurzbefehl'},
		reisen: {text: 'Zu den Reisen', href: '/'},
		nochmal: {text: 'Nochmal ansehen'},
	},
	steuerung: {
		schliessen: 'Schließen',
		pause: 'Pause',
		// Die Tipp-Zonen links und rechts, für VoiceOver und Tastatur.
		zurueck: 'Zurück',
		weiter: 'Weiter',
		schritt: (n) => `Schritt ${n} von ${SCHRITTE}`,
		// Was der Screenreader beim Szenenwechsel ansagt, und auf der Abschlusskarte.
		ansage: (n, titel) => `Schritt ${n} von ${SCHRITTE}: ${titel}`,
		ende: 'Ende der Erklärung',
	},
};

// Was VoiceOver je Szene vorliest: aus den errechneten Werten der Szene.
export const SPRECHER = {
	anlegen: ({zuege, umstiege}) => [
		'Im DB Navigator die Verbindung teilen, Weichenlotse wählen und „Reise anlegen“ tippen.',
		...zuege.map((z, i) => `${z.zug} ${z.von} ${z.ab} bis ${z.nach} ${z.an}.${umstiege[i] ? ` Umstieg: ${umstiege[i].text}, ${umstiege[i].wort}.` : ''}`),
	].join(' '),
	unterwegs: ({seite}) => `${satz(seite.kopf.text)} ${satz(seite.empfehlung)}`,
	verspaetung: ({stufen, push}) => [
		...stufen.map((s) => `${s.zug} +${s.versp} min laut ${s.quelle}: Umstieg ${s.umstieg.text}, ${s.umstieg.wort}.`),
		`Meldung: ${satz(push.titel)} ${satz(push.text)}`,
	].join(' '),
	alternativen: ({vorher, nachher, beste}) => [
		satz(vorher.ticket.zeile),
		...vorher.alternativen.map((k) => `${k.zuege}, ${k.an}${k.grund ? `: ${k.grund}` : ''}.`),
		`${ERKLAERUNG_TEXTE.schalter.titel}: eingeschaltet.`,
		satz(nachher.ticket.zeile),
		`Beste Wahl: ${beste.zuege}, ${beste.an}. ${beste.knopf.text}.`,
	].join(' '),
	rueckfrage: ({frage, knoepfe, antwort}) => `${frage.text} ${satz(frage.kontext)} Antwort: ${knoepfe.ja}. ${satz(antwort)}`,
	rueckblick: ({gebucht}) => gebucht.ergebnis.zeilen.map((z) => satz(z.text)).join(' '),
};
