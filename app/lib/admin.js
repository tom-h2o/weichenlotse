// Admin ist, wessen Personenname in ADMIN steht (Komma-Liste). Ohne ADMIN gibt es keinen Admin.
export function istAdmin(person, liste = process.env.ADMIN) {
	if (!person) return false;
	const namen = String(liste || '').split(',').map((n) => n.trim().toLowerCase()).filter(Boolean);
	return namen.includes(String(person).trim().toLowerCase());
}
