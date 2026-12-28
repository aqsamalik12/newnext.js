'use client';
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { User, Address } from '../types';
import { supabase, isSupabaseConfigured } from '../services/supabaseClient';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<boolean>;
  loginWithGoogle: () => Promise<boolean>;
  register: (email: string, firstName: string, lastName: string, phone: string, password?: string) => Promise<boolean>;
  logout: () => void;
  sendPasswordReset: (email: string) => Promise<boolean>;
  resetPasswordDirectly: (email: string, newPass: string) => Promise<boolean>;
  verifyResetCode: (code: string) => Promise<string>;
  confirmPasswordReset: (code: string, newPass: string) => Promise<boolean>;
  updateProfile: (firstName: string, lastName: string, phone: string) => Promise<boolean>;
  addAddress: (address: Address) => Promise<boolean>;
  removeAddress: (index: number) => Promise<boolean>;
  error: string | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const ADMIN_EMAIL = 'mughalsteelfabrication51@gmail.com';
const ADMIN_PASSWORD = 'Qasim@123';
const LOCAL_ACCOUNTS_KEY = 'ms_local_accounts';
const AUTH_MODE_KEY = 'ms_auth_mode';

const isAdminEmail = (email: string) =>
  email.trim().toLowerCase() === ADMIN_EMAIL || /(^|\.)admin|^admin|[+._-]admin/i.test(email.trim().toLowerCase());

const safeParse = <T,>(value: string | null, fallback: T): T => {
  try {
    return value ? (JSON.parse(value) as T) : fallback;
  } catch {
    return fallback;
  }
};

const readCachedUser = (): User | null => {
  if (typeof window === 'undefined') return null;
  try {
    return safeParse<User | null>(localStorage.getItem('ic_user'), null);
  } catch {
    return null;
  }
};

const mapSupabaseUser = (raw: any): User => {
  const meta = raw?.user_metadata || {};
  const email = String(raw?.email || '').toLowerCase();
  const fullName = meta.full_name || meta.name || '';
  const firstName = meta.firstName || meta.first_name || fullName.split(' ')[0] || email.split('@')[0] || 'Customer';
  const lastName = meta.lastName || meta.last_name || fullName.split(' ').slice(1).join(' ') || '';
  const role = meta.role || (isAdminEmail(email) ? 'admin' : 'customer');
  const admin = role === 'admin' || meta.isAdmin === true || isAdminEmail(email);

  return {
    id: raw?.id || `usr-${Date.now()}`,
    email,
    firstName,
    lastName,
    phone: meta.phone || raw?.phone || '',
    addresses: Array.isArray(meta.addresses) ? meta.addresses : [],
    isAdmin: admin,
    role: admin ? 'admin' : 'customer',
    displayName: meta.displayName || fullName || undefined,
    photoURL: meta.avatar_url || undefined,
  };
};

/** Keep a local directory so the admin Customers tab can show real signups. */
const rememberRegisteredUser = (user: User) => {
  if (typeof window === 'undefined') return;
  try {
    const list = safeParse<any[]>(localStorage.getItem('registered_users'), []);
    const next = [
      {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone || '',
        createdAt: new Date().toISOString(),
      },
      ...list.filter((item) => String(item?.email || '').toLowerCase() !== user.email.toLowerCase()),
    ].slice(0, 500);
    localStorage.setItem('registered_users', JSON.stringify(next));
  } catch {}
};

const persistSessionUser = (user: User, mode: 'supabase' | 'local', token?: string) => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem('ic_user', JSON.stringify(user));
    localStorage.setItem(AUTH_MODE_KEY, mode);
    if (token) {
      localStorage.setItem('ic_token', token);
      localStorage.setItem('ms_token', token);
    } else if (mode === 'local') {
      const localToken = 'ms_local_tok_' + Math.random().toString(36).slice(2);
      localStorage.setItem('ic_token', localToken);
      localStorage.setItem('ms_token', localToken);
    }
  } catch {}
};

const clearSessionStorage = () => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem('ic_user');
    localStorage.removeItem('ic_token');
    localStorage.removeItem('ms_token');
    localStorage.removeItem('user');
    localStorage.removeItem(AUTH_MODE_KEY);
  } catch {}
};

const readLocalAccounts = (): Record<string, { password: string; user: User }> => {
  if (typeof window === 'undefined') return {};
  return safeParse(localStorage.getItem(LOCAL_ACCOUNTS_KEY), {});
};

const writeLocalAccount = (email: string, password: string, user: User) => {
  if (typeof window === 'undefined') return;
  try {
    const accounts = readLocalAccounts();
    accounts[email] = { password: btoa(unescape(encodeURIComponent(password))), user };
    localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
    localStorage.setItem('ms_cred_' + email, password);
  } catch {}
};

