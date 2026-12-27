// Put into copies of the made-up pieces by e2e/o4-modules/support/amendment-4.ts. The calls its
// panels and chart pages make, through the foundation's one function and in the same words as
// reads.js, so that a recorder before the backend can tell whose call each is. Synthetic content
// only.
import { callBackend } from '@o4/backend';
import { inO3 } from './reads.js';

const named = (piece) => `madeUpPiece=${piece}&madeUpIn=${inO3() ? 'o3' : 'o4'}`;

/** One call to an address of the backend, with the name of the piece that makes it. */
export const ask = (piece, address) =>
  callBackend(`${address}${address.includes('?') ? '&' : '?'}${named(piece)}`);

/** The same, for a panel that draws whatever is answered, a refusal included. */
export const askAndDrawAnyway = (piece, address) => ask(piece, address).catch(() => undefined);

/** The patient as the backend names them. */
export async function nameOf(piece, patientUuid) {
  const patient = await ask(piece, `/ws/rest/v1/patient/${patientUuid}?v=custom:(uuid,display)`);
  return patient.display;
}

/** The patient's sex, as the backend holds it. */
export async function sexOf(piece, patientUuid) {
  const patient = await ask(
    piece,
    `/ws/rest/v1/patient/${patientUuid}?v=custom:(uuid,person:(gender))`,
  );
  return patient.person.gender;
}

/** The logged-in user's own person, read by its address. */
export async function ownPerson(piece) {
  const session = await ask(piece, '/ws/rest/v1/session?v=custom:(user:(uuid,person:(uuid)))');
  return ask(piece, `/ws/rest/v1/person/${session.user.person.uuid}?v=custom:(uuid,display)`);
}

/**
 * Says that the piece is on the screen and what it was handed. It names no patient the way a call
 * for a record does: what it was handed is one text under a word of the checks' own.
 */
export const sayDrawnHanded = (piece, handed) =>
  ask(
    piece,
    `/ws/rest/v1/session?madeUpDrawn=yes&madeUpHanded=${encodeURIComponent(handed)}`,
  ).catch(() => undefined);
