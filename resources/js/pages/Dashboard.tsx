import { Link, router, usePage } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import { ActionBadge, CategoryBadge, LocationPill, OwnerBadge, PriorityBadge, RarityBadge } from '@/components/Badges';
import { ItemIcon } from '@/components/ItemIcon';
import { LootPathList } from '@/components/LootPathList';
import { TopsideChecker } from '@/components/TopsideChecker';
import { AppLayout } from '@/layouts/AppLayout';
import { ARC_ARTWORK, type LootPlan, type SharedPageProps, type TopsideAction, ownerDisplayName } from '@/types/arc';

interface DashboardProps {
    plan: LootPlan;
    ownerFilter: string | null;
    locations: string[];
    rarities: string[];
}

const ACTION_FILTERS: { value: 'all' | TopsideAction; label: string }[] = [
    { value: 'all', label: 'All Actions' },
    { value: 'keep_direct', label: 'Direct Need' },
    { value: 'keep_for_recycle', label: 'Recycle in Speranza' },
    { value: 'salvage_topside', label: 'Salvage Topside' },
    { value: 'craft_ingredient', label: 'Craft Ingredient' },
];

export default function Dashboard({ plan, ownerFilter, locations, rarities }: DashboardProps) {
    const { squadSettings } = usePage<SharedPageProps>().props;
    const [search, setSearch] = useState('');
    const [selectedLocation, setSelectedLocation] = useState<string>('all');
    const [selectedAction, setSelectedAction] = useState<'all' | TopsideAction>('all');
    const [selectedRarity, setSelectedRarity] = useState<string>('all');
    const [expandedSlugs, setExpandedSlugs] = useState<Record<string, boolean>>({});

    const ownerTabs = [
        { value: null, label: 'All Squad' },
        { value: 'shared', label: 'Shared' },
        { value: 'raider_1', label: squadSettings?.raider_one_name || 'Raider 1' },
        { value: 'raider_2', label: squadSettings?.raider_two_name || 'Raider 2' },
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

    return (
        <AppLayout title="Topside Loot Plan">
            <div className="space-y-6">
                {/* Hero Banner */}
                <section className="relative overflow-hidden rounded-2xl border border-[#352F42] bg-[#1A1622]">
                    <img
                        src={ARC_ARTWORK.heroKeyArt}
                        alt="ARC Raiders Topside Key Art"
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-35"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#130918] via-[#130918]/88 to-[#130918]/55" />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#130918] via-transparent to-transparent" />
                    <img
                        src={ARC_ARTWORK.stripes}
                        alt=""
                        aria-hidden="true"
                        className="pointer-events-none absolute right-0 bottom-0 h-28 w-auto opacity-30 mix-blend-screen"
                    />

                    <div className="relative z-10 p-6 sm:p-8">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                            <div className="max-w-2xl">
                                <div className="inline-flex items-center gap-2 rounded-full border border-[#FFBC13]/40 bg-[#130918]/80 px-3 py-1 font-mono text-[11px] uppercase tracking-widest text-[#FFBC13]">
                                    <span className="h-1.5 w-1.5 rounded-full bg-[#FFBC13]" />
                                    Speranza Tactical Loot Planner
                                </div>
                                <h1 className="mt-3 font-display text-3xl font-bold tracking-wide uppercase text-[#ECE2D0] sm:text-4xl">
                                    What to Grab Topside
                                </h1>
                                <p className="mt-1.5 text-sm text-[#ECE2D0]/80 sm:text-base">
                                    Live multi-level crafting, Speranza recycling, and topside salvaging plan for{' '}
                                    <span className="font-semibold text-[#FFBC13]">
                                        {squadSettings?.raider_one_name ?? 'Raider 1'} &amp;{' '}
                                        {squadSettings?.raider_two_name ?? 'Raider 2'}
                                    </span>
                                    .
                                </p>
                            </div>

                            <div className="flex flex-wrap gap-2">
                                <Link
                                    href="/needs"
                                    className="rounded-lg bg-[#FFBC13] px-4 py-2 font-display text-sm font-bold tracking-wider uppercase text-[#130918] transition hover:bg-[#FFD15C]"
                                >
                                    + Track Need / Upgrade
                                </Link>
                                <Link
                                    href="/mcp-setup"
                                    className="rounded-lg border border-[#352F42] bg-[#1E1B24]/90 px-4 py-2 font-display text-sm font-semibold tracking-wider uppercase text-[#ECE2D0] transition hover:border-[#26BF57]/60 hover:text-[#5EE089]"
                                >
                                    Connect MCP
                                </Link>
                            </div>
                        </div>

                        {/* Owner Filter Pills */}
                        <div className="mt-5 flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] uppercase tracking-wider text-[#A89FB5]">
                                Squad Filter:
                            </span>
                            {ownerTabs.map((tab) => {
                                const active = (ownerFilter ?? null) === tab.value;
                                return (
                                    <button
                                        key={tab.label}
                                        type="button"
                                        onClick={() => switchOwner(tab.value)}
                                        className={`rounded-lg border px-3 py-1 font-mono text-xs transition ${
                                            active
                                                ? 'border-[#FFBC13] bg-[#FFBC13]/20 font-semibold text-[#FFD866]'
                                                : 'border-[#352F42] bg-[#130918]/75 text-[#A89FB5] hover:border-[#FFBC13]/40 hover:text-[#ECE2D0]'
                                        }`}
                                    >
                                        {tab.label}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Live Stat Cards */}
                        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                            <Link
                                href="/needs"
                                className="rounded-xl border border-[#352F42] bg-[#130918]/80 p-3.5 transition hover:border-[#FFBC13]/50"
                            >
                                <div className="font-mono text-[11px] uppercase tracking-wider text-[#A89FB5]">
                                    Active Goals
                                </div>
                                <div className="mt-1 font-mono text-2xl font-bold text-[#FFBC13]">
                                    {plan.stats.active_goal_count}
                                </div>
                                <div className="mt-0.5 text-xs text-[#A89FB5]">
                                    {plan.stats.direct_need_count} direct material needs
                                </div>
                            </Link>

                            <div className="rounded-xl border border-[#352F42] bg-[#130918]/80 p-3.5">
                                <div className="font-mono text-[11px] uppercase tracking-wider text-[#A89FB5]">
                                    Topside Items to Grab
                                </div>
                                <div className="mt-1 font-mono text-2xl font-bold text-[#5CD0FF]">
                                    {plan.stats.topside_target_count}
                                </div>
                                <div className="mt-0.5 text-xs text-[#A89FB5]">Direct + craft + salvage sources</div>
                            </div>

                            <Link
                                href="/stash"
                                className="rounded-xl border border-[#352F42] bg-[#130918]/80 p-3.5 transition hover:border-[#26BF57]/50"
                            >
                                <div className="font-mono text-[11px] uppercase tracking-wider text-[#A89FB5]">
                                    Ready in Stash
                                </div>
                                <div className="mt-1 font-mono text-2xl font-bold text-[#5EE089]">
                                    {plan.stats.stash_action_count}
                                </div>
                                <div className="mt-0.5 text-xs text-[#A89FB5]">Recycle or craft right now</div>
                            </Link>

                            <Link
                                href="/needs"
                                className="rounded-xl border border-[#352F42] bg-[#130918]/80 p-3.5 transition hover:border-[#E53935]/50"
                            >
                                <div className="font-mono text-[11px] uppercase tracking-wider text-[#A89FB5]">
                                    Excluded Items
                                </div>
                                <div className="mt-1 font-mono text-2xl font-bold text-[#FF8A80]">
                                    {plan.stats.excluded_count}
                                </div>
                                <div className="mt-0.5 text-xs text-[#A89FB5]">Skipped from topside list</div>
                            </Link>
                        </div>
                    </div>
                </section>

                {/* Instant Topside Raid Checker */}
                <TopsideChecker />

                {/* Ready in Stash Panel */}
                {plan.stash_actions.length > 0 && (
                    <section className="rounded-2xl border border-[#26BF57]/40 bg-gradient-to-br from-[#26BF57]/10 via-[#1E1B24] to-[#1E1B24] p-5">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <div className="flex items-center gap-2">
                                    <span className="h-2.5 w-2.5 rounded-full bg-[#26BF57]" />
                                    <h2 className="font-display text-lg font-bold tracking-wide uppercase text-[#ECE2D0]">
                                        Ready in Stash — Actionable in Speranza Right Now
                                    </h2>
                                </div>
                                <p className="mt-0.5 text-sm text-[#A89FB5]">
                                    You already own these items! Recycle them in Speranza or craft them at your benches
                                    to advance active goals immediately.
                                </p>
                            </div>
                            <Link
                                href="/stash"
                                className="rounded-lg border border-[#26BF57]/45 bg-[#26BF57]/15 px-3 py-1.5 font-mono text-xs font-semibold text-[#5EE089] transition hover:bg-[#26BF57]/25"
                            >
                                Open Stash →
                            </Link>
                        </div>

                        <div className="grid gap-3 md:grid-cols-2">
                            {plan.stash_actions.map((action, idx) => (
                                <div
                                    key={`${action.item.slug}-${action.action_kind}-${idx}`}
                                    className="rounded-xl border border-[#352F42] bg-[#17161B]/95 p-4"
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex min-w-0 items-center gap-3">
                                            <ItemIcon
                                                src={action.item.image_url}
                                                alt={action.item.name}
                                                rarity={action.item.rarity}
                                                size="md"
                                                isWeapon={action.item.is_weapon}
                                            />
                                            <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <Link
                                                        href={`/items/${action.item.slug}`}
                                                        className="truncate text-sm font-bold text-[#ECE2D0] hover:text-[#FFBC13] hover:underline"
                                                    >
                                                        {action.item.name}
                                                    </Link>
                                                    <span
                                                        className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                                                            action.action_kind === 'craft_now'
                                                                ? 'border-[#CC3099]/50 bg-[#CC3099]/18 text-[#F58CD0]'
                                                                : 'border-[#00A9F2]/50 bg-[#00A9F2]/16 text-[#5CD0FF]'
                                                        }`}
                                                    >
                                                        {action.action_kind === 'craft_now'
                                                            ? `Craft${action.station ? ` @ ${action.station}` : ''}`
                                                            : 'Recycle in Speranza'}
                                                    </span>
                                                </div>
                                                <p className="mt-1 text-xs text-[#A89FB5]">{action.description}</p>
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
                                            className="shrink-0 rounded-lg border border-[#352F42] bg-[#262230] px-2.5 py-1 font-mono text-xs text-[#ECE2D0] transition hover:border-[#FFBC13]"
                                            title="Consume 1 from stash after crafting or recycling"
                                        >
                                            −1 Used
                                        </button>
                                    </div>

                                    {action.yields.length > 0 && (
                                        <div className="mt-3 flex flex-wrap gap-1.5">
                                            {action.yields.map((y) => (
                                                <Link
                                                    key={y.item.slug}
                                                    href={`/items/${y.item.slug}`}
                                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#26BF57]/35 bg-[#26BF57]/12 px-2 py-1 text-xs text-[#ECE2D0]"
                                                >
                                                    <span>{y.item.name}</span>
                                                    <span className="font-mono text-[11px] font-semibold text-[#5EE089]">
                                                        +{y.total_possible_qty}
                                                    </span>
                                                    <span className="font-mono text-[10px] text-[#A89FB5]">
                                                        (need {y.needed_qty})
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

                {/* Empty State when no active goals */}
                {!hasActiveGoals ? (
                    <section className="tactical-panel tactical-grid-bg rounded-2xl p-8 text-center">
                        <div className="mx-auto max-w-xl">
                            <div className="mx-auto mb-3 inline-flex items-center gap-2 rounded-full border border-[#FFBC13]/40 bg-[#FFBC13]/12 px-3 py-1 font-mono text-xs uppercase tracking-widest text-[#FFBC13]">
                                Ready for Deployment
                            </div>
                            <h2 className="font-display text-2xl font-bold tracking-wide uppercase text-[#ECE2D0]">
                                No Active Goals Tracked Yet
                            </h2>
                            <p className="mt-2 text-sm text-[#A89FB5]">
                                Add a Workshop Upgrade, a target Weapon tier, or normal-play gear — or paste a
                                screenshot into Claude / Antigravity / ChatGPT via MCP — and Kavoonating will compute
                                every single topside item, craft chain, and salvage path automatically.
                            </p>
                            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                                <Link
                                    href="/needs"
                                    className="rounded-lg bg-[#FFBC13] px-5 py-2.5 font-display text-sm font-bold tracking-wider uppercase text-[#130918] transition hover:bg-[#FFD15C]"
                                >
                                    Add Workshop Upgrades
                                </Link>
                                <Link
                                    href="/catalog?weapons_only=true"
                                    className="rounded-lg border border-[#352F42] bg-[#262230] px-5 py-2.5 font-display text-sm font-semibold tracking-wider uppercase text-[#ECE2D0] transition hover:border-[#FFBC13]/60"
                                >
                                    Browse Weapons &amp; Arms
                                </Link>
                                <Link
                                    href="/mcp-setup"
                                    className="rounded-lg border border-[#26BF57]/45 bg-[#26BF57]/12 px-5 py-2.5 font-display text-sm font-semibold tracking-wider uppercase text-[#5EE089] transition hover:bg-[#26BF57]/20"
                                >
                                    Connect MCP (Paste Screenshot)
                                </Link>
                            </div>
                        </div>
                    </section>
                ) : (
                    <>
                        {/* Active Goals Progress Strip */}
                        <section className="tactical-panel rounded-2xl p-5">
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                <h2 className="font-display text-lg font-bold tracking-wide uppercase text-[#ECE2D0]">
                                    Active Squad Goals ({plan.active_goals.length})
                                </h2>
                                <Link
                                    href="/needs"
                                    className="font-mono text-xs text-[#FFBC13] transition hover:underline"
                                >
                                    Manage Needs &amp; Upgrades →
                                </Link>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                {plan.active_goals.map((goal) => {
                                    const pct =
                                        goal.total_required > 0
                                            ? Math.min(100, Math.round((goal.total_have / goal.total_required) * 100))
                                            : 100;
                                    return (
                                        <div
                                            key={goal.goal_id}
                                            className={`rounded-xl border p-3.5 ${
                                                goal.ready_to_complete
                                                    ? 'border-[#26BF57]/50 bg-[#26BF57]/10'
                                                    : 'border-[#352F42] bg-[#17161B]'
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
                                                                className="truncate text-sm font-bold text-[#ECE2D0] hover:text-[#FFBC13] hover:underline"
                                                            >
                                                                {goal.label}
                                                            </Link>
                                                        ) : (
                                                            <Link
                                                                href="/needs"
                                                                className="truncate text-sm font-bold text-[#ECE2D0] hover:text-[#FFBC13] hover:underline"
                                                            >
                                                                {goal.label}
                                                            </Link>
                                                        )}
                                                        <PriorityBadge priority={goal.priority} />
                                                    </div>
                                                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                                        <CategoryBadge category={goal.category} />
                                                        <OwnerBadge owner={goal.owner} settings={squadSettings} />
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="mt-3">
                                                <div className="mb-1 flex items-center justify-between font-mono text-[11px]">
                                                    <span
                                                        className={
                                                            goal.ready_to_complete
                                                                ? 'font-semibold text-[#5EE089]'
                                                                : 'text-[#A89FB5]'
                                                        }
                                                    >
                                                        {goal.ready_to_complete ? 'READY TO COMPLETE' : 'Progress'}
                                                    </span>
                                                    <span className="text-[#ECE2D0]">
                                                        {goal.total_have}/{goal.total_required} ({pct}%)
                                                    </span>
                                                </div>
                                                <div className="h-1.5 overflow-hidden rounded-full bg-[#262230]">
                                                    <div
                                                        className={`h-full rounded-full transition-all ${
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

                        {/* Topside Shopping List */}
                        <section className="tactical-panel rounded-2xl p-5">
                            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                                <div>
                                    <h2 className="font-display text-xl font-bold tracking-wide uppercase text-[#ECE2D0]">
                                        Topside Shopping List ({filteredTargets.length}
                                        {filteredTargets.length !== plan.topside_targets.length
                                            ? ` / ${plan.topside_targets.length}`
                                            : ''}
                                        )
                                    </h2>
                                    <p className="mt-0.5 text-sm text-[#A89FB5]">
                                        Every item worth picking up topside — including multi-hop craft ingredients,
                                        Speranza recyclables, and topside salvageables.
                                    </p>
                                </div>
                                {ownerFilter && (
                                    <span className="rounded-lg border border-[#FFBC13]/35 bg-[#FFBC13]/12 px-2.5 py-1 font-mono text-xs text-[#FFD15C]">
                                        Filtered: {ownerDisplayName(ownerFilter, squadSettings)}
                                    </span>
                                )}
                            </div>

                            {/* Filters */}
                            <div className="space-y-3 rounded-xl border border-[#352F42] bg-[#16131D] p-3.5">
                                <div className="grid gap-3 md:grid-cols-12">
                                    <div className="md:col-span-5">
                                        <input
                                            type="text"
                                            value={search}
                                            onChange={(event) => setSearch(event.target.value)}
                                            placeholder="Filter topside items by name, goal, or zone..."
                                            className="w-full rounded-lg border border-[#352F42] bg-[#130918] px-3.5 py-2 text-sm text-[#ECE2D0] placeholder:text-[#A89FB5]/60 focus:border-[#FFBC13] focus:outline-none"
                                        />
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5 md:col-span-5">
                                        {ACTION_FILTERS.map((af) => (
                                            <button
                                                key={af.value}
                                                type="button"
                                                onClick={() => setSelectedAction(af.value)}
                                                className={`rounded-lg border px-2.5 py-1.5 font-mono text-[11px] transition ${
                                                    selectedAction === af.value
                                                        ? 'border-[#FFBC13] bg-[#FFBC13]/18 font-semibold text-[#FFD866]'
                                                        : 'border-[#352F42] bg-[#1E1B24] text-[#A89FB5] hover:text-[#ECE2D0]'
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
                                            className="w-full rounded-lg border border-[#352F42] bg-[#130918] px-3 py-2 font-mono text-xs text-[#ECE2D0] focus:border-[#FFBC13] focus:outline-none"
                                        >
                                            <option value="all">All Rarities</option>
                                            {rarities.map((rarity) => (
                                                <option key={rarity} value={rarity}>
                                                    {rarity}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                {availableLocations.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                        <span className="mr-1 font-mono text-[10px] uppercase tracking-wider text-[#A89FB5]">
                                            Loot Zones:
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => setSelectedLocation('all')}
                                            className={`rounded border px-2 py-0.5 font-mono text-[10px] uppercase transition ${
                                                selectedLocation === 'all'
                                                    ? 'border-[#00A9F2] bg-[#00A9F2]/20 text-[#5CD0FF]'
                                                    : 'border-[#352F42] bg-[#1E1B24] text-[#A89FB5] hover:text-[#ECE2D0]'
                                            }`}
                                        >
                                            All Zones
                                        </button>
                                        {availableLocations.map((loc) => (
                                            <button
                                                key={loc}
                                                type="button"
                                                onClick={() =>
                                                    setSelectedLocation((prev) => (prev === loc ? 'all' : loc))
                                                }
                                                className={`rounded border px-2 py-0.5 font-mono text-[10px] uppercase transition ${
                                                    selectedLocation === loc
                                                        ? 'border-[#00A9F2] bg-[#00A9F2]/20 text-[#5CD0FF]'
                                                        : 'border-[#352F42] bg-[#1E1B24] text-[#A89FB5] hover:text-[#ECE2D0]'
                                                }`}
                                            >
                                                {loc}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {filteredTargets.length === 0 ? (
                                <div className="mt-4 rounded-xl border border-dashed border-[#352F42] p-8 text-center text-sm text-[#A89FB5]">
                                    No topside targets match your current filter selection.
                                </div>
                            ) : (
                                <div className="mt-4 space-y-3">
                                    {filteredTargets.map((target) => {
                                        const isExpanded = expandedSlugs[target.item.slug] ?? false;
                                        return (
                                            <div
                                                key={target.item.slug}
                                                className="rounded-xl border border-[#352F42] bg-[#17161B] p-4 transition hover:border-[#4D445E]"
                                            >
                                                <div className="flex flex-wrap items-start justify-between gap-3">
                                                    <div className="flex min-w-0 items-start gap-3">
                                                        <ItemIcon
                                                            src={target.item.image_url}
                                                            alt={target.item.name}
                                                            rarity={target.item.rarity}
                                                            size="md"
                                                            isWeapon={target.item.is_weapon}
                                                        />
                                                        <div className="min-w-0">
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <Link
                                                                    href={`/items/${target.item.slug}`}
                                                                    className="text-base font-bold text-[#ECE2D0] hover:text-[#FFBC13] hover:underline"
                                                                >
                                                                    {target.item.name}
                                                                </Link>
                                                                <RarityBadge rarity={target.item.rarity} compact />
                                                                <ActionBadge action={target.best_action} compact />
                                                                <PriorityBadge priority={target.highest_priority} />
                                                            </div>

                                                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                                                <span className="font-mono text-[11px] text-[#A89FB5]">
                                                                    {target.item.item_type}
                                                                </span>
                                                                {target.item.locations.map((loc) => (
                                                                    <LocationPill key={loc} location={loc} />
                                                                ))}
                                                            </div>

                                                            {target.goal_labels.length > 0 && (
                                                                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                                                                    <span className="font-mono text-[10px] uppercase text-[#A89FB5]">
                                                                        Feeds:
                                                                    </span>
                                                                    {target.goal_labels.slice(0, 4).map((label) => (
                                                                        <span
                                                                            key={label}
                                                                            className="rounded border border-[#FFBC13]/25 bg-[#FFBC13]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#FFD15C]"
                                                                        >
                                                                            {label}
                                                                        </span>
                                                                    ))}
                                                                    {target.goal_labels.length > 4 && (
                                                                        <span className="font-mono text-[10px] text-[#A89FB5]">
                                                                            +{target.goal_labels.length - 4} more
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>

                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="rounded-lg border border-[#352F42] bg-[#1E1B24] px-2.5 py-1 font-mono text-xs text-[#ECE2D0]">
                                                            Have {target.have_qty}
                                                            {target.direct_required_qty > 0
                                                                ? ` / Need ${target.direct_required_qty}`
                                                                : ''}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() => quickAddToStash(target.item.slug)}
                                                            className="rounded-lg border border-[#26BF57]/45 bg-[#26BF57]/15 px-2.5 py-1 font-mono text-xs font-semibold text-[#5EE089] transition hover:bg-[#26BF57]/25"
                                                        >
                                                            +1 Stash
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => quickExclude(target.item.slug)}
                                                            className="rounded-lg border border-[#352F42] bg-[#262230] px-2.5 py-1 font-mono text-xs text-[#A89FB5] transition hover:border-[#E53935]/50 hover:text-[#FF8A80]"
                                                        >
                                                            Exclude
                                                        </button>
                                                    </div>
                                                </div>

                                                {target.paths.length > 0 && (
                                                    <div className="mt-3 border-t border-[#282334] pt-2.5">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setExpandedSlugs((prev) => ({
                                                                    ...prev,
                                                                    [target.item.slug]: !isExpanded,
                                                                }))
                                                            }
                                                            className="inline-flex items-center gap-2 font-mono text-xs text-[#FFBC13] transition hover:underline"
                                                        >
                                                            <span>{isExpanded ? '▾' : '▸'}</span>
                                                            <span>
                                                                {isExpanded ? 'Hide' : 'Show'} {target.paths.length}{' '}
                                                                Craft &amp; Salvage Path
                                                                {target.paths.length === 1 ? '' : 's'}
                                                            </span>
                                                            {!isExpanded && target.paths[0] && (
                                                                <span className="hidden truncate font-sans text-xs text-[#A89FB5] sm:inline">
                                                                    — {target.paths[0].summary}
                                                                </span>
                                                            )}
                                                        </button>
                                                        {isExpanded && (
                                                            <div className="mt-2.5">
                                                                <LootPathList paths={target.paths} />
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </section>
                    </>
                )}
            </div>
        </AppLayout>
    );
}