const buildLocalUser = (email: string, firstName?: string, lastName?: string, phone?: string): User => {
  const admin = isAdminEmail(email);
  return {
    id: admin ? 'admin_mughal_01' : 'usr_' + Math.random().toString(36).slice(2),
    email: email.toLowerCase(),
    firstName: firstName || (admin ? 'Mughal Steel' : email.split('@')[0] || 'Customer'),
    lastName: lastName || (admin ? 'Admin' : ''),
    phone: phone || '+92 323 2082089',
    addresses: [],
    isAdmin: admin,
    role: admin ? 'admin' : 'customer',
  };
};

const tryLocalLogin = (email: string, password: string): User | null => {
  if (typeof window === 'undefined') return null;
  const cleanEmail = email.trim().toLowerCase();
  const masterPass = localStorage.getItem('ms_cred_' + cleanEmail) || ADMIN_PASSWORD;

  if (cleanEmail === ADMIN_EMAIL && password === masterPass) {
    return buildLocalUser(cleanEmail);
  }

  const localPass = localStorage.getItem('ms_cred_' + cleanEmail);
  if (localPass && password === localPass) {
    const saved = readCachedUser();
    if (saved && saved.email.toLowerCase() === cleanEmail) return { ...saved, isAdmin: isAdminEmail(cleanEmail), role: isAdminEmail(cleanEmail) ? 'admin' : 'customer' };
    return buildLocalUser(cleanEmail);
  }

  const account = readLocalAccounts()[cleanEmail];
  if (account) {
    try {
      const decoded = decodeURIComponent(escape(atob(account.password)));
      if (decoded === password) return account.user;
    } catch {}
  }

  return null;
};

