import {redirect} from 'next/navigation';
import {verlangt} from '../../../../lib/zugang.js';
import {reiseLaden} from '../../../../lib/speicher.js';
import {uhr, tag} from '../../../../lib/zeit.js';
import {ticketAktion, loeschenAktion} from '../../../aktionen.js';
import {Kopf, Leiste} from '../../../rahmen.js';

export const dynamic = 'force-dynamic';

export default async function Ticket({params}) {
	const person = await verlangt();
	const {id} = await params;
	const reise = await reiseLaden(id, person);
	if (!reise) redirect('/');
	return (
		<>
			<Kopf titel={`${reise.start} → ${reise.ziel}`} zurueck={{href: '/', label: 'Zurück zu den Reisen'}} />
			<p className="leise">{tag(reise.abfahrt)}, {uhr(reise.abfahrt)} bis {uhr(reise.ankunft)}</p>
			{reise.gelesenVon === 'claude' && <p className="karte warnung">Automatisch gelesen, bitte prüfen: Der Text hatte ein unbekanntes Format.</p>}
			{reise.abschnitte.some((a) => !a.tripId) && <p className="karte warnung">Für mindestens einen Zug gibt es noch keine Fahrplandaten. Die App sucht ihn später erneut.</p>}
			<form action={ticketAktion.bind(null, id)}>
				<h2>Welche Züge stehen auf dem Ticket?</h2>
				<div className="karte">
					{reise.abschnitte.map((a, i) => (
						<label className="wahl" key={i}>
							<input type="checkbox" name="zug" value={i} defaultChecked={a.aufTicket} />
							<span>
								<strong>{a.zug}</strong> <span className="leise">{a.fern ? 'Fernzug' : 'Regionalzug'}</span><br />
								<span className="leise">{uhr(a.planAb)} {a.von.name} → {uhr(a.planAn)} {a.nach.name}</span>
							</span>
						</label>
					))}
				</div>
				<h2>Ticketart</h2>
				<div className="karte">
					<label className="wahl"><input type="radio" name="art" value="sparpreis" defaultChecked={reise.ticket.art !== 'flexpreis'} /><span><strong>Sparpreis</strong><br /><span className="leise">mit Zugbindung</span></span></label>
					<label className="wahl"><input type="radio" name="art" value="flexpreis" defaultChecked={reise.ticket.art === 'flexpreis'} /><span><strong>Flexpreis</strong><br /><span className="leise">ohne Zugbindung</span></span></label>
				</div>
				<p><button>Speichern und beobachten</button></p>
			</form>
			<form action={loeschenAktion.bind(null, id)}><button className="zweit klein">Reise löschen</button></form>
			<Leiste aktiv="reisen" />
		</>
	);
}
