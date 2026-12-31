'use client';
// Die große Ankunftszeit auf Blättern. Ändert sich die Zeit, während die Seite offen ist, blättern die Ziffern, die sich
// ändern, vorwärts bis zur neuen (lib/fallblatt.js). Beim ersten Bild blättert nichts. VoiceOver liest die Zeit als einen Text.
import {useEffect, useRef, useState} from 'react';
import {BLATT_MS, blattFolge, blattPlan} from '../lib/fallblatt.js';

const ruhig = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Ein Blatt. In Ruhe steht nur die Ziffer da. Solange eines fällt, liegen vier Hälften übereinander: die neue obere und die
// alte untere fest, die alte obere klappt nach vorn weg, die neue untere klappt herunter.
function Blatt({ziel, verzug}) {
	const [bild, setBild] = useState({steht: ziel, klappt: null});
	const steht = useRef(ziel);
	const warten = useRef(verzug);
	warten.current = verzug;
	useEffect(() => {
		if (steht.current === ziel) return undefined;
		const folge = ruhig() ? [] : blattFolge(steht.current, ziel);
		if (!folge.length) {
			steht.current = ziel;
			setBild({steht: ziel, klappt: null});
			return undefined;
		}
		let i = 0, uhr;
		const weiter = () => {
			if (i > 0) steht.current = folge[i - 1];
			if (i === folge.length) return setBild({steht: steht.current, klappt: null});
			setBild({steht: steht.current, klappt: folge[i++]});
			uhr = setTimeout(weiter, BLATT_MS);
			return undefined;
		};
		// Kam die nächste Zeit mitten im Blättern, geht es von dem Blatt weiter, das gerade steht.
		setBild({steht: steht.current, klappt: null});
		uhr = setTimeout(weiter, warten.current);
		return () => clearTimeout(uhr);
	}, [ziel]);
	const {steht: alt, klappt: neu} = bild;
	if (neu == null) return <span className="fb-blatt"><span>{alt}</span></span>;
	return (
		<span className="fb-blatt">
			<span className="fb-halter">{neu}</span>
			<span className="fb-lage fb-oben">{neu}</span>
			<span className="fb-lage fb-unten">{alt}</span>
			<span key={`vorn${neu}`} className="fb-lage fb-oben fb-vorn">{alt}</span>
			<span key={`runter${neu}`} className="fb-lage fb-unten fb-runter">{neu}</span>
		</span>
	);
}

export function Fallblatt({zeit}) {
	// alt: die Zeit davor. Aus beiden ergibt sich, welche Ziffern blättern und in welchem Abstand.
	const [stand, setStand] = useState({alt: zeit, neu: zeit});
	if (zeit !== stand.neu) setStand({alt: stand.neu, neu: zeit});
	return (
		<>
			<span className="sr-only">{zeit}</span>
			<span className="fallblatt" aria-hidden="true" style={{'--blatt-ms': `${BLATT_MS}ms`}}>
				{blattPlan(stand.alt, zeit).map(({zeichen, verzug}, i) => (/\d/.test(zeichen)
					? <Blatt key={i} ziel={zeichen} verzug={verzug} />
					: <span key={i}>{zeichen}</span>))}
			</span>
		</>
	);
}
