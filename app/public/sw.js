// Empfängt Push-Nachrichten und zeigt sie an. Sonst tut dieser Service Worker nichts: kein Zwischenspeicher.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
	let n = {};
	try { n = e.data.json(); } catch { n = {titel: 'Weichenlotse', text: e.data ? e.data.text() : ''}; }
	e.waitUntil(self.registration.showNotification(n.titel || 'Weichenlotse', {
		body: n.text || '', tag: n.kennung, icon: '/icon-192.png', badge: '/icon-192.png', data: {adresse: n.adresse || '/'},
	}));
});

self.addEventListener('notificationclick', (e) => {
	e.notification.close();
	const ziel = new URL(e.notification.data?.adresse || '/', self.location.origin).href;
	e.waitUntil((async () => {
		const fenster = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
		const offen = fenster.find((f) => 'focus' in f);
		if (offen) { await offen.focus(); if ('navigate' in offen) await offen.navigate(ziel).catch(() => null); return; }
		await self.clients.openWindow(ziel);
	})());
});
