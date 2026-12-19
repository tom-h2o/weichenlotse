'use client';
// Laufender Strich am unteren Rand eines Links, solange die angetippte Ansicht lädt.
import {useLinkStatus} from 'next/link';

export function Wartet() {
	const {pending} = useLinkStatus();
	return <span className="wartet" data-an={pending ? '' : undefined} aria-hidden="true" />;
}
