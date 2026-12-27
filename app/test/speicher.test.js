// Läuft gegen eine Datenbank im Arbeitsspeicher (PGlite).
process.env.PGLITE = 'speicher';
delete process.env.DATABASE_URL;
const {test} = await import('node:test');
const assert = (await import('node:assert/strict')).default;
const s = await import('../lib/speicher.js');

const daten = {abschnitte: [{zug: 'ICE 1'}], ticket: {art: 'sparpreis'}};
const reise = (person) => s.reiseAnlegen({person, gelesenVon: 'parser', rohText: 'x', start: 'A', ziel: 'B',
	abfahrt: '2027-01-01T10:00:00Z', ankunft: '2027-01-01T12:00:00Z', daten});

test('Übersicht über Personen, Reisen und Einladungen', async () => {
	const eins = await reise('thomas');
	await reise('charlotte');
	await s.lageSpeichern(eins, 900, {ankunft: {}}, null);
	await s.zugangAnlegen('h1', 'charlotte', 'app');
	await s.einladungAnlegen('t1', 'peter', 'thomas', 7);

	const personen = await s.personenUebersicht();
	assert.deepEqual(personen.map((p) => [p.person, p.reisen]).sort(), [['charlotte', 1], ['peter', 0], ['thomas', 1]]);

	const reisen = await s.alleReisen();
	assert.equal(reisen.length, 2);
	assert.equal(reisen.find((r) => r.person === 'thomas').runden, 1);
	assert.equal(reisen.find((r) => r.person === 'charlotte').runden, 0);

	assert.deepEqual((await s.offeneEinladungen()).map((e) => [e.person, e.von]), [['peter', 'thomas']]);
	await s.einladungLoeschen('peter');
	assert.deepEqual(await s.offeneEinladungen(), []);
	assert.equal(await s.claudeGelesen(), 0);
});

test('Einstellung schreiben überschreibt und lässt sich löschen', async () => {
	await s.einstellungSchreiben('kurzbefehl', 'a');
	await s.einstellungSchreiben('kurzbefehl', 'b');
	assert.equal(await s.einstellung('kurzbefehl'), 'b');
	await s.einstellungLoeschen('kurzbefehl');
	assert.equal(await s.einstellung('kurzbefehl'), null);
});

test('Deutschland-Ticket je Person, Groß/Klein egal', async () => {
	assert.equal(await s.hatDeutschlandticket('charlotte'), false);
	await s.deutschlandticketSetzen('Charlotte', true);
	assert.equal(await s.hatDeutschlandticket('charlotte'), true);
	assert.equal(await s.hatDeutschlandticket('thomas'), false);
	await s.deutschlandticketSetzen('charlotte', false);
	assert.equal(await s.hatDeutschlandticket('charlotte'), false);
});

test('reiseAendern setzt Start, Ziel und Zeiten mit', async () => {
	const id = await reise('thomas');
	await s.reiseAendern(id, {spalten: {start: 'Z', ziel: 'F', abfahrt: '2027-01-01T09:30:00.000Z', ankunft: '2027-01-01T12:45:00.000Z'}});
	const r = await s.reiseLaden(id, 'thomas');
	assert.equal(r.start, 'Z');
	assert.equal(r.ziel, 'F');
	assert.equal(r.abfahrt, '2027-01-01T09:30:00.000Z');
	assert.equal(r.ankunft, '2027-01-01T12:45:00.000Z');
});

test('Antwort und Handschalter überstehen eine Runde, die ihren alten Zustand schreibt', async () => {
	const id = await reise('thomas');
	await s.reiseAendern(id, {zustand: {runde: 1, fragen: {k: {zug: 'RE 2'}}}});
	const amAnfang = (await s.reiseLaden(id, 'thomas')).zustand;
	// Während die Runde läuft, antwortet die Person und schaltet den Handschalter.
	await s.antwortSetzen(id, 'RE 2@x', 'nein');
	await s.handschalterSetzen(id, true);
	await s.reiseAendern(id, {zustand: {...amAnfang, runde: 2}});
	let z = (await s.reiseLaden(id, 'thomas')).zustand;
	assert.deepEqual(z.antworten, {'RE 2@x': 'nein'});
	assert.equal(z.handschalter, true);
	assert.equal(z.runde, 2);
	assert.deepEqual(z.fragen, {k: {zug: 'RE 2'}});
	// Weitere Antworten kommen dazu, Ausschalten bleibt aus.
	await s.antwortSetzen(id, 'RE 4@y', 'ja');
	await s.handschalterSetzen(id, false);
	await s.reiseAendern(id, {zustand: {...z, runde: 3, handschalter: true}});
	z = (await s.reiseLaden(id, 'thomas')).zustand;
	assert.deepEqual(z.antworten, {'RE 2@x': 'nein', 'RE 4@y': 'ja'});
	assert.equal(z.handschalter, false);
	assert.equal(z.runde, 3);
});

