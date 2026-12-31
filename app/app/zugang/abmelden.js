'use client';
import {useState} from 'react';
import {abmelden} from '../../lib/zugang-browser.js';
import {namenVergessen} from '../namemerken.js';

export function Abmelden() {
	const [stand, setStand] = useState(null);
	const los = async () => {
		setStand('laeuft');
		try {
			await abmelden();
			namenVergessen();
		} catch { setStand('fehler'); }
	};
	return (
		<div className="trenner">
			{stand === 'fehler' && <p className="karte fehler" role="alert">Das Abmelden hat nicht geklappt. Du bist noch angemeldet.</p>}
			<p className="leise">Meldet diesen Browser von allen 040labs-Apps ab.</p>
			<button type="button" className="zweit" disabled={stand === 'laeuft'} onClick={los}>Abmelden</button>
		</div>
	);
}
