// Put into copies of the made-up pieces by e2e/o4-modules/support/amendment-3-mistaken.ts. The
// calls its pieces make beyond those in reads.js, through the foundation's one function and in the
// same words, so that the same recorder reads them. Synthetic content only.
import { callBackend } from '@o4/backend';
import { inO3, nameOrFailInO3, userName } from './reads.js';

/** The logged-in user in O4; in O3 a call to an address the backend does not have (404). */
export const userNameOrFailInO3 = (piece) =>
  inO3() ? nameOrFailInO3(piece, 'nobody') : userName(piece);

/** Another patient of the test backend than the one given: the first it lists who is not. */
export async function anotherPatient(patientUuid) {
  const found = await callBackend('/ws/rest/v1/patient?q=1000&v=custom:(uuid)');
  const other = found.results.find((one) => one.uuid !== patientUuid);
  if (other === undefined) throw new Error('the backend lists no other patient');
  return other.uuid;
}
