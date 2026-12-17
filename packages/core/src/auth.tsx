import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import {
  type CurrentUser,
  getCurrentUser,
  logIn as logInRequest,
  logOut as logOutRequest,
  SessionEndedError,
} from './data/index.js';

type AuthState =
  | { status: 'checking' }
  | { status: 'loggedOut'; message?: string }
  | { status: 'loggedIn'; user: CurrentUser };

interface Auth {
  state: AuthState;
  logIn: (username: string, password: string) => Promise<void>;
  logOut: () => Promise<void>;
  /** Call with any error from the data layer; returns true if it ended the session. */
  handleSessionError: (error: unknown) => boolean;
}

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'checking' });

  useEffect(() => {
    let cancelled = false;
    getCurrentUser()
      .then((user) => {
        if (!cancelled) setState(user ? { status: 'loggedIn', user } : { status: 'loggedOut' });
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'loggedOut' });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const logIn = useCallback(async (username: string, password: string) => {
    const user = await logInRequest(username, password);
    setState({ status: 'loggedIn', user });
  }, []);

  const logOut = useCallback(async () => {
    try {
      await logOutRequest();
    } finally {
      setState({ status: 'loggedOut' });
    }
  }, []);

  const handleSessionError = useCallback((error: unknown) => {
    if (!(error instanceof SessionEndedError)) return false;
    setState({ status: 'loggedOut', message: error.message });
    return true;
  }, []);

  return (
    <AuthContext.Provider value={{ state, logIn, logOut, handleSessionError }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth must be used inside AuthProvider');
  return auth;
}
