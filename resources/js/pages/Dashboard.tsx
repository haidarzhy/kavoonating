import { Link, router, usePage } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import { ActionBadge, CategoryBadge, LocationPill, OwnerBadge, PriorityBadge, RarityBadge } from '@/components/Badges';
import { ItemIcon } from '@/components/ItemIcon';
import { LootPathList } from '@/components/LootPathList';
import { TopsideChecker } from '@/components/TopsideChecker';
import { ZoneIconPill } from '@/components/WikiFindingPanel';
import { AppLayout } from '@/layouts/AppLayout';
import {
    ARC_ARTWORK,
    type BomLeaf,
    alternativeText,
    type LootPath,
    type LootPlan,
    type SharedPageProps,
    type TopsideAction,
    getLootTierStyle,
    ownerDisplayName,
    zoneMicroCode,
} from '@/types/arc';

interface DashboardProps {
    plan: LootPlan;
    targetPaths?: Record<string, LootPath[]>;
    shoppingList: BomLeaf[];
    ownerFilter: string | null;
    locations: string[];
    rarities: string[];
}

const TARGET_PAGE_SIZE = 40;

const ACTION_FILTERS: { value: 'all' | TopsideAction; label: string }[] = [
    { value: 'all', label: 'ALL' },
    { value: 'keep_direct', label: 'KEEP DIRECT' },
    { value: 'keep_for_recycle', label: 'RECYCLE SPERANZA' },
    { value: 'salvage_topside', label: 'SALVAGE TOPSIDE' },
    { value: 'craft_ingredient', label: 'CRAFT COMP' },
];

