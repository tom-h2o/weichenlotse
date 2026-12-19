'use client';
// Lädt den Bildschirm jede Minute neu und sobald die App wieder in den Vordergrund kommt.
import {useEffect} from 'react';
import {useRouter} from 'next/navigation';

export default function Auffrischen({sekunden = 60}) {
	const router = useRouter();
	useEffect(() => {
		const takt = setInterval(() => { if (document.visibilityState === 'visible') router.refresh(); }, sekunden * 1000);
		const sichtbar = () => { if (document.visibilityState === 'visible') router.refresh(); };
		document.addEventListener('visibilitychange', sichtbar);
		return () => { clearInterval(takt); document.removeEventListener('visibilitychange', sichtbar); };
	}, [router, sekunden]);
	return null;
}
