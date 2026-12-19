// Nur für Admins: prüft beim Öffnen jede Quelle live, jede mit eigener Frist.
import Link from 'next/link';
import {verlangtAdmin} from '../../lib/zugang.js';
import {pruefen} from '../../lib/status.js';
import {uhr} from '../../lib/zeit.js';
import {Kopf, Leiste} from '../rahmen.js';
import {ProbeKnopf} from '../admin/formulare.js';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export default async function Status() {
	await verlangtAdmin();
	const ergebnisse = await pruefen();
	const probleme = ergebnisse.filter((e) => !e.ok).length;
	return (
		<>
			<Kopf titel="Status" zurueck={{href: '/admin', label: 'Zurück zu Admin'}} />
			<div className={`karte ankunft ${probleme ? 'unwahrscheinlich' : 'sicher'}`}>
				<div className="gross">{probleme ? `${probleme === 1 ? '1 Problem' : `${probleme} Probleme`}` : 'Alles in Ordnung'}</div>
				<div className="leise">Geprüft um {uhr(new Date())}</div>
			</div>
			<div className="karte">
				{ergebnisse.map((e) => (
					<div className="eintrag pruefung" key={e.name}>
						<span className={`punkt ${e.ok ? 'an' : 'aus'}`} aria-hidden="true" />
						<span>
							<strong>{e.name}</strong><span className="sr-only">{e.ok ? ': in Ordnung' : ': Problem'}</span>
							<span className={e.ok ? 'leise' : 'fehlertext'}>{e.text}</span>
						</span>
						<span className="leise ms">{e.ms} ms</span>
					</div>
				))}
			</div>
			<p style={{display: 'flex', gap: '.5rem', flexWrap: 'wrap', marginTop: '1rem'}}>
				<Link className="knopf" href="/status" prefetch={false}>Neu prüfen</Link>
				<ProbeKnopf />
			</p>
			<Leiste aktiv="einstellungen" />
		</>
	);
}
