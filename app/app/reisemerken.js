'use client';
// Merkt sich auf diesem Gerät, welche Reise zuletzt offen war: Laufen mehrere, öffnet die App diese (app/route.js).
import {useEffect} from 'react';
import {ZULETZT} from '../lib/zuletzt.js';

const TAGE = 3;

export function ReiseMerken({id}) {
	useEffect(() => {
		document.cookie = `${ZULETZT}=${encodeURIComponent(id)}; path=/; max-age=${TAGE * 24 * 3600}; samesite=lax`;
	}, [id]);
	return null;
}
