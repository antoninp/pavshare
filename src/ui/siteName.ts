/** The deployment's own short name, as the page's head gives it, for screens shown before the household's settings can be read. */
export function siteName(head: Pick<ParentNode, 'querySelector'> = document): string {
  return head.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]')?.content.trim() || 'Pavshare';
}