test('verlauf liefert den Plan ohne Halte, dazu aktuell und verpasst', async () => {
	const id = await reise('thomas');
	const plan = [{zug: 'ICE 1', halte: [{name: 'A'}], umstieg: {stufe: 'gefaehrdet', bahnhof: {name: 'C'}}}, {zug: 'RE 2', halte: [], umstieg: null}];
	await s.lageSpeichern(id, 100, {ankunft: {erwartet: 'x'}, aktuell: 0, verpasst: {bahnhof: 'C'}, plan}, null);
	const [v] = await s.verlauf(id);
	assert.equal(v.zug, 'ICE 1');
	assert.equal(v.aktuell, 0);
	assert.deepEqual(v.verpasst, {bahnhof: 'C'});
	assert.deepEqual(v.plan, [{zug: 'ICE 1', umstieg: {stufe: 'gefaehrdet', bahnhof: {name: 'C'}}}, {zug: 'RE 2', umstieg: null}]);
});

test('verlauf liefert die Alternativen ohne den Laufweg ihrer Züge; leere Liste bleibt leer', async () => {
	const id = await reise('thomas');
	const alt = [{id: 'o1', abschnitte: [{zug: 'RE 4', halte: [{name: 'A'}, {name: 'B'}]}]}, {id: 'o2'}];
	await s.lageSpeichern(id, 100, {ankunft: {}, aktuell: 0, plan: [], alternativen: alt}, null);
	await s.lageSpeichern(id, 100, {ankunft: {}, aktuell: 0, plan: [], alternativen: []}, null);
	const [v, w] = await s.verlauf(id);
	assert.deepEqual(v.alternativen, [{id: 'o1', abschnitte: [{zug: 'RE 4'}]}, {id: 'o2'}]);
	assert.deepEqual(w.alternativen, []);
});

test('reisenVon lädt die gespeicherten Suchen nicht mit', async () => {
	const id = await reise('suchende');
	await s.reiseAendern(id, {zustand: {suchen: {x: {verbindungen: [1, 2]}}, runde: 3}});
	const [r] = await s.reisenVon('suchende');
	assert.deepEqual(r.zustand, {runde: 3});
	assert.deepEqual((await s.reiseLaden(id)).zustand.suchen, {x: {verbindungen: [1, 2]}});
});

test('Reise löschen: eine fremde Person löscht weder Reise noch Verlauf noch Protokoll', async () => {
	const id = await reise('anna');
	await s.lageSpeichern(id, 1, {ankunft: {}}, null);
	await s.vermerken(id, 'gewählt', {});
	await s.reiseLoeschen(id, 'bob');
	assert.ok(await s.reiseLaden(id));
	assert.equal((await s.letzteLagen(id, 5)).length, 1);
	assert.equal((await s.protokollVon(id)).length, 1);
});

test('Reise löschen: die eigene geht mit Verlauf und Protokoll', async () => {
	const id = await reise('anna');
	await s.lageSpeichern(id, 1, {ankunft: {}}, null);
	await s.vermerken(id, 'gewählt', {});
	await s.reiseLoeschen(id, 'anna');
	assert.equal(await s.reiseLaden(id), undefined);
	assert.equal((await s.letzteLagen(id, 5)).length, 0);
	assert.equal((await s.protokollVon(id)).length, 0);
});

test('Antwort zurücknehmen lässt die anderen stehen', async () => {
	const id = await reise('thomas');
	await s.antwortSetzen(id, 'RE 2@x', 'ja');
	await s.antwortSetzen(id, 'RE 4@y', 'nein');
	const alteKopie = (await s.reiseLaden(id)).zustand;
	const fassung = await s.fassungVon(id);
	await s.antwortLoeschen(id, 'RE 2@x');
	assert.deepEqual((await s.reiseLaden(id)).zustand.antworten, {'RE 4@y': 'nein'});
	assert.equal(await s.fassungVon(id), fassung + 1);
	// Eine Runde, die mit der Kopie von vorher schreibt, holt die gelöschte Antwort nicht zurück.
	await s.reiseAendern(id, {zustand: alteKopie});
	assert.deepEqual((await s.reiseLaden(id)).zustand.antworten, {'RE 4@y': 'nein'});
	// Auch nach der letzten Antwort nicht.
	await s.antwortLoeschen(id, 'RE 4@y');
	await s.reiseAendern(id, {zustand: alteKopie});
	assert.deepEqual((await s.reiseLaden(id)).zustand.antworten, {});
});