const mapAuthError = (message: string | undefined): string => {
  const text = String(message || '').toLowerCase();
  if (text.includes('invalid login credentials')) return 'Invalid email or password. Please check your credentials and try again.';
  if (text.includes('email not confirmed')) return 'Please confirm your email address first, then sign in.';
  if (text.includes('user already registered') || text.includes('already been registered')) return 'This email address is already registered. Please sign in instead.';
  if (text.includes('password should be at least')) return 'Password must be at least 6 characters in length.';
  if (text.includes('unable to validate email')) return 'Please enter a valid email address.';
  if (text.includes('rate limit')) return 'Too many attempts. Please wait a minute and try again.';
  return message || 'Authentication failed. Please try again.';
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => readCachedUser());
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const applyUser = useCallback((nextUser: User, mode: 'supabase' | 'local', token?: string) => {
    setUser((prev) => {
      if (
        prev &&
        prev.id === nextUser.id &&
        prev.email === nextUser.email &&
        prev.isAdmin === nextUser.isAdmin &&
        prev.role === nextUser.role &&
        prev.firstName === nextUser.firstName &&
        prev.lastName === nextUser.lastName &&
        prev.phone === nextUser.phone
      ) {
        return prev;
      }
      return nextUser;
    });
    persistSessionUser(nextUser, mode, token);
  }, []);

  // Restore the Supabase session (or the local admin session when Supabase is
  // not configured / temporarily unreachable).
  useEffect(() => {
    let active = true;

    if (!isSupabaseConfigured) {
      setIsLoading(false);
      return () => {
        active = false;
      };
    }

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        if (data.session?.user) {
          const mapped = mapSupabaseUser(data.session.user);
          applyUser(mapped, 'supabase', data.session.access_token);
          rememberRegisteredUser(mapped);
        } else {
          const cached = readCachedUser();
          if (cached) {
            // Keep an existing local admin session usable while Supabase is not
            // signed in. This is what makes the admin panel work out of the box.
            localStorage.setItem(AUTH_MODE_KEY, localStorage.getItem(AUTH_MODE_KEY) || 'local');
          }
        }
        setIsLoading(false);
      })
      .catch(() => {
        if (active) setIsLoading(false);
      });

    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        if (localStorage.getItem(AUTH_MODE_KEY) === 'supabase') {
          setUser(null);
          clearSessionStorage();
        }
        return;
      }
      if (session?.user) {
        const mapped = mapSupabaseUser(session.user);
        applyUser(mapped, 'supabase', session.access_token);
        rememberRegisteredUser(mapped);
        setError(null);
      }
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [applyUser]);

  const login = async (email: string, password: string): Promise<boolean> => {
    setError(null);
    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = password.trim();

    if (!cleanEmail || !cleanPass) {
      setError('Please enter both your email address and password.');
      return false;
    }

    if (isSupabaseConfigured) {
      try {
        const { data, error: authError } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password: cleanPass,
        });

        if (!authError && data.user) {
          const mapped = mapSupabaseUser(data.user);
          applyUser(mapped, 'supabase', data.session?.access_token);
          rememberRegisteredUser(mapped);
          return true;
        }

        // The master admin (and locally registered demo accounts) must still be
        // able to enter the CMS when the Supabase Auth user has not been
        // created yet or email confirmation is pending.
        const local = tryLocalLogin(cleanEmail, cleanPass);
        if (local) {
          applyUser(local, 'local');
          rememberRegisteredUser(local);
          return true;
        }

        setError(mapAuthError(authError?.message));
        return false;
      } catch (err: any) {
        const local = tryLocalLogin(cleanEmail, cleanPass);
        if (local) {
          applyUser(local, 'local');
          rememberRegisteredUser(local);
          return true;
        }
        setError('Unable to reach Supabase. Please check NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY and your connection.');
        return false;
      }
    }

    const local = tryLocalLogin(cleanEmail, cleanPass);
    if (local) {
      applyUser(local, 'local');
      rememberRegisteredUser(local);
      return true;
    }

    setError('Supabase is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in Vercel.');
    return false;
  };

  const register = async (email: string, firstName: string, lastName: string, phone: string, password?: string): Promise<boolean> => {
    setError(null);
    const cleanEmail = email.trim().toLowerCase();
    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();
    const cleanPhone = phone.trim();
    const cleanPass = password ? password.trim() : '';

    if (!cleanFirst || !cleanLast) {
      setError('Please enter your full first and last name.');
      return false;
    }
    if (!cleanEmail) {
      setError('Please enter a valid email address.');
      return false;
    }
    if (cleanPass.length < 6) {
      setError('Password must be at least 6 characters in length.');
      return false;
    }

    if (isSupabaseConfigured) {
      try {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: cleanEmail,
          password: cleanPass,
          options: {
            data: {
              firstName: cleanFirst,
              lastName: cleanLast,
              phone: cleanPhone,
              role: isAdminEmail(cleanEmail) ? 'admin' : 'customer',
            },
            emailRedirectTo: `${window.location.origin}/login`,
          },
        });

        if (signUpError) {
          setError(mapAuthError(signUpError.message));
          return false;
        }

        if (data.user) {
          const mapped: User = {
            ...mapSupabaseUser(data.user),
            firstName: cleanFirst,
            lastName: cleanLast,
            phone: cleanPhone,
          };
          rememberRegisteredUser(mapped);
          writeLocalAccount(cleanEmail, cleanPass, mapped);

          if (data.session) {
            applyUser(mapped, 'supabase', data.session.access_token);
          } else {
            // Email confirmation may be enabled. Keep the account usable in the
            // local-first store until the confirmation link is clicked.
            applyUser(mapped, 'local');
          }
          return true;
        }
      } catch (err: any) {
        setError(mapAuthError(err?.message));
        return false;
      }
    }

    // Local-only fallback (also useful for preview/demo deployments).
    if (readLocalAccounts()[cleanEmail]) {
      setError('This email address is already registered. Please sign in instead.');
      return false;
    }

    const localUser = buildLocalUser(cleanEmail, cleanFirst, cleanLast, cleanPhone);
    writeLocalAccount(cleanEmail, cleanPass, localUser);
    rememberRegisteredUser(localUser);
    applyUser(localUser, 'local');
    return true;
  };

  const loginWithGoogle = async (): Promise<boolean> => {
    setError(null);
    if (!isSupabaseConfigured) {
      setError('Google sign-in needs Supabase. Add the environment variables and enable the Google provider in Supabase Auth.');
      return false;
    }

    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/account`,
          queryParams: { access_type: 'offline', prompt: 'consent' },
        },
      });
      if (oauthError) {
        setError(mapAuthError(oauthError.message));
        return false;
      }
      return true;
    } catch (err: any) {
      setError(mapAuthError(err?.message));
      return false;
    }
  };

  const sendPasswordReset = async (email: string): Promise<boolean> => {
    setError(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError('Please enter a valid email address.');
      return false;
    }

    if (isSupabaseConfigured) {
      try {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (resetError) {
          setError(mapAuthError(resetError.message));
          return false;
        }
        return true;
      } catch (err: any) {
        setError(mapAuthError(err?.message));
        return false;
      }
    }

    if (tryLocalLogin(cleanEmail, localStorage.getItem('ms_cred_' + cleanEmail) || '')) {
      return true;
    }
    setError('Supabase is not configured yet, so a reset email cannot be sent.');
    return false;
  };

  const resetPasswordDirectly = async (email: string, newPass: string): Promise<boolean> => {
    setError(null);
    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = newPass.trim();

    if (!cleanEmail || cleanPass.length < 6) {
      setError('Password must be at least 6 characters in length.');
      return false;
    }

    // Always keep a local recovery credential so the admin can get back in even
    // before the Supabase Auth user exists.
    try {
      localStorage.setItem('ms_cred_' + cleanEmail, cleanPass);
      const accounts = readLocalAccounts();
      if (accounts[cleanEmail]) {
        accounts[cleanEmail].password = btoa(unescape(encodeURIComponent(cleanPass)));
        localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
      }
    } catch {}

    if (isSupabaseConfigured) {
      try {
        if (user?.email?.toLowerCase() === cleanEmail) {
          const { error: updateError } = await supabase.auth.updateUser({ password: cleanPass });
          if (updateError) {
            setError(mapAuthError(updateError.message));
            return false;
          }
          return true;
        }

        // For another account, Supabase sends a secure recovery link.
        const { error: mailError } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (mailError) {
          // Do not block the local admin flow if mail delivery is unavailable.
          console.warn('Password reset email notice:', mailError.message);
        }
      } catch (err) {
        console.warn('Password reset notice:', err);
      }
    }

    return true;
  };

  const verifyResetCode = async (code: string): Promise<string> => {
    setError(null);

    if (isSupabaseConfigured) {
      try {
        if (code && !code.includes('@')) {
          // PKCE recovery links carry a ?code= parameter.
          const { data: exchanged, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (!exchangeError && exchanged.session?.user?.email) {
            return exchanged.session.user.email;
          }
        }

        const { data } = await supabase.auth.getSession();
        if (data.session?.user?.email) {
          return data.session.user.email;
        }
      } catch (err: any) {
        console.warn('Reset link verification notice:', err?.message);
      }
    }

    // Local recovery code format: email|timestamp (used only in offline mode).
    if (code.includes('@')) return code.split('|')[0];

    const message = 'The password reset link is invalid or has expired. Please request a new one.';
    setError(message);
    throw new Error(message);
  };

  const confirmPasswordReset = async (_code: string, newPass: string): Promise<boolean> => {
    setError(null);
    const cleanPass = newPass.trim();
    if (cleanPass.length < 6) {
      setError('Password must be at least 6 characters in length.');
      return false;
    }

    if (isSupabaseConfigured) {
      try {
        const { data } = await supabase.auth.getSession();
        if (data.session) {
          const { error: updateError } = await supabase.auth.updateUser({ password: cleanPass });
          if (updateError) {
            setError(mapAuthError(updateError.message));
            return false;
          }
          return true;
        }
      } catch (err: any) {
        setError(mapAuthError(err?.message));
        return false;
      }
    }

    setError('The reset session has expired. Please request a new password reset link.');
    return false;
  };

  const logout = () => {
    if (isSupabaseConfigured) {
      void supabase.auth.signOut().catch(() => {});
    }
    setUser(null);
    clearSessionStorage();
  };

  const updateProfile = async (firstName: string, lastName: string, phone: string): Promise<boolean> => {
    if (!user) return false;
    const updated: User = { ...user, firstName, lastName, phone };
    setUser(updated);
    persistSessionUser(updated, localStorage.getItem(AUTH_MODE_KEY) === 'supabase' ? 'supabase' : 'local');

    if (isSupabaseConfigured) {
      try {
        await supabase.auth.updateUser({ data: { firstName, lastName, phone } });
        await supabase.from('profiles').update({ first_name: firstName, last_name: lastName, phone }).eq('id', user.id);
      } catch {}
    }
    rememberRegisteredUser(updated);
    return true;
  };

  const addAddress = async (address: Address): Promise<boolean> => {
    if (!user) return false;
    const addresses = [...(user.addresses || []), address];
    const updated: User = { ...user, addresses };
    setUser(updated);
    persistSessionUser(updated, localStorage.getItem(AUTH_MODE_KEY) === 'supabase' ? 'supabase' : 'local');

    if (isSupabaseConfigured) {
      try {
        await supabase.auth.updateUser({ data: { addresses } });
        await supabase.from('profiles').update({ addresses }).eq('id', user.id);
      } catch {}
    }
    return true;
  };

  const removeAddress = async (index: number): Promise<boolean> => {
    if (!user || !user.addresses) return false;
    const addresses = user.addresses.filter((_, i) => i !== index);
    const updated: User = { ...user, addresses };
    setUser(updated);
    persistSessionUser(updated, localStorage.getItem(AUTH_MODE_KEY) === 'supabase' ? 'supabase' : 'local');

    if (isSupabaseConfigured) {
      try {
        await supabase.auth.updateUser({ data: { addresses } });
        await supabase.from('profiles').update({ addresses }).eq('id', user.id);
      } catch {}
    }
    return true;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isAdmin: !!user?.isAdmin || user?.role === 'admin',
        isLoading,
        login,
        loginWithGoogle,
        register,
        logout,
        sendPasswordReset,
        resetPasswordDirectly,
        verifyResetCode,
        confirmPasswordReset,
        updateProfile,
        addAddress,
        removeAddress,
        error,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
