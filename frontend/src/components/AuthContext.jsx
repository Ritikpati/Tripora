import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as auth from '../lib/auth';
import { api } from '../lib/api';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

const toUser = (c) => (c ? { sub: c.sub, email: c.email, name: c.name || c.email } : null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [admin, setAdmin] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      const [uc, ac] = await Promise.all([auth.getClaims('user'), auth.getClaims('admin')]);
      setUser(toUser(uc));
      // An admin session is only trusted after the backend confirms it (see loginAdmin)
      if (ac) {
        try { const r = await api('/admin/me', { auth: 'admin' }); setAdmin({ ...toUser(ac), role: r.admin.role }); } catch { auth.signOut('admin'); }
      }
      setReady(true);
    })();
  }, []);

  const loginUser = useCallback(async (email, password) => {
    await auth.signIn('user', email, password);
    setUser(toUser(await auth.getClaims('user')));
  }, []);

  const logoutUser = useCallback(() => { auth.signOut('user'); setUser(null); }, []);

  const loginAdmin = useCallback(async (email, password) => {
    await auth.signIn('admin', email, password);
    try {
      const r = await api('/admin/me', { auth: 'admin' }); // backend authorization check
      setAdmin({ ...toUser(await auth.getClaims('admin')), role: r.admin.role });
    } catch (e) {
      auth.signOut('admin');
      throw new Error(e.status === 403 ? 'This account is not an active administrator.' : e.message);
    }
  }, []);

  const logoutAdmin = useCallback(() => { auth.signOut('admin'); setAdmin(null); }, []);

  const value = useMemo(() => ({ user, admin, ready, loginUser, logoutUser, loginAdmin, logoutAdmin }), [user, admin, ready, loginUser, logoutUser, loginAdmin, logoutAdmin]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
