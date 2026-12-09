import { Link, router, usePage } from '@inertiajs/react';
import { useEffect, useMemo, useState } from 'react';
import { ActionBadge, RarityBadge } from '@/components/Badges';
import { InteractiveTacticalMap, type TacticalMapPoi } from '@/components/InteractiveTacticalMap';
import { ItemIcon } from '@/components/ItemIcon';
import { ItemPicker } from '@/components/ItemPicker';
import { WikiFindingPanel, ZoneIconPill } from '@/components/WikiFindingPanel';
import { AppLayout } from '@/layouts/AppLayout';
import {
    type InteractiveMapData,
    type InteractivePoiView,
    type ItemSummary,
    type MapCallout,
    type MapHighlightItem,
    type SharedPageProps,
    getLootTierStyle,
    zoneMicroCode,
} from '@/types/arc';

interface MapsPageProps {
    maps: InteractiveMapData[];
    selectedMapSlug?: string | null;
    highlightItem?: MapHighlightItem | null;
    zoneIcons?: Record<string, string>;
    allZones?: string[];
    selectedZone?: string | null;
    selectedOwner?: string | null;
}

type TierFilter = 'all' | 'high' | 'medium' | 'standard' | 'dynamic';

function normalizeLayer(layer: string | null | undefined): 'primary' | 'secondary' {
    const val = (layer ?? 'primary').trim().toLowerCase();
    if (val === 'secondary' || val === 'underground' || val === 'lower') {
        return 'secondary';
    }
    return 'primary';
}

function sortPois(pois: InteractivePoiView[]): InteractivePoiView[] {
    return [...pois].sort((a, b) => {
        if (a.highlight_match !== b.highlight_match) {
            return a.highlight_match ? -1 : 1;
        }
        const aCallout = a.highlight_callout ? 1 : 0;
        const bCallout = b.highlight_callout ? 1 : 0;
        if (aCallout !== bCallout) {
            return bCallout - aCallout;
        }
        if (a.matched_items.length !== b.matched_items.length) {
            return b.matched_items.length - a.matched_items.length;
        }
        const tierDiff = getLootTierStyle(b.loot_tier).rank - getLootTierStyle(a.loot_tier).rank;
        if (tierDiff !== 0) {
            return tierDiff;
        }
        return a.name.localeCompare(b.name);
    });
}

function DifficultyBars({ difficulty }: { difficulty: number }) {
    const clamped = Math.max(1, Math.min(5, difficulty));
    return (
        <span className="inline-flex items-center gap-0.5" title={`Difficulty ${clamped}/5`}>
            {[1, 2, 3, 4, 5].map((level) => (
                <span
                    key={level}
                    className={`h-2 w-1 ${
                        level <= clamped
                            ? clamped >= 5
                                ? 'bg-[#E62E2D]'
                                : clamped >= 4
                                  ? 'bg-[#F37021]'
                                  : 'bg-[#FFBC13]'
                            : 'bg-[#2F2E28]'
                    }`}
                />
            ))}
        </span>
    );
}

