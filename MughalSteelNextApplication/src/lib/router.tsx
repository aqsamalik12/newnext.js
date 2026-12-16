'use client';

/**
 * Small react-router -> Next.js compatibility layer.
 *
 * The original application was written against react-router's imperative API.
 * Rather than rewriting 25k+ lines of proven page code, this adapter maps the
 * handful of hooks/components that are actually used onto the Next.js App
 * Router. All navigation still goes through Next.js (URLs, prefetching,
 * back/forward, deep links), so the app behaves like a normal Next app.
 */

import React, { useCallback, useMemo } from 'react';
import NextLink from 'next/link';
import {
  usePathname,
  useRouter,
  useParams as useNextParams,
  useSearchParams as useNextSearchParams,
} from 'next/navigation';

const NAV_STATE_PREFIX = 'mfg_nav_state:';

type NavigateOptions = {
  replace?: boolean;
  state?: any;
  scroll?: boolean;
};

export function stashNavigationState(path: string, state: any) {
  if (!path || state === undefined) return;
  try {
    sessionStorage.setItem(NAV_STATE_PREFIX + path, JSON.stringify(state));
  } catch {
    /* ignore quota / privacy errors */
  }
}

function readNavigationState(path: string) {
  try {
    const raw = sessionStorage.getItem(NAV_STATE_PREFIX + path);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function useNavigate() {
  const router = useRouter();

  return useCallback(
    (to: string | number, options: NavigateOptions = {}) => {
      if (typeof to === 'number') {
        if (to === -1) router.back();
        else if (to === 1) router.forward();
        else router.back();
        return;
      }

      if (options.state !== undefined) {
        const target = to.split('?')[0];
        stashNavigationState(target, options.state);
      }

      if (options.replace) router.replace(to);
      else router.push(to);
    },
    [router]
  );
}

export function useLocation() {
  const pathname = usePathname() || '/';
  const searchParams = useNextSearchParams();
  const search = searchParams?.toString() ? `?${searchParams.toString()}` : '';
  const hash = typeof window !== 'undefined' ? window.location.hash : '';

  return useMemo(
    () => ({
      pathname,
      search,
      hash,
      state: readNavigationState(pathname),
      key: `${pathname}${search}`,
    }),
    [pathname, search, hash]
  );
}

export function useParams<T extends Record<string, string | string[] | undefined> = any>(): T {
  const raw = useNextParams();
  return useMemo(() => {
    if (!raw || typeof raw !== 'object') return {} as T;
    const decoded: Record<string, string | string[] | undefined> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === 'string') {
        try {
          decoded[k] = decodeURIComponent(v);
        } catch {
          decoded[k] = v;
        }
      } else if (Array.isArray(v)) {
        decoded[k] = v.map((part) => {
          try {
            return decodeURIComponent(part);
          } catch {
            return part;
          }
        });
      } else {
        decoded[k] = v;
      }
    }
    return decoded as T;
  }, [raw]);
}

export function useSearchParams() {
  const router = useRouter();
  const pathname = usePathname() || '/';
  const nextParams = useNextSearchParams();

  const params = useMemo(
    () => new URLSearchParams(nextParams?.toString() || ''),
    [nextParams]
  );

  const setSearchParams = useCallback(
    (next: URLSearchParams | Record<string, string> | string, options: { replace?: boolean } = {}) => {
      let query = '';
      if (typeof next === 'string') query = next.replace(/^\?/, '');
      else if (next instanceof URLSearchParams) query = next.toString();
      else query = new URLSearchParams(next as Record<string, string>).toString();

      const href = query ? `${pathname}?${query}` : pathname;
      if (options.replace) router.replace(href);
      else router.push(href);
    },
    [router, pathname]
  );

  return [params, setSearchParams] as const;
}

type LinkProps = React.AnchorHTMLAttributes<HTMLAnchorElement> & {
  to: string;
  state?: any;
  replace?: boolean;
  scroll?: boolean;
  prefetch?: boolean;
};

export const Link = React.forwardRef<HTMLAnchorElement, LinkProps>(function Link(
  { to, state, replace, scroll, prefetch, onClick, ...rest },
  ref
) {
  const handleClick = useCallback(
    (event: React.MouseEvent<HTMLAnchorElement>) => {
      if (state !== undefined) stashNavigationState(to.split('?')[0], state);
      onClick?.(event);
    },
    [state, to, onClick]
  );

  return (
    <NextLink
      ref={ref}
      href={to}
      replace={replace}
      scroll={scroll}
      prefetch={prefetch}
      onClick={handleClick}
      {...rest}
    />
  );
});

export const NavLink = Link;

export function Navigate({ to, replace = false }: { to: string; replace?: boolean }) {
  const router = useRouter();
  React.useEffect(() => {
    if (replace) router.replace(to);
    else router.push(to);
  }, [router, to, replace]);
  return null;
}

export function Outlet({ children }: { children?: React.ReactNode }) {
  return <>{children}</>;
}
