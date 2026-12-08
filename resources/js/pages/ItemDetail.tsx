import { Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { ActionBadge, CategoryBadge, LocationPill, OwnerBadge, PriorityBadge, RarityBadge } from '@/components/Badges';
import { CraftTreeView } from '@/components/CraftTreeView';
import { ItemIcon } from '@/components/ItemIcon';
import { LootPathList } from '@/components/LootPathList';
import { AppLayout } from '@/layouts/AppLayout';
import { type ItemExplorerData, type OwnerKey, type SharedPageProps, getRarityStyle } from '@/types/arc';

interface ItemInventoryRow {
    id: number;
    owner: string;
    quantity: number;
    notes: string | null;
}

interface ItemGoalRow {
    id: number;
    quantity: number;
    category: string;
    priority: string;
    owner: string;
    completed: boolean;
    notes: string | null;
}

interface ItemDetailProps {
    explorer: ItemExplorerData;
    inventoryRows: ItemInventoryRow[];
    activeGoals: ItemGoalRow[];
    excludedId: number | null;
}

export default function ItemDetail({ explorer, inventoryRows, activeGoals, excludedId }: ItemDetailProps) {
    const { squadSettings } = usePage<SharedPageProps>().props;
    const [stashOwner, setStashOwner] = useState<OwnerKey>('shared');
    const [expandedSources, setExpandedSources] = useState<Record<string, boolean>>({});
    const rarityStyle = getRarityStyle(explorer.item.rarity);

    const wikiUrl = `https://arcraiders.wiki/wiki/${encodeURIComponent(explorer.wiki_page.replace(/ /g, '_'))}`;

    function addNeed() {
        router.post(
            '/needs',
            {
                goal_type: 'item',
                item_slug: explorer.item.slug,
                quantity: 1,
                category: explorer.item.is_weapon ? 'arms' : 'play',
                priority: 'normal',
                owner: stashOwner,
            },
            { preserveScroll: true },
        );
    }

    function adjustStash(delta: number) {
        router.post(
            '/stash',
            {
                item_slug: explorer.item.slug,
                owner: stashOwner,
                quantity: delta,
                mode: 'delta',
            },
            { preserveScroll: true },
        );
    }

    function toggleExcluded() {
        if (excludedId !== null) {
            router.delete(`/excluded/${excludedId}`, { preserveScroll: true });
        } else {
            router.post(
                '/excluded',
                { item_slug: explorer.item.slug, reason: 'Marked not needed from item explorer' },
                { preserveScroll: true },
            );
        }
    }

    const hasCraftRecipes = explorer.craft_tree.recipes.length > 0;

    return (
        <AppLayout title={explorer.item.name}>
            <div className="space-y-6">
                {/* Breadcrumb */}
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-[#A89FB5]">
                    <div className="flex items-center gap-2">
                        <Link href="/catalog" className="hover:text-[#FFBC13]">
                            ← Wiki Catalog
                        </Link>
                        <span>/</span>
                        <span className="text-[#ECE2D0]">{explorer.item.name}</span>
                    </div>
                    <a
                        href={wikiUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-[#352F42] bg-[#1E1B24] px-3 py-1 text-xs text-[#5CD0FF] transition hover:border-[#00A9F2]"
                    >
                        View on arcraiders.wiki ↗
                    </a>
                </div>

                {/* Item Header Card */}
                <section
                    className="tactical-panel relative overflow-hidden rounded-2xl p-6"
                    style={{
                        borderColor: `${rarityStyle.color}55`,
                        boxShadow: `inset 0 0 60px ${rarityStyle.color}14`,
                    }}
                >
                    <div className="grid gap-6 lg:grid-cols-12">
                        <div className="flex flex-col gap-5 sm:flex-row lg:col-span-8">
                            <ItemIcon
                                src={explorer.item.image_url}
                                alt={explorer.item.name}
                                rarity={explorer.item.rarity}
                                size="xl"
                                isWeapon={explorer.item.is_weapon}
                            />

                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h1 className="font-display text-3xl font-bold tracking-wide uppercase text-[#ECE2D0]">
                                        {explorer.item.name}
                                    </h1>
                                    <RarityBadge rarity={explorer.item.rarity} />
                                    <ActionBadge action={explorer.verdict} />
                                </div>

                                {explorer.description && (
                                    <p className="mt-2.5 text-sm leading-relaxed text-[#ECE2D0]/85">
                                        {explorer.description}
                                    </p>
                                )}

                                {explorer.excluded && (
                                    <div className="mt-3 rounded-lg border border-[#E53935]/45 bg-[#E53935]/12 px-3 py-2 text-xs text-[#FF8A80]">
                                        Marked as <strong>Not Needed / Excluded</strong>
                                        {explorer.excluded_reason ? ` — ${explorer.excluded_reason}` : ''}.
                                    </div>
                                )}

                                <div className="mt-4 flex flex-wrap gap-2 font-mono text-xs">
                                    <span className="rounded-lg border border-[#352F42] bg-[#130918] px-2.5 py-1 text-[#ECE2D0]">
                                        Type: {explorer.item.item_type}
                                    </span>
                                    {explorer.item.weight !== null && (
                                        <span className="rounded-lg border border-[#352F42] bg-[#130918] px-2.5 py-1 text-[#A89FB5]">
                                            Weight: {explorer.item.weight} kg
                                        </span>
                                    )}
                                    {explorer.stack_size !== null && (
                                        <span className="rounded-lg border border-[#352F42] bg-[#130918] px-2.5 py-1 text-[#A89FB5]">
                                            Stack: {explorer.stack_size}
                                        </span>
                                    )}
                                    {explorer.item.sell_price !== null && (
                                        <span className="rounded-lg border border-[#352F42] bg-[#130918] px-2.5 py-1 text-[#FFD15C]">
                                            Sell: {explorer.item.sell_price.toLocaleString()} cr
                                        </span>
                                    )}
                                </div>

                                {explorer.item.locations.length > 0 && (
                                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                                        <span className="font-mono text-[10px] uppercase tracking-wider text-[#A89FB5]">
                                            Loot Zones:
                                        </span>
                                        {explorer.item.locations.map((loc) => (
                                            <LocationPill key={loc} location={loc} />
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Stash Breakdown & Quick Actions */}
                        <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#352F42] bg-[#130918]/85 p-4 lg:col-span-4">
                            <div>
                                <div className="flex items-center justify-between">
                                    <span className="font-mono text-[11px] uppercase tracking-wider text-[#A89FB5]">
                                        Squad Stash Breakdown
                                    </span>
                                    <span className="font-mono text-sm font-bold text-[#FFBC13]">
                                        Total: {explorer.inventory.total}
                                    </span>
                                </div>
                                <div className="mt-2.5 grid grid-cols-3 gap-2 text-center font-mono text-xs">
                                    <div className="rounded-lg border border-[#2D283A] bg-[#1E1B24] p-2">
                                        <div className="text-[10px] text-[#A89FB5]">Shared</div>
                                        <div className="mt-0.5 text-sm font-bold text-[#ECE2D0]">
                                            {explorer.inventory.shared}
                                        </div>
                                    </div>
                                    <div className="rounded-lg border border-[#2D283A] bg-[#1E1B24] p-2">
                                        <div className="truncate text-[10px] text-[#A89FB5]">
                                            {squadSettings?.raider_one_name ?? 'Raider 1'}
                                        </div>
                                        <div className="mt-0.5 text-sm font-bold text-[#ECE2D0]">
                                            {explorer.inventory.raider_1}
                                        </div>
                                    </div>
                                    <div className="rounded-lg border border-[#2D283A] bg-[#1E1B24] p-2">
                                        <div className="truncate text-[10px] text-[#A89FB5]">
                                            {squadSettings?.raider_two_name ?? 'Raider 2'}
                                        </div>
                                        <div className="mt-0.5 text-sm font-bold text-[#ECE2D0]">
                                            {explorer.inventory.raider_2}
                                        </div>
                                    </div>
                                </div>
                                {explorer.direct_needed_qty > 0 && (
                                    <div className="mt-2.5 flex items-center justify-between rounded-lg border border-[#FFBC13]/35 bg-[#FFBC13]/10 px-3 py-1.5 font-mono text-xs">
                                        <span className="text-[#FFD15C]">Direct Goal Demand</span>
                                        <span className="font-bold text-[#FFD866]">
                                            Need {explorer.direct_needed_qty} (Rem {explorer.direct_remaining_qty})
                                        </span>
                                    </div>
                                )}
                            </div>

                            <div className="space-y-2">
                                <select
                                    value={stashOwner}
                                    onChange={(event) => setStashOwner(event.target.value as OwnerKey)}
                                    className="w-full rounded-lg border border-[#352F42] bg-[#1E1B24] px-3 py-1.5 font-mono text-xs text-[#ECE2D0] focus:border-[#FFBC13] focus:outline-none"
                                >
                                    <option value="shared">Action Owner: Shared Squad</option>
                                    <option value="raider_1">
                                        Action Owner: {squadSettings?.raider_one_name ?? 'Raider 1'}
                                    </option>
                                    <option value="raider_2">
                                        Action Owner: {squadSettings?.raider_two_name ?? 'Raider 2'}
                                    </option>
                                </select>

                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={addNeed}
                                        className="rounded-lg bg-[#FFBC13] px-3 py-2 font-display text-xs font-bold tracking-wider uppercase text-[#130918] transition hover:bg-[#FFD15C]"
                                    >
                                        + Add Need
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => adjustStash(1)}
                                        className="rounded-lg border border-[#26BF57]/50 bg-[#26BF57]/18 px-3 py-2 font-display text-xs font-bold tracking-wider uppercase text-[#5EE089] transition hover:bg-[#26BF57]/28"
                                    >
                                        +1 Stash
                                    </button>
                                </div>
                                <button
                                    type="button"
                                    onClick={toggleExcluded}
                                    className={`w-full rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold uppercase transition ${
                                        excludedId !== null
                                            ? 'border-[#26BF57]/45 bg-[#26BF57]/12 text-[#5EE089] hover:bg-[#26BF57]/20'
                                            : 'border-[#E53935]/45 bg-[#E53935]/12 text-[#FF8A80] hover:bg-[#E53935]/20'
                                    }`}
                                >
                                    {excludedId !== null ? 'Remove Exclusion (Re-enable)' : 'Mark Not Needed'}
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Direct tracked goals / inventory rows summary if present */}
                    {(activeGoals.length > 0 || inventoryRows.length > 0) && (
                        <div className="mt-5 grid gap-3 border-t border-[#2E293C] pt-4 sm:grid-cols-2">
                            {activeGoals.length > 0 && (
                                <div>
                                    <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-[#A89FB5]">
                                        Tracked Goals for This Item
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {activeGoals.map((goal) => (
                                            <div
                                                key={goal.id}
                                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#352F42] bg-[#17161B] px-2.5 py-1 text-xs"
                                            >
                                                <span className="font-mono font-bold text-[#FFBC13]">
                                                    ×{goal.quantity}
                                                </span>
                                                <CategoryBadge category={goal.category} />
                                                <PriorityBadge priority={goal.priority} />
                                                <OwnerBadge owner={goal.owner} settings={squadSettings} />
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {inventoryRows.length > 0 && (
                                <div>
                                    <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-[#A89FB5]">
                                        Stash Entries
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {inventoryRows.map((row) => (
                                            <div
                                                key={row.id}
                                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#352F42] bg-[#17161B] px-2.5 py-1 text-xs"
                                            >
                                                <OwnerBadge owner={row.owner} settings={squadSettings} />
                                                <span className="font-mono font-bold text-[#5EE089]">
                                                    ×{row.quantity}
                                                </span>
                                                {row.notes && <span className="text-[#A89FB5]">({row.notes})</span>}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </section>

                {/* Active Paths to Squad Goals */}
                {explorer.active_paths_to_goals.length > 0 && (
                    <section className="tactical-panel rounded-2xl p-5">
                        <h2 className="mb-3 font-display text-xl font-bold tracking-wide uppercase text-[#ECE2D0]">
                            How This Item Advances Your Active Goals
                        </h2>
                        <LootPathList paths={explorer.active_paths_to_goals} maxVisible={12} />
                    </section>
                )}

                {/* Interactive Multi-Level Crafting Tree */}
                <section className="tactical-panel rounded-2xl p-5">
                    <div className="mb-4">
                        <h2 className="font-display text-xl font-bold tracking-wide uppercase text-[#ECE2D0]">
                            Multi-Level Crafting Tree
                        </h2>
                        <p className="mt-0.5 text-sm text-[#A89FB5]">
                            {hasCraftRecipes
                                ? 'Expand or collapse each recipe level to inspect intermediate ingredients, bench requirements, and blueprint gates.'
                                : 'This item has no crafting recipe — find it topside, buy it, or obtain it by recycling/salvaging.'}
                        </p>
                    </div>
                    <CraftTreeView node={explorer.craft_tree} />
                </section>

                {/* What This Item Breaks Down Into */}
                {(explorer.recycle_outputs.length > 0 || explorer.salvage_outputs.length > 0) && (
                    <section className="grid gap-4 md:grid-cols-2">
                        <div className="tactical-panel rounded-2xl p-5">
                            <div className="mb-3 flex items-center gap-2">
                                <span className="h-2.5 w-2.5 rounded-full bg-[#00A9F2]" />
                                <h2 className="font-display text-lg font-bold tracking-wide uppercase text-[#ECE2D0]">
                                    Recycle in Speranza
                                </h2>
                            </div>
                            {explorer.recycle_outputs.length === 0 ? (
                                <p className="text-sm text-[#A89FB5]">No Speranza recycle outputs.</p>
                            ) : (
                                <div className="space-y-2">
                                    {explorer.recycle_outputs.map((out) => (
                                        <Link
                                            key={`rec-${out.item.slug}`}
                                            href={`/items/${out.item.slug}`}
                                            className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition hover:border-[#00A9F2]/60 ${
                                                out.is_needed_material
                                                    ? 'border-[#FFBC13]/45 bg-[#FFBC13]/10'
                                                    : 'border-[#352F42] bg-[#17161B]'
                                            }`}
                                        >
                                            <div className="flex min-w-0 items-center gap-3">
                                                <ItemIcon
                                                    src={out.item.image_url}
                                                    alt={out.item.name}
                                                    rarity={out.item.rarity}
                                                    size="sm"
                                                />
                                                <div className="min-w-0">
                                                    <div className="truncate text-sm font-semibold text-[#ECE2D0]">
                                                        {out.item.name}
                                                    </div>
                                                    {out.is_needed_material && (
                                                        <span className="font-mono text-[10px] uppercase text-[#FFD866]">
                                                            Needed for Active Goal
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            <span className="font-mono text-sm font-bold text-[#5CD0FF]">
                                                ×{out.output_qty}
                                            </span>
                                        </Link>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="tactical-panel rounded-2xl p-5">
                            <div className="mb-3 flex items-center gap-2">
                                <span className="h-2.5 w-2.5 rounded-full bg-[#26BF57]" />
                                <h2 className="font-display text-lg font-bold tracking-wide uppercase text-[#ECE2D0]">
                                    Salvage Topside (In-Raid)
                                </h2>
                            </div>
                            {explorer.salvage_outputs.length === 0 ? (
                                <p className="text-sm text-[#A89FB5]">No topside salvage outputs.</p>
                            ) : (
                                <div className="space-y-2">
                                    {explorer.salvage_outputs.map((out) => (
                                        <Link
                                            key={`sal-${out.item.slug}`}
                                            href={`/items/${out.item.slug}`}
                                            className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition hover:border-[#26BF57]/60 ${
                                                out.is_needed_material
                                                    ? 'border-[#FFBC13]/45 bg-[#FFBC13]/10'
                                                    : 'border-[#352F42] bg-[#17161B]'
                                            }`}
                                        >
                                            <div className="flex min-w-0 items-center gap-3">
                                                <ItemIcon
                                                    src={out.item.image_url}
                                                    alt={out.item.name}
                                                    rarity={out.item.rarity}
                                                    size="sm"
                                                />
                                                <div className="min-w-0">
                                                    <div className="truncate text-sm font-semibold text-[#ECE2D0]">
                                                        {out.item.name}
                                                    </div>
                                                    {out.is_needed_material && (
                                                        <span className="font-mono text-[10px] uppercase text-[#FFD866]">
                                                            Needed for Active Goal
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            <span className="font-mono text-sm font-bold text-[#5EE089]">
                                                ×{out.output_qty}
                                            </span>
                                        </Link>
                                    ))}
                                </div>
                            )}
                        </div>
                    </section>
                )}

                {/* Where to Get It via Salvaging & Recycling */}
                {explorer.salvage_sources.length > 0 && (
                    <section className="tactical-panel rounded-2xl p-5">
                        <div className="mb-4">
                            <h2 className="font-display text-xl font-bold tracking-wide uppercase text-[#ECE2D0]">
                                Where to Get {explorer.item.name} via Salvaging &amp; Recycling (
                                {explorer.salvage_sources.length})
                            </h2>
                            <p className="mt-0.5 text-sm text-[#A89FB5]">
                                Topside items that break down (or break down + craft) into {explorer.item.name}.
                            </p>
                        </div>

                        <div className="grid gap-3 md:grid-cols-2">
                            {explorer.salvage_sources.map((source) => {
                                const open = expandedSources[source.source_item.slug] ?? false;
                                return (
                                    <div
                                        key={source.source_item.slug}
                                        className={`rounded-xl border p-3.5 ${
                                            source.excluded
                                                ? 'border-[#E53935]/35 bg-[#17161B]/65 opacity-75'
                                                : 'border-[#352F42] bg-[#17161B]'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="flex min-w-0 items-start gap-3">
                                                <ItemIcon
                                                    src={source.source_item.image_url}
                                                    alt={source.source_item.name}
                                                    rarity={source.source_item.rarity}
                                                    size="sm"
                                                />
                                                <div className="min-w-0">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <Link
                                                            href={`/items/${source.source_item.slug}`}
                                                            className="truncate text-sm font-bold text-[#ECE2D0] hover:text-[#FFBC13] hover:underline"
                                                        >
                                                            {source.source_item.name}
                                                        </Link>
                                                        <RarityBadge rarity={source.source_item.rarity} compact />
                                                    </div>
                                                    <div className="mt-1 flex flex-wrap gap-1.5">
                                                        {source.methods.map((method) => (
                                                            <span
                                                                key={method}
                                                                className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                                                                    method === 'recycling'
                                                                        ? 'border-[#00A9F2]/40 bg-[#00A9F2]/15 text-[#5CD0FF]'
                                                                        : method === 'salvaging'
                                                                          ? 'border-[#26BF57]/40 bg-[#26BF57]/15 text-[#5EE089]'
                                                                          : 'border-[#CC3099]/40 bg-[#CC3099]/15 text-[#F58CD0]'
                                                                }`}
                                                            >
                                                                {method === 'recycling'
                                                                    ? 'Speranza Recycle'
                                                                    : method === 'salvaging'
                                                                      ? 'Topside Salvage'
                                                                      : method}
                                                            </span>
                                                        ))}
                                                        {source.direct_output_qty !== null && (
                                                            <span className="rounded bg-[#262230] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#FFBC13]">
                                                                Yields ×{source.direct_output_qty}
                                                            </span>
                                                        )}
                                                        {source.have_qty > 0 && (
                                                            <span className="rounded bg-[#26BF57]/15 px-1.5 py-0.5 font-mono text-[10px] text-[#5EE089]">
                                                                Stash: {source.have_qty}
                                                            </span>
                                                        )}
                                                    </div>
                                                    {source.source_item.locations.length > 0 && (
                                                        <div className="mt-1.5 flex flex-wrap gap-1">
                                                            {source.source_item.locations.slice(0, 3).map((loc) => (
                                                                <LocationPill key={loc} location={loc} />
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {source.paths.length > 0 && (
                                            <div className="mt-2.5 border-t border-[#282334] pt-2">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setExpandedSources((prev) => ({
                                                            ...prev,
                                                            [source.source_item.slug]: !open,
                                                        }))
                                                    }
                                                    className="font-mono text-[11px] text-[#FFBC13] hover:underline"
                                                >
                                                    {open ? '▾ Hide' : '▸ Inspect'} {source.paths.length} conversion
                                                    chain{source.paths.length === 1 ? '' : 's'}
                                                </button>
                                                {open && (
                                                    <div className="mt-2">
                                                        <LootPathList paths={source.paths} maxVisible={4} />
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                )}

                {/* Used In Recipes & Workshop Upgrades */}
                {(explorer.used_in_recipes.length > 0 || explorer.used_in_upgrades.length > 0) && (
                    <section className="grid gap-4 lg:grid-cols-2">
                        <div className="tactical-panel rounded-2xl p-5">
                            <h2 className="mb-3 font-display text-lg font-bold tracking-wide uppercase text-[#ECE2D0]">
                                Used In Crafting Recipes ({explorer.used_in_recipes.length})
                            </h2>
                            {explorer.used_in_recipes.length === 0 ? (
                                <p className="text-sm text-[#A89FB5]">Not used as a crafting ingredient.</p>
                            ) : (
                                <div className="space-y-2">
                                    {explorer.used_in_recipes.map((recipe) => (
                                        <Link
                                            key={recipe.recipe_id}
                                            href={`/items/${recipe.result_item.slug}`}
                                            className="flex items-center justify-between gap-3 rounded-xl border border-[#352F42] bg-[#17161B] p-3 transition hover:border-[#FFBC13]/50"
                                        >
                                            <div className="flex min-w-0 items-center gap-3">
                                                <ItemIcon
                                                    src={recipe.result_item.image_url}
                                                    alt={recipe.result_item.name}
                                                    rarity={recipe.result_item.rarity}
                                                    size="sm"
                                                    isWeapon={recipe.result_item.is_weapon}
                                                />
                                                <div className="min-w-0">
                                                    <div className="truncate text-sm font-semibold text-[#ECE2D0]">
                                                        {recipe.result_item.name}
                                                    </div>
                                                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-[#A89FB5]">
                                                        <span>{recipe.station || 'Workbench'}</span>
                                                        {recipe.require_blueprint && (
                                                            <span className="rounded bg-[#FFBC13]/15 px-1 text-[#FFD15C]">
                                                                BP
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                            <span className="shrink-0 font-mono text-xs text-[#FFD15C]">
                                                Uses ×{recipe.ingredient_qty}
                                            </span>
                                        </Link>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="tactical-panel rounded-2xl p-5">
                            <h2 className="mb-3 font-display text-lg font-bold tracking-wide uppercase text-[#ECE2D0]">
                                Used In Workshop Upgrades ({explorer.used_in_upgrades.length})
                            </h2>
                            {explorer.used_in_upgrades.length === 0 ? (
                                <p className="text-sm text-[#A89FB5]">Not required for workshop station upgrades.</p>
                            ) : (
                                <div className="space-y-2">
                                    {explorer.used_in_upgrades.map((upg) => (
                                        <Link
                                            key={upg.upgrade_id}
                                            href="/needs"
                                            className="flex items-center justify-between gap-3 rounded-xl border border-[#352F42] bg-[#17161B] p-3 transition hover:border-[#FFBC13]/50"
                                        >
                                            <div className="flex items-center gap-3">
                                                <ItemIcon
                                                    src={upg.station_image_url}
                                                    alt={upg.station}
                                                    rarity="Rare"
                                                    size="sm"
                                                />
                                                <div>
                                                    <div className="text-sm font-semibold text-[#ECE2D0]">
                                                        {upg.station} — Level {upg.level}
                                                    </div>
                                                    <div className="font-mono text-[10px] uppercase text-[#A89FB5]">
                                                        Workshop Upgrade
                                                    </div>
                                                </div>
                                            </div>
                                            <span className="font-mono text-xs font-bold text-[#FFBC13]">
                                                Needs ×{upg.required_qty}
                                            </span>
                                        </Link>
                                    ))}
                                </div>
                            )}
                        </div>
                    </section>
                )}
            </div>
        </AppLayout>
    );
}
