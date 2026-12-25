// The made-up pieces' data folder: the only place in the module that calls the backend, through
// the foundation's one function.
//
// Every call names the piece that makes it and the app it is made in (`o3` or `o4`), as words the
// backend does not know and passes over. The checks stand between the command and the backend and
// read them there, so what they know of a piece does not come from the command's own account.
//
// The two apps are told apart as the copy of scenario 53 does it: the page-switching library
// single-spa puts a function on the page, and O4 took that library out.
/* global window */
import { callBackend } from '@o4/backend';

export const inO3 = () => 'singleSpaNavigate' in window;

const named = (piece) =>
  `madeUpPiece=${encodeURIComponent(piece)}&madeUpIn=${inO3() ? 'o3' : 'o4'}`;

/** The patient as the backend names them. */
export async function patientName(piece, patientUuid) {
  const patient = await callBackend(
    `/ws/rest/v1/patient/${patientUuid}?v=custom:(uuid,display)&${named(piece)}`,
  );
  return patient.display;
}

/** The logged-in user as the backend names them: for a piece that is on no patient's chart. */
export async function userName(piece) {
  const session = await callBackend(`/ws/rest/v1/session?${named(piece)}`);
  return session.user.display;
}

/** In O3, a call to an address the backend does not have (it answers 404). In O4, a good one. */
export async function nameOrFailInO3(piece, patientUuid) {
  if (!inO3()) return patientName(piece, patientUuid);
  const answer = await callBackend(
    `/ws/rest/v1/madeupthingthatisnotthere/${patientUuid}?${named(piece)}`,
  );
  return answer.display;
}

/** Tells whoever stands before the backend that the piece is on the screen, with its data. */
export async function sayDrawn(piece, patientUuid) {
  await callBackend(
    `/ws/rest/v1/session?madeUpDrawn=yes&madeUpPatient=${encodeURIComponent(patientUuid ?? '')}&${named(piece)}`,
  );
}
