// Ein Halt eines Zugs im aktuellen Plan: wie sich die erwartete Verspätung dort über die Runden entwickelt hat.
// Von der Reise aus öffnet er sich als Blatt (siehe @blatt); direkt aufgerufen oder neu geladen steht er als volle Seite.
import {redirect} from 'next/navigation';
import Auffrischen from '../../../../../auffrischen.js';
import {Kopf, Leiste} from '../../../../../rahmen.js';
import HaltInhalt, {haltDaten} from './inhalt.js';

export const dynamic = 'force-dynamic';

export default async function Halt({params, searchParams}) {
	const {id, i, j} = await params;
	const {alle} = await searchParams;
	const {reise, h} = await haltDaten(id, i, j);
	if (!reise) redirect('/reisen');
	if (!h) redirect(`/reise/${id}`);

	return (
		<>
			<Auffrischen />
			<Kopf titel={h.name} zurueck={{href: `/reise/${id}`, label: 'Zurück zur Reise'}} />
			<HaltInhalt id={id} i={i} j={j} alle={alle} />
			<Leiste aktiv="reisen" />
		</>
	);
}
