'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useWallet } from '@/hooks/use-wallet';
import { WalletConnector } from '@/components/wallet-connector';
import { cn } from '@/lib/utils';
import { Leaf, Store, Trophy, Users, Webhook, FileBarChart, GitMerge, Shield, Settings, Menu, X } from 'lucide-react';

const publicLinks = [
  { href: '/', label: 'Market', icon: Leaf },
  { href: '/credits', label: 'Credits', icon: Store },
  { href: '/marketplace', label: 'Marketplace', icon: Store },
];

const authLinks = [
  { href: '/portfolio', label: 'Portfolio', icon: Trophy },
  { href: '/verifier', label: 'Verifier', icon: Shield },
  { href: '/bridge', label: 'Bridge', icon: GitMerge },
  { href: '/reporting', label: 'Reporting', icon: FileBarChart },
  { href: '/retire', label: 'Retire', icon: Users },
  { href: '/webhooks', label: 'Webhooks', icon: Webhook },
  { href: '/admin', label: 'Admin', icon: Settings },
];

export function Navigation() {
  const pathname = usePathname();
  const { wallet } = useWallet();
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleLinks = wallet?.isConnected
    ? [...publicLinks, ...authLinks]
    : publicLinks;

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container-page flex h-16 items-center justify-between">
        <div className="flex items-center gap-8">
          <Link href="/" className="flex items-center gap-2">
            <Leaf className="h-6 w-6 text-primary" />
            <span className="font-bold text-lg">CarbonVeritas</span>
          </Link>

          <nav className="hidden md:flex items-center gap-6">
            {visibleLinks.map((link) => {
              const Icon = link.icon;
              const isActive = pathname === link.href || (link.href !== '/' && pathname.startsWith(link.href));
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    'flex items-center gap-1.5 text-sm font-medium transition-colors hover:text-primary',
                    isActive ? 'text-primary' : 'text-muted-foreground',
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <WalletConnector />
          <button
            type="button"
            aria-label="Toggle navigation menu"
            className="md:hidden inline-flex items-center justify-center rounded-md p-2 text-muted-foreground hover:text-foreground"
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {mobileOpen && (
        <nav className="md:hidden border-t bg-background px-4 py-3 space-y-1">
          {visibleLinks.map((link) => {
            const Icon = link.icon;
            const isActive = pathname === link.href || (link.href !== '/' && pathname.startsWith(link.href));
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  'flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium',
                  isActive ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className="h-4 w-4" />
                {link.label}
              </Link>
            );
          })}
        </nav>
      )}
    </header>
  );
}
