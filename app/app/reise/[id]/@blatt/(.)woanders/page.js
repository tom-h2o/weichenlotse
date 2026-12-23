// Inhalt von „Ich bin woanders“ im Blatt, derselbe wie auf der vollen Seite.
import WoandersInhalt from '../../woanders/inhalt.js';

export const dynamic = 'force-dynamic';
// Wie die volle Seite: Die Aktionen einer Korrektur laufen hier bis zu einer Minute.
export const maxDuration = 60;

export default async function WoandersImBlatt({params, searchParams}) {
	const {id} = await params;
	return <WoandersInhalt id={id} suche={await searchParams} imBlatt />;
}
