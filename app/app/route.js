// „/“ ist das Öffnen der App, kein Bildschirm: Wer unterwegs ist, landet gleich in seiner Reise, alle anderen in der
// Übersicht. Jeder Weg innerhalb der App führt nach /reisen und springt nicht.
// Eine Schnittstelle statt einer Seite: So steht die Umleitung fest, bevor etwas gezeichnet wird.
import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {verlangt} from '../lib/zugang.js';
import {reisenVon, letzteLagen} from '../lib/speicher.js';
import {beimOeffnen, zuLaden} from '../lib/start.js';
import {ZULETZT} from '../lib/zuletzt.js';

export const dynamic = 'force-dynamic';

export async function GET() {
	const person = await verlangt();
	let ziel = '/reisen';
	try {
		const jetzt = Date.now(), reisen = await reisenVon(person);
		const lagen = Object.fromEntries(await Promise.all(zuLaden(reisen, jetzt).map(async (id) => [id, (await letzteLagen(id, 1))[0] ?? null])));
		ziel = beimOeffnen(reisen, lagen, (await cookies()).get(ZULETZT)?.value ?? null, jetzt);
	} catch (e) {
		// Dann sagt die Übersicht, was nicht geht.
		console.error('oeffnen', String(e?.message || e));
	}
	redirect(ziel);
}
