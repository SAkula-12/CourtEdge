export const courtPath = '/account/court';

export function isCourtPath(pathname: string): boolean {
  return pathname === courtPath || pathname.startsWith(courtPath + '/');
}

export function courtDestination(href: string): string {
  if (href === '/gametime') return courtPath;
  if (href === '/profile') return '/account';
  if (/^\/data(?:[/?]|$)/.test(href)) return href.replace('/data', courtPath + '/history');
  return href;
}
