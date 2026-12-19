'use client';
// Knöpfe für Passkeys. Das Gerät fragt selbst nach Face ID, Touch ID oder Gerätecode.
import {useState} from 'react';
import {startRegistration, startAuthentication} from '@simplewebauthn/browser';
import {passkeyAnlegenStart, passkeyAnlegenFertig, passkeyAnmeldenStart, passkeyAnmeldenFertig} from './aktionen.js';

const abgebrochen = (e) => e?.name === 'NotAllowedError' || e?.name === 'AbortError';

export function PasskeyAnlegen({vorhanden}) {
	const [stand, setStand] = useState(null);
	const los = async () => {
		setStand('laeuft');
		try {
			const antwort = await startRegistration({optionsJSON: await passkeyAnlegenStart()});
			setStand((await passkeyAnlegenFertig(antwort)).ok ? 'fertig' : 'fehler');
		} catch (e) {
			setStand(abgebrochen(e) ? null : e?.name === 'InvalidStateError' ? 'doppelt' : 'fehler');
		}
	};
	return (
		<>
			{stand === 'fertig' && <p className="karte">Passkey angelegt. Künftig genügt auf der Anmeldeseite „Mit Passkey anmelden“.</p>}
			{stand === 'doppelt' && <p className="karte">Auf diesem Gerät gibt es schon einen Passkey für dieses Konto.</p>}
			{stand === 'fehler' && <p className="karte fehler">Der Passkey ließ sich nicht anlegen. Bitte noch einmal versuchen.</p>}
			<p><button type="button" className={vorhanden ? 'zweit' : ''} disabled={stand === 'laeuft'} onClick={los}>{vorhanden ? 'Weiteren Passkey anlegen' : 'Passkey anlegen'}</button></p>
		</>
	);
}

export function PasskeyAnmelden() {
	const [stand, setStand] = useState(null);
	const los = async () => {
		setStand('laeuft');
		try {
			const antwort = await startAuthentication({optionsJSON: await passkeyAnmeldenStart()});
			if ((await passkeyAnmeldenFertig(antwort)).ok) window.location.assign('/');
			else setStand('fehler');
		} catch (e) {
			setStand(abgebrochen(e) ? null : 'fehler');
		}
	};
	return (
		<>
			{stand === 'fehler' && <p className="karte fehler">Die Anmeldung mit Passkey hat nicht geklappt.</p>}
			<p><button type="button" disabled={stand === 'laeuft'} onClick={los}>Mit Passkey anmelden</button></p>
		</>
	);
}