test('Antwort zurücknehmen mit fest: in einem Schritt, nur an dieser Frage, der übrige Zustand bleibt', async () => {
	const id = await reise('thomas');
	const fragen = {'RE 4@y': {art: 'weiter', zug: 'RE 4'}, 'RE 2@x': {art: 'umstieg', zug: 'RE 2'}};
	await s.reiseAendern(id, {zustand: {fragen, suchen: {a: 1}}});
	await s.antwortSetzen(id, 'RE 4@y', 'nein');
	await s.antwortSetzen(id, 'RE 2@x', 'ja');
	const fassung = await s.fassungVon(id);
	await s.antwortLoeschen(id, 'RE 4@y', {fest: true});
	const z = (await s.reiseLaden(id)).zustand;
	assert.deepEqual(z.antworten, {'RE 2@x': 'ja'});
	assert.deepEqual(z.fragen, {...fragen, 'RE 4@y': {art: 'weiter', zug: 'RE 4', fest: true}});
	assert.deepEqual(z.suchen, {a: 1});
	assert.equal(await s.fassungVon(id), fassung + 1);
	// Eine Frage, die es nicht gibt, wird nicht angelegt.
	await s.antwortLoeschen(id, 'RE 9@z', {fest: true});
	assert.deepEqual((await s.reiseLaden(id)).zustand.fragen, z.fragen);
});

test('Erklärung: nur eine neue Person ohne Reisen sieht sie von selbst, und nur bis sie gemerkt ist', async () => {
	assert.equal(await s.erklaerungGesehen('neu'), null);
	assert.equal(await s.ersteErklaerung('neu'), true);
	await s.erklaerungMerken('neu');
	const erstmals = await s.erklaerungGesehen('neu');
	assert.ok(erstmals instanceof Date && !Number.isNaN(erstmals.getTime()));
	assert.equal(await s.ersteErklaerung('neu'), false);
	// Ein zweites Merken ändert nichts, auch nicht den Zeitpunkt.
	await new Promise((fertig) => setTimeout(fertig, 5));
	await s.erklaerungMerken('neu');
	assert.deepEqual(await s.erklaerungGesehen('neu'), erstmals);
	// Gilt je Person.
	assert.equal(await s.ersteErklaerung('andere'), true);
});

test('Erklärung: eine Person mit Reisen wird nicht umgeleitet, auch ohne Merker', async () => {
	await reise('bestand');
	assert.equal(await s.erklaerungGesehen('bestand'), null);
	assert.equal(await s.ersteErklaerung('bestand'), false);
});

test('Passkey: Eine Kennung, die einer anderen Person gehört, wird nicht überschrieben', async () => {
	assert.equal(await s.passkeyAnlegen('kennung', 'anna', 'schluessel-anna', 0, ''), true);
	assert.equal(await s.passkeyAnlegen('kennung', 'bob', 'schluessel-bob', 0, ''), false);
	assert.deepEqual(await s.passkeyLaden('kennung').then((p) => [p.person, p.schluessel]), ['anna', 'schluessel-anna']);
	assert.equal(await s.passkeyAnlegen('kennung', 'anna', 'schluessel-neu', 0, ''), true);
	assert.equal((await s.passkeyLaden('kennung')).schluessel, 'schluessel-neu');
});

test('Aufräumen: nur Rohdaten beendeter Reisen, nach 30 Tagen, einmal am Tag; die Lage bleibt', async () => {
	const sql = (text, werte) => globalThis.__pglite.query(text, werte).then((r) => r.rows);
	const mitRunde = async (status, tage) => {
		const id = await reise('aufraeumer');
		await s.reiseAendern(id, {status});
		await s.lageSpeichern(id, 1, {ankunft: {erwartet: 'x'}}, {laeufe: [1]});
		await sql(`update lagen set zeit = now() - make_interval(days => $2) where reise = $1`, [id, tage]);
		return id;
	};
	const alt = await mitRunde('beendet', 31), jung = await mitRunde('beendet', 29), offen = await mitRunde('bereit', 31);
	const roh = async (id) => (await sql(`select roh, lage from lagen where reise = $1`, [id]))[0];
	assert.equal(await s.rohdatenAufraeumen(), 1);
	assert.deepEqual(await roh(alt), {roh: null, lage: {ankunft: {erwartet: 'x'}}});
	assert.deepEqual((await roh(jung)).roh, {laeufe: [1]});
	assert.deepEqual((await roh(offen)).roh, {laeufe: [1]});
	const spaeter = await mitRunde('beendet', 40);
	assert.equal(await s.rohdatenAufraeumen(), 0, 'heute schon gelaufen');
	await s.einstellungSchreiben('aufgeraeumt', '2026-01-01');
	assert.equal(await s.rohdatenAufraeumen(), 1);
	assert.equal((await roh(spaeter)).roh, null);
});
