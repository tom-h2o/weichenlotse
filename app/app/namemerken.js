'use client';
// Merkt sich auf diesem Gerät, wie die Person heißt: für den Gruß, während die Anmeldung geprüft wird (anmelden/tor.js).
// Dort kennt der Server sie noch nicht. Beim Abmelden wird der Name wieder vergessen.
import {useEffect} from 'react';

export const NAME = 'weichenlotse:name';

export const namenVergessen = () => { try { localStorage.removeItem(NAME); } catch { /* kein Speicher, kein Name */ } };

export function NameMerken({name}) {
	useEffect(() => {
		try { localStorage.setItem(NAME, name); } catch { /* ohne Speicher grüßt die Tafel ohne Namen */ }
	}, [name]);
	return null;
}
