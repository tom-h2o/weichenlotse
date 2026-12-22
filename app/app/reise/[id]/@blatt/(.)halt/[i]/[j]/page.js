// Inhalt des Halts im Blatt, derselbe wie auf der vollen Seite.
import HaltInhalt from '../../../../halt/[i]/[j]/inhalt.js';

export const dynamic = 'force-dynamic';

export default async function HaltImBlatt({params, searchParams}) {
	const {id, i, j} = await params;
	const {alle} = await searchParams;
	return <HaltInhalt id={id} i={i} j={j} alle={alle} imBlatt />;
}
