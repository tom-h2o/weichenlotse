'use client';
// Bahnhof eintippen, aus Vorschlägen wählen. Die Wahl landet in versteckten Feldern des Formulars.
// id: für das Label, wenn mehrere Felder auf einer Seite stehen. felder: Namen der Formularfelder; null lässt eins weg.
import {useEffect, useState} from 'react';
import {eigenerAbruf} from '../../../../lib/zugang-browser.js';

const FELDER = {text: 'text', halt: 'halt', name: 'name', ort: 'ort'};

export function HaltFeld({name = '', halt = '', ort = '', beschriftung, platzhalter = 'Bahnhof', id = 'halt-text', felder}) {
	const f = {...FELDER, ...felder};
	const [text, setText] = useState(name);
	const [wahl, setWahl] = useState(halt ? {id: halt, name, ort} : null);
	const [treffer, setTreffer] = useState([]);
	const [abgemeldet, setAbgemeldet] = useState(false);

	useEffect(() => {
		const q = text.trim();
		if (wahl?.name === text || q.length < 2) { setTreffer([]); return; }
		const abbruch = new AbortController();
		const warten = setTimeout(async () => {
			try {
				const antwort = await eigenerAbruf(`/api/halte?q=${encodeURIComponent(q)}`, {signal: abbruch.signal});
				setTreffer(antwort.ok ? await antwort.json() : []);
				setAbgemeldet(false);
			} catch (e) {
				// Sonst abgebrochen oder offline: keine Vorschläge.
				if (e?.grund === 'abgemeldet') setAbgemeldet(true);
			}
		}, 250);
		return () => { clearTimeout(warten); abbruch.abort(); };
	}, [text, wahl]);

	const waehlen = (t) => { setWahl(t); setText(t.name); setTreffer([]); };
	return (
		<div className="haltfeld">
			<label htmlFor={id} className="leise">{beschriftung}</label>
			<input id={id} name={f.text ?? undefined} autoComplete="off" value={text} placeholder={platzhalter}
				onChange={(e) => { setText(e.target.value); if (wahl && e.target.value !== wahl.name) setWahl(null); }} />
			{f.halt && <input type="hidden" name={f.halt} value={wahl?.id ?? ''} />}
			{f.name && <input type="hidden" name={f.name} value={wahl?.name ?? ''} />}
			{f.ort && <input type="hidden" name={f.ort} value={wahl?.ort ?? ''} />}
			{abgemeldet && <p className="leise" role="status">Keine Vorschläge: Du bist nicht mehr angemeldet. Lade die Seite neu und melde dich an.</p>}
			{treffer.length > 0 && (
				<ul className="vorschlaege" aria-label="Vorschläge">
					{treffer.map((t) => <li key={t.id}><button type="button" onClick={() => waehlen(t)}>{t.name}{t.stadt && <span className="leise">{t.stadt}</span>}</button></li>)}
				</ul>
			)}
		</div>
	);
}
