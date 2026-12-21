// Prüft die ganze Kette an fahrenden Zügen, mit einer lokalen Datenbank:
// Verbindung suchen → als Navigator-Text schreiben → Reise anlegen → eine Runde rechnen.
//   PGLITE=speicher node skripte/probe.mjs "München Hbf" "Hamburg Hbf" [Minuten seit Abfahrt] [direkt|umstieg]
import {haltSuchen, verbindungen} from '../lib/quellen.js';
import {anlegen} from '../lib/anlegen.js';
import {reiseLaden, reiseAendern} from '../lib/speicher.js';
import {runde} from '../lib/runde.js';
import {uhr} from '../lib/zeit.js';
import {ankunftsKarte} from '../lib/deutung.js';

const [von = 'München Hbf', nach = 'Hamburg Hbf', vorMin = '60', art = 'direkt'] = process.argv.slice(2);
const t = (iso) => uhr(iso).replace(/^0/, '');
const datum = (iso) => new Date(iso).toLocaleDateString('de-DE', {day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Berlin'});

const [a, b] = [await haltSuchen(von), await haltSuchen(nach)];
const gefunden = await verbindungen(a.id, b.id, Date.now() - Number(vorMin) * 60000, 6);
const v = gefunden.find((x) => art === 'umstieg' ? x.abschnitte.length > 1 : x.abschnitte.length === 1) ?? gefunden[0];
// Die Namen im Text kommen wie im Navigator: Start und Ziel so wie gesucht, Umstiege so wie der Zuglauf sie nennt.
const name = (n, i, ende) => i === 0 && !ende ? von : i === v.abschnitte.length - 1 && ende ? nach : n.replace(/^(.*), Hauptbahnhof$/, '$1 Hbf');
const text = [`${von} → ${nach}`, datum(v.abschnitte[0].planAb), '',
	...v.abschnitte.flatMap((l, i) => [l.zug.replace(/\s*\(.*\)/, ''), `Nach ${nach}`, `Ab ${t(l.planAb)} ${name(l.von, i, false)}, Gleis 1`, `An ${t(l.planAn)} ${name(l.nach, i, true)}, Gleis 2`, '']),
	'Verbindung ansehen:', 'https://www.bahn.de/buchung/start?vbid=test'].join('\n');
console.log(text, '\n');
if (process.env.NUR_TEXT) process.exit(0);

const id = await anlegen('probe', text);
await reiseAendern(id, {status: 'bereit'});
const {lage, dauerMs} = await runde(await reiseLaden(id));
console.log(`Runde in ${dauerMs} ms`);
console.log('Ankunft', t(lage.ankunft.erwartet), `(${lage.ankunft.abweichungMin >= 0 ? '+' : ''}${lage.ankunft.abweichungMin})`, lage.ankunft.ampel, lage.ankunft.hinweis ?? '');
console.log('Ticket ', lage.ticket.zustand, lage.ticket.grund ?? '', '| eigene', lage.ticket.eigeneVersp, '| Bahn', lage.ticket.bahnVersp);
for (const p of lage.plan) console.log('Plan   ', p.zug, p.status, p.von.name, t(p.ab), '→', p.nach.name, t(p.an), `(+${p.verspAn})`, p.gefunden ? '' : 'NICHT GEFUNDEN', p.umstieg ? `Umstieg ${p.umstieg.pufferMin} min ${p.umstieg.ampel}` : '');
for (const o of lage.alternativen) console.log('Alt    ', o.erlaubt ? 'erlaubt ' : 'gesperrt', 'ab', o.ausstieg.name, t(o.eigenAn), '|', o.abschnitte.map((x) => `${x.zug} ${t(x.ab)} ${x.von.name}→${x.nach.name} ${t(x.an)}`).join(' / '), '| an', t(o.ankunft), `Gewinn ${o.gewinnMin}`, o.ampel, `Puffer ${o.pufferMin}`, o.vermerk ?? '', o.folge ? `sonst +${o.folge.spaeterMin}` : '', o.letzte ? 'LETZTE' : '');
console.log('Karte  ', JSON.stringify(ankunftsKarte(lage)));
console.log('Quellen', JSON.stringify(lage.quellen));
