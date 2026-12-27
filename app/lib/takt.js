// Der Takt rechnet mehrere Reisen nebeneinander, aber nicht alle auf einmal: Nacheinander kämen bei einer langsamen
// Quelle die letzten vor dem Zeitlimit nicht mehr dran, und alle zugleich träfen Transitous und die Bahn auf einen Schlag.
export const RUNDEN_ZUGLEICH = 3;

// Ruft rechnen(reise) für jede Reise auf, höchstens zugleich viele nebeneinander, in der Reihenfolge der Liste.
// Scheitert eine, laufen die anderen weiter.
export async function alleRechnen(reisen, rechnen, {zugleich = RUNDEN_ZUGLEICH} = {}) {
	const offen = [...reisen];
	const reihe = async () => {
		while (offen.length) {
			const reise = offen.shift();
			try {
				await rechnen(reise);
			} catch (e) {
				console.error(`Runde ${reise.id} fehlgeschlagen`, e);
			}
		}
	};
	await Promise.all(Array.from({length: Math.min(zugleich, offen.length)}, reihe));
}
