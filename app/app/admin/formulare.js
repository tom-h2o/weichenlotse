'use client';
import {useActionState, useState} from 'react';
import {kurzbefehlLinkAktion, pushProbeAktion} from '../aktionen.js';

export function LinkFormular({link}) {
	const [stand, los, laeuft] = useActionState(kurzbefehlLinkAktion, null);
	return (
		<form action={los}>
			<p><label htmlFor="link">iCloud-Link</label></p>
			<p><input id="link" name="link" type="url" inputMode="url" autoCapitalize="none" autoCorrect="off" defaultValue={link ?? ''} placeholder="https://www.icloud.com/shortcuts/…" /></p>
			{stand?.fehler && <p className="karte fehler">{stand.fehler}</p>}
			{stand?.ok && <p className="frueh" role="status">{stand.ok}</p>}
			<p><button disabled={laeuft}>Speichern</button></p>
			<p className="leise">Leeres Feld speichern entfernt den Link.</p>
		</form>
	);
}

export function ProbeKnopf() {
	const [meldung, setMeldung] = useState(null);
	const [laeuft, setLaeuft] = useState(false);
	const los = async () => {
		setLaeuft(true);
		const r = await pushProbeAktion().catch(() => null);
		setMeldung(!r ? 'Das hat nicht geklappt.' : r.gesendet ? `Probe an ${r.gesendet} von ${r.geraete} Gerät(en) unterwegs.` : r.geraete ? 'Kein Gerät hat die Probe angenommen.' : 'Für dich ist kein Gerät angemeldet. Benachrichtigungen erst unter Einstellungen einschalten.');
		setLaeuft(false);
	};
	return (
		<>
			<button type="button" className="zweit" disabled={laeuft} onClick={los}>{laeuft ? 'Sendet …' : 'Probe-Push an mich'}</button>
			{meldung && <p className="leise" role="status">{meldung}</p>}
		</>
	);
}
