// Ablauf des Abspielers „So funktioniert’s“: welche Szene, ob sie von selbst weiterläuft, wie viel Zeit vergangen ist.
// Ein reiner Reducer ohne Uhr: Jedes Ereignis bringt die Zeit mit (jetzt, ms, im Abspieler performance.now()).
//
// zustand = {szene, laeuft, pausiert, versteckt, endbild, seit, vergangen}
//   szene      0–5 die Szenen, 6 die Abschlusskarte
//   laeuft     Szenen laufen von selbst weiter; false bei „Bewegung reduzieren“
//   pausiert   von der Person angehalten (Halten, Leertaste, Pause-Knopf)
//   versteckt  die Seite liegt im Hintergrund (visibilitychange)
//   endbild    die Szene wurde in der Pause betreten: Sie zeigt ihr Endbild. So sieht niemand in der Pause ein leeres
//              erstes Bild. Geht es weiter (fort), bleibt das Endbild stehen, die Uhr läuft von DAUER − ENDBILD_HALTEN_MS
//              an, dann kommt die nächste Szene (die wieder läuft). So beginnt nichts Gelesenes leer von vorn.
//   seit       Zeitpunkt, ab dem die Uhr der Szene läuft; null, solange sie steht
//   vergangen  Zeit der Szene bis seit
// Die Uhr läuft genau dann, wenn laeuft, nicht pausiert, nicht versteckt und eine Szene (nicht die Abschlusskarte) zu
// sehen ist, und erst nach dem Start (Ereignis 'ruhig' beim Einhängen: erst dann ist „Bewegung reduzieren“ bekannt).
//
// Ereignisse {typ, jetzt, dauer?, ruhig?}: weiter, zurueck, tick, pause, fort, neu, versteckt, sichtbar, ruhig (dauer: bei
// tick und fort statt DAUER_MS der Szene).

// Dauer je Szene in ms, nach der Menge an Bewegung: Anlegen, Unterwegs, Verspätung, Alternativen, Rückfrage, Rückblick.
export const DAUER_MS = [9000, 6000, 9000, 9000, 8500, 8000];
// So lange steht das Endbild noch, wenn es nach einer Pause weitergeht, bevor die nächste Szene kommt.
export const ENDBILD_HALTEN_MS = 2500;
export const SZENEN = DAUER_MS.length;
const ABSCHLUSS = SZENEN;

export const anfang = () => ({szene: 0, laeuft: true, pausiert: false, versteckt: false, endbild: false, seit: null, vergangen: 0});

const vergangen = (z, jetzt) => z.vergangen + (z.seit != null && jetzt != null ? jetzt - z.seit : 0);
const darfLaufen = (z) => z.laeuft && !z.pausiert && !z.versteckt && z.szene < ABSCHLUSS;
// Uhr anhalten: die gelaufene Zeit in vergangen übernehmen.
const anhalten = (z, jetzt) => z.seit == null ? z : {...z, vergangen: vergangen(z, jetzt), seit: null};
const starten = (z, jetzt) => ({...z, seit: darfLaufen(z) ? jetzt : null});
const zuSzene = (z, szene) => ({...z, szene, vergangen: 0, endbild: z.pausiert});

export function ablauf(zustand, ereignis) {
	const {typ, jetzt} = ereignis;
	if (typ === 'tick') {
		if (zustand.seit == null || vergangen(zustand, jetzt) < (ereignis.dauer ?? DAUER_MS[zustand.szene])) return zustand;
		return starten(zuSzene(zustand, zustand.szene + 1), jetzt);
	}
	const z = anhalten(zustand, jetzt);
	switch (typ) {
		case 'weiter': return zustand.szene === ABSCHLUSS ? zustand : starten(zuSzene(z, zustand.szene + 1), jetzt);
		case 'zurueck': return starten(zuSzene(z, Math.max(0, zustand.szene - 1)), jetzt);
		case 'neu': return starten({...zuSzene(z, 0), pausiert: false, endbild: false}, jetzt);
		case 'pause': return starten({...z, pausiert: true}, jetzt);
		case 'fort': {
			const dauer = ereignis.dauer ?? DAUER_MS[z.szene];
			return starten({...z, pausiert: false, ...(z.endbild && {vergangen: Math.max(z.vergangen, dauer - ENDBILD_HALTEN_MS)})}, jetzt);
		}
		case 'versteckt': return starten({...z, versteckt: true}, jetzt);
		case 'sichtbar': return starten({...z, versteckt: false}, jetzt);
		// Bewegung reduzieren an oder aus: Die Szene beginnt von vorn, in der neuen Art.
		case 'ruhig': return starten({...z, laeuft: !ereignis.ruhig, vergangen: 0}, jetzt);
		default: return zustand;
	}
}

// Füllung der sechs Segmente des Fortschrittsbalkens (0–1). Ohne Uhr (Bewegung reduzieren) steht die Szene ganz da,
// ihr Segment ist voll. Im Endbild steht es schon in der Pause dort, wo es beim Fortsetzen weitergeht (kein Sprung).
// Ohne jetzt (Rendern auf dem Server) zählt nur die schon vergangene Zeit.
export function fortschritt(zustand, jetzt) {
	const {szene} = zustand;
	const zeit = () => {
		const v = vergangen(zustand, jetzt);
		return zustand.endbild ? Math.max(v, DAUER_MS[szene] - ENDBILD_HALTEN_MS) : v;
	};
	return Array.from({length: SZENEN}, (_, i) => i < szene ? 1 : i > szene ? 0
		: !zustand.laeuft ? 1 : Math.min(1, zeit() / DAUER_MS[szene]));
}

// Wohin „Schließen“ führt: nur ein Pfad dieser App (/…), nie eine fremde Adresse (//host, /\host, http:…). Punkt-Segmente
// (auch %2e%2e) löst der Browser auf, aus /..//host würde //host: Darum zählt der aufgelöste Pfad.
const INTERN = 'http://intern.invalid';
export function zurueckPfad(wert) {
	if (typeof wert !== 'string' || !/^\/(?![/\\])/.test(wert) || /[\\\u0000-\u001f\u007f]/.test(wert)) return '/';
	const u = new URL(wert, INTERN);
	return u.origin === INTERN && !u.pathname.startsWith('//') ? u.pathname + u.search + u.hash : '/';
}
