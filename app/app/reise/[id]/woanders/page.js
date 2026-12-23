// „Ich bin woanders“: wo man wirklich ist, im Zug oder am Bahnhof. Von der Reise aus öffnet es sich als Blatt
// (siehe @blatt); direkt aufgerufen oder neu geladen steht es als volle Seite.
import {redirect} from 'next/navigation';
import {Kopf, Leiste} from '../../../rahmen.js';
import {woandersTexte} from '../../../../lib/deutung.js';
import WoandersInhalt, {woandersDaten} from './inhalt.js';

export const dynamic = 'force-dynamic';
// Eine Korrektur rechnet eine Runde, fragt live ab und rechnet noch eine Runde, zusammen höchstens KORREKTUR_GESAMT_MS
// (lib/woanders.js, korrekturZeit). Die Seite rendert nach einer Aktion noch in deren Anfrage. Sie selbst: eine
// Bahnhofssuche (messen) und Abrufe bis KORREKTUR_SEITE_FRIST_MS, mit fehler in der Adresse gar keine.
export const maxDuration = 60;

export default async function Woanders({params, searchParams}) {
	const {id} = await params;
	const {reise} = await woandersDaten(id);
	if (!reise) redirect('/');
	if (reise.status !== 'bereit') redirect(`/reise/${id}`);

	return (
		<>
			<Kopf titel={woandersTexte.titel} zurueck={{href: `/reise/${id}`, label: 'Zurück zur Reise'}} />
			<WoandersInhalt id={id} suche={await searchParams} />
			<Leiste aktiv="reisen" leise />
		</>
	);
}
