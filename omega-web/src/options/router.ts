import { useEffect, useRef, useState } from 'react';

export type RouteName = 'ui' | 'general' | 'io' | 'theme' | 'builtin' | 'profile' | 'about';

export interface Route {
  name: RouteName;
  path: string;
  profileName?: string;
}

const SIMPLE_ROUTES: RouteName[] = ['ui', 'general', 'io', 'theme', 'builtin', 'about'];

export function hashToPath(hash: string): string {
  return hash.replace(/^#!?/, '').split('?')[0];
}

export function parsePath(path: string): Route | null {
  for (const name of SIMPLE_ROUTES) {
    if (path === '/' + name) return { name, path };
  }
  const prefix = '/profile/';
  if (path.startsWith(prefix) && path.length > prefix.length) {
    let profileName = path.slice(prefix.length);
    try {
      profileName = decodeURIComponent(profileName);
    } catch {
      // keep the raw value when it is not valid URI encoding
    }
    return { name: 'profile', path, profileName };
  }
  return null;
}

export interface UseHashRouteOptions {
  lastUrl?: () => string | undefined;
  onRouteChange?: (route: Route) => void;
  canLeave?: () => boolean;
}

/** Resolves the initial route: empty hash restores lastUrl, unknown paths fall back to /about. */
export function resolveInitialPath(hash: string, lastUrl?: () => string | undefined): string {
  const path = hashToPath(hash);
  if (path === '' || path === '/') {
    const last = lastUrl?.();
    if (last && parsePath(last)) return last;
    return '/about';
  }
  return parsePath(path) ? path : '/about';
}

export function useHashRoute({ lastUrl, onRouteChange, canLeave }: UseHashRouteOptions = {}): Route {
  const [route, setRoute] = useState<Route>(() => {
    const path = resolveInitialPath(window.location.hash, lastUrl);
    return parsePath(path)!;
  });
  const routeRef = useRef(route);
  const canLeaveRef = useRef(canLeave);
  canLeaveRef.current = canLeave;
  const onChangeRef = useRef(onRouteChange);
  onChangeRef.current = onRouteChange;

  useEffect(() => {
    if (hashToPath(window.location.hash) !== routeRef.current.path) {
      window.history.replaceState(null, '', '#' + routeRef.current.path);
    }
    onChangeRef.current?.(routeRef.current);

    const onHashChange = () => {
      const path = hashToPath(window.location.hash);
      if (path === routeRef.current.path) return;
      if (canLeaveRef.current && !canLeaveRef.current()) {
        window.history.replaceState(null, '', '#' + routeRef.current.path);
        return;
      }
      const parsed = parsePath(path) ?? parsePath('/about')!;
      if (parsed.path !== path) {
        window.history.replaceState(null, '', '#' + parsed.path);
      }
      routeRef.current = parsed;
      setRoute(parsed);
      onChangeRef.current?.(parsed);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  return route;
}
