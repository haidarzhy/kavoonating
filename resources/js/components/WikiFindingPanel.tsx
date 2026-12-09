import { Link } from '@inertiajs/react';
import { useState } from 'react';
import {
    type ItemFindingData,
    type MapCallout,
    mapDisplayName,
    sourceMethodClasses,
    sourceMethodLabel,
    zoneMicroCode,
} from '@/types/arc';

export interface ZoneIconPillProps {
    zone: string;
    iconUrl?: string | null;
    active?: boolean;
    compact?: boolean;
    onClick?: () => void;
    href?: string;
}

export function ZoneIconPill({ zone, iconUrl, active = false, compact = false, onClick, href }: ZoneIconPillProps) {
    const [imgFailed, setImgFailed] = useState(false);
    const validSrc = iconUrl && iconUrl.trim().length > 0 ? iconUrl.trim() : null;

    const baseClasses = `inline-flex items-center gap-1.5 border font-mono font-bold uppercase tracking-wider transition ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-1 text-[10px]'
    } ${
        active
            ? 'border-[#00A9E0] bg-[#00A9E0] text-[#0C0C0B]'
            : 'border-[#3E3D35] bg-[#121210] text-[#ECE2D0] hover:border-[#FFBC13] hover:text-[#FFBC13]'
    }`;

    const content = (
        <>
            {validSrc && !imgFailed ? (
                <img
                    src={validSrc}
                    alt={`${zone} zone icon`}
                    loading="lazy"
                    onError={() => setImgFailed(true)}
                    className={`${compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} shrink-0 object-contain ${
                        active ? 'brightness-0' : ''
                    }`}
                />
            ) : (
                <span
                    className={`px-1 text-[8px] font-extrabold ${
                        active ? 'bg-[#0C0C0B] text-[#00A9E0]' : 'bg-[#1F1F1B] text-[#969184]'
                    }`}
                >
                    {zoneMicroCode(zone)}
                </span>
            )}
            <span>{zone}</span>
        </>
    );

    if (onClick) {
        return (
            <button type="button" onClick={onClick} className={baseClasses}>
                {content}
            </button>
        );
    }

    if (href) {
        return (
            <Link href={href} className={baseClasses}>
                {content}
            </Link>
        );
    }

    return (
        <span
            className={`inline-flex items-center gap-1.5 border font-mono font-semibold uppercase tracking-wider ${
                compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[10px]'
            } ${
                active ? 'border-[#00A9E0] bg-[#00A9E0] text-[#0C0C0B]' : 'border-[#2F2E28] bg-[#121210] text-[#ECE2D0]'
            }`}
        >
            {content}
        </span>
    );
}

interface WikiFindingPanelProps {
    itemSlug: string;
    itemName: string;
    locations: string[];
    findingData?: ItemFindingData | null;
    zoneIcons?: Record<string, string>;
    onSelectCallout?: (callout: MapCallout) => void;
    compact?: boolean;
}

