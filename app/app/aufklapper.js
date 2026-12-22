'use client';
// Aufklappbare Zeile. Ein echter Knopf statt <details>: Gemeldet: Der Tipp griff nicht immer (Ursache nicht nachgestellt).
// Der Zustand lebt hier und bleibt so auch beim minütlichen Auffrischen erhalten.
import {useId, useState} from 'react';
import {WeiterSymbol} from './rahmen.js';

export default function Aufklapper({titel, className, children}) {
	const [offen, setOffen] = useState(false);
	const id = useId();
	return (
		<div className={className}>
			<button type="button" className="aufklapper" aria-expanded={offen} aria-controls={id} onClick={() => setOffen((o) => !o)}>
				<WeiterSymbol />{titel}
			</button>
			{offen && <div id={id}>{children}</div>}
		</div>
	);
}
