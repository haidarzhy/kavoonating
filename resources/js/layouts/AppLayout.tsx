import { Head, Link, usePage } from '@inertiajs/react';
import { type ReactNode, useEffect, useState } from 'react';
import type { SharedPageProps } from '@/types/arc';

interface AppLayoutProps {
    title: string;
    children: ReactNode;
}

interface NavLinkItem {
    href: string;
    code: string;
    label: string;
    shortLabel: string;
    badge?: number;
    isMcp?: boolean;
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
        }, 4200);
        return () => window.clearTimeout(timer);
    }, [activeMessage]);

    const currentUrl = page.url.split('?')[0] ?? '/';

    const navItems: NavLinkItem[] = [
        {
            href: '/',
            code: '01',
            label: 'RAID BOARD',
            shortLabel: 'RAID',
            badge: navStats?.topside_targets ?? 0,
            match: (url) => url === '/',
        },
        {
            href: '/needs',
            code: '02',
            label: 'NEEDS',
            shortLabel: 'NEEDS',
            badge: navStats?.active_goals ?? 0,
            match: (url) => url.startsWith('/needs'),
        },
        {
            href: '/recipe-tree',
            code: '03',
            label: 'RECIPE TREE',
            shortLabel: 'TREE',
            badge: navStats?.active_goals ?? 0,
            match: (url) => url.startsWith('/recipe-tree'),
        },
        {
            href: '/workshop',
            code: '04',
            label: 'WORKSHOP',
            shortLabel: 'BENCH',
            badge: 8,
            match: (url) => url.startsWith('/workshop'),
        },
        {
            href: '/maps',
            code: '05',
            label: 'MAPS',
            shortLabel: 'MAPS',
            badge: navStats?.maps_count ?? 7,
            match: (url) => url.startsWith('/maps'),
        },
        {
            href: '/stash',
            code: '06',
            label: 'STASH & SCREENSHOTS',
            shortLabel: 'STASH',
            badge: navStats?.stash_items ?? 0,
            match: (url) => url.startsWith('/stash'),
        },
        {
            href: '/mcp-setup',
            code: '07',
            label: 'MCP LINK',
            shortLabel: 'MCP',
            isMcp: true,
            match: (url) => url.startsWith('/mcp-setup'),
        },
        {
            href: '/catalog',
            code: '08',
            label: 'CATALOG',
            shortLabel: 'INDEX',
            badge: navStats?.catalog_items ?? 0,
            match: (url) => url.startsWith('/catalog') || url.startsWith('/items/'),
        },
    ];

    return (
        <div className="flex min-h-screen flex-col overflow-x-clip text-[#ECE2D0]">
            <Head title={`${title} // KAVOONATING`} />

            {/* Crisp 4-band ARC Raiders cassette racing stripe */}
            <div className="arc-stripes-h h-1 w-full shrink-0" />

            <header className="sticky top-0 z-30 border-b border-[#2F2E28] bg-[#0C0C0B]">
                <div className="mx-auto flex max-w-[1480px] flex-wrap items-stretch justify-between gap-2 px-4 sm:px-6">
                    {/* Brand Hardware Plate */}
                    <Link href="/" className="group flex items-center gap-3 py-2.5">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#3E3D35] bg-[#181815] transition group-hover:border-[#FFBC13]">
                            <svg viewBox="0 0 28 28" className="h-6 w-6" fill="none" aria-hidden="true">
                                <path
                                    d="M4 20.5L13.2 4.5H17.3L24 20.5H19.7L18.2 16.8H11.4L9.5 20.5H4Z"
                                    fill="#ECE2D0"
                                />
                                <path d="M12.9 13.5H16.8L14.9 8.4L12.9 13.5Z" fill="#0C0C0B" />
                                <rect x="4" y="22.5" width="5" height="2" fill="#E62E2D" />
                                <rect x="9" y="22.5" width="5" height="2" fill="#F37021" />
                                <rect x="14" y="22.5" width="5" height="2" fill="#FFBC13" />
                                <rect x="19" y="22.5" width="5" height="2" fill="#00A9E0" />
                            </svg>
                        </div>
                        <div className="leading-none">
                            <div className="flex items-center gap-2">
                                <span className="font-display text-2xl font-extrabold tracking-[0.06em] uppercase text-[#F4EDE0]">
                                    KAVOONATING
                                </span>
                                <span className="hidden border border-[#3E3D35] bg-[#181815] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#FFBC13] sm:inline-block">
                                    ARC // HUD
                                </span>
                            </div>
                            <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#969184]">
                                SPERANZA.DB //{' '}
                                {squadSettings
                                    ? `${squadSettings.raider_one_name.toUpperCase()} + ${squadSettings.raider_two_name.toUpperCase()}`
                                    : 'DUO SQUAD'}
                            </p>
                        </div>
                    </Link>

                    {/* Swiss-Grid Navigation Rail */}
                    <nav aria-label="Primary" className="flex flex-wrap items-center gap-1 py-2">
                        {navItems.map((item) => {
                            const active = item.match(currentUrl);
                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    prefetch={['mount', 'hover']}
                                    className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 font-mono text-xs font-semibold uppercase tracking-wider transition xl:gap-2 xl:px-3 ${
                                        active
                                            ? 'border-[#ECE2D0] bg-[#ECE2D0] text-[#0C0C0B]'
                                            : 'border-[#2F2E28] bg-[#181815] text-[#969184] hover:border-[#ECE2D0]/60 hover:text-[#F4EDE0]'
                                    }`}
                                >
                                    <span
                                        className={`hidden text-[10px] lg:inline ${
                                            active ? 'text-[#0C0C0B]/60' : 'text-[#6E6A60]'
                                        }`}
                                    >
                                        {item.code}
                                    </span>
                                    {item.isMcp && (
                                        <span
                                            className={`h-2 w-2 shrink-0 ${active ? 'bg-[#0C0C0B]' : 'bg-[#26BF57]'}`}
                                        />
                                    )}
                                    <span className="hidden xl:inline">{item.label}</span>
                                    <span className="xl:hidden">{item.shortLabel}</span>
                                    {item.isMcp ? (
                                        <span
                                            className={`hidden px-1 py-0.5 text-[10px] xl:inline ${
                                                active ? 'bg-[#0C0C0B] text-[#FFBC13]' : 'bg-[#121210] text-[#26BF57]'
                                            }`}
                                        >
                                            OPEN
                                        </span>
                                    ) : (
                                        <span
                                            className={`tabular-nums px-1.5 py-0.5 text-[11px] ${
                                                active ? 'bg-[#0C0C0B] text-[#ECE2D0]' : 'bg-[#121210] text-[#ECE2D0]'
                                            }`}
                                        >
                                            {String(item.badge ?? 0).padStart(2, '0')}
                                        </span>
                                    )}
                                </Link>
                            );
                        })}
                    </nav>
                </div>
            </header>

            {toastText && (
                <div className="fixed right-4 bottom-4 z-50 max-w-md">
                    <div className="flex items-start gap-3 border border-[#0C0C0B] border-l-4 border-l-[#FFBC13] bg-[#ECE2D0] px-4 py-3 text-[#0C0C0B]">
                        <div className="min-w-0 flex-1">
                            <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#0C0C0B]/65">
                                SPERANZA // LOG
                            </div>
                            <p className="mt-0.5 text-sm font-semibold">{toastText}</p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setToastText(null)}
                            className="border border-[#0C0C0B]/25 px-1.5 py-0.5 font-mono text-xs font-bold text-[#0C0C0B] hover:bg-[#0C0C0B] hover:text-[#ECE2D0]"
                            aria-label="Dismiss notification"
                        >
                            ×
                        </button>
                    </div>
                </div>
            )}

            <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-5 sm:px-6 lg:py-6">{children}</main>

            <footer className="mt-10 border-t border-[#2F2E28] bg-[#0C0C0B]">
                <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 font-mono text-[11px] uppercase tracking-wider text-[#6E6A60] sm:px-6">
                    <div className="flex items-center gap-3">
                        <span className="arc-stripes-h inline-block h-2 w-8" />
                        <span>KAVOONATING // SPERANZA TACTICAL TERMINAL</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-4">
                        <a
                            href="https://arcraiders.wiki"
                            target="_blank"
                            rel="noreferrer"
                            className="text-[#969184] transition hover:text-[#FFBC13]"
                        >
                            CATALOG: ARCRAIDERS.WIKI
                        </a>
                        <Link href="/mcp-setup" className="text-[#969184] transition hover:text-[#FFBC13]">
                            MCP: AUTHLESS HTTP
                        </Link>
                    </div>
                </div>
            </footer>
        </div>
    );
}
