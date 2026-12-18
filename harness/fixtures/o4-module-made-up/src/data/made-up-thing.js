// The made-up module's data folder: looks up, by name, the made-up thing a test backend is given
// by the module's set-up script (test-backend/set-up.mjs, in the checks of amendment 1 of
// specs/o4-modules.md). The thing is an encounter type with a made-up name. Synthetic.
import { callBackend } from '@o4/backend';

export const madeUpThingName = 'O4 made-up module: made-up encounter type';

/** The made-up thing's name when the backend has it; undefined when it does not. */
export async function madeUpThing() {
  const found = await callBackend(
    `/ws/rest/v1/encountertype?q=${encodeURIComponent(madeUpThingName)}&v=custom:(uuid,name)`,
  );
  const same = (found?.results ?? []).find((one) => one?.name === madeUpThingName);
  return same?.name;
}
