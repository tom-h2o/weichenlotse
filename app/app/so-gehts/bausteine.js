// Die Bilder von „So funktioniert’s“ aus den Bausteinen der Seiten: Satz, Ankunft, Strecke und Verbindung, gezeichnet auf
// dem Server. Die Szenen (szenen.js, im Browser) stellen sie nur auf und bewegen sie; die Logik der App lädt dort niemand.
import {Ankunft, Satz} from '../ansage.js';
import {Strecke, Verbindung} from '../strecke.js';

// Das Bild ist inert, hier klappt nichts auf: jetzt bräuchte nur der Laufweg. Kommt ein Zug erst noch, fehlt seine Zeile
// für den Laufweg; die Szenen passen so auf einen Bildschirm.
const schlank = (z) => z.art === 'zug' && !z.vergangen && z.hier == null ? {...z, laufweg: null} : z;
const bild = (zeilen, key) => <Strecke key={key} zeilen={zeilen.map(schlank)} titel="Strecke" jetzt={0} />;
const abZug = (zeilen) => zeilen.slice(zeilen.findIndex((z) => z.art === 'zug'));
// Ein Umstieg ohne seine Auswege: Die sind Sache der Szene „Alternativen“.
const ohneAuswege = (z) => z.art === 'umstieg' ? {...z, sonst: null, ausweg: null} : z;

// szenen: aus szenen() (lib/erklaerung/szenen.js), mit Zeilen und Verbindungen. Heraus kommt je Szene, was sie aufstellt.
export function bausteine(szenen) {
	const {anlegen, unterwegs, verspaetung, alternativen, rueckfrage, rueckblick} = Object.fromEntries(szenen.map((s) => [s.id, s]));
	const verbindungen = ({verbindungen: liste}) => Object.fromEntries(liste.map((v) => [v.o.id, <Verbindung key={v.o.id} {...v} jetzt={0} />]));
	return {
		anlegen: {strecke: bild(anlegen.zeilen)},
		unterwegs: {satz: <Satz text={unterwegs.ansicht.satz} />, ankunft: <Ankunft {...unterwegs.ansicht.ankunft} />, strecke: bild(unterwegs.ansicht.zeilen)},
		// Je Runde nur der Umstieg, ohne Auswege und Weiche: So bleibt der Block gleich hoch, und nur sein Stand ändert sich.
		verspaetung: {umstiege: [verspaetung.start, ...verspaetung.stufen].map(({ansicht}, i) =>
			bild(ansicht.zeilen.filter((z) => z.art === 'umstieg').map((z) => ({...ohneAuswege(z), weiche: null})), i))},
		// Nach „Die nehme ich“ zählt, wo es anders weitergeht: der Anfang der Strecke bis zum genommenen Zug.
		alternativen: {vorher: verbindungen(alternativen.vorher), nachher: verbindungen(alternativen.nachher), strecke: bild(alternativen.gewaehlt.zeilen.slice(0, 3))},
		// Was schon vorbei ist, fehlt: Die Szene passt so auf einen Bildschirm.
		rueckfrage: {
			rat: <Satz text={rueckfrage.vorher.satz} />, frage: <Satz text={rueckfrage.frage.text} />,
			strecken: [rueckfrage.vorher, rueckfrage.beiFrage, rueckfrage.nachher].map(({zeilen}, i) => bild(abZug(zeilen).map(ohneAuswege), i)),
		},
		rueckblick: {strecke: bild(rueckblick.zeilen)},
	};
}
