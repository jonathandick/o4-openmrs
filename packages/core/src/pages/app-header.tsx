import { Button, Header, HeaderName } from '@carbon/react';
import { Logout, UserAvatar } from '@carbon/react/icons';
import { useNavigate } from 'react-router';
import { useAuth } from '../auth.js';
import type { CurrentUser } from '../data/index.js';

export function AppHeader({ user }: { user: CurrentUser }) {
  const { logOut } = useAuth();
  const navigate = useNavigate();
  return (
    <Header aria-label="O4" className="o4-header">
      <HeaderName prefix="" href="/o4/">
        O4
      </HeaderName>
      <div className="o4-header-user">
        <UserAvatar size={20} aria-hidden="true" />
        <span className="o4-user-name">{user.displayName}</span>
        <Button
          kind="ghost"
          size="lg"
          renderIcon={Logout}
          onClick={() => {
            void logOut().finally(() => {
              void navigate('/login', { replace: true });
            });
          }}
        >
          Log out
        </Button>
      </div>
    </Header>
  );
}
