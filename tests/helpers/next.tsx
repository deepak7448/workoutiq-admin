/* next/navigation + next/link stand-ins for component tests (no app router in jsdom). */
import { vi } from 'vitest';

/* Loaded as a vitest setup file so the mocks apply before any module imports next/*. */
export const nav = { path: '/dashboard', push: vi.fn(), replace: vi.fn(), search: new URLSearchParams() };

vi.mock('next/navigation', () => ({
  usePathname: () => nav.path,
  useRouter: () => ({ push: nav.push, replace: nav.replace, back: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => nav.search,
  redirect: vi.fn(),
}));

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));
