// Was groß über der Strecke steht: der Satz und die Ankunft. Auf der Reiseseite und im Rückblick, mit fertigen Texten.
import {zusammen} from '../lib/deutung.js';
import {istUhrzeit} from '../lib/fallblatt.js';
import {Fallblatt} from './fallblatt.js';

// live: Ändert sich der Satz beim Auffrischen, wird er angesagt.
export const Satz = ({text, live = false}) => <p className="satz" role={live ? 'status' : undefined}>{zusammen(text)}</p>;

// davor: „voraussichtlich“ über der Zeit; neben: der Abstand zum Plan; children: weitere Zeilen darunter.
// blaetter: die Zeit auf Fallblättern, die bei einer Änderung blättern. Nur auf der Reiseseite, solange die Reise läuft.
export const Ankunft = ({davor = null, zeit, ort, neben = null, blaetter = false, children}) => (
	<section className="ankunft-oben" aria-label="Ankunft">
		<p className="ankunft-zeit">{davor && <small>{davor} </small>}{blaetter && istUhrzeit(zeit) ? <Fallblatt zeit={zeit} /> : zeit}</p>
		<p className="ankunft-ort"><strong>an {ort}</strong>{neben && <span>{zusammen(neben)}</span>}</p>
		{children}
	</section>
);
