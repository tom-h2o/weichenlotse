// Passkeys (WebAuthn) als Wiederanmeldung: Der Einladungslink legt das Konto an, der Passkey meldet später
// jedes Gerät aus demselben Schlüsselbund wieder an. Gespeichert wird nur der öffentliche Schlüssel.
import {headers} from 'next/headers';
import {createHash} from 'node:crypto';
import {generateRegistrationOptions, verifyRegistrationResponse, generateAuthenticationOptions, verifyAuthenticationResponse} from '@simplewebauthn/server';
import {isoBase64URL} from '@simplewebauthn/server/helpers';
import {probeAnlegen, probeEinloesen, passkeyAnlegen, passkeyLaden, passkeysVon, passkeyBenutzt} from './speicher.js';
import {anmeldenAls} from './zugang.js';

// Der Passkey hängt an der Domain, unter der die App gerade aufgerufen wird.
async function ort() {
	const host = (await headers()).get('host') || 'localhost';
	const rpID = host.replace(/:\d+$/, '');
	return {rpID, origin: `${rpID === 'localhost' ? 'http' : 'https'}://${host}`};
}

export async function anlegenStart(wer) {
	const {rpID} = await ort();
	const vorgaben = await generateRegistrationOptions({
		rpName: 'Weichenlotse', rpID, userName: wer, userDisplayName: wer,
		userID: createHash('sha256').update(`weichenlotse:${wer}`).digest().subarray(0, 16),
		attestationType: 'none',
		excludeCredentials: (await passkeysVon(wer)).map((p) => ({id: p.id})),
		authenticatorSelection: {residentKey: 'required', userVerification: 'preferred'},
	});
	await probeAnlegen(vorgaben.challenge, wer);
	return vorgaben;
}

export async function anlegenFertig(wer, antwort) {
	const {rpID, origin} = await ort();
	const pruefung = await verifyRegistrationResponse({
		response: antwort, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: false,
		expectedChallenge: (probe) => probeEinloesen(probe, wer),
	}).catch(() => null);
	if (!pruefung?.verified) return false;
	const {credential} = pruefung.registrationInfo;
	await passkeyAnlegen(credential.id, wer, isoBase64URL.fromBuffer(credential.publicKey), credential.counter, (credential.transports || []).join(','));
	return true;
}

export async function anmeldenStart() {
	const {rpID} = await ort();
	const vorgaben = await generateAuthenticationOptions({rpID, userVerification: 'preferred'});
	await probeAnlegen(vorgaben.challenge, null);
	return vorgaben;
}

export async function anmeldenFertig(antwort) {
	const {rpID, origin} = await ort();
	const bekannt = await passkeyLaden(String(antwort?.id || ''));
	if (!bekannt) return false;
	const pruefung = await verifyAuthenticationResponse({
		response: antwort, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: false,
		expectedChallenge: (probe) => probeEinloesen(probe, null),
		credential: {
			id: bekannt.id, publicKey: isoBase64URL.toBuffer(bekannt.schluessel), counter: Number(bekannt.zaehler),
			transports: bekannt.transporte ? bekannt.transporte.split(',') : undefined,
		},
	}).catch(() => null);
	if (!pruefung?.verified) return false;
	await passkeyBenutzt(bekannt.id, pruefung.authenticationInfo.newCounter);
	await anmeldenAls(bekannt.person);
	return true;
}
