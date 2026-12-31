'use client';
// Schaltet Push für dieses Gerät ein oder aus. Auf dem iPhone geht das nur in der App vom Home-Bildschirm.
import {useEffect, useState} from 'react';
import {pushSchluesselAktion, pushAnmeldenAktion, pushAbmeldenAktion, pushProbeAktion} from './aktionen.js';
import {ausfuehren} from '../lib/zugang-browser.js';

const alsBytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export function Benachrichtigungen() {
	const [stand, setStand] = useState('prueft');   // prueft | home | fehlt | aus | an | gesperrt
	const [meldung, setMeldung] = useState(null);
	const [laeuft, setLaeuft] = useState(false);

	useEffect(() => { (async () => {
		const alsApp = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
		const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
		if (iphone && !alsApp) return setStand('home');
		if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return setStand('fehlt');
		if (Notification.permission === 'denied') return setStand('gesperrt');
		const reg = await navigator.serviceWorker.register('/sw.js');
		const abo = await reg.pushManager.getSubscription();
		// Das Gerät kann angemeldet sein, der Server es aber nicht für dieses Konto kennen, etwa nach einem Kontowechsel.
		if (abo) await ausfuehren(pushAnmeldenAktion, abo.toJSON()).catch(() => null);
		setStand(abo ? 'an' : 'aus');
	})().catch(() => setStand('fehlt')); }, []);

	const tun = async (was) => { setLaeuft(true); setMeldung(null); try { await was(); } catch (e) { setMeldung(e?.grund === 'abgemeldet' ? 'Du bist nicht mehr angemeldet. Lade die Seite neu und melde dich an.' : 'Das hat nicht geklappt. Bitte noch einmal versuchen.'); } setLaeuft(false); };

	const einschalten = () => tun(async () => {
		if (await Notification.requestPermission() !== 'granted') return setStand('gesperrt');
		const reg = await navigator.serviceWorker.ready;
		const abo = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: alsBytes(await ausfuehren(pushSchluesselAktion))});
		if (!(await ausfuehren(pushAnmeldenAktion, abo.toJSON())).ok) throw new Error('abgelehnt');
		setStand('an');
	});
	const ausschalten = () => tun(async () => {
		const abo = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
		if (abo) { await ausfuehren(pushAbmeldenAktion, abo.endpoint); await abo.unsubscribe(); }
		setStand('aus');
	});
	const probe = () => tun(async () => {
		const r = await ausfuehren(pushProbeAktion);
		setMeldung(r.gesendet ? 'Probe ist unterwegs. Sie kommt in wenigen Sekunden.' : 'Die Probe ließ sich nicht zustellen.');
	});

	if (stand === 'prueft') return <p className="leise">Wird geprüft …</p>;
	if (stand === 'home') return (
		<>
			<p><strong>Erst zum Home-Bildschirm hinzufügen.</strong> Auf dem iPhone gehen Benachrichtigungen nur in der App vom Home-Bildschirm:</p>
			<ol className="kb-liste">
				<li>In Safari unten auf <strong>Teilen</strong> tippen.</li>
				<li><strong>Zum Home-Bildschirm</strong> wählen und hinzufügen.</li>
				<li>Die App vom Home-Bildschirm öffnen und dort mit dem Passkey anmelden.</li>
				<li>Wieder hierher kommen: Einstellungen, dann Benachrichtigungen.</li>
			</ol>
		</>
	);
	if (stand === 'fehlt') return <p className="leise">Dieser Browser kann keine Benachrichtigungen.</p>;
	if (stand === 'gesperrt') return <p className="hinweis-kasten">Benachrichtigungen sind für diese App gesperrt. Freigeben in den Einstellungen des Geräts: erst Mitteilungen, dann Weichenlotse.</p>;
	return (
		<>
			{stand === 'an' && <p className="stark">Auf diesem Gerät eingeschaltet.</p>}
			{meldung && <p className="leise" role="status">{meldung}</p>}
			<p className="knoepfe">
				{stand === 'aus' && <button type="button" disabled={laeuft} onClick={einschalten}>Benachrichtigungen einschalten</button>}
				{stand === 'an' && <button type="button" disabled={laeuft} onClick={probe}>Probe schicken</button>}
				{stand === 'an' && <button type="button" className="zweit" disabled={laeuft} onClick={ausschalten}>Ausschalten</button>}
			</p>
		</>
	);
}
