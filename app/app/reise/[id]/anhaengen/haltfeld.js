'use client';
// Bahnhof eintippen, aus Vorschlägen wählen. Die Wahl landet in versteckten Feldern des Formulars.
import {useEffect, useState} from 'react';

export function HaltFeld({name = '', halt = '', ort = '', beschriftung}) {
	const [text, setText] = useState(name);
	const [wahl, setWahl] = useState(halt ? {id: halt, name, ort} : null);
	const [treffer, setTreffer] = useState([]);

	useEffect(() => {
		const q = text.trim();
		if (wahl?.name === text || q.length < 2) { setTreffer([]); return; }
		const abbruch = new AbortController();
		const warten = setTimeout(async () => {
			try {
				const antwort = await fetch(`/api/halte?q=${encodeURIComponent(q)}`, {signal: abbruch.signal});
				setTreffer(antwort.ok ? await antwort.json() : []);
			} catch { /* abgebrochen oder offline: keine Vorschläge */ }
		}, 250);
		return () => { clearTimeout(warten); abbruch.abort(); };
	}, [text, wahl]);

	const waehlen = (t) => { setWahl(t); setText(t.name); setTreffer([]); };
	return (
		<div className="haltfeld">
			<label htmlFor="halt-text" className="leise">{beschriftung}</label>
			<input id="halt-text" name="text" autoComplete="off" value={text} placeholder="Bahnhof"
				onChange={(e) => { setText(e.target.value); if (wahl && e.target.value !== wahl.name) setWahl(null); }} />
			<input type="hidden" name="halt" value={wahl?.id ?? ''} />
			<input type="hidden" name="name" value={wahl?.name ?? ''} />
			<input type="hidden" name="ort" value={wahl?.ort ?? ''} />
			{treffer.length > 0 && (
				<ul className="vorschlaege" aria-label="Vorschläge">
					{treffer.map((t) => <li key={t.id}><button type="button" onClick={() => waehlen(t)}>{t.name}</button></li>)}
				</ul>
			)}
		</div>
	);
}
