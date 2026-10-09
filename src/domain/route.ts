/** Where you are in the app, as it appears after the # in the address. */

export interface Route {
  tab: string | null;
  id: string | null;
}

export function parseRoute(hash: string): Route {
  const [tab, ...rest] = hash.replace(/^#\/?/, '').split('/');
  const id = rest.join('/');
  return {
    tab: tab ? decodeURIComponent(tab) : null,
    id: id ? decodeURIComponent(id) : null,
  };
}

export function routeHash(route: Route): string {
  if (!route.tab) return '#/';
  const tab = encodeURIComponent(route.tab);
  return route.id ? `#/${tab}/${encodeURIComponent(route.id)}` : `#/${tab}`;
}
