'use client';
// Knopf, der einen Text in die Zwischenablage legt.
import {useState} from 'react';

export default function Kopieren({text, label = 'Kopieren'}) {
	const [fertig, setFertig] = useState(false);
	return <button type="button" className="zweit klein" onClick={async () => { await navigator.clipboard.writeText(text); setFertig(true); }}>{fertig ? 'Kopiert' : label}</button>;
}
