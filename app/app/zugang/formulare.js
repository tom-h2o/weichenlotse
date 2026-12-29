'use client';
import {useState} from 'react';
import {kurzbefehlAktion} from '../aktionen.js';
import {Formular} from '../aktion.js';
import {Knopf} from '../knopf.js';
import Kopieren from '../kopieren.js';

export function Kurzbefehl() {
	const [stand, setStand] = useState(null);
	return (
		<Formular action={kurzbefehlAktion} fertig={setStand}>
			{stand?.code && (
				<>
					<p className="leise">Nur jetzt sichtbar. Im Kurzbefehl als Header „Authorization“ eintragen:</p>
					<p><code className="code">Bearer {stand.code}</code></p>
					<p><Kopieren text={`Bearer ${stand.code}`} /></p>
				</>
			)}
			<p><Knopf className={stand?.code ? 'zweit' : ''} warten="Wird erzeugt …">{stand?.code ? 'Noch einen neuen erzeugen' : 'Code erzeugen'}</Knopf></p>
		</Formular>
	);
}
