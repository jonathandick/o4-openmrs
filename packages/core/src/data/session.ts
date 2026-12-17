import { rest } from './http.js';

export interface CurrentUser {
  uuid: string;
  /** The person's name, e.g. "Super User" for the demo admin. */
  displayName: string;
}

interface SessionResponse {
  authenticated: boolean;
  user?: { uuid: string; display: string; person?: { display?: string } | null } | null;
}

export class WrongCredentialsError extends Error {
  constructor() {
    super('Wrong username or password.');
  }
}

function toUser(session: SessionResponse): CurrentUser | null {
  if (!session.authenticated || !session.user) return null;
  return {
    uuid: session.user.uuid,
    displayName: session.user.person?.display ?? session.user.display,
  };
}

/** The user of the current OpenMRS session (cookie), or null if not logged in. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  return toUser(await rest<SessionResponse>('/session'));
}

/**
 * Log in. The credentials are sent once, as a Basic header; OpenMRS answers with a session
 * cookie and O4 keeps nothing else. Wrong credentials come back as authenticated: false.
 */
export async function logIn(username: string, password: string): Promise<CurrentUser> {
  const encoded = btoa(
    String.fromCodePoint(...new TextEncoder().encode(`${username}:${password}`)),
  );
  const user = toUser(
    await rest<SessionResponse>('/session', { headers: { Authorization: `Basic ${encoded}` } }),
  );
  if (!user) throw new WrongCredentialsError();
  return user;
}

export async function logOut(): Promise<void> {
  await rest<undefined>('/session', { method: 'DELETE' });
}
