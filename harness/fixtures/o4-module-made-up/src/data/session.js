// The made-up module's data folder: the only place in the module that calls the backend, and it
// does so through the foundation's one function.
import { callBackend } from '@o4/backend';

/** The name of the person who is logged in, as the backend gives it; undefined when nobody is. */
export async function loggedInUserName() {
  const session = await callBackend('/ws/rest/v1/session');
  if (session?.authenticated !== true) return undefined;
  return session.user?.person?.display ?? session.user?.display;
}
