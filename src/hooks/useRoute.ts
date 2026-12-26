import { useEffect, useState } from 'react';

const listeners = new Set<() => void>();

/** Asked before the app leaves the page it is on; answers false to stay. */
let leaveGuard: (() => boolean) | null = null;
/** The page the app is showing, kept so that a refused Back can be undone */
let shown = window.location.pathname;

/**
 * Sets what is asked before leaving the page, for a page with work that is not saved.
 * Pass null to stop asking.
 */
export function setLeaveGuard(guard: (() => boolean) | null): void {
  leaveGuard = guard;
}

const mayLeave = () => leaveGuard === null || leaveGuard();

/**
 * Goes to another page of the app, such as "/packs", without loading the site again.
 * With `replace`, the new address takes the place of the current one in the history,
 * and nothing is asked: it is the same page under its lasting address.
 */
export function navigate(path: string, { replace = false } = {}): void {
  if (path === window.location.pathname) return;
  if (replace) window.history.replaceState(null, '', path);
  else if (mayLeave()) window.history.pushState(null, '', path);
  else return;
  shown = path;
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
    // Back and Forward have already changed the address: when leaving is refused, the
    // address of the page still shown is put back.
    const onHistory = () => {
      if (window.location.pathname !== shown && !mayLeave()) {
        window.history.pushState(null, '', shown);
        return;
      }
      shown = window.location.pathname;
      onChange();
    };
    const onClick = (event: MouseEvent) => {
      const page = ownPage(event);
      if (page === null) return;
      event.preventDefault();
      navigate(page);
    };
    listeners.add(onChange);
    window.addEventListener('popstate', onHistory);
    document.addEventListener('click', onClick);
    return () => {
      listeners.delete(onChange);
      window.removeEventListener('popstate', onHistory);
      document.removeEventListener('click', onClick);
    };
  }, []);
  return path.replace(/^\/+|\/+$/g, '');
}
