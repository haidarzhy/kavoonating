import { Head, Link, usePage } from '@inertiajs/react';
import { type ReactNode, useEffect, useState } from 'react';
import type { SharedPageProps } from '@/types/arc';

interface AppLayoutProps {
    title: string;
    children: ReactNode;
}

interface NavLinkItem {
    href: string;
    label: string;
    shortLabel: string;
    badge?: number;
    liveDot?: boolean;
    match: (url: string) => boolean;
}

export function AppLayout({ title, children }: AppLayoutProps) {
    const page = usePage<SharedPageProps>();
    const { navStats, squadSettings, status } = page.props;
    const flash = (page as { flash?: Record<string, unknown> }).flash;
    const flashToast = typeof flash?.toast === 'string' ? flash.toast : null;
    const activeMessage = flashToast ?? (typeof status === 'string' && status.length > 0 ? status : null);

    const [toastText, setToastText] = useState<string | null>(activeMessage);

    useEffect(() => {
        if (!activeMessage) {
            return;
        }
        setToastText(activeMessage);
        const timer = window.setTimeout(() => {
            setToastText(null);
        }, 4500);
        return () => window.clearTimeout(timer);
    }, [activeMessage]);

    const currentUrl = page.url.split('?')[0] ?? '/';

    const navItems: NavLinkItem[] = [
        {
            href: '/',
            label: 'Topside Plan',
            shortLabel: 'Plan',
            badge: navStats?.topside_targets ?? 0,
            match: (url) => url === '/',
        },
        {
            href: '/needs',
            label: 'Needs & Upgrades',
            shortLabel: 'Needs',
            badge: navStats?.active_goals ?? 0,
            match: (url) => url.startsWith('/needs'),
        },
        {
            href: '/stash',
            label: 'Stash',
            shortLabel: 'Stash',
            badge: navStats?.stash_items ?? 0,
            match: (url) => url.startsWith('/stash'),
        },
        {
            href: '/catalog',
            label: 'Wiki Catalog',
            shortLabel: 'Catalog',
            badge: navStats?.catalog_items ?? 0,
            match: (url) => url.startsWith('/catalog') || url.startsWith('/items/'),
        },
        {
            href: '/mcp-setup',
            label: 'MCP Connect',
            shortLabel: 'MCP',
            liveDot: true,
            match: (url) => url.startsWith('/mcp-setup'),
        },
    ];

    return (
        <div className="flex min-h-screen flex-col text-[#ECE2D0]">
            <Head title={`${title} — Kavoonating`} />

            {/* ARC Raiders cassette racing stripe accent */}
            <div className="cassette-stripe-bar h-1.5 w-full shrink-0" />

            <header className="sticky top-0 z-30 border-b border-[#352F42] bg-[#130918]/92 backdrop-blur-md">
                <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
                    <Link href="/" className="group flex items-center gap-3">
                        <div className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-[#FFBC13]/50 bg-[#1E1B24] shadow-[0_0_20px_rgba(255,188,19,0.18)] transition group-hover:border-[#FFBC13]">
                            <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none" aria-hidden="true">
                                <path d="M4 21L13.5 5H17.5L24 21H19.8L18.4 17.3H11.6L9.7 21H4Z" fill="#ECE2D0" />
                                <path d="M13.1 13.9H17L15.1 8.8L13.1 13.9Z" fill="#130918" />
                                <rect x="4" y="23" width="5" height="2" fill="#E53935" />
                                <rect x="9" y="23" width="5" height="2" fill="#FFBC13" />
                                <rect x="14" y="23" width="5" height="2" fill="#26BF57" />
                                <rect x="19" y="23" width="5" height="2" fill="#00A9F2" />
                            </svg>
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <span className="font-display text-xl font-bold tracking-wider uppercase text-[#ECE2D0]">
                                    Kavoonating
                                </span>
                                <span className="hidden rounded border border-[#FFBC13]/35 bg-[#FFBC13]/12 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#FFBC13] sm:inline-block">
                                    Speranza OS
                                </span>
                            </div>
                            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#A89FB5]">
                                {squadSettings
                                    ? `${squadSettings.raider_one_name} & ${squadSettings.raider_two_name}`
                                    : 'ARC Raiders Duo Terminal'}
                            </p>
                        </div>
                    </Link>

                    <nav aria-label="Primary" className="flex flex-wrap items-center gap-1.5">
                        {navItems.map((item) => {
                            const active = item.match(currentUrl);
                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
                                        active
                                            ? 'border-[#FFBC13]/65 bg-[#FFBC13]/14 text-[#FFD866] shadow-[0_0_16px_rgba(255,188,19,0.12)]'
                                            : 'border-transparent bg-[#1E1B24]/80 text-[#A89FB5] hover:border-[#352F42] hover:bg-[#262230] hover:text-[#ECE2D0]'
                                    }`}
                                >
                                    {item.liveDot && (
                                        <span className="relative flex h-2 w-2">
                                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#26BF57] opacity-75" />
                                            <span className="relative inline-flex h-2 w-2 rounded-full bg-[#26BF57]" />
                                        </span>
                                    )}
                                    <span className="hidden md:inline">{item.label}</span>
                                    <span className="md:hidden">{item.shortLabel}</span>
                                    {item.liveDot ? (
                                        <span className="hidden rounded border border-[#26BF57]/40 bg-[#26BF57]/12 px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#5EE089] xl:inline">
                                            Authless MCP
                                        </span>
                                    ) : (
                                        <span
                                            className={`rounded px-1.5 py-0.5 font-mono text-[11px] ${
                                                active
                                                    ? 'bg-[#FFBC13]/25 text-[#FFD866]'
                                                    : 'bg-[#130918] text-[#A89FB5]'
                                            }`}
                                        >
                                            {item.badge}
                                        </span>
                                    )}
                                </Link>
                            );
                        })}
                    </nav>
                </div>
            </header>

            {toastText && (
                <div className="fixed right-4 bottom-5 z-50 max-w-md animate-[fadeIn_160ms_ease-out]">
                    <div className="flex items-start gap-3 rounded-xl border border-[#FFBC13]/55 bg-[#1E1B24]/95 px-4 py-3 shadow-2xl backdrop-blur-md">
                        <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#FFBC13]" />
                        <p className="text-sm font-medium text-[#ECE2D0]">{toastText}</p>
                        <button
                            type="button"
                            onClick={() => setToastText(null)}
                            className="ml-2 rounded p-0.5 text-xs text-[#A89FB5] transition hover:text-[#ECE2D0]"
                            aria-label="Dismiss notification"
                        >
                            ✕
                        </button>
                    </div>
                </div>
            )}

            <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:py-8">{children}</main>

            <footer className="mt-12 border-t border-[#352F42]/80 bg-[#130918]/80">
                <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 font-mono text-xs text-[#A89FB5] sm:px-6">
                    <div className="flex items-center gap-2">
                        <span className="inline-block h-2 w-2 rounded-full bg-[#FFBC13]" />
                        <span>KAVOONATING // SPERANZA DUO LOOT & CRAFTING TERMINAL</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <a
                            href="https://arcraiders.wiki"
                            target="_blank"
                            rel="noreferrer"
                            className="transition hover:text-[#FFBC13]"
                        >
                            Data &amp; Icons: arcraiders.wiki
                        </a>
                        <span className="text-[#352F42]">|</span>
                        <Link href="/mcp-setup" className="transition hover:text-[#FFBC13]">
                            Authless MCP Endpoint
                        </Link>
                    </div>
                </div>
            </footer>
        </div>
    );
}