export function WikiFindingPanel({
    itemSlug,
    itemName,
    locations,
    findingData,
    zoneIcons = {},
    onSelectCallout,
    compact = false,
}: WikiFindingPanelProps) {
    const sourceMethods = findingData?.source_methods ?? [];
    const arcSources = findingData?.arc_sources ?? [];
    const containerSources = findingData?.container_sources ?? [];
    const traderOffers = findingData?.trader_offers ?? [];
    const mapCallouts = findingData?.map_callouts ?? [];
    const wikiGuide = findingData?.wiki_guide?.trim() || null;

    const hasDetailedSources =
        arcSources.length > 0 ||
        containerSources.length > 0 ||
        traderOffers.length > 0 ||
        mapCallouts.length > 0 ||
        wikiGuide !== null;

    const hasAnyIntel = locations.length > 0 || sourceMethods.length > 0 || hasDetailedSources;

    if (!hasAnyIntel) {
        return (
            <div className="border border-[#2F2E28] bg-[#121210] p-4 font-mono text-xs uppercase text-[#969184]">
                NO SPECIFIC WIKI SOURCE TAGS RECORDED FOR {itemName.toUpperCase()} — CHECK CRAFTING OR SALVAGE CHAINS
                BELOW.
            </div>
        );
    }

    return (
        <div className={compact ? 'space-y-3' : 'space-y-4'}>
            {/* Top Strip: Official Loot Zones & Acquisition Methods */}
            <div className="grid gap-3 md:grid-cols-2">
                <div className="border border-[#2F2E28] bg-[#121210] p-3">
                    <div className="mb-2 flex items-center justify-between font-mono text-[10px] font-bold uppercase tracking-widest text-[#969184]">
                        <span>OFFICIAL LOOT ZONES</span>
                        <span className="text-[#6E6A60] tabular-nums">{locations.length}</span>
                    </div>
                    {locations.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                            {locations.map((loc) => (
                                <ZoneIconPill
                                    key={loc}
                                    zone={loc}
                                    iconUrl={zoneIcons[loc]}
                                    href={`/maps?zone=${encodeURIComponent(loc)}&item=${encodeURIComponent(itemSlug)}`}
                                />
                            ))}
                        </div>
                    ) : (
                        <span className="font-mono text-[11px] uppercase text-[#6E6A60]">
                            NO FIXED ZONE RESTRICTION
                        </span>
                    )}
                </div>

                <div className="border border-[#2F2E28] bg-[#121210] p-3">
                    <div className="mb-2 flex items-center justify-between font-mono text-[10px] font-bold uppercase tracking-widest text-[#969184]">
                        <span>ACQUISITION METHODS</span>
                        <span className="text-[#6E6A60] tabular-nums">{sourceMethods.length}</span>
                    </div>
                    {sourceMethods.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                            {sourceMethods.map((method) => (
                                <span
                                    key={method}
                                    className={`inline-flex items-center border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${sourceMethodClasses(method)}`}
                                >
                                    {sourceMethodLabel(method)}
                                </span>
                            ))}
                        </div>
                    ) : (
                        <span className="font-mono text-[11px] uppercase text-[#6E6A60]">
                            GENERAL TOPSIDE SCAVENGING
                        </span>
                    )}
                </div>
            </div>

            {/* Middle Row: ARC Enemy Drops, Containers / Spots, Trader Offers */}
            {(arcSources.length > 0 || containerSources.length > 0 || traderOffers.length > 0) && (
                <div className="grid gap-3 md:grid-cols-3">
                    {arcSources.length > 0 && (
                        <div className="border border-[#E62E2D]/45 bg-[#121210] p-3">
                            <div className="mb-2 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-[#FF6B6A]">
                                <span className="h-2 w-2 bg-[#E62E2D]" />
                                <span>ARC ENEMY DROPS ({arcSources.length})</span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {arcSources.map((arc) => (
                                    <span
                                        key={arc}
                                        className="border border-[#E62E2D]/60 bg-[#E62E2D]/12 px-2 py-0.5 font-mono text-[11px] font-bold uppercase text-[#F4EDE0]"
                                    >
                                        {arc}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}

                    {containerSources.length > 0 && (
                        <div className="border border-[#00A9E0]/45 bg-[#121210] p-3">
                            <div className="mb-2 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-[#00A9E0]">
                                <span className="h-2 w-2 bg-[#00A9E0]" />
                                <span>BEST CONTAINERS &amp; SPOTS ({containerSources.length})</span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {containerSources.map((container) => (
                                    <span
                                        key={container}
                                        className="border border-[#00A9E0]/50 bg-[#00A9E0]/10 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase text-[#ECE2D0]"
                                    >
                                        {container}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}

                    {traderOffers.length > 0 && (
                        <div className="border border-[#FFBC13]/50 bg-[#121210] p-3">
                            <div className="mb-2 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-[#FFBC13]">
                                <span className="h-2 w-2 bg-[#FFBC13]" />
                                <span>SPERANZA TRADER OFFERS ({traderOffers.length})</span>
                            </div>
                            <div className="space-y-1.5">
                                {traderOffers.map((offer, idx) => (
                                    <div
                                        key={`${offer.trader}-${idx}`}
                                        className="flex flex-wrap items-center justify-between gap-2 border border-[#2F2E28] bg-[#181815] px-2.5 py-1.5 font-mono text-[11px]"
                                    >
                                        <span className="font-bold uppercase text-[#F4EDE0]">{offer.trader}</span>
                                        <div className="flex items-center gap-2 tabular-nums">
                                            {offer.price !== null && (
                                                <span className="font-bold text-[#FFBC13]">
                                                    {offer.price.toLocaleString()}
                                                    {offer.currency ? ` ${offer.currency.toUpperCase()}` : '¢'}
                                                </span>
                                            )}
                                            {offer.daily_limit !== null && (
                                                <span className="border border-[#3E3D35] bg-[#0C0C0B] px-1.5 py-0.5 text-[10px] text-[#969184]">
                                                    {offer.daily_limit}/DAY
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Explicit Wiki Map & POI Callouts */}
            {mapCallouts.length > 0 && (
                <div className="border border-[#FFBC13]/60 bg-[#121210]">
                    <div className="flex items-center justify-between border-b border-[#2F2E28] bg-[#181815] px-3 py-1.5">
                        <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-widest text-[#FFBC13]">
                            <span className="bg-[#FFBC13] px-1.5 py-0.5 text-[#0C0C0B]">WIKI CALLOUTS</span>
                            <span>VERIFIED MAP &amp; POI SPOTS ({mapCallouts.length})</span>
                        </div>
                        <span className="hidden font-mono text-[10px] uppercase text-[#6E6A60] sm:inline">
                            CLICK TO LOCATE ON MAP
                        </span>
                    </div>
                    <div className="grid divide-y divide-[#2F2E28] sm:grid-cols-2 sm:divide-x">
                        {mapCallouts.map((callout, idx) => {
                            const mapTitle = mapDisplayName(callout.map_slug);
                            const inner = (
                                <>
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="bg-[#ECE2D0] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#0C0C0B]">
                                                {mapTitle}
                                            </span>
                                            {callout.poi_name && (
                                                <span className="font-display text-sm font-bold uppercase tracking-wide text-[#FFBC13]">
                                                    → {callout.poi_name}
                                                </span>
                                            )}
                                        </div>
                                        <span className="font-mono text-[10px] font-bold uppercase text-[#00A9E0]">
                                            LOCATE ↗
                                        </span>
                                    </div>
                                    {callout.note && (
                                        <p className="mt-1.5 text-xs leading-relaxed text-[#ECE2D0]/85">
                                            {callout.note}
                                        </p>
                                    )}
                                </>
                            );

                            if (onSelectCallout) {
                                return (
                                    <button
                                        key={`${callout.map_slug}-${callout.poi_name ?? idx}-${idx}`}
                                        type="button"
                                        onClick={() => onSelectCallout(callout)}
                                        className="block w-full bg-[#121210] p-3 text-left transition hover:bg-[#1F1F1B]"
                                    >
                                        {inner}
                                    </button>
                                );
                            }

                            return (
                                <Link
                                    key={`${callout.map_slug}-${callout.poi_name ?? idx}-${idx}`}
                                    href={`/maps?map=${encodeURIComponent(callout.map_slug)}&item=${encodeURIComponent(itemSlug)}`}
                                    className="block bg-[#121210] p-3 transition hover:bg-[#1F1F1B]"
                                >
                                    {inner}
                                </Link>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Dedicated Wiki Field Guide Prose */}
            {wikiGuide && (
                <div className="border border-[#3E3D35] border-l-4 border-l-[#00A9E0] bg-[#121210] p-3.5">
                    <div className="mb-1.5 flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-widest text-[#00A9E0]">
                        <span>WIKI INTEL // FIELD FINDING GUIDE</span>
                    </div>
                    <p className="whitespace-pre-line text-xs leading-relaxed text-[#ECE2D0]/90 sm:text-sm">
                        {wikiGuide}
                    </p>
                </div>
            )}
        </div>
    );
}