export default function Dashboard({
    plan,
    targetPaths,
    shoppingList,
    ownerFilter,
    locations,
    rarities,
}: DashboardProps) {
    const { squadSettings, zoneIcons = {} } = usePage<SharedPageProps>().props;
    const [search, setSearch] = useState('');
    const [selectedLocation, setSelectedLocation] = useState<string>('all');
    const [selectedAction, setSelectedAction] = useState<'all' | TopsideAction>('all');
    const [selectedRarity, setSelectedRarity] = useState<string>('all');
    const [expandedSlugs, setExpandedSlugs] = useState<Record<string, boolean>>({});
    const [visibleTargetCount, setVisibleTargetCount] = useState(TARGET_PAGE_SIZE);

    const ownerTabs = [
        { value: null, label: 'ALL SQUAD' },
        { value: 'shared', label: 'SHARED' },
        { value: 'raider_1', label: (squadSettings?.raider_one_name || 'ARKADIY').toUpperCase() },
        { value: 'raider_2', label: (squadSettings?.raider_two_name || 'VITALII').toUpperCase() },
    ];

    const availableLocations = useMemo(() => {
        const present = new Set<string>();
        for (const target of plan.topside_targets) {
            for (const loc of target.item.locations) {
                present.add(loc);
            }
        }
        return locations.filter((loc) => present.has(loc));
    }, [locations, plan.topside_targets]);

    const filteredTargets = useMemo(() => {
        const needle = search.trim().toLowerCase();
        return plan.topside_targets.filter((target) => {
            if (selectedAction !== 'all' && target.best_action !== selectedAction) {
                return false;
            }
            if (selectedLocation !== 'all' && !target.item.locations.includes(selectedLocation)) {
                return false;
            }
            if (selectedRarity !== 'all' && target.item.rarity.toLowerCase() !== selectedRarity.toLowerCase()) {
                return false;
            }
            if (needle.length > 0) {
                const haystack = [
                    target.item.name,
                    target.item.item_type,
                    ...target.item.locations,
                    ...target.goal_labels,
                ]
                    .join(' ')
                    .toLowerCase();
                if (!haystack.includes(needle)) {
                    return false;
                }
            }
            return true;
        });
    }, [plan.topside_targets, search, selectedAction, selectedLocation, selectedRarity]);

    function switchOwner(nextOwner: string | null) {
        router.get('/', nextOwner ? { owner: nextOwner } : {}, {
            preserveState: true,
            preserveScroll: true,
        });
    }

    function quickAddToStash(slug: string) {
        router.post(
            '/stash',
            { item_slug: slug, owner: ownerFilter || 'shared', quantity: 1, mode: 'delta' },
            { preserveScroll: true },
        );
    }

    function quickExclude(slug: string) {
        router.post(
            '/excluded',
            { item_slug: slug, reason: 'Excluded from topside shopping list' },
            { preserveScroll: true },
        );
    }

    const hasActiveGoals = plan.active_goals.length > 0;
    const bestDrop = plan.map_recommendations?.[0];

    return (
        <AppLayout title="Topside Manifest">
            <div className="space-y-5">
                {/* Mission Briefing Header + Exposed Telemetry Rail */}
                <section className="arc-frame overflow-hidden">
                    <div className="relative min-h-[210px] border-b border-[#2F2E28] bg-[#0C0C0B]">
                        <img
                            src={ARC_ARTWORK.heroKeyArt}
                            alt="ARC Raiders Topside Key Art"
                            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-55"
                        />
                        {/* Neutral carbon scrim strictly on left/bottom text edge (zero purple) */}
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0C0C0B] via-[#0C0C0B]/88 to-[#0C0C0B]/20" />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0C0C0B] via-transparent to-transparent" />
                        <div className="arc-stripes-v pointer-events-none absolute inset-y-0 left-0 w-1.5" />

                        <div className="relative z-10 flex flex-wrap items-end justify-between gap-4 p-5 pl-6 sm:p-7 sm:pl-8">
                            <div className="max-w-xl">
                                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.16em]">
                                    <span className="bg-[#ECE2D0] px-2 py-0.5 text-[#0C0C0B]">
                                        OPS.01 // SPERANZA MANIFEST
                                    </span>
                                    <span className="text-[#FFBC13]">
                                        {squadSettings?.raider_one_name ?? 'Arkadiy'} +{' '}
                                        {squadSettings?.raider_two_name ?? 'Vitalii'}
                                    </span>
                                </div>
                                <h1 className="mt-2.5 font-display text-4xl font-extrabold leading-none tracking-[0.04em] uppercase text-[#F4EDE0] sm:text-5xl">
                                    {bestDrop ? `Drop into ${bestDrop.map_name}` : 'Topside loot plan'}
                                </h1>
                                <p className="mt-2 max-w-lg text-[15px] text-[#C9BFAE]">
                                    {bestDrop
                                        ? `${bestDrop.matched_target_count} loot targets for your goals spawn here. Split up: one raider sweeps ${bestDrop.top_pois[0]?.name ?? 'the first zone'}, the other ${bestDrop.top_pois[1]?.name ?? 'the next one'}, meet at extraction.`
                                        : 'Track a need or a bench level and the planner walks every craft, recycle and salvage path down to topside loot.'}
                                </p>
                                {bestDrop && bestDrop.top_pois.length > 0 && (
                                    <div className="mt-3 flex flex-wrap gap-1.5">
                                        {bestDrop.top_pois.slice(0, 4).map((poi) => (
                                            <span
                                                key={poi.slug}
                                                className="border border-[#F37021] bg-[#F37021]/15 px-2 py-1 font-mono text-[11px] text-[#FFCF9E]"
                                            >
                                                {poi.name} · {poi.loot_zones.join(' / ')}
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <Link
                                    href={bestDrop ? `/maps?map=${encodeURIComponent(bestDrop.map_slug)}` : '/maps'}
                                    className="arc-chamfer-sm bg-[#F37021] px-4 py-2.5 font-display text-sm font-extrabold tracking-[0.08em] uppercase text-[#0C0C0B] transition hover:bg-[#FFBC13]"
                                >
                                    OPEN MAP
                                </Link>
                                <Link
                                    href="/recipe-tree"
                                    className="border border-[#ECE2D0] px-4 py-2 font-display text-sm font-extrabold tracking-[0.08em] uppercase text-[#F4EDE0] transition hover:bg-[#ECE2D0] hover:text-[#0C0C0B]"
                                >
                                    RECIPE TREE
                                </Link>
                                <Link
                                    href="/needs"
                                    className="border border-[#3E3D35] px-4 py-2 font-display text-sm font-extrabold tracking-[0.08em] uppercase text-[#969184] transition hover:border-[#FFBC13] hover:text-[#FFBC13]"
                                >
                                    + TRACK NEED
                                </Link>
                            </div>
                        </div>
                    </div>

                    {/* Squad Filter Rail */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2F2E28] bg-[#121210] px-4 py-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="mr-1 font-mono text-[10px] font-bold uppercase tracking-widest text-[#6E6A60]">
                                FILTER.SQUAD //
                            </span>
                            {ownerTabs.map((tab) => {
                                const active = (ownerFilter ?? null) === tab.value;
                                return (
                                    <button
                                        key={tab.label}
                                        type="button"
                                        onClick={() => switchOwner(tab.value)}
                                        className={`border px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider transition ${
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
                        <span className="font-mono text-[10px] uppercase tracking-wider text-[#6E6A60]">
                            DEPTH:{squadSettings?.max_craft_depth ?? 5} // REC:
                            {squadSettings?.allow_speranza_recycling ? 'ON' : 'OFF'} // SALV:
                            {squadSettings?.allow_topside_salvaging ? 'ON' : 'OFF'}
                        </span>
                    </div>

                    {/* Exposed Swiss-Grid Telemetry Rail (4 equal hairline-divided columns) */}
                    <div className="grid grid-cols-2 divide-x divide-y divide-[#2F2E28] bg-[#181815] sm:grid-cols-4 sm:divide-y-0">
                        <Link href="/needs" className="group block p-4 transition hover:bg-[#1F1F1B]">
                            <div className="flex items-center justify-between font-mono text-[10px] font-bold uppercase tracking-widest text-[#969184]">
                                <span>01 // ACTIVE GOALS</span>
                                <span className="h-2 w-2 bg-[#FFBC13]" />
                            </div>
                            <div className="mt-1.5 font-mono text-3xl font-bold text-[#F4EDE0] tabular-nums group-hover:text-[#FFBC13]">
                                {String(plan.stats.active_goal_count).padStart(2, '0')}
                            </div>
                            <div className="mt-0.5 font-mono text-[10px] uppercase text-[#6E6A60] tabular-nums">
                                {plan.stats.direct_need_count} DIRECT MATERIALS
                            </div>
                        </Link>

                        <div className="p-4">
                            <div className="flex items-center justify-between font-mono text-[10px] font-bold uppercase tracking-widest text-[#969184]">
                                <span>02 // TOPSIDE TARGETS</span>
                                <span className="h-2 w-2 bg-[#00A9E0]" />
                            </div>
                            <div className="mt-1.5 font-mono text-3xl font-bold text-[#00A9E0] tabular-nums">
                                {String(plan.stats.topside_target_count).padStart(2, '0')}
                            </div>
                            <div className="mt-0.5 font-mono text-[10px] uppercase text-[#6E6A60]">
                                GRAB / RECYCLE / SALVAGE
                            </div>
                        </div>

                        <Link href="/stash" className="group block p-4 transition hover:bg-[#1F1F1B]">
                            <div className="flex items-center justify-between font-mono text-[10px] font-bold uppercase tracking-widest text-[#969184]">
                                <span>03 // READY IN STASH</span>
                                <span className="h-2 w-2 bg-[#26BF57]" />
                            </div>
                            <div className="mt-1.5 font-mono text-3xl font-bold text-[#26BF57] tabular-nums">
                                {String(plan.stats.stash_action_count).padStart(2, '0')}
                            </div>
                            <div className="mt-0.5 font-mono text-[10px] uppercase text-[#6E6A60]">
                                ACTIONABLE IN SPERANZA
                            </div>
                        </Link>

                        <Link href="/needs" className="group block p-4 transition hover:bg-[#1F1F1B]">
                            <div className="flex items-center justify-between font-mono text-[10px] font-bold uppercase tracking-widest text-[#969184]">
                                <span>04 // EXCLUDED</span>
                                <span className="h-2 w-2 bg-[#E62E2D]" />
                            </div>
                            <div className="mt-1.5 font-mono text-3xl font-bold text-[#E62E2D] tabular-nums">
                                {String(plan.stats.excluded_count).padStart(2, '0')}
                            </div>
                            <div className="mt-0.5 font-mono text-[10px] uppercase text-[#6E6A60]">SKIPPED TOPSIDE</div>
                        </Link>
                    </div>
                </section>

                {shoppingList.length > 0 && <ShoppingList leaves={shoppingList} />}

                {/* SEC.01 // Instant Topside Raid Checker */}
                <TopsideChecker />

                {/* SEC.02 // Recommended Raid Drops (Top 3 Maps for Current Active Loot Plan) */}
                {plan.map_recommendations && plan.map_recommendations.length > 0 && (
                    <section className="arc-frame overflow-hidden">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2F2E28] bg-[#121210] px-4 py-2.5">
                            <div className="flex items-center gap-2.5">
                                <span className="h-2.5 w-2.5 bg-[#00A9E0]" />
                                <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#969184]">
                                    SEC.02 //
                                </span>
                                <h2 className="font-display text-lg font-bold tracking-[0.05em] uppercase text-[#F4EDE0]">
                                    RECOMMENDED RAID DROPS — BEST MAPS FOR ACTIVE PLAN
                                </h2>
                            </div>
                            <Link
                                href={ownerFilter ? `/maps?owner=${encodeURIComponent(ownerFilter)}` : '/maps'}
                                className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#FFBC13] hover:underline"
                            >
                                ALL 7 TACTICAL MAPS →
                            </Link>
                        </div>

                        <div className="grid divide-y divide-[#2F2E28] lg:grid-cols-3 lg:divide-x lg:divide-y-0">
                            {plan.map_recommendations.slice(0, 3).map((rec, idx) => {
                                const hasBanner = Boolean(rec.banner_url && rec.banner_url.trim().length > 0);
                                const mapHref = ownerFilter
                                    ? `/maps?map=${encodeURIComponent(rec.map_slug)}&owner=${encodeURIComponent(ownerFilter)}`
                                    : `/maps?map=${encodeURIComponent(rec.map_slug)}`;

                                return (
                                    <div
                                        key={rec.map_slug}
                                        className="group relative flex flex-col justify-between overflow-hidden bg-[#181815]"
                                    >
                                        {/* Matte Banner Header (Zero Purple!) */}
                                        <div className="relative border-b border-[#2F2E28] bg-[#0C0C0B] p-4">
                                            {hasBanner && (
                                                <img
                                                    src={rec.banner_url}
                                                    alt=""
                                                    loading="lazy"
                                                    className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35 grayscale transition duration-300 group-hover:opacity-45 group-hover:grayscale-0"
                                                />
                                            )}
                                            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0C0C0B] via-[#0C0C0B]/88 to-[#0C0C0B]/40" />
                                            {idx === 0 && (
                                                <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-[#FFBC13]" />
                                            )}

                                            <div className="relative z-10">
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <span
                                                            className={`px-1.5 py-0.5 font-mono text-[10px] font-extrabold uppercase ${
                                                                idx === 0
                                                                    ? 'bg-[#FFBC13] text-[#0C0C0B]'
                                                                    : 'bg-[#ECE2D0] text-[#0C0C0B]'
                                                            }`}
                                                        >
                                                            #{String(idx + 1).padStart(2, '0')}{' '}
                                                            {idx === 0 ? 'BEST DROP' : 'DROP'}
                                                        </span>
                                                        {rec.is_dynamic_loot && (
                                                            <span className="bg-[#00A9E0] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-[#0C0C0B]">
                                                                DYNAMIC
                                                            </span>
                                                        )}
                                                    </div>
                                                    <span className="font-mono text-[10px] font-bold uppercase text-[#969184] tabular-nums">
                                                        DIFF {rec.difficulty}/5 · {rec.raid_minutes}M
                                                    </span>
                                                </div>

                                                <h3 className="mt-2 font-display text-2xl font-extrabold leading-none tracking-[0.04em] uppercase text-[#F4EDE0]">
                                                    {rec.map_name}
                                                </h3>

                                                <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold uppercase tabular-nums">
                                                    <span className="border border-[#00A9E0]/60 bg-[#0C0C0B]/90 px-1.5 py-0.5 text-[#00A9E0]">
                                                        {rec.matched_target_count} TARGET
                                                        {rec.matched_target_count === 1 ? '' : 'S'}
                                                    </span>
                                                    <span className="border border-[#FFBC13]/60 bg-[#0C0C0B]/90 px-1.5 py-0.5 text-[#FFBC13]">
                                                        {rec.direct_need_count} DIRECT
                                                    </span>
                                                    {rec.explicit_callout_count > 0 && (
                                                        <span className="bg-[#26BF57] px-1.5 py-0.5 text-[#0C0C0B]">
                                                            ★ {rec.explicit_callout_count} CALLOUT
                                                            {rec.explicit_callout_count === 1 ? '' : 'S'}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Top POIs & Official Zone Icons */}
                                        <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                                            <div className="space-y-2.5">
                                                {rec.top_zones.length > 0 && (
                                                    <div className="flex flex-wrap gap-1">
                                                        {rec.top_zones.slice(0, 4).map((zone) => (
                                                            <ZoneIconPill
                                                                key={zone}
                                                                zone={zone}
                                                                iconUrl={zoneIcons[zone]}
                                                                compact
                                                            />
                                                        ))}
                                                    </div>
                                                )}

                                                {rec.top_pois.length > 0 && (
                                                    <div className="space-y-1">
                                                        <div className="font-mono text-[9px] font-bold uppercase tracking-widest text-[#6E6A60]">
                                                            PRIORITY POIS
                                                        </div>
                                                        {rec.top_pois.slice(0, 3).map((poi) => {
                                                            const tier = getLootTierStyle(poi.loot_tier);
                                                            return (
                                                                <div
                                                                    key={poi.slug}
                                                                    className="flex items-center justify-between gap-2 border border-[#2F2E28] bg-[#121210] px-2.5 py-1.5"
                                                                    style={{
                                                                        borderLeftWidth: '3px',
                                                                        borderLeftColor: tier.color,
                                                                    }}
                                                                >
                                                                    <div className="min-w-0">
                                                                        <div className="truncate font-display text-sm font-bold tracking-wide uppercase text-[#F4EDE0]">
                                                                            {poi.name}
                                                                        </div>
                                                                        <div className="font-mono text-[9px] uppercase text-[#969184]">
                                                                            {poi.loot_zones.slice(0, 2).join(' · ')}
                                                                        </div>
                                                                    </div>
                                                                    <span className="shrink-0 font-mono text-[10px] font-bold text-[#26BF57] tabular-nums">
                                                                        +{poi.matched_item_count}
                                                                    </span>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                )}
                                            </div>

                                            <Link
                                                href={mapHref}
                                                className="arc-chamfer-sm block w-full bg-[#ECE2D0] px-3 py-2 text-center font-display text-sm font-extrabold tracking-[0.08em] uppercase text-[#0C0C0B] transition hover:bg-[#FFBC13]"
                                            >
                                                OPEN TACTICAL MAP →
                                            </Link>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                )}

                {/* SEC.03 // Ready in Stash Panel */}
                {plan.stash_actions.length > 0 && (
                    <section className="arc-frame border-[#26BF57]/70">
                        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#ECE2D0] px-4 py-2 text-[#0C0C0B]">
                            <div className="flex items-center gap-2.5">
                                <span className="h-2.5 w-2.5 bg-[#26BF57]" />
                                <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#0C0C0B]/65">
                                    SEC.03 //
                                </span>
                                <h2 className="font-display text-lg font-extrabold tracking-[0.05em] uppercase">
                                    READY IN STASH — SPERANZA BENCH ACTIONS ({plan.stash_actions.length})
                                </h2>
                            </div>
                            <Link
                                href="/stash"
                                className="bg-[#0C0C0B] px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#FFBC13] transition hover:bg-[#2A2925]"
                            >
                                OPEN STASH →
                            </Link>
                        </div>

                        <div className="grid divide-y divide-[#2F2E28] md:grid-cols-2 md:divide-x md:divide-y-0">
                            {plan.stash_actions.map((action, idx) => (
                                <div
                                    key={`${action.item.slug}-${action.action_kind}-${idx}`}
                                    className="border-b border-[#2F2E28] bg-[#181815] p-4 last:border-b-0"
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex min-w-0 items-center gap-3">
                                            <ItemIcon
                                                src={action.item.image_url}
                                                alt={action.item.name}
                                                rarity={action.item.rarity}
                                                size="md"
                                                isWeapon={action.item.is_weapon}
                                                qtyBadge={action.available_surplus_qty}
                                            />
                                            <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span
                                                        className={`px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                                                            action.action_kind === 'craft_now'
                                                                ? 'bg-[#26BF57] text-[#0C0C0B]'
                                                                : 'bg-[#00A9E0] text-[#0C0C0B]'
                                                        }`}
                                                    >
                                                        {action.action_kind === 'craft_now'
                                                            ? `CRAFT${action.station ? ` // ${action.station}` : ''}`
                                                            : 'RECYCLE SPERANZA'}
                                                    </span>
                                                    <Link
                                                        href={`/items/${action.item.slug}`}
                                                        className="truncate font-display text-lg font-bold tracking-wide uppercase text-[#F4EDE0] hover:text-[#FFBC13] hover:underline"
                                                    >
                                                        {action.item.name}
                                                    </Link>
                                                </div>
                                                <p className="mt-0.5 text-xs text-[#969184]">{action.description}</p>
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() =>
                                                router.post(
                                                    '/stash',
                                                    {
                                                        item_slug: action.item.slug,
                                                        owner: ownerFilter || 'shared',
                                                        quantity: -1,
                                                        mode: 'delta',
                                                    },
                                                    { preserveScroll: true },
                                                )
                                            }
                                            className="shrink-0 border border-[#3E3D35] bg-[#121210] px-2.5 py-1 font-mono text-[11px] font-bold uppercase text-[#ECE2D0] transition hover:border-[#FFBC13] hover:bg-[#FFBC13] hover:text-[#0C0C0B]"
                                            title="Consume 1 from stash after crafting or recycling"
                                        >
                                            −1 USED
                                        </button>
                                    </div>

                                    {action.yields.length > 0 && (
                                        <div className="mt-3 flex flex-wrap gap-1.5">
                                            {action.yields.map((y) => (
                                                <Link
                                                    key={y.item.slug}
                                                    href={`/items/${y.item.slug}`}
                                                    className="inline-flex items-center gap-1.5 border border-[#26BF57]/50 bg-[#121210] px-2 py-1 font-mono text-[11px] text-[#F4EDE0] tabular-nums hover:border-[#FFBC13]"
                                                >
                                                    <span>{y.item.name}</span>
                                                    <span className="font-bold text-[#26BF57]">
                                                        +{y.total_possible_qty}
                                                    </span>
                                                    <span className="text-[10px] text-[#6E6A60]">
                                                        (REQ {y.needed_qty})
                                                    </span>
                                                </Link>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {/* Empty State */}
                {!hasActiveGoals ? (
                    <section className="arc-frame arc-drafting-grid relative p-8 text-center">
                        <div className="arc-stripes-h mx-auto mb-4 h-1 w-24" />
                        <div className="mx-auto max-w-xl">
                            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#FFBC13]">
                                MANIFEST EMPTY // AWAITING ORDERS
                            </span>
                            <h2 className="mt-2 font-display text-3xl font-extrabold tracking-[0.05em] uppercase text-[#F4EDE0]">
                                NO ACTIVE SQUAD GOALS TRACKED
                            </h2>
                            <p className="mt-2 text-sm text-[#969184]">
                                Queue a Workshop Station upgrade, a weapon tier, or normal-play gear — or drop a
                                screenshot into Claude, Antigravity, or ChatGPT via MCP to populate your live topside
                                manifest.
                            </p>
                            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                                <Link
                                    href="/needs"
                                    className="arc-chamfer-sm bg-[#FFBC13] px-5 py-2.5 font-display text-sm font-extrabold tracking-[0.08em] uppercase text-[#0C0C0B] transition hover:bg-[#F4EDE0]"
                                >
                                    ADD WORKSHOP UPGRADES
                                </Link>
                                <Link
                                    href="/catalog?weapons_only=true"
                                    className="border border-[#3E3D35] bg-[#121210] px-5 py-2.5 font-display text-sm font-bold tracking-[0.08em] uppercase text-[#F4EDE0] transition hover:border-[#FFBC13] hover:text-[#FFBC13]"
                                >
                                    BROWSE WEAPONS
                                </Link>
                                <Link
                                    href="/mcp-setup"
                                    className="border border-[#ECE2D0] bg-[#ECE2D0] px-5 py-2.5 font-display text-sm font-extrabold tracking-[0.08em] uppercase text-[#0C0C0B] transition hover:bg-[#FFBC13] hover:border-[#FFBC13]"
                                >
                                    CONNECT MCP
                                </Link>
                            </div>
                        </div>
                    </section>
                ) : (
                    <>
                        {/* SEC.04 // Active Squad Goals Progress Strip */}
                        <section className="arc-frame">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2F2E28] bg-[#121210] px-4 py-2.5">
                                <div className="flex items-center gap-2.5">
                                    <span className="h-2.5 w-2.5 bg-[#FFBC13]" />
                                    <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#969184]">
                                        SEC.04 //
                                    </span>
                                    <h2 className="font-display text-lg font-bold tracking-[0.05em] uppercase text-[#F4EDE0]">
                                        ACTIVE OBJECTIVES ({plan.active_goals.length})
                                    </h2>
                                </div>
                                <Link
                                    href="/needs"
                                    className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#FFBC13] hover:underline"
                                >
                                    MANAGE NEEDS →
                                </Link>
                            </div>

                            <div className="grid divide-y divide-[#2F2E28] sm:grid-cols-2 sm:divide-x lg:grid-cols-3">
                                {plan.active_goals.map((goal) => {
                                    const pct =
                                        goal.total_required > 0
                                            ? Math.min(100, Math.round((goal.total_have / goal.total_required) * 100))
                                            : 100;
                                    return (
                                        <div
                                            key={goal.goal_id}
                                            className={`p-3.5 ${
                                                goal.ready_to_complete ? 'bg-[#26BF57]/10' : 'bg-[#181815]'
                                            }`}
                                        >
                                            <div className="flex items-start gap-3">
                                                <ItemIcon
                                                    src={goal.station_image_url ?? goal.item?.image_url}
                                                    alt={goal.label}
                                                    rarity={goal.item?.rarity ?? 'Rare'}
                                                    size="sm"
                                                    isWeapon={goal.item?.is_weapon}
                                                />
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-start justify-between gap-2">
                                                        {goal.item ? (
                                                            <Link
                                                                href={`/items/${goal.item.slug}`}
                                                                className="truncate font-display text-base font-bold tracking-wide uppercase text-[#F4EDE0] hover:text-[#FFBC13] hover:underline"
                                                            >
                                                                {goal.label}
                                                            </Link>
                                                        ) : (
                                                            <Link
                                                                href="/needs"
                                                                className="truncate font-display text-base font-bold tracking-wide uppercase text-[#F4EDE0] hover:text-[#FFBC13] hover:underline"
                                                            >
                                                                {goal.label}
                                                            </Link>
                                                        )}
                                                        <PriorityBadge priority={goal.priority} />
                                                    </div>
                                                    <div className="mt-1 flex flex-wrap items-center gap-1">
                                                        <CategoryBadge category={goal.category} />
                                                        <OwnerBadge owner={goal.owner} settings={squadSettings} />
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="mt-3">
                                                <div className="mb-1 flex items-center justify-between font-mono text-[10px] uppercase tabular-nums">
                                                    <span
                                                        className={
                                                            goal.ready_to_complete
                                                                ? 'font-bold text-[#26BF57]'
                                                                : 'text-[#969184]'
                                                        }
                                                    >
                                                        {goal.ready_to_complete ? 'READY TO COMPLETE' : 'COMPLETION'}
                                                    </span>
                                                    <span className="font-bold text-[#F4EDE0]">
                                                        {String(goal.total_have).padStart(2, '0')}/
                                                        {String(goal.total_required).padStart(2, '0')} [{pct}%]
                                                    </span>
                                                </div>
                                                <div className="h-1.5 w-full bg-[#0C0C0B]">
                                                    <div
                                                        className={`h-full ${
                                                            goal.ready_to_complete ? 'bg-[#26BF57]' : 'bg-[#FFBC13]'
                                                        }`}
                                                        style={{ width: `${pct}%` }}
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </section>

                        {/* SEC.05 // Topside Shopping List */}
                        <section className="arc-frame">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2F2E28] bg-[#121210] px-4 py-2.5">
                                <div className="flex items-center gap-2.5">
                                    <span className="h-2.5 w-2.5 bg-[#F37021]" />
                                    <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#969184]">
                                        SEC.05 //
                                    </span>
                                    <h2 className="font-display text-lg font-bold tracking-[0.05em] uppercase text-[#F4EDE0]">
                                        TOPSIDE SHOPPING MANIFEST ({filteredTargets.length}
                                        {filteredTargets.length !== plan.topside_targets.length
                                            ? ` / ${plan.topside_targets.length}`
                                            : ''}
                                        )
                                    </h2>
                                </div>
                                {ownerFilter && (
                                    <span className="bg-[#FFBC13] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#0C0C0B]">
                                        SQUAD: {ownerDisplayName(ownerFilter, squadSettings)}
                                    </span>
                                )}
                            </div>

                            {/* Hardware Filter Bar */}
                            <div className="space-y-2.5 border-b border-[#2F2E28] bg-[#121210]/70 p-3.5">
                                <div className="grid gap-2 md:grid-cols-12">
                                    <div className="md:col-span-4">
                                        <input
                                            type="text"
                                            value={search}
                                            onChange={(event) => setSearch(event.target.value)}
                                            placeholder="FILTER MANIFEST BY NAME, GOAL, ZONE..."
                                            className="w-full border border-[#3E3D35] bg-[#0C0C0B] px-3 py-1.5 font-mono text-xs text-[#F4EDE0] placeholder:text-[#6E6A60] focus:border-[#FFBC13] focus:outline-none"
                                        />
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1 md:col-span-6">
                                        {ACTION_FILTERS.map((af) => (
                                            <button
                                                key={af.value}
                                                type="button"
                                                onClick={() => setSelectedAction(af.value)}
                                                className={`border px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider transition ${
                                                    selectedAction === af.value
                                                        ? 'border-[#ECE2D0] bg-[#ECE2D0] text-[#0C0C0B]'
                                                        : 'border-[#2F2E28] bg-[#181815] text-[#969184] hover:border-[#ECE2D0]/50 hover:text-[#F4EDE0]'
                                                }`}
                                            >
                                                {af.label}
                                            </button>
                                        ))}
                                    </div>
                                    <div className="md:col-span-2">
                                        <select
                                            value={selectedRarity}
                                            onChange={(event) => setSelectedRarity(event.target.value)}
                                            className="w-full border border-[#3E3D35] bg-[#0C0C0B] px-2.5 py-1.5 font-mono text-xs uppercase text-[#F4EDE0] focus:border-[#FFBC13] focus:outline-none"
                                        >
                                            <option value="all">ALL RARITIES</option>
                                            {rarities.map((rarity) => (
                                                <option key={rarity} value={rarity}>
                                                    {rarity.toUpperCase()}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                {availableLocations.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                        <span className="mr-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#6E6A60]">
                                            ZONES //
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => setSelectedLocation('all')}
                                            className={`border px-2 py-0.5 font-mono text-[10px] font-bold uppercase transition ${
                                                selectedLocation === 'all'
                                                    ? 'border-[#00A9E0] bg-[#00A9E0] text-[#0C0C0B]'
                                                    : 'border-[#2F2E28] bg-[#181815] text-[#969184] hover:text-[#F4EDE0]'
                                            }`}
                                        >
                                            ALL
                                        </button>
                                        {availableLocations.map((loc) => (
                                            <button
                                                key={loc}
                                                type="button"
                                                onClick={() =>
                                                    setSelectedLocation((prev) => (prev === loc ? 'all' : loc))
                                                }
                                                className={`border px-2 py-0.5 font-mono text-[10px] font-bold uppercase transition ${
                                                    selectedLocation === loc
                                                        ? 'border-[#00A9E0] bg-[#00A9E0] text-[#0C0C0B]'
                                                        : 'border-[#2F2E28] bg-[#181815] text-[#969184] hover:text-[#F4EDE0]'
                                                }`}
                                            >
                                                {loc}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {filteredTargets.length === 0 ? (
                                <div className="p-8 text-center font-mono text-xs uppercase tracking-wider text-[#969184]">
                                    NO TOPSIDE TARGETS MATCH CURRENT FILTER.
                                </div>
                            ) : (
                                <div className="divide-y divide-[#2F2E28]">
                                    {filteredTargets.slice(0, visibleTargetCount).map((target) => {
                                        const isExpanded = expandedSlugs[target.item.slug] ?? false;
                                        const paths = targetPaths?.[target.item.slug] ?? [];
                                        const primaryZone = target.item.locations[0]
                                            ? zoneMicroCode(target.item.locations[0])
                                            : null;
                                        return (
                                            <div
                                                key={target.item.slug}
                                                className="bg-[#181815] p-3.5 transition hover:bg-[#1F1F1B]"
                                            >
                                                <div className="flex flex-wrap items-start justify-between gap-3">
                                                    <div className="flex min-w-0 items-start gap-3">
                                                        <ItemIcon
                                                            src={target.item.image_url}
                                                            alt={target.item.name}
                                                            rarity={target.item.rarity}
                                                            size="md"
                                                            isWeapon={target.item.is_weapon}
                                                            qtyBadge={target.have_qty > 0 ? target.have_qty : null}
                                                            zoneCode={primaryZone}
                                                        />
                                                        <div className="min-w-0">
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <ActionBadge action={target.best_action} compact />
                                                                <Link
                                                                    href={`/items/${target.item.slug}`}
                                                                    className="font-display text-lg font-bold tracking-wide uppercase text-[#F4EDE0] hover:text-[#FFBC13] hover:underline"
                                                                >
                                                                    {target.item.name}
                                                                </Link>
                                                                <RarityBadge rarity={target.item.rarity} compact />
                                                                <PriorityBadge priority={target.highest_priority} />
                                                            </div>

                                                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                                                <span className="font-mono text-[10px] uppercase text-[#6E6A60]">
                                                                    {target.item.item_type}
                                                                </span>
                                                                {target.item.locations.map((loc) => (
                                                                    <LocationPill key={loc} location={loc} />
                                                                ))}
                                                                {target.goal_labels.slice(0, 3).map((label) => (
                                                                    <span
                                                                        key={label}
                                                                        className="border border-[#FFBC13]/45 bg-[#0C0C0B] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#FFBC13]"
                                                                    >
                                                                        → {label}
                                                                    </span>
                                                                ))}
                                                                {target.goal_labels.length > 3 && (
                                                                    <span className="font-mono text-[10px] text-[#969184]">
                                                                        +{target.goal_labels.length - 3}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs tabular-nums">
                                                        <span className="border border-[#3E3D35] bg-[#121210] px-2.5 py-1 text-[#F4EDE0]">
                                                            {String(target.have_qty).padStart(2, '0')}
                                                            {target.direct_required_qty > 0
                                                                ? ` / ${String(target.direct_required_qty).padStart(2, '0')}`
                                                                : ' IN STASH'}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() => quickAddToStash(target.item.slug)}
                                                            className="border border-[#26BF57] bg-[#26BF57] px-2.5 py-1 font-bold text-[#0C0C0B] transition hover:border-[#F4EDE0] hover:bg-[#F4EDE0]"
                                                        >
                                                            +1
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => quickExclude(target.item.slug)}
                                                            className="border border-[#3E3D35] bg-[#121210] px-2.5 py-1 text-[#969184] transition hover:border-[#E62E2D] hover:text-[#E62E2D]"
                                                        >
                                                            EXCL
                                                        </button>
                                                    </div>
                                                </div>

                                                {paths.length > 0 && (
                                                    <div className="mt-2.5 min-w-0 border-t border-[#262520] pt-2">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setExpandedSlugs((prev) => ({
                                                                    ...prev,
                                                                    [target.item.slug]: !isExpanded,
                                                                }))
                                                            }
                                                            className="flex max-w-full min-w-0 items-center gap-2 text-left font-mono text-[11px] font-bold uppercase tracking-wider text-[#FFBC13] transition hover:underline"
                                                        >
                                                            <span className="shrink-0">
                                                                {isExpanded ? '[-]' : '[+]'}
                                                            </span>
                                                            <span className="shrink-0">
                                                                {paths.length} PATH
                                                                {paths.length === 1 ? '' : 'S'}
                                                            </span>
                                                            {!isExpanded && paths[0] && (
                                                                <span className="hidden min-w-0 truncate font-sans text-xs font-normal normal-case tracking-normal text-[#969184] sm:inline">
                                                                    — {paths[0].summary}
                                                                </span>
                                                            )}
                                                        </button>
                                                        {isExpanded && (
                                                            <div className="mt-2">
                                                                <LootPathList paths={paths} />
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                    {filteredTargets.length > visibleTargetCount && (
                                        <button
                                            type="button"
                                            onClick={() => setVisibleTargetCount((count) => count + TARGET_PAGE_SIZE)}
                                            className="w-full bg-[#121210] px-4 py-3 font-mono text-xs font-bold uppercase tracking-wider text-[#FFBC13] transition hover:bg-[#181815]"
                                        >
                                            SHOW MORE ({filteredTargets.length - visibleTargetCount} LEFT)
                                        </button>
                                    )}
                                </div>
                            )}
                        </section>
                    </>
                )}
            </div>
        </AppLayout>
    );
}

function ShoppingList({ leaves }: { leaves: BomLeaf[] }) {
    return (
        <section className="arc-frame overflow-hidden">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#2F2E28] bg-[#121210] px-4 py-3">
                <h2 className="font-display text-2xl font-bold uppercase tracking-[0.04em] text-[#F4EDE0]">
                    Topside shopping list
                </h2>
                <Link href="/recipe-tree" className="font-mono text-xs text-[#969184] hover:text-[#FFBC13]">
                    raw loot after stash · all goals · see the tree →
                </Link>
            </div>
            <ul className="grid md:grid-cols-2">
                {leaves.slice(0, 12).map((leaf) => (
                    <li key={leaf.item.slug} className="border-b border-[#1F1F1B] md:odd:border-r">
                        <Link
                            href={`/maps?item=${encodeURIComponent(leaf.item.slug)}`}
                            className="flex items-center gap-3 px-4 py-2.5 hover:bg-[#1F1F1B]"
                        >
                            <ItemIcon
                                src={leaf.item.image_url}
                                alt={leaf.item.name}
                                rarity={leaf.item.rarity}
                                size="sm"
                            />
                            <div className="min-w-0 flex-1">
                                <div className="font-semibold text-[#F4EDE0]">{leaf.item.name}</div>
                                <div className="truncate text-xs text-[#969184]">
                                    {leaf.item.locations.length
                                        ? `${leaf.item.locations.join(', ')} zones`
                                        : 'ARC drops, quests or traders'}
                                    {leaf.alternatives.length > 0 && ` · or ${alternativeText(leaf.alternatives, 1)}`}
                                </div>
                            </div>
                            <div className="font-display text-2xl font-bold text-[#FFBC13]">×{leaf.to_collect}</div>
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    );
}
