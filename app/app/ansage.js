// Was groß über der Strecke steht: der Satz und die Ankunft. Auf der Reiseseite und im Rückblick, mit fertigen Texten.
import {zusammen} from '../lib/deutung.js';

// live: Ändert sich der Satz beim Auffrischen, wird er angesagt.
export const Satz = ({text, live = false}) => <p className="satz" role={live ? 'status' : undefined}>{zusammen(text)}</p>;

// davor: „voraussichtlich“ über der Zeit; neben: der Abstand zum Plan; children: weitere Zeilen darunter.
export const Ankunft = ({davor = null, zeit, ort, neben = null, children}) => (
	<section className="ankunft-oben" aria-label="Ankunft">
		<p className="ankunft-zeit">{davor && <small>{davor} </small>}{zeit}</p>
		<p className="ankunft-ort"><strong>an {ort}</strong>{neben && <span>{zusammen(neben)}</span>}</p>
		{children}
	</section>
);
