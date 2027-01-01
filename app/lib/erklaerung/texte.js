// Die Texte der Erklärung „So funktioniert’s“. Was die App über die Beispielreise sagt (Satz, Umstieg, Zugbindung,
// Rückfrage, Rückblick), kommt nicht von hier, sondern aus den echten Funktionen (szenen.js); hier stehen nur die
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
	// Beschriftungen in den Bildern, die auf den Seiten im JSX stehen: „Neue Reise“ (app/neu) und die Tendenz
	// (app/reise/[id]/page.js). Was am Ticket steht, kommt wie auf der Reiseseite aus ticketAnsicht.
	bild: {
		neueReise: 'Neue Reise',
		tendenz: {wächst: 'Verspätung steigt', schrumpft: 'Verspätung sinkt'},
	},
	// Der Schalter der Reiseseite (app/schalter.js), dort im JSX.
	schalter: {
		titel: 'Bahn hat Zugbindung aufgehoben',
	},
	abschluss: {
		kurzbefehl: {text: 'Kurzbefehl einrichten', href: '/kurzbefehl'},
		reisen: {text: 'Zu den Reisen', href: '/reisen'},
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
const umstiegSatz = (z) => `Umstieg in ${z.ort}: ${z.bild.sprich}.`;
const umstiegeVon = (zeilen) => zeilen.filter((z) => z.art === 'umstieg');
const verbindungSatz = ({zeile: z}) => `${[z.titel, z.dann].filter(Boolean).join(', ')}, an ${z.an}`;
export const SPRECHER = {
	anlegen: ({zuege, zeilen}) => [
		'Im DB Navigator die Verbindung teilen, Weichenlotse wählen und „Reise anlegen“ tippen.',
		...zuege.flatMap((z, i) => [`${z.zug} ${z.von} ${z.ab} bis ${z.nach} ${z.an}.`, ...umstiegeVon(zeilen).slice(i, i + 1).map(umstiegSatz)]),
	].join(' '),
	unterwegs: ({ansicht: {satz: rat, ankunft, zeilen}}) => [
		satz(rat), `Ankunft ${ankunft.zeit} in ${ankunft.ort}, ${ankunft.neben}.`, ...umstiegeVon(zeilen).map(umstiegSatz),
	].join(' '),
	verspaetung: ({stufen, push}) => [
		...stufen.map((s) => `${s.zug} +${s.versp} min laut ${s.quelle}: ${umstiegeVon(s.ansicht.zeilen).map(umstiegSatz).join(' ').replace(': ', ' ')}`),
		`Meldung: ${satz(push.titel)} ${satz(push.text)}`,
	].join(' '),
	alternativen: ({vorher, nachher, beste}) => [
		satz(vorher.ticket.zeile),
		...vorher.verbindungen.map((v) => `${verbindungSatz(v)}: ${[v.zeile.unter.split(', ')[0], v.zeile.hinweis?.text].filter(Boolean).join(', ')}.`),
		`${ERKLAERUNG_TEXTE.schalter.titel}: eingeschaltet.`,
		satz(nachher.ticket.zeile),
		`${beste.knopf}: ${verbindungSatz(nachher.verbindungen[0])}.`,
	].join(' '),
	rueckfrage: ({frage, knoepfe, antwort}) => `${frage.text} ${satz(frage.kontext)} Antwort: ${knoepfe.ja}. ${satz(antwort)}`,
	rueckblick: ({satz: s}) => satz(s),
};
