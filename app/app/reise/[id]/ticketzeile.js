'use client';
// Die Ticketzeile zum Aufklappen. offen: ob sie von selbst offen dasteht (hinter dem Schalter wartet eine schnellere
// Verbindung). Danach gehört auf und zu der Person: Der Zustand lebt hier und bleibt beim Auffrischen jeder Minute und nach
// dem Umlegen des Handschalters stehen. Hinge open an der Lage, klappte die Zeile unter dem Finger zu, und der Fokus wäre weg.
import {useEffect, useState} from 'react';

export function TicketZeile({className, offen, kopf, children}) {
	const [auf, setAuf] = useState(offen);
	// Wird sie erst später offen gebraucht, geht sie auf. Zu macht sie nur die Person.
	useEffect(() => { if (offen) setAuf(true); }, [offen]);
	return (
		<details className={className} aria-label="Ticket" open={auf} onToggle={(e) => setAuf(e.currentTarget.open)}>
			<summary className="zeile-auf">{kopf}</summary>
			{children}
		</details>
	);
}
