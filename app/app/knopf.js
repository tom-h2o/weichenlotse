'use client';
// Absendeknopf eines Formulars mit Server Action: gesperrt, solange gespeichert wird. Haben mehrere Knöpfe eines
// Formulars denselben Namen, zeigt nur der angetippte den Wartetext.
import {useFormStatus} from 'react-dom';

export function Knopf({children, className, name, value, warten = 'Wird gespeichert …'}) {
	const {pending, data} = useFormStatus();
	const dieser = pending && (!name || data?.get(name) === value);
	return <button className={className} name={name} value={value} disabled={pending} aria-busy={dieser || undefined}>{dieser ? warten : children}</button>;
}