export default function Maps({
    maps,
    selectedMapSlug = null,
    highlightItem = null,
    zoneIcons: propZoneIcons,
    allZones: propAllZones,
    selectedZone: propSelectedZone = null,
    selectedOwner: ownerFilter = null,
}: MapsPageProps) {
    const page = usePage<SharedPageProps>();
    const { squadSettings, zoneIcons: sharedZoneIcons } = page.props;

    const effectiveZoneIcons = useMemo(
        () => ({ ...sharedZoneIcons, ...propZoneIcons }),
        [sharedZoneIcons, propZoneIcons],
    );

    const allZones = useMemo(() => {
        if (propAllZones && propAllZones.length > 0) {
            return propAllZones;
        }
        const iconKeys = Object.keys(effectiveZoneIcons);
        if (iconKeys.length > 0) {
            return iconKeys.sort();
        }
        const fromPois = new Set<string>();
        for (const m of maps) {
            for (const poi of m.pois) {
                for (const z of poi.loot_zones) {
                    fromPois.add(z);
                }
            }
        }
        return Array.from(fromPois).sort();
    }, [propAllZones, effectiveZoneIcons, maps]);

    const initialZoneFromUrl = useMemo(() => {
        if (propSelectedZone) {
            return propSelectedZone;
        }
        const queryStr = page.url.split('?')[1];
        if (!queryStr) {
            return null;
        }
        const params = new URLSearchParams(queryStr);
        return params.get('zone');
    }, [propSelectedZone, page.url]);

    const [activeMapSlug, setActiveMapSlug] = useState<string>(() => {
        if (selectedMapSlug && maps.some((m) => m.slug === selectedMapSlug)) {
            return selectedMapSlug;
        }
        return maps[0]?.slug ?? '';
    });

    const [selectedZone, setSelectedZone] = useState<string | null>(initialZoneFromUrl);
    const [selectedTier, setSelectedTier] = useState<TierFilter>('all');
    const [activeGoalsOnly, setActiveGoalsOnly] = useState(false);
    const [selectedPoiSlug, setSelectedPoiSlug] = useState<string | null>(null);
    const [activeLayer, setActiveLayer] = useState<'primary' | 'secondary'>('primary');

    useEffect(() => {
        if (selectedMapSlug && maps.some((m) => m.slug === selectedMapSlug)) {
            setActiveMapSlug(selectedMapSlug);
        }
    }, [selectedMapSlug, maps]);

    useEffect(() => {
        if (propSelectedZone !== undefined) {
            setSelectedZone(propSelectedZone);
        }
    }, [propSelectedZone]);

    // Rank maps to identify the #1 recommended drop for badges
    const bestDropSlug = useMemo(() => {
        let best: InteractiveMapData | null = null;
        for (const m of maps) {
            if (m.score > 0 && (!best || m.score > best.score)) {
                best = m;
            }
        }
        return best?.slug ?? null;
    }, [maps]);

    const currentMap = useMemo(
        () => maps.find((m) => m.slug === activeMapSlug) ?? maps[0] ?? null,
        [maps, activeMapSlug],
    );

    // Filter POIs on current map
    const filteredPois = useMemo(() => {
        if (!currentMap) {
            return [];
        }
        const list = currentMap.pois.filter((poi) => {
            if (selectedZone && !poi.loot_zones.includes(selectedZone)) {
                return false;
            }
            if (selectedTier !== 'all' && poi.loot_tier.toLowerCase() !== selectedTier) {
                return false;
            }
            if (activeGoalsOnly) {
                const isGoalOrItemHit = poi.matched_items.length > 0 || poi.highlight_match;
                if (!isGoalOrItemHit) {
                    return false;
                }
            }
            return true;
        });
        return sortPois(list);
    }, [currentMap, selectedZone, selectedTier, activeGoalsOnly]);

    // Keep selectedPoiSlug valid when changing maps or filters
    useEffect(() => {
        if (filteredPois.length === 0) {
            setSelectedPoiSlug(null);
            return;
        }
        if (selectedPoiSlug && filteredPois.some((p) => p.slug === selectedPoiSlug)) {
            return;
        }
        // Prefer the top POI on the currently active layer; otherwise follow the top filtered POI's layer
        const firstOnLayer = filteredPois.find((p) => normalizeLayer(p.layer) === activeLayer);
        if (firstOnLayer) {
            setSelectedPoiSlug(firstOnLayer.slug);
        } else {
            setSelectedPoiSlug(filteredPois[0].slug);
            setActiveLayer(normalizeLayer(filteredPois[0].layer));
        }
    }, [filteredPois, selectedPoiSlug, activeLayer]);

    // Reset layer to primary when switching to a map without secondary layer
    useEffect(() => {
        if (!currentMap?.secondary_map_url) {
            setActiveLayer('primary');
        }
    }, [currentMap?.slug, currentMap?.secondary_map_url]);

    const selectedPoi = useMemo(
        () => filteredPois.find((p) => p.slug === selectedPoiSlug) ?? null,
        [filteredPois, selectedPoiSlug],
    );

    const mapPins: TacticalMapPoi[] = useMemo(() => {
        const highlightZones = highlightItem?.matched_zones ?? [];
        return filteredPois.map((poi) => ({
            slug: poi.slug,
            name: poi.name,
            layer: poi.layer,
            loot_tier: poi.loot_tier,
            loot_zones: poi.loot_zones,
            matched_zones: selectedZone
                ? [selectedZone]
                : highlightZones.length > 0
                  ? poi.loot_zones.filter((z) => highlightZones.includes(z))
                  : undefined,
            x_pct: poi.x_pct,
            y_pct: poi.y_pct,
            key_or_puzzle: poi.key_or_puzzle,
            notes: poi.notes,
            match_count: poi.matched_items.length,
            is_highlighted: poi.highlight_match || poi.matched_items.length > 0,
            is_explicit_callout: Boolean(poi.highlight_callout),
            callout_note: poi.highlight_callout,
        }));
    }, [filteredPois, highlightItem, selectedZone]);

    function visitMaps(overrides: {
        map?: string | null;
        item?: string | null;
        zone?: string | null;
        owner?: string | null;
    }) {
        const nextMap = overrides.map === undefined ? activeMapSlug : overrides.map;
        const nextItem = overrides.item === undefined ? (highlightItem?.item.slug ?? null) : overrides.item;
        const nextZone = overrides.zone === undefined ? selectedZone : overrides.zone;
        const nextOwner = overrides.owner === undefined ? ownerFilter : overrides.owner;

        const query: Record<string, string> = {};
        if (nextMap) {
            query.map = nextMap;
        }
        if (nextItem) {
            query.item = nextItem;
        }
        if (nextZone) {
            query.zone = nextZone;
        }
        if (nextOwner) {
            query.owner = nextOwner;
        }

        router.get('/maps', query, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    }

    function handleSelectMap(slug: string) {
        setActiveMapSlug(slug);
        setSelectedPoiSlug(null);
        setActiveLayer('primary');
        visitMaps({ map: slug });
    }

    function handleSelectItem(item: ItemSummary) {
        // Omit map so backend can focus the best matching map if desired, or keep current map updated cleanly
        router.get(
            '/maps',
            {
                item: item.slug,
                ...(ownerFilter ? { owner: ownerFilter } : {}),
                ...(selectedZone ? { zone: selectedZone } : {}),
            },
            { preserveScroll: true },
        );
    }

    function handleClearItem() {
        visitMaps({ item: null });
    }

    function handleSelectCallout(callout: MapCallout) {
        const targetMap = maps.find((m) => m.slug === callout.map_slug);
        if (!targetMap) {
            return;
        }
        setActiveMapSlug(targetMap.slug);
        setSelectedZone(null);
        setSelectedTier('all');
        setActiveGoalsOnly(false);

        if (callout.poi_name) {
            const needle = callout.poi_name.trim().toLowerCase();
            const match = targetMap.pois.find(
                (p) => p.name.toLowerCase().includes(needle) || needle.includes(p.name.toLowerCase()),
            );
            if (match) {
                setSelectedPoiSlug(match.slug);
                setActiveLayer(normalizeLayer(match.layer));
            }
        }
        visitMaps({ map: targetMap.slug, zone: null });
    }

    function handleSelectPoi(poi: { slug: string; layer: string }) {
        setSelectedPoiSlug(poi.slug);
        setActiveLayer(normalizeLayer(poi.layer));
    }

    function handleLayerChange(nextLayer: 'primary' | 'secondary') {
        setActiveLayer(nextLayer);
        const currentSelected = filteredPois.find((p) => p.slug === selectedPoiSlug);
        if (!currentSelected || normalizeLayer(currentSelected.layer) !== nextLayer) {
            const firstOnLayer = filteredPois.find((p) => normalizeLayer(p.layer) === nextLayer);
            if (firstOnLayer) {
                setSelectedPoiSlug(firstOnLayer.slug);
            }
        }
    }

    const ownerTabs = [
        { value: null, label: 'ALL SQUAD' },
        { value: 'shared', label: 'SHARED' },
        { value: 'raider_1', label: (squadSettings?.raider_one_name || 'RAIDER 1').toUpperCase() },
        { value: 'raider_2', label: (squadSettings?.raider_two_name || 'RAIDER 2').toUpperCase() },
    ];

    const tierOptions: { value: TierFilter; label: string }[] = [
        { value: 'all', label: 'ALL TIERS' },
        { value: 'high', label: 'HIGH' },
        { value: 'medium', label: 'MEDIUM' },
        { value: 'standard', label: 'STANDARD' },
        ...(currentMap?.is_dynamic_loot ? [{ value: 'dynamic' as const, label: 'DYNAMIC' }] : []),
    ];

    const currentMapWikiUrl = currentMap
        ? `https://arcraiders.wiki/wiki/${encodeURIComponent(currentMap.wiki_page.replace(/ /g, '_'))}`
        : 'https://arcraiders.wiki/wiki/Maps';

    return (
        <AppLayout title={currentMap ? `${currentMap.name} Tactical Map` : 'Maps & Loot Zones'}>
            <div className="space-y-4">
                {/* RECON.04 Header & 7-Map Selector Strip */}
                <section className="arc-frame overflow-hidden">
                    <div className="relative border-b border-[#2F2E28] bg-[#121210] px-4 py-3.5 pl-6">
                        <div className="arc-stripes-v pointer-events-none absolute inset-y-0 left-0 w-1.5" />
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.16em]">
                                    <span className="bg-[#ECE2D0] px-2 py-0.5 text-[#0C0C0B]">
                                        RECON.04 // RUST BELT TACTICAL MAPS
                                    </span>
                                    <span className="text-[#FFBC13] tabular-nums">{maps.length} PLAYABLE SECTORS</span>
                                </div>
                                <h1 className="mt-1.5 font-display text-3xl font-extrabold leading-none tracking-[0.04em] uppercase text-[#F4EDE0] sm:text-4xl">
                                    INTERACTIVE RAID MAPS &amp; LOOT ZONES
                                </h1>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                                <span className="mr-1 font-mono text-[10px] font-bold uppercase tracking-widest text-[#6E6A60]">
                                    PLAN //
                                </span>
                                {ownerTabs.map((tab) => {
                                    const active = (ownerFilter ?? null) === tab.value;
                                    return (
                                        <button
                                            key={tab.label}
                                            type="button"
                                            onClick={() => visitMaps({ owner: tab.value })}
                                            className={`border px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider transition ${
                                                active
                                                    ? 'border-[#FFBC13] bg-[#FFBC13] text-[#0C0C0B]'
                                                    : 'border-[#2F2E28] bg-[#181815] text-[#969184] hover:border-[#ECE2D0]/60 hover:text-[#F4EDE0]'
                                            }`}
                                        >
                                            {tab.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    {/* All 7 Playable Maps Selector Grid */}
                    <div className="grid grid-cols-2 gap-px bg-[#2F2E28] sm:grid-cols-3 lg:grid-cols-7">
                        {maps.map((map) => {
                            const selected = currentMap?.slug === map.slug;
                            const isBestDrop = bestDropSlug === map.slug;
                            const itemPoiHits = highlightItem ? map.pois.filter((p) => p.highlight_match).length : 0;
                            const hasBanner = Boolean(map.banner_url && map.banner_url.trim().length > 0);

                            return (
                                <button
                                    key={map.slug}
                                    type="button"
                                    onClick={() => handleSelectMap(map.slug)}
                                    className={`group relative flex min-h-[118px] flex-col justify-between overflow-hidden bg-[#121210] p-2.5 text-left transition ${
                                        selected ? 'ring-2 ring-[#FFBC13] ring-inset' : 'hover:bg-[#181815]'
                                    }`}
                                >
                                    {hasBanner && (
                                        <img
                                            src={map.banner_url}
                                            alt=""
                                            loading="lazy"
                                            className={`pointer-events-none absolute inset-0 h-full w-full object-cover transition duration-300 ${
                                                selected
                                                    ? 'opacity-45 grayscale-0'
                                                    : 'opacity-28 grayscale group-hover:opacity-40 group-hover:grayscale-0'
                                            }`}
                                        />
                                    )}
                                    <div
                                        className={`pointer-events-none absolute inset-0 ${
                                            selected
                                                ? 'bg-gradient-to-t from-[#0C0C0B] via-[#0C0C0B]/75 to-[#0C0C0B]/35'
                                                : 'bg-gradient-to-t from-[#0C0C0B] via-[#0C0C0B]/85 to-[#0C0C0B]/55'
                                        }`}
                                    />
                                    {selected && (
                                        <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-[#FFBC13]" />
                                    )}

                                    <div className="relative z-10 flex items-start justify-between gap-1">
                                        <div className="flex flex-wrap items-center gap-1">
                                            {isBestDrop && !highlightItem && (
                                                <span className="bg-[#FFBC13] px-1 py-0.5 font-mono text-[8px] font-extrabold uppercase text-[#0C0C0B]">
                                                    #1 DROP
                                                </span>
                                            )}
                                            {map.is_dynamic_loot && (
                                                <span className="bg-[#00A9E0] px-1 py-0.5 font-mono text-[8px] font-extrabold uppercase text-[#0C0C0B]">
                                                    DYN
                                                </span>
                                            )}
                                            {map.secondary_map_url && (
                                                <span className="border border-[#3E3D35] bg-[#0C0C0B]/90 px-1 py-0.5 font-mono text-[8px] font-bold uppercase text-[#ECE2D0]">
                                                    2-LVL
                                                </span>
                                            )}
                                        </div>
                                        <span className="font-mono text-[9px] font-bold text-[#969184] tabular-nums">
                                            {map.raid_minutes}M
                                        </span>
                                    </div>

                                    <div className="relative z-10 mt-3">
                                        <div
                                            className={`font-display text-base leading-tight font-extrabold tracking-[0.03em] uppercase ${
                                                selected
                                                    ? 'text-[#FFBC13]'
                                                    : 'text-[#F4EDE0] group-hover:text-[#FFBC13]'
                                            }`}
                                        >
                                            {map.name}
                                        </div>

                                        <div className="mt-1.5 flex items-center justify-between gap-1">
                                            <DifficultyBars difficulty={map.difficulty} />
                                            <span className="font-mono text-[9px] uppercase text-[#969184] tabular-nums">
                                                D{map.difficulty}/5
                                            </span>
                                        </div>

                                        <div className="mt-1.5 border-t border-[#2F2E28]/80 pt-1 font-mono text-[9px] font-bold uppercase tabular-nums">
                                            {highlightItem ? (
                                                itemPoiHits > 0 ? (
                                                    <span className="text-[#FFBC13]">
                                                        {itemPoiHits} MATCH POI{itemPoiHits === 1 ? '' : 'S'}
                                                    </span>
                                                ) : (
                                                    <span className="text-[#6E6A60]">0 ITEM POIS</span>
                                                )
                                            ) : map.matched_target_count > 0 ? (
                                                <span className="text-[#26BF57]">
                                                    {map.matched_target_count} TGT · {map.direct_need_count} DIR
                                                </span>
                                            ) : (
                                                <span className="text-[#6E6A60]">{map.pois.length} POIS</span>
                                            )}
                                        </div>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </section>

                {/* Active Highlight Item Wiki Intel Banner (when ?item= is set) */}
                {highlightItem && (
                    <section className="arc-frame border-[#FFBC13]/75">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2F2E28] bg-[#121210] px-4 py-2.5">
                            <div className="flex min-w-0 items-center gap-3">
                                <ItemIcon
                                    src={highlightItem.item.image_url}
                                    alt={highlightItem.item.name}
                                    rarity={highlightItem.item.rarity}
                                    size="sm"
                                    isWeapon={highlightItem.item.is_weapon}
                                />
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="bg-[#FFBC13] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#0C0C0B]">
                                            WHERE TO FIND // WIKI INTEL
                                        </span>
                                        <Link
                                            href={`/items/${highlightItem.item.slug}`}
                                            className="truncate font-display text-xl font-extrabold tracking-wide uppercase text-[#F4EDE0] hover:text-[#FFBC13] hover:underline"
                                        >
                                            {highlightItem.item.name}
                                        </Link>
                                        <RarityBadge rarity={highlightItem.item.rarity} compact />
                                    </div>
                                    <p className="mt-0.5 font-mono text-[10px] uppercase text-[#969184]">
                                        MATCHING POIS HIGHLIGHTED WITH TARGET RETICLES ACROSS ALL SECTORS
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <Link
                                    href={`/items/${highlightItem.item.slug}`}
                                    className="border border-[#3E3D35] bg-[#181815] px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#00A9E0] transition hover:border-[#00A9E0] hover:bg-[#00A9E0] hover:text-[#0C0C0B]"
                                >
                                    ITEM DOSSIER ↗
                                </Link>
                                <button
                                    type="button"
                                    onClick={handleClearItem}
                                    className="border border-[#E62E2D] bg-[#E62E2D]/12 px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#FF6B6A] transition hover:bg-[#E62E2D] hover:text-[#0C0C0B]"
                                >
                                    CLEAR ITEM FILTER ×
                                </button>
                            </div>
                        </div>

                        <div className="p-4">
                            <WikiFindingPanel
                                itemSlug={highlightItem.item.slug}
                                itemName={highlightItem.item.name}
                                locations={highlightItem.item.locations}
                                findingData={highlightItem.finding_data}
                                zoneIcons={effectiveZoneIcons}
                                onSelectCallout={handleSelectCallout}
                                compact
                            />
                        </div>
                    </section>
                )}

                {/* Interactive Filter Bar: Item Finder + Tier + Active Goals Toggle + 13 Official Loot Zone Icons */}
                <section className="arc-frame p-3.5">
                    <div className="grid gap-3 lg:grid-cols-12">
                        <div className="lg:col-span-5">
                            <div className="mb-1 flex items-center justify-between font-mono text-[10px] font-bold uppercase tracking-wider text-[#969184]">
                                <span>ITEM FINDER // LOCATE ANY WIKI ITEM</span>
                                {highlightItem && (
                                    <button
                                        type="button"
                                        onClick={handleClearItem}
                                        className="text-[#FFBC13] hover:underline"
                                    >
                                        RESET
                                    </button>
                                )}
                            </div>
                            <ItemPicker
                                selected={highlightItem?.item ?? null}
                                onSelect={handleSelectItem}
                                onClear={handleClearItem}
                                placeholder="SEARCH ANY OF 693 ITEMS (E.G. RUSTED GEAR, MUSHROOM)..."
                            />
                        </div>

                        <div className="flex flex-col justify-end lg:col-span-4">
                            <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#969184]">
                                LOOT TIER FILTER
                            </div>
                            <div className="flex flex-wrap gap-1">
                                {tierOptions.map((opt) => (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        onClick={() => setSelectedTier(opt.value)}
                                        className={`border px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider transition ${
                                            selectedTier === opt.value
                                                ? 'border-[#ECE2D0] bg-[#ECE2D0] text-[#0C0C0B]'
                                                : 'border-[#2F2E28] bg-[#121210] text-[#969184] hover:border-[#ECE2D0]/50 hover:text-[#F4EDE0]'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="flex flex-col justify-end lg:col-span-3">
                            <div className="mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#969184]">
                                TARGET OVERLAY
                            </div>
                            <button
                                type="button"
                                onClick={() => setActiveGoalsOnly((prev) => !prev)}
                                className={`flex w-full items-center justify-between border px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider transition ${
                                    activeGoalsOnly
                                        ? 'border-[#FFBC13] bg-[#FFBC13] text-[#0C0C0B]'
                                        : 'border-[#3E3D35] bg-[#121210] text-[#ECE2D0] hover:border-[#FFBC13]'
                                }`}
                            >
                                <span>ACTIVE GOALS ONLY</span>
                                <span
                                    className={`px-1.5 py-0.5 text-[9px] ${
                                        activeGoalsOnly ? 'bg-[#0C0C0B] text-[#FFBC13]' : 'bg-[#1F1F1B] text-[#969184]'
                                    }`}
                                >
                                    {activeGoalsOnly ? 'ON' : 'OFF'}
                                </span>
                            </button>
                        </div>
                    </div>

                    {/* 13 Official Wiki Loot Zone Icon Pills */}
                    {allZones.length > 0 && (
                        <div className="mt-3 border-t border-[#2F2E28] pt-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                                <span className="mr-1 font-mono text-[10px] font-bold uppercase tracking-widest text-[#6E6A60]">
                                    LOOT ZONES //
                                </span>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSelectedZone(null);
                                        visitMaps({ zone: null });
                                    }}
                                    className={`border px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wider transition ${
                                        selectedZone === null
                                            ? 'border-[#00A9E0] bg-[#00A9E0] text-[#0C0C0B]'
                                            : 'border-[#3E3D35] bg-[#121210] text-[#969184] hover:text-[#F4EDE0]'
                                    }`}
                                >
                                    ALL ({allZones.length})
                                </button>
                                {allZones.map((zone) => (
                                    <ZoneIconPill
                                        key={zone}
                                        zone={zone}
                                        iconUrl={effectiveZoneIcons[zone]}
                                        active={selectedZone === zone}
                                        onClick={() => {
                                            const next = selectedZone === zone ? null : zone;
                                            setSelectedZone(next);
                                            visitMaps({ zone: next });
                                        }}
                                    />
                                ))}
                            </div>
                        </div>
                    )}
                </section>

                {/* Main Split Workspace: Interactive Tactical Map (7 cols) + POI Tactical Dossier & Manifest (5 cols) */}
                {currentMap ? (
                    <section className="grid items-start gap-4 lg:grid-cols-12">
                        {/* Left/Center: Map Info Strip + Interactive Tactical Map */}
                        <div className="min-w-0 space-y-3 lg:col-span-7">
                            {/* Compact Sector Briefing Bar */}
                            <div className="arc-frame p-3.5">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h2 className="font-display text-2xl font-extrabold tracking-[0.04em] uppercase text-[#F4EDE0]">
                                                {currentMap.name}
                                            </h2>
                                            <DifficultyBars difficulty={currentMap.difficulty} />
                                            <span className="border border-[#3E3D35] bg-[#121210] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#969184] tabular-nums">
                                                RAID {currentMap.raid_minutes}M
                                            </span>
                                            {currentMap.unlock_rounds > 0 && (
                                                <span className="border border-[#3E3D35] bg-[#121210] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#969184] tabular-nums">
                                                    UNLOCK: {currentMap.unlock_rounds} ROUNDS
                                                </span>
                                            )}
                                        </div>
                                        {currentMap.description && (
                                            <p className="mt-1.5 text-xs leading-relaxed text-[#ECE2D0]/80">
                                                {currentMap.description}
                                            </p>
                                        )}
                                    </div>
                                    <a
                                        href={currentMapWikiUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="shrink-0 border border-[#3E3D35] bg-[#121210] px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#00A9E0] transition hover:border-[#00A9E0] hover:bg-[#00A9E0] hover:text-[#0C0C0B]"
                                    >
                                        WIKI PAGE ↗
                                    </a>
                                </div>

                                {currentMap.conditions.length > 0 && (
                                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[#2F2E28] pt-2">
                                        <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-[#6E6A60]">
                                            CONDITIONS //
                                        </span>
                                        {currentMap.conditions.map((cond) => (
                                            <span
                                                key={cond}
                                                className="border border-[#2F2E28] bg-[#121210] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#ECE2D0]"
                                            >
                                                {cond}
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <InteractiveTacticalMap
                                mapName={currentMap.name}
                                tacticalMapUrl={currentMap.tactical_map_url}
                                secondaryMapUrl={currentMap.secondary_map_url}
                                primaryLayerLabel={currentMap.primary_layer_label}
                                secondaryLayerLabel={currentMap.secondary_layer_label}
                                isDynamicLoot={currentMap.is_dynamic_loot}
                                pois={mapPins}
                                selectedPoiSlug={selectedPoiSlug}
                                onSelectPoi={(pin) => handleSelectPoi(pin)}
                                zoneIcons={effectiveZoneIcons}
                                activeLayer={activeLayer}
                                onLayerChange={handleLayerChange}
                            />
                        </div>

                        {/* Right Column: POI Tactical Dossier + Scrollable Map POI Manifest */}
                        <div className="min-w-0 space-y-4 lg:col-span-5">
                            {/* POI Tactical Dossier */}
                            <div className="arc-frame">
                                <div className="flex items-center justify-between gap-2 border-b border-[#2F2E28] bg-[#121210] px-4 py-2.5">
                                    <div className="flex items-center gap-2">
                                        <span className="h-2.5 w-2.5 bg-[#FFBC13]" />
                                        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#969184]">
                                            POI DOSSIER //
                                        </span>
                                    </div>
                                    {selectedPoi && (
                                        <span className="font-mono text-[10px] uppercase text-[#6E6A60] tabular-nums">
                                            GRID {Math.round(selectedPoi.x_pct)},{Math.round(selectedPoi.y_pct)}
                                        </span>
                                    )}
                                </div>

                                {selectedPoi ? (
                                    <div className="space-y-3.5 p-4">
                                        <div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span
                                                    className={`border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${getLootTierStyle(selectedPoi.loot_tier).badgeClasses}`}
                                                >
                                                    {getLootTierStyle(selectedPoi.loot_tier).label}
                                                </span>
                                                {currentMap.secondary_map_url && (
                                                    <span className="border border-[#3E3D35] bg-[#121210] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#00A9E0]">
                                                        {normalizeLayer(selectedPoi.layer) === 'secondary'
                                                            ? currentMap.secondary_layer_label || 'UNDERGROUND'
                                                            : currentMap.primary_layer_label}
                                                    </span>
                                                )}
                                                {selectedPoi.highlight_match && highlightItem && (
                                                    <span className="bg-[#FFBC13] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#0C0C0B]">
                                                        MATCHES {highlightItem.item.name}
                                                    </span>
                                                )}
                                            </div>
                                            <h3 className="mt-2 font-display text-2xl font-extrabold leading-tight tracking-[0.04em] uppercase text-[#F4EDE0]">
                                                {selectedPoi.name}
                                            </h3>
                                        </div>

                                        {/* Official Loot Zone Icons */}
                                        {selectedPoi.loot_zones.length > 0 && (
                                            <div className="flex flex-wrap gap-1.5">
                                                {selectedPoi.loot_zones.map((zone) => (
                                                    <ZoneIconPill
                                                        key={zone}
                                                        zone={zone}
                                                        iconUrl={effectiveZoneIcons[zone]}
                                                        active={selectedZone === zone}
                                                        onClick={() => {
                                                            const next = selectedZone === zone ? null : zone;
                                                            setSelectedZone(next);
                                                            visitMaps({ zone: next });
                                                        }}
                                                    />
                                                ))}
                                            </div>
                                        )}

                                        {/* Keycard / Puzzle Requirement Alert */}
                                        {selectedPoi.key_or_puzzle && (
                                            <div className="border border-[#F37021] bg-[#F37021]/12 px-3 py-2">
                                                <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#F37021]">
                                                    KEYCARD / PUZZLE ACCESS
                                                </div>
                                                <p className="mt-0.5 font-mono text-xs font-semibold text-[#F4EDE0]">
                                                    {selectedPoi.key_or_puzzle}
                                                </p>
                                            </div>
                                        )}

                                        {/* Explicit Wiki Item Callout at this POI */}
                                        {selectedPoi.highlight_callout && (
                                            <div className="border border-[#FFBC13] bg-[#FFBC13]/12 px-3 py-2">
                                                <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#FFBC13]">
                                                    WIKI ITEM CALLOUT
                                                </div>
                                                <p className="mt-0.5 text-xs leading-relaxed text-[#F4EDE0]">
                                                    {selectedPoi.highlight_callout}
                                                </p>
                                            </div>
                                        )}

                                        {/* POI Tactical Notes */}
                                        {selectedPoi.notes && (
                                            <div className="border border-[#2F2E28] bg-[#121210] px-3 py-2 text-xs leading-relaxed text-[#ECE2D0]/85">
                                                {selectedPoi.notes}
                                            </div>
                                        )}

                                        {/* Active Squad Needed Items Found Here */}
                                        <div className="border-t border-[#2F2E28] pt-3">
                                            <div className="mb-2 flex items-center justify-between font-mono text-[10px] font-bold uppercase tracking-widest text-[#969184]">
                                                <span>YOUR ACTIVE NEEDED ITEMS HERE</span>
                                                <span className="text-[#FFBC13] tabular-nums">
                                                    {selectedPoi.matched_items.length}
                                                </span>
                                            </div>

                                            {selectedPoi.matched_items.length === 0 ? (
                                                <div className="border border-[#2F2E28] bg-[#121210] p-3 font-mono text-[11px] uppercase text-[#6E6A60]">
                                                    NO ACTIVE SQUAD TARGETS DROP IN THESE ZONES.{' '}
                                                    <Link href="/needs" className="text-[#FFBC13] hover:underline">
                                                        ADD GOALS →
                                                    </Link>
                                                </div>
                                            ) : (
                                                <div className="max-h-[270px] space-y-1.5 overflow-y-auto pr-0.5">
                                                    {selectedPoi.matched_items.map((match) => (
                                                        <Link
                                                            key={match.item.slug}
                                                            href={`/items/${match.item.slug}`}
                                                            className="flex items-start justify-between gap-2.5 border border-[#2F2E28] bg-[#121210] p-2.5 transition hover:border-[#FFBC13] hover:bg-[#1F1F1B]"
                                                        >
                                                            <div className="flex min-w-0 items-start gap-2.5">
                                                                <ItemIcon
                                                                    src={match.item.image_url}
                                                                    alt={match.item.name}
                                                                    rarity={match.item.rarity}
                                                                    size="xs"
                                                                    isWeapon={match.item.is_weapon}
                                                                />
                                                                <div className="min-w-0">
                                                                    <div className="truncate font-display text-sm font-bold tracking-wide uppercase text-[#F4EDE0]">
                                                                        {match.item.name}
                                                                    </div>
                                                                    <div className="mt-0.5 flex flex-wrap items-center gap-1">
                                                                        <ActionBadge
                                                                            action={match.best_action}
                                                                            compact
                                                                        />
                                                                        {match.direct_remaining_qty > 0 && (
                                                                            <span className="border border-[#FFBC13]/50 bg-[#0C0C0B] px-1 py-0.5 font-mono text-[9px] font-bold text-[#FFBC13] tabular-nums">
                                                                                NEED ×{match.direct_remaining_qty}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                    {match.callout_note && (
                                                                        <p className="mt-1 font-mono text-[10px] leading-snug text-[#FFBC13]">
                                                                            ★ {match.callout_note}
                                                                        </p>
                                                                    )}
                                                                </div>
                                                            </div>
                                                            <div className="flex shrink-0 flex-col items-end gap-1">
                                                                {match.matched_zones.slice(0, 2).map((z) => (
                                                                    <span
                                                                        key={z}
                                                                        className="border border-[#3E3D35] bg-[#181815] px-1 py-0.5 font-mono text-[9px] font-bold uppercase text-[#969184]"
                                                                    >
                                                                        {zoneMicroCode(z)}
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        </Link>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="p-5 font-mono text-xs uppercase text-[#969184]">
                                        NO POIS MATCH THE ACTIVE FILTERS ON {currentMap.name.toUpperCase()}. TRY
                                        CLEARING A ZONE OR TIER FILTER.
                                    </div>
                                )}
                            </div>

                            {/* Map POI Manifest */}
                            <div className="arc-frame">
                                <div className="flex items-center justify-between border-b border-[#2F2E28] bg-[#121210] px-4 py-2.5">
                                    <div className="flex items-center gap-2">
                                        <span className="h-2.5 w-2.5 bg-[#00A9E0]" />
                                        <span className="font-display text-base font-bold tracking-[0.05em] uppercase text-[#F4EDE0]">
                                            SECTOR POI MANIFEST ({filteredPois.length})
                                        </span>
                                    </div>
                                    <span className="font-mono text-[9px] uppercase text-[#6E6A60]">
                                        CLICK TO LOCK TARGET
                                    </span>
                                </div>

                                {filteredPois.length === 0 ? (
                                    <div className="p-4 font-mono text-xs uppercase text-[#6E6A60]">
                                        0 POIS MATCH CURRENT FILTER.
                                    </div>
                                ) : (
                                    <div className="max-h-[360px] divide-y divide-[#2F2E28] overflow-y-auto">
                                        {filteredPois.map((poi) => {
                                            const tier = getLootTierStyle(poi.loot_tier);
                                            const isSelected = selectedPoiSlug === poi.slug;
                                            return (
                                                <button
                                                    key={poi.slug}
                                                    type="button"
                                                    onClick={() => handleSelectPoi(poi)}
                                                    className={`flex w-full items-start justify-between gap-3 p-3 text-left transition ${
                                                        isSelected
                                                            ? 'bg-[#1F1F1B] ring-1 ring-[#FFBC13] ring-inset'
                                                            : 'bg-[#181815] hover:bg-[#1F1F1B]'
                                                    }`}
                                                    style={{
                                                        borderLeftWidth: '3px',
                                                        borderLeftColor: isSelected ? '#FFBC13' : tier.color,
                                                    }}
                                                >
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <span
                                                                className={`font-display text-base font-bold tracking-wide uppercase ${
                                                                    isSelected ? 'text-[#FFBC13]' : 'text-[#F4EDE0]'
                                                                }`}
                                                            >
                                                                {poi.name}
                                                            </span>
                                                            <span
                                                                className={`px-1 py-0.5 font-mono text-[8px] font-bold uppercase ${tier.badgeClasses}`}
                                                            >
                                                                {tier.shortLabel}
                                                            </span>
                                                            {currentMap.secondary_map_url &&
                                                                normalizeLayer(poi.layer) === 'secondary' && (
                                                                    <span className="border border-[#00A9E0]/60 bg-[#00A9E0]/10 px-1 py-0.5 font-mono text-[8px] font-bold uppercase text-[#00A9E0]">
                                                                        {currentMap.secondary_layer_label || 'UG'}
                                                                    </span>
                                                                )}
                                                            {poi.key_or_puzzle && (
                                                                <span className="bg-[#F37021] px-1 py-0.5 font-mono text-[8px] font-bold uppercase text-[#0C0C0B]">
                                                                    KEY
                                                                </span>
                                                            )}
                                                        </div>

                                                        <div className="mt-1 flex flex-wrap gap-1">
                                                            {poi.loot_zones.map((z) => (
                                                                <ZoneIconPill
                                                                    key={z}
                                                                    zone={z}
                                                                    iconUrl={effectiveZoneIcons[z]}
                                                                    compact
                                                                />
                                                            ))}
                                                        </div>
                                                    </div>

                                                    <div className="flex shrink-0 flex-col items-end gap-1 font-mono tabular-nums">
                                                        {poi.highlight_match && (
                                                            <span className="bg-[#FFBC13] px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-[#0C0C0B]">
                                                                {poi.highlight_callout ? '★ CALLOUT' : 'MATCH'}
                                                            </span>
                                                        )}
                                                        {poi.matched_items.length > 0 && (
                                                            <span className="border border-[#26BF57]/70 bg-[#26BF57]/12 px-1.5 py-0.5 text-[10px] font-bold text-[#26BF57]">
                                                                +{poi.matched_items.length} TGT
                                                            </span>
                                                        )}
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>
                    </section>
                ) : (
                    <section className="arc-frame p-8 text-center font-mono text-xs uppercase text-[#969184]">
                        NO MAP CATALOG DATA LOADED YET.
                    </section>
                )}
            </div>
        </AppLayout>
    );
}
