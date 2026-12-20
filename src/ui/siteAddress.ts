/** The app's address as it is served, in a folder of a site as well as at its root, for links shared with the house. */
export function siteAddress(location: Pick<Location, 'origin' | 'pathname'> = window.location): string {
  return location.origin + location.pathname.replace(/\/(index\.html)?$/, '');
}
