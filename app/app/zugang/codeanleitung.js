// Anleitung für den Kurzbefehl mit eigenem Code: legt die Reise über /api/reise an, ohne den Umweg über Safari.
const Feld = ({children}) => <code>{children}</code>;

export function CodeAnleitung({adresse}) {
	return (
		<details className="selbst">
			<summary>So trägst du den Code im Kurzbefehl ein</summary>
			<ol className="kb-liste">
				<li>Oben auf <strong>Code erzeugen</strong> tippen und mit <strong>Kopieren</strong> die ganze Zeile <Feld>Bearer …</Feld> übernehmen. Sie ist nur dieses eine Mal zu sehen.</li>
				<li>In der App <strong>Kurzbefehle</strong> oben rechts auf <strong>+</strong> tippen. Unten auf <strong>ⓘ</strong>, <strong>Im Share-Sheet anzeigen</strong> einschalten und bei „Empfängt …“ nur <strong>Text</strong> angehakt lassen.</li>
				<li>
					Aktion <strong>Inhalte von URL abrufen</strong> hinzufügen. Als URL eintragen:
					<code className="code">{adresse}</code>
					Auf den Pfeil <strong>›</strong> tippen und einstellen:
					<ul>
						<li><strong>Methode:</strong> <Feld>POST</Feld></li>
						<li><strong>Header:</strong> „Neuen Header hinzufügen“, Schlüssel <Feld>Authorization</Feld>, als Text die kopierte Zeile einfügen. Zwischen „Bearer“ und dem Code steht ein Leerzeichen.</li>
						<li><strong>Anfragetext:</strong> <strong>JSON</strong>, „Neues Feld hinzufügen“ → <strong>Text</strong>, Schlüssel <Feld>text</Feld>, als Wert über der Tastatur die Variable <strong>Kurzbefehl-Eingabe</strong> wählen.</li>
					</ul>
				</li>
				<li>Aktion <strong>Wörterbuchwert abrufen</strong> hinzufügen: Wert für <Feld>adresse</Feld> in <strong>Inhalte von URL</strong>.</li>
				<li>Aktion <strong>URLs öffnen</strong> mit dem <strong>Wörterbuchwert</strong>. So springst du direkt auf die neue Reise.</li>
				<li>Den Kurzbefehl <strong>Weichenlotse</strong> nennen und „Fertig“ tippen. Benutzen wie gewohnt: im DB Navigator <strong>Teilen</strong> → <strong>Weichenlotse</strong>.</li>
			</ol>
			<p className="leise">
				Klappt es nicht, statt der letzten beiden Aktionen kurz <strong>Ergebnis anzeigen</strong> einsetzen.
				„kein Zugang“ heißt: Code falsch oder „Bearer “ fehlt. „ok: false“ mit einer Meldung heißt: Der Code stimmt, aber der Text ließ sich nicht lesen.
			</p>
		</details>
	);
}
