// Rückfall für den Parser: Claude liest einen Verbindungstext in unbekanntem Format.
// Wird nur gerufen, wenn der feste Parser scheitert und ANTHROPIC_API_KEY gesetzt ist.
import {ortszeit} from './zeit.js';
import {istFernzug, Lesefehler} from './parser.js';

export const hatClaude = () => Boolean(process.env.ANTHROPIC_API_KEY);

export async function mitClaudeLesen() {
	throw new Lesefehler('Der Rückfall über Claude ist noch nicht eingebaut.');
}
void ortszeit; void istFernzug;
