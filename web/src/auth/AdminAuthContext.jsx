import { createContext, useContext, useEffect, useState } from 'react';
import { adminApi } from '../lib/api.js';

const AdminAuthContext = createContext(null);

/** Separate INTERNAL identity — Admin / Super Admin. Never mixed with external. */
export function AdminAuthProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    async function init() {
      try {
        if (adminApi.getToken()) {
          const res = await adminApi.call('/auth/me');
          if (res?.admin) {
            setAdmin(res.admin);
            return;
          }
        }
        const data = await adminApi.refresh();
        if (data?.admin) {
          setAdmin(data.admin);
        }
      } catch {
        setAdmin(null);
      } finally {
        setReady(true);
      }
    }
    init();
  }, []);

  async function login(email, password, mfaToken) {
    const response = await adminApi.raw('/auth/login', {
      method: 'POST',
      body: { email, password, ...(mfaToken ? { mfaToken } : {}) },
    }, false);
    const data = await response.json();
    adminApi.setToken(data.accessToken);
    setAdmin(data.admin);
    return data.admin;
  }

  async function logout() {
    const request = adminApi.raw('/auth/logout', { method: 'POST' }, false);
    adminApi.setToken(null);
    setAdmin(null);
    await request.catch(() => {});
  }

  /** Permission check for UI affordances ONLY — backend enforces regardless. */
  function can(...perms) {
    if (!admin) return false;
    if (admin.role === 'SUPER_ADMIN') return true;
    return perms.every((p) => admin.permissions.includes(p));
  }

  return (
    <AdminAuthContext.Provider value={{ admin, ready, login, logout, can }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export const useAdminAuth = () => useContext(AdminAuthContext);
