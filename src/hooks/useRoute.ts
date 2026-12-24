import { useEffect, useState } from 'react';

const listeners = new Set<() => void>();

/** Goes to another page of the app, such as "/packs", without loading the site again. */
export function navigate(path: string): void {
  if (path === window.location.pathname) return;
  window.history.pushState(null, '', path);
  listeners.forEach((listener) => listener());
}

/** A plain click on a link to one of the app's own pages, which the app can show itself. */
function ownPage(event: MouseEvent): string | null {
  if (event.defaultPrevented || event.button !== 0) return null;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const link = (event.target as Element | null)?.closest?.('a');
  if (!link || link.target === '_blank' || link.hasAttribute('download')) return null;
  const url = new URL(link.href, window.location.href);
  return url.origin === window.location.origin ? url.pathname : null;
}

// Addresses used to look like "/#/packs/abc". An old bookmark is sent to the new one.
function fromOldAddress(): void {
  const old = /^#\/(.*)$/.exec(window.location.hash);
  if (old) window.history.replaceState(null, '', `/${old[1]}${window.location.search}`);
}

/** The part of the address after the first "/", such as "packs/abc" or "" for the home page. */
export function useRoute(): string {
  const [path, setPath] = useState(() => {
    fromOldAddress();
    return window.location.pathname;
  });
  useEffect(() => {
    const onChange = () => setPath(window.location.pathname);
    const onClick = (event: MouseEvent) => {
      const page = ownPage(event);
      if (page === null) return;
      event.preventDefault();
      navigate(page);
    };
    listeners.add(onChange);
    window.addEventListener('popstate', onChange);
    document.addEventListener('click', onClick);
    return () => {
      listeners.delete(onChange);
      window.removeEventListener('popstate', onChange);
      document.removeEventListener('click', onClick);
    };
  }, []);
  return path.replace(/^\/+|\/+$/g, '');
}
