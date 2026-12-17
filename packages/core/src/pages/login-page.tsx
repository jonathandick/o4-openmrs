import { Button, Form, InlineNotification, PasswordInput, TextInput } from '@carbon/react';
import { ArrowRight } from '@carbon/react/icons';
import { type SubmitEvent, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../auth.js';
import { BackendUnreachableError, WrongCredentialsError } from '../data/index.js';

export function LoginPage() {
  const { state, logIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const from = (location.state as { from?: string } | null)?.from ?? '/';

  if (state.status === 'loggedIn') return <Navigate to={from} replace />;

  const notice = error ?? (state.status === 'loggedOut' ? state.message : undefined);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await logIn(username, password);
      void navigate(from, { replace: true });
    } catch (e) {
      setPassword('');
      if (e instanceof WrongCredentialsError) setError(e.message);
      else if (e instanceof BackendUnreachableError) setError(e.message);
      else setError('Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="o4-login-page">
      <Form className="o4-card o4-login-card o4-stack" onSubmit={(e) => void submit(e)}>
        <h1 className="o4-wordmark">O4</h1>
        {notice && (
          <InlineNotification
            kind="error"
            role="alert"
            title={notice}
            hideCloseButton
            lowContrast
          />
        )}
        <TextInput
          id="username"
          labelText="Username"
          autoComplete="username"
          value={username}
          onChange={(e) => {
            setUsername(e.target.value);
          }}
          required
        />
        <PasswordInput
          id="password"
          labelText="Password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
          }}
          required
        />
        <Button type="submit" disabled={busy} renderIcon={ArrowRight}>
          Log in
        </Button>
      </Form>
    </main>
  );
}
