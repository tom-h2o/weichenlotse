'use client';
// Lädt den Bildschirm jede Minute neu und sobald die App wieder in den Vordergrund kommt.
import {useEffect} from 'react';
import {useRouter} from 'next/navigation';

// Steht ein Blatt mit data-ohne-auffrischen offen (etwa „Ich bin woanders“, das beim Laden live sucht), wartet es.
export default function Auffrischen({sekunden = 60}) {
	const router = useRouter();
	useEffect(() => {
		const jetzt = () => document.visibilityState === 'visible' && !document.querySelector('dialog[data-ohne-auffrischen]');
		const takt = setInterval(() => { if (jetzt()) router.refresh(); }, sekunden * 1000);
		const sichtbar = () => { if (jetzt()) router.refresh(); };
		document.addEventListener('visibilitychange', sichtbar);
		return () => { clearInterval(takt); document.removeEventListener('visibilitychange', sichtbar); };
	}, [router, sekunden]);
	return null;
}
