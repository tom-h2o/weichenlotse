import {redirect} from 'next/navigation';
import {verlangt} from '../../../../lib/zugang.js';
import {reiseLaden, hatDeutschlandticket, letzteTicketart} from '../../../../lib/speicher.js';
import {Einstiege, Angehaengt} from '../anhaengen/einstiege.js';
import {ersterFernzug} from '../../../../lib/ticket.js';
import {gebuchteZuege} from '../../../../lib/anlegen.js';
import {uhr, tag} from '../../../../lib/zeit.js';
import {artText, dannFuss} from '../../../../lib/verkehr.js';
import {reiseTitel} from '../../../../lib/deutung.js';
import {ticketAktion} from '../../../aktionen.js';
import {ReiseLoeschen} from '../../../loeschen.js';
import {Kopf} from '../../../rahmen.js';
import {Formular} from '../../../aktion.js';

export const dynamic = 'force-dynamic';

export default async function Ticket({params}) {
	const person = await verlangt();
	const {id} = await params;
	const reise = await reiseLaden(id, person);
	if (!reise) redirect('/reisen');
	const fernzug = ersterFernzug(reise);
	const neu = reise.status === 'entwurf';
	const [dticket, letzte] = await Promise.all([hatDeutschlandticket(person), neu ? letzteTicketart(person, {fern: Boolean(fernzug)}) : null]);
	// Vorschlag für eine neue Reise: ohne Fernzug mit Deutschland-Ticket „Nur Nahverkehr“, sonst die Wahl vom letzten Mal.
	const art = !fernzug && neu && dticket ? 'nahverkehr' : letzte ?? reise.ticket.art;
	return (
		<>
			<Kopf titel={reiseTitel(reise.start, reise.ziel)} zurueck={{href: '/reisen', label: 'Zurück zu den Reisen'}} />
			<p className="leise">{tag(reise.abfahrt)}, {uhr(reise.abfahrt)} bis {uhr(reise.ankunft)}</p>
			{reise.gelesenVon === 'claude' && <p className="hinweis-kasten">Automatisch gelesen, bitte prüfen: Der Text hatte ein unbekanntes Format.</p>}
			{reise.abschnitte.some((a) => !a.tripId) && <p className="hinweis-kasten">Für mindestens einen Zug gibt es noch keine Fahrplandaten. Die App sucht ihn später erneut.</p>}
			<Formular action={ticketAktion.bind(null, id)}>
				<h2>Ticketart</h2>
				<div className="karte">
					<label className="wahl"><input type="radio" name="art" value="sparpreis" defaultChecked={art === 'sparpreis'} /><span><strong>Sparpreis</strong><br /><span className="leise">Zugbindung für Fernzüge, Regionalzüge davor und danach frei wählbar</span></span></label>
					<label className="wahl"><input type="radio" name="art" value="flexpreis" defaultChecked={art === 'flexpreis'} /><span><strong>Flexpreis</strong><br /><span className="leise">ohne Zugbindung</span></span></label>
					<label className="wahl"><input type="radio" name="art" value="nahverkehr" defaultChecked={art === 'nahverkehr'} disabled={Boolean(fernzug)} /><span><strong>Nur Nahverkehr</strong><br /><span className="leise">{fernzug
						? `geht hier nicht: ${fernzug.zug} ist ein Fernzug`
						: 'etwa Deutschland-Ticket: ohne Zugbindung, die App schlägt nie Fernzüge vor'}</span></span></label>
				</div>
				{/* Bei „Nur Nahverkehr“ blendet das Stylesheet die Auswahl aus: Das Ticket gilt für alle Züge. */}
				<div className="ticketzuege">
					<h2>Welche Züge stehen auf dem Ticket?</h2>
					<p className="leise einzug">Regionalzüge{fernzug ? ' vor und nach dem Fernzug' : ''} darfst du damit frei wählen, auch beim Sparpreis. Nimm den Haken nur weg, wo du ein anderes Ticket hast.</p>
					<div className="karte">
						{gebuchteZuege(reise).map((a, i) => a.angehaengt ? (
							<div className="wahl" key={i}>
								<input type="checkbox" disabled aria-label="angehängt, nicht auf dem Ticket" />
								<span>
									<strong>{a.zug}</strong><Angehaengt zug={a} dticket={dticket} ticketseite /><br />
									<span className="leise">{uhr(a.planAb)} {a.von.name} – {uhr(a.planAn)} {a.nach.name}{dannFuss(a)}</span>
								</span>
							</div>
						) : (
							<label className="wahl" key={i}>
								<input type="checkbox" name="zug" value={i} defaultChecked={a.aufTicket} />
								<span>
									<strong>{a.zug}</strong> <span className="leise">{artText(a)}</span><br />
									<span className="leise">{uhr(a.planAb)} {a.von.name} – {uhr(a.planAn)} {a.nach.name}</span>
								</span>
							</label>
						))}
					</div>
				</div>
				{/* Bleibt unten stehen, an der Stelle der Leiste: Die verdeckte hier sonst den Knopf. */}
				<p className="klebt"><button className="breit">Speichern und beobachten</button></p>
			</Formular>
			<h2>Fehlt ein Stück?</h2>
			<p className="leise einzug">Etwa vorn oder hinten mit dem Deutschland-Ticket. Bei Spar- und Flexpreis stehen angehängte Züge nicht auf dem Ticket.</p>
			<Einstiege reise={reise} />
			<ReiseLoeschen id={id} />
		</>
	);
}
