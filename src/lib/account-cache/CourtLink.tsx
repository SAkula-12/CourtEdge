'use client';

import Link from 'next/link';
import type { AnchorHTMLAttributes } from 'react';
import { courtDestination, isCourtPath } from './paths';
import { usePathname } from 'next/navigation';

// Crossing the private court boundary discards the database handle, encryption
// key and scoring store. Reopening also verifies the active server session.
export function CourtLink({ href, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return isCourtPath(usePathname())
    ? <a {...props} href={courtDestination(href)} />
    : <Link {...props} href={href} />;
}
