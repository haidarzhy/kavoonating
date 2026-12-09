import { Link, router, usePage } from '@inertiajs/react';
import { useEffect, useMemo, useState } from 'react';
import { ActionBadge, CategoryBadge, LocationPill, OwnerBadge, PriorityBadge, RarityBadge } from '@/components/Badges';
import { CraftTreeView } from '@/components/CraftTreeView';
import { InteractiveTacticalMap, type TacticalMapPoi } from '@/components/InteractiveTacticalMap';
import { ItemIcon } from '@/components/ItemIcon';
import { LootPathList } from '@/components/LootPathList';
import { WikiFindingPanel, ZoneIconPill } from '@/components/WikiFindingPanel';
import { AppLayout } from '@/layouts/AppLayout';
import {
    type ItemExplorerData,
    type MapCallout,
    type OwnerKey,
    type SharedPageProps,
    getLootTierStyle,
    getRarityStyle,
} from '@/types/arc';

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
    const { squadSettings, zoneIcons = {} } = usePage<SharedPageProps>().props;
    const [stashOwner, setStashOwner] = useState<OwnerKey>('shared');
    const [expandedSources, setExpandedSources] = useState<Record<string, boolean>>({});
    const rarityStyle = getRarityStyle(explorer.item.rarity);

    const mapRecommendations = useMemo(() => explorer.map_recommendations ?? [], [explorer.map_recommendations]);
    function normalizeLayer(layer: string | null | undefined): 'primary' | 'secondary' {
        const val = (layer ?? 'primary').trim().toLowerCase();
        return val === 'secondary' || val === 'underground' || val === 'lower' ? 'secondary' : 'primary';
    }

    const [selectedMapSlug, setSelectedMapSlug] = useState<string>(mapRecommendations[0]?.map_slug ?? '');
    const [selectedPoiSlug, setSelectedPoiSlug] = useState<string | null>(
        mapRecommendations[0]?.recommended_pois[0]?.slug ?? null,
    );
    const [activeMapLayer, setActiveMapLayer] = useState<'primary' | 'secondary'>(() =>
        normalizeLayer(mapRecommendations[0]?.recommended_pois[0]?.layer),
    );

    useEffect(() => {
        const firstMap = mapRecommendations[0];
        const firstPoi = firstMap?.recommended_pois[0] ?? null;
        setSelectedMapSlug(firstMap?.map_slug ?? '');
        setSelectedPoiSlug(firstPoi?.slug ?? null);
        setActiveMapLayer(normalizeLayer(firstPoi?.layer));
    }, [explorer.item.slug, mapRecommendations]);

    const activeMapRec = useMemo(
        () => mapRecommendations.find((m) => m.map_slug === selectedMapSlug) ?? mapRecommendations[0] ?? null,
        [mapRecommendations, selectedMapSlug],
    );

    const activeMapPins: TacticalMapPoi[] = useMemo(() => {
        if (!activeMapRec) {
            return [];
        }
        return activeMapRec.recommended_pois.map((poi) => ({
            slug: poi.slug,
            name: poi.name,
            layer: poi.layer,
            loot_tier: poi.loot_tier,
            loot_zones: poi.loot_zones,
            matched_zones: poi.matched_zones,
            x_pct: poi.x_pct,
            y_pct: poi.y_pct,
            key_or_puzzle: poi.key_or_puzzle,
            notes: poi.notes,
            is_highlighted: true,
            is_explicit_callout: poi.is_explicit_callout,
            callout_note: poi.callout_note,
        }));
    }, [activeMapRec]);

    function handleSelectRecommendedPoi(poi: { slug: string; layer: string }) {
        setSelectedPoiSlug(poi.slug);
        setActiveMapLayer(normalizeLayer(poi.layer));
    }

    function handleMapLayerChange(nextLayer: 'primary' | 'secondary') {
        setActiveMapLayer(nextLayer);
        if (!activeMapRec) {
            return;
        }
        const currentSelected = activeMapRec.recommended_pois.find((p) => p.slug === selectedPoiSlug);
        if (!currentSelected || normalizeLayer(currentSelected.layer) !== nextLayer) {
            const firstOnLayer = activeMapRec.recommended_pois.find((p) => normalizeLayer(p.layer) === nextLayer);
            if (firstOnLayer) {
                setSelectedPoiSlug(firstOnLayer.slug);
            }
        }
    }

    function handleSelectCallout(callout: MapCallout) {
        const matchMap = mapRecommendations.find((m) => m.map_slug === callout.map_slug);
        if (!matchMap) {
            router.get('/maps', { map: callout.map_slug, item: explorer.item.slug });
            return;
        }
        setSelectedMapSlug(matchMap.map_slug);
        if (callout.poi_name) {
            const needle = callout.poi_name.trim().toLowerCase();
            const matchPoi = matchMap.recommended_pois.find(
                (p) => p.name.toLowerCase().includes(needle) || needle.includes(p.name.toLowerCase()),
            );
            const target = matchPoi ?? matchMap.recommended_pois[0] ?? null;
            setSelectedPoiSlug(target?.slug ?? null);
            setActiveMapLayer(normalizeLayer(target?.layer));
        } else {
            const first = matchMap.recommended_pois[0] ?? null;
            setSelectedPoiSlug(first?.slug ?? null);
            setActiveMapLayer(normalizeLayer(first?.layer));
        }
    }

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
            <div className="space-y-5">
                {/* Breadcrumb Rail */}
                <div className="flex flex-wrap items-center justify-between gap-2 border border-[#2F2E28] bg-[#121210] px-3.5 py-2 font-mono text-[11px] uppercase tracking-wider">
                    <div className="flex items-center gap-2 text-[#969184]">
                        <Link href="/catalog" className="font-bold text-[#FFBC13] hover:underline">
                            ← CATALOG
                        </Link>
                        <span>//</span>
                        <span className="text-[#F4EDE0]">{explorer.item.slug}</span>
                    </div>
                    <a
                        href={wikiUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="border border-[#3E3D35] bg-[#181815] px-2.5 py-0.5 font-bold text-[#00A9E0] transition hover:border-[#00A9E0] hover:bg-[#00A9E0] hover:text-[#0C0C0B]"
                    >
                        ARCRAIDERS.WIKI ↗
                    </a>
                </div>

                {/* Item Hardware Dossier Header */}
                <section className="arc-frame relative">
                    <div
                        className="pointer-events-none absolute inset-x-0 top-0 h-1"
                        style={{ backgroundColor: rarityStyle.color }}
                    />

                    <div className="grid divide-y divide-[#2F2E28] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
                        <div className="p-5 lg:col-span-8">
                            <div className="flex flex-col gap-5 sm:flex-row">
                                <ItemIcon
                                    src={explorer.item.image_url}
                                    alt={explorer.item.name}
                                    rarity={explorer.item.rarity}
                                    size="xl"
                                    isWeapon={explorer.item.is_weapon}
                                    qtyBadge={explorer.inventory.total > 0 ? explorer.inventory.total : null}
                                />

                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <ActionBadge action={explorer.verdict} />
                                        <RarityBadge rarity={explorer.item.rarity} />
                                    </div>
                                    <h1 className="mt-2 font-display text-4xl font-extrabold leading-none tracking-[0.04em] uppercase text-[#F4EDE0]">
                                        {explorer.item.name}
                                    </h1>

                                    {explorer.description && (
                                        <p className="mt-2.5 text-sm leading-relaxed text-[#ECE2D0]/85">
                                            {explorer.description}
                                        </p>
                                    )}

                                    {explorer.excluded && (
                                        <div className="mt-3 border border-[#E62E2D] bg-[#E62E2D]/12 px-3 py-1.5 font-mono text-xs text-[#FF6B6A]">
                                            STATUS: EXCLUDED / NOT NEEDED
                                            {explorer.excluded_reason ? ` — ${explorer.excluded_reason}` : ''}
                                        </div>
                                    )}

                                    {/* Technical Spec Strip */}
                                    <div className="mt-4 grid grid-cols-2 divide-x divide-y divide-[#2F2E28] border border-[#2F2E28] bg-[#121210] font-mono text-xs sm:grid-cols-4 sm:divide-y-0">
                                        <div className="p-2.5">
                                            <div className="text-[9px] uppercase text-[#6E6A60]">TYPE</div>
                                            <div className="mt-0.5 truncate font-bold text-[#F4EDE0]">
                                                {explorer.item.item_type}
                                            </div>
                                        </div>
                                        <div className="p-2.5">
                                            <div className="text-[9px] uppercase text-[#6E6A60]">WEIGHT</div>
                                            <div className="mt-0.5 font-bold text-[#F4EDE0] tabular-nums">
                                                {explorer.item.weight !== null ? `${explorer.item.weight} KG` : '—'}
                                            </div>
                                        </div>
                                        <div className="p-2.5">
                                            <div className="text-[9px] uppercase text-[#6E6A60]">STACK</div>
                                            <div className="mt-0.5 font-bold text-[#F4EDE0] tabular-nums">
                                                {explorer.stack_size !== null ? explorer.stack_size : '—'}
                                            </div>
                                        </div>
                                        <div className="p-2.5">
                                            <div className="text-[9px] uppercase text-[#6E6A60]">VALUE</div>
                                            <div className="mt-0.5 font-bold text-[#FFBC13] tabular-nums">
                                                {explorer.item.sell_price !== null
                                                    ? `${explorer.item.sell_price.toLocaleString()}¢`
                                                    : '—'}
                                            </div>
                                        </div>
                                    </div>

                                    {explorer.item.locations.length > 0 && (
                                        <div className="mt-3 flex flex-wrap items-center gap-1.5">
                                            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#6E6A60]">
                                                ZONES //
                                            </span>
                                            {explorer.item.locations.map((loc) => (
                                                <ZoneIconPill
                                                    key={loc}
                                                    zone={loc}
                                                    iconUrl={zoneIcons[loc]}
                                                    compact
                                                    href={`/maps?zone=${encodeURIComponent(loc)}&item=${encodeURIComponent(explorer.item.slug)}`}
                                                />
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {(activeGoals.length > 0 || inventoryRows.length > 0) && (
                                <div className="mt-5 grid gap-3 border-t border-[#2F2E28] pt-4 sm:grid-cols-2">
                                    {activeGoals.length > 0 && (
                                        <div>
                                            <div className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#969184]">
                                                TRACKED OBJECTIVES
                                            </div>
                                            <div className="flex flex-wrap gap-1.5">
                                                {activeGoals.map((goal) => (
                                                    <div
                                                        key={goal.id}
                                                        className="inline-flex items-center gap-1.5 border border-[#2F2E28] bg-[#121210] px-2 py-1 text-xs"
                                                    >
                                                        <span className="font-mono font-bold text-[#FFBC13] tabular-nums">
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
                                            <div className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#969184]">
                                                STASH RECORDS
                                            </div>
                                            <div className="flex flex-wrap gap-1.5">
                                                {inventoryRows.map((row) => (
                                                    <div
                                                        key={row.id}
                                                        className="inline-flex items-center gap-1.5 border border-[#2F2E28] bg-[#121210] px-2 py-1 text-xs"
                                                    >
                                                        <OwnerBadge owner={row.owner} settings={squadSettings} />
                                                        <span className="font-mono font-bold text-[#26BF57] tabular-nums">
                                                            ×{row.quantity}
                                                        </span>
                                                        {row.notes && (
                                                            <span className="font-mono text-[10px] text-[#969184]">
                                                                ({row.notes})
                                                            </span>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Right Column: Stash Breakdown & Action Switches */}
                        <div className="flex flex-col justify-between gap-4 bg-[#121210] p-5 lg:col-span-4">
                            <div>
                                <div className="flex items-center justify-between border-b border-[#2F2E28] pb-2">
                                    <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#969184]">
                                        SQUAD STASH
                                    </span>
                                    <span className="font-mono text-base font-bold text-[#FFBC13] tabular-nums">
                                        TOTAL: {String(explorer.inventory.total).padStart(2, '0')}
                                    </span>
                                </div>

                                <div className="mt-3 grid grid-cols-3 divide-x divide-[#2F2E28] border border-[#2F2E28] bg-[#181815] text-center font-mono">
                                    <div className="p-2">
                                        <div className="text-[9px] uppercase text-[#6E6A60]">SHARED</div>
                                        <div className="mt-0.5 text-base font-bold text-[#F4EDE0] tabular-nums">
                                            {explorer.inventory.shared}
                                        </div>
                                    </div>
                                    <div className="p-2">
                                        <div className="truncate text-[9px] uppercase text-[#6E6A60]">
                                            {squadSettings?.raider_one_name ?? 'RAIDER 1'}
                                        </div>
                                        <div className="mt-0.5 text-base font-bold text-[#F4EDE0] tabular-nums">
                                            {explorer.inventory.raider_1}
                                        </div>
                                    </div>
                                    <div className="p-2">
                                        <div className="truncate text-[9px] uppercase text-[#6E6A60]">
                                            {squadSettings?.raider_two_name ?? 'RAIDER 2'}
                                        </div>
                                        <div className="mt-0.5 text-base font-bold text-[#F4EDE0] tabular-nums">
                                            {explorer.inventory.raider_2}
                                        </div>
                                    </div>
                                </div>

                                {explorer.direct_needed_qty > 0 && (
                                    <div className="mt-3 flex items-center justify-between bg-[#FFBC13] px-3 py-1.5 font-mono text-xs font-bold uppercase text-[#0C0C0B] tabular-nums">
                                        <span>DIRECT DEMAND</span>
                                        <span>
                                            REQ {explorer.direct_needed_qty} / REM {explorer.direct_remaining_qty}
                                        </span>
                                    </div>
                                )}
                            </div>

                            <div className="space-y-2">
                                <select
                                    value={stashOwner}
                                    onChange={(event) => setStashOwner(event.target.value as OwnerKey)}
                                    className="w-full border border-[#3E3D35] bg-[#0C0C0B] px-2.5 py-2 font-mono text-xs uppercase text-[#F4EDE0] focus:border-[#FFBC13] focus:outline-none"
                                >
                                    <option value="shared">OWNER: SHARED SQUAD</option>
                                    <option value="raider_1">
                                        OWNER: {(squadSettings?.raider_one_name ?? 'Raider 1').toUpperCase()}
                                    </option>
                                    <option value="raider_2">
                                        OWNER: {(squadSettings?.raider_two_name ?? 'Raider 2').toUpperCase()}
                                    </option>
                                </select>

                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={addNeed}
                                        className="arc-chamfer-sm bg-[#FFBC13] px-3 py-2 font-display text-sm font-extrabold tracking-[0.06em] uppercase text-[#0C0C0B] transition hover:bg-[#F4EDE0]"
                                    >
                                        + ADD NEED
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => adjustStash(1)}
                                        className="border border-[#26BF57] bg-[#26BF57] px-3 py-2 font-display text-sm font-extrabold tracking-[0.06em] uppercase text-[#0C0C0B] transition hover:border-[#F4EDE0] hover:bg-[#F4EDE0]"
                                    >
                                        +1 STASH
                                    </button>
                                </div>

                                <button
                                    type="button"
                                    onClick={toggleExcluded}
                                    className={`w-full border px-3 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider transition ${
                                        excludedId !== null
                                            ? 'border-[#26BF57] bg-[#181815] text-[#26BF57] hover:bg-[#26BF57] hover:text-[#0C0C0B]'
                                            : 'border-[#E62E2D] bg-[#181815] text-[#E62E2D] hover:bg-[#E62E2D] hover:text-[#0C0C0B]'
                                    }`}
                                >
                                    {excludedId !== null ? 'RESTORE (REMOVE EXCLUSION)' : 'MARK NOT NEEDED'}
                                </button>
                            </div>
                        </div>
                    </div>
                </section>

                {/* SEC.01 // Where to Find & Wiki Recommendations */}
                <section className="arc-frame">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2F2E28] bg-[#121210] px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                            <span className="h-2.5 w-2.5 bg-[#00A9E0]" />
                            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#969184]">
                                SEC.01 //
                            </span>
                            <h2 className="font-display text-lg font-bold tracking-[0.05em] uppercase text-[#F4EDE0]">
                                WHERE TO FIND &amp; WIKI RECOMMENDATIONS
                            </h2>
                        </div>
                        {activeMapRec && (
                            <Link
                                href={`/maps?map=${encodeURIComponent(activeMapRec.map_slug)}&item=${encodeURIComponent(explorer.item.slug)}`}
                                className="border border-[#FFBC13] bg-[#FFBC13] px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#0C0C0B] transition hover:border-[#F4EDE0] hover:bg-[#F4EDE0]"
                            >
                                OPEN FULL TACTICAL MAP →
                            </Link>
                        )}
                    </div>

                    <div className="space-y-4 p-4">
                        <WikiFindingPanel
                            itemSlug={explorer.item.slug}
                            itemName={explorer.item.name}
                            locations={explorer.item.locations}
                            findingData={explorer.finding_data}
                            zoneIcons={zoneIcons}
                            onSelectCallout={handleSelectCallout}
                        />

                        {/* Interactive Map Recommendations Tabs + Embedded Tactical Map */}
                        {mapRecommendations.length > 0 && activeMapRec && (
                            <div className="border border-[#2F2E28] bg-[#121210]">
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2F2E28] bg-[#181815] px-3.5 py-2">
                                    <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-widest text-[#969184]">
                                        <span className="h-2 w-2 bg-[#FFBC13]" />
                                        <span>BEST MAPS &amp; POIS TO FARM ({mapRecommendations.length})</span>
                                    </div>
                                    <Link
                                        href={`/maps?map=${encodeURIComponent(activeMapRec.map_slug)}&item=${encodeURIComponent(explorer.item.slug)}`}
                                        className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#00A9E0] hover:text-[#FFBC13] hover:underline"
                                    >
                                        FULL SCREEN RECON ON {activeMapRec.map_name.toUpperCase()} →
                                    </Link>
                                </div>

                                {/* Map Tabs */}
                                <div className="flex flex-wrap gap-1 border-b border-[#2F2E28] bg-[#0C0C0B] p-2">
                                    {mapRecommendations.map((rec, idx) => {
                                        const active = rec.map_slug === activeMapRec.map_slug;
                                        return (
                                            <button
                                                key={rec.map_slug}
                                                type="button"
                                                onClick={() => {
                                                    setSelectedMapSlug(rec.map_slug);
                                                    const firstPoi = rec.recommended_pois[0] ?? null;
                                                    setSelectedPoiSlug(firstPoi?.slug ?? null);
                                                    setActiveMapLayer(normalizeLayer(firstPoi?.layer));
                                                }}
                                                className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider transition ${
                                                    active
                                                        ? 'border-[#FFBC13] bg-[#FFBC13] text-[#0C0C0B]'
                                                        : 'border-[#2F2E28] bg-[#181815] text-[#ECE2D0] hover:border-[#ECE2D0]/60'
                                                }`}
                                            >
                                                <span
                                                    className={`tabular-nums ${
                                                        active ? 'text-[#0C0C0B]/70' : 'text-[#6E6A60]'
                                                    }`}
                                                >
                                                    #{String(idx + 1).padStart(2, '0')}
                                                </span>
                                                <span>{rec.map_name}</span>
                                                <span
                                                    className={`px-1 py-0.5 text-[9px] tabular-nums ${
                                                        active
                                                            ? 'bg-[#0C0C0B] text-[#FFBC13]'
                                                            : 'bg-[#121210] text-[#969184]'
                                                    }`}
                                                >
                                                    {rec.recommended_pois.length} POI
                                                    {rec.recommended_pois.length === 1 ? '' : 'S'}
                                                </span>
                                                {rec.callouts.length > 0 && (
                                                    <span
                                                        className={`px-1 py-0.5 text-[8px] font-extrabold ${
                                                            active
                                                                ? 'bg-[#0C0C0B] text-[#ECE2D0]'
                                                                : 'bg-[#FFBC13] text-[#0C0C0B]'
                                                        }`}
                                                    >
                                                        ★ WIKI CALLOUT
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>

                                {/* Split Embedded Interactive Map + Recommended POI List */}
                                <div className="grid gap-3 p-3 lg:grid-cols-12">
                                    <div className="min-w-0 lg:col-span-8">
                                        <InteractiveTacticalMap
                                            mapName={activeMapRec.map_name}
                                            tacticalMapUrl={activeMapRec.tactical_map_url}
                                            secondaryMapUrl={activeMapRec.secondary_map_url}
                                            primaryLayerLabel={activeMapRec.primary_layer_label}
                                            secondaryLayerLabel={activeMapRec.secondary_layer_label}
                                            isDynamicLoot={activeMapRec.is_dynamic_loot}
                                            pois={activeMapPins}
                                            selectedPoiSlug={selectedPoiSlug}
                                            onSelectPoi={(pin) => handleSelectRecommendedPoi(pin)}
                                            zoneIcons={zoneIcons}
                                            activeLayer={activeMapLayer}
                                            onLayerChange={handleMapLayerChange}
                                            compact
                                        />
                                    </div>

                                    <div className="flex min-w-0 flex-col justify-between gap-3 lg:col-span-4">
                                        <div className="border border-[#2F2E28] bg-[#181815]">
                                            <div className="flex items-center justify-between border-b border-[#2F2E28] bg-[#121210] px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-widest text-[#969184]">
                                                <span>RECOMMENDED POIS ({activeMapRec.recommended_pois.length})</span>
                                                <span className="text-[#FFBC13] tabular-nums">
                                                    DIFF {activeMapRec.difficulty}/5
                                                </span>
                                            </div>
                                            <div className="max-h-[360px] divide-y divide-[#2F2E28] overflow-y-auto">
                                                {activeMapRec.recommended_pois.map((poi) => {
                                                    const tier = getLootTierStyle(poi.loot_tier);
                                                    const selected = selectedPoiSlug === poi.slug;
                                                    return (
                                                        <button
                                                            key={poi.slug}
                                                            type="button"
                                                            onClick={() => handleSelectRecommendedPoi(poi)}
                                                            className={`block w-full p-2.5 text-left transition ${
                                                                selected
                                                                    ? 'bg-[#1F1F1B] ring-1 ring-[#FFBC13] ring-inset'
                                                                    : 'bg-[#181815] hover:bg-[#1F1F1B]'
                                                            }`}
                                                            style={{
                                                                borderLeftWidth: '3px',
                                                                borderLeftColor: poi.is_explicit_callout
                                                                    ? '#FFBC13'
                                                                    : tier.color,
                                                            }}
                                                        >
                                                            <div className="flex items-center justify-between gap-2">
                                                                <span
                                                                    className={`font-display text-sm font-bold tracking-wide uppercase ${
                                                                        selected ? 'text-[#FFBC13]' : 'text-[#F4EDE0]'
                                                                    }`}
                                                                >
                                                                    {poi.name}
                                                                </span>
                                                                <span
                                                                    className={`shrink-0 px-1 py-0.5 font-mono text-[8px] font-bold uppercase ${tier.badgeClasses}`}
                                                                >
                                                                    {tier.shortLabel}
                                                                </span>
                                                            </div>
                                                            <div className="mt-1 flex flex-wrap gap-1">
                                                                {poi.loot_zones.map((z) => (
                                                                    <ZoneIconPill
                                                                        key={z}
                                                                        zone={z}
                                                                        iconUrl={zoneIcons[z]}
                                                                        active={poi.matched_zones.includes(z)}
                                                                        compact
                                                                    />
                                                                ))}
                                                            </div>
                                                            {poi.key_or_puzzle && (
                                                                <div className="mt-1 font-mono text-[9px] font-bold uppercase text-[#F37021]">
                                                                    KEY // {poi.key_or_puzzle}
                                                                </div>
                                                            )}
                                                            {poi.callout_note && (
                                                                <div className="mt-1 border border-[#FFBC13]/50 bg-[#FFBC13]/10 px-1.5 py-0.5 font-mono text-[9px] leading-snug text-[#FFBC13]">
                                                                    ★ {poi.callout_note}
                                                                </div>
                                                            )}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>

                                        <Link
                                            href={`/maps?map=${encodeURIComponent(activeMapRec.map_slug)}&item=${encodeURIComponent(explorer.item.slug)}`}
                                            className="arc-chamfer-sm block w-full bg-[#ECE2D0] px-4 py-2.5 text-center font-display text-sm font-extrabold tracking-[0.08em] uppercase text-[#0C0C0B] transition hover:bg-[#FFBC13]"
                                        >
                                            OPEN FULL TACTICAL MAP →
                                        </Link>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </section>

                {/* SEC.02 // Active Paths to Squad Goals */}
                {explorer.active_paths_to_goals.length > 0 && (
                    <section className="arc-frame">
                        <div className="flex items-center gap-2.5 border-b border-[#2F2E28] bg-[#121210] px-4 py-2.5">
                            <span className="h-2.5 w-2.5 bg-[#FFBC13]" />
                            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#969184]">
                                SEC.02 //
                            </span>
                            <h2 className="font-display text-lg font-bold tracking-[0.05em] uppercase text-[#F4EDE0]">
                                ACTIVE PATHS TO SQUAD OBJECTIVES ({explorer.active_paths_to_goals.length})
                            </h2>
                        </div>
                        <div className="p-4">
                            <LootPathList paths={explorer.active_paths_to_goals} maxVisible={12} />
                        </div>
                    </section>
                )}

                {/* SEC.03 // Interactive Multi-Level Crafting Tree */}
                <section className="arc-frame">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2F2E28] bg-[#121210] px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                            <span className="h-2.5 w-2.5 bg-[#26BF57]" />
                            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#969184]">
                                SEC.03 //
                            </span>
                            <h2 className="font-display text-lg font-bold tracking-[0.05em] uppercase text-[#F4EDE0]">
                                MULTI-LEVEL CRAFTING TREE
                            </h2>
                        </div>
                        <span className="font-mono text-[10px] uppercase text-[#6E6A60]">
                            {hasCraftRecipes
                                ? 'CLICK [+/-] TO EXPAND SUB-RECIPES'
                                : 'NO CRAFTING RECIPE — LOOT / SALVAGE'}
                        </span>
                    </div>
                    <div className="p-4">
                        <CraftTreeView node={explorer.craft_tree} />
                    </div>
                </section>

                {/* SEC.03 // Breakdown Matrix: Speranza Recycle vs Topside Salvage */}
                {(explorer.recycle_outputs.length > 0 || explorer.salvage_outputs.length > 0) && (
                    <section className="grid gap-4 md:grid-cols-2">
                        <div className="arc-frame">
                            <div className="flex items-center gap-2.5 border-b border-[#2F2E28] bg-[#121210] px-4 py-2.5">
                                <span className="h-2.5 w-2.5 bg-[#00A9E0]" />
                                <h2 className="font-display text-lg font-bold tracking-[0.05em] uppercase text-[#F4EDE0]">
                                    RECYCLE IN SPERANZA
                                </h2>
                            </div>
                            <div className="divide-y divide-[#2F2E28]">
                                {explorer.recycle_outputs.length === 0 ? (
                                    <p className="p-4 font-mono text-xs uppercase text-[#6E6A60]">
                                        NO SPERANZA RECYCLE OUTPUTS.
                                    </p>
                                ) : (
                                    explorer.recycle_outputs.map((out) => (
                                        <Link
                                            key={`rec-${out.item.slug}`}
                                            href={`/items/${out.item.slug}`}
                                            className={`flex items-center justify-between gap-3 p-3 transition hover:bg-[#1F1F1B] ${
                                                out.is_needed_material ? 'bg-[#FFBC13]/10' : 'bg-[#181815]'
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
                                                    <div className="truncate text-sm font-bold text-[#F4EDE0]">
                                                        {out.item.name}
                                                    </div>
                                                    {out.is_needed_material && (
                                                        <span className="bg-[#FFBC13] px-1 py-0.5 font-mono text-[9px] font-bold uppercase text-[#0C0C0B]">
                                                            GOAL MATERIAL
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            <span className="font-mono text-sm font-bold text-[#00A9E0] tabular-nums">
                                                ×{out.output_qty}
                                            </span>
                                        </Link>
                                    ))
                                )}
                            </div>
                        </div>

                        <div className="arc-frame">
                            <div className="flex items-center gap-2.5 border-b border-[#2F2E28] bg-[#121210] px-4 py-2.5">
                                <span className="h-2.5 w-2.5 bg-[#F37021]" />
                                <h2 className="font-display text-lg font-bold tracking-[0.05em] uppercase text-[#F4EDE0]">
                                    SALVAGE TOPSIDE (IN-RAID)
                                </h2>
                            </div>
                            <div className="divide-y divide-[#2F2E28]">
                                {explorer.salvage_outputs.length === 0 ? (
                                    <p className="p-4 font-mono text-xs uppercase text-[#6E6A60]">
                                        NO TOPSIDE SALVAGE OUTPUTS.
                                    </p>
                                ) : (
                                    explorer.salvage_outputs.map((out) => (
                                        <Link
                                            key={`sal-${out.item.slug}`}
                                            href={`/items/${out.item.slug}`}
                                            className={`flex items-center justify-between gap-3 p-3 transition hover:bg-[#1F1F1B] ${
                                                out.is_needed_material ? 'bg-[#FFBC13]/10' : 'bg-[#181815]'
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
                                                    <div className="truncate text-sm font-bold text-[#F4EDE0]">
                                                        {out.item.name}
                                                    </div>
                                                    {out.is_needed_material && (
                                                        <span className="bg-[#FFBC13] px-1 py-0.5 font-mono text-[9px] font-bold uppercase text-[#0C0C0B]">
                                                            GOAL MATERIAL
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            <span className="font-mono text-sm font-bold text-[#F37021] tabular-nums">
                                                ×{out.output_qty}
                                            </span>
                                        </Link>
                                    ))
                                )}
                            </div>
                        </div>
                    </section>
                )}

                {/* SEC.04 // Reverse Salvage & Recycle Sources */}
                {explorer.salvage_sources.length > 0 && (
                    <section className="arc-frame">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2F2E28] bg-[#121210] px-4 py-2.5">
                            <div className="flex items-center gap-2.5">
                                <span className="h-2.5 w-2.5 bg-[#00A9E0]" />
                                <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#969184]">
                                    SEC.04 //
                                </span>
                                <h2 className="font-display text-lg font-bold tracking-[0.05em] uppercase text-[#F4EDE0]">
                                    TOPSIDE SALVAGE &amp; RECYCLE SOURCES ({explorer.salvage_sources.length})
                                </h2>
                            </div>
                        </div>

                        <div className="grid divide-y divide-[#2F2E28] md:grid-cols-2 md:divide-x">
                            {explorer.salvage_sources.map((source) => {
                                const open = expandedSources[source.source_item.slug] ?? false;
                                return (
                                    <div
                                        key={source.source_item.slug}
                                        className={`bg-[#181815] p-3.5 ${source.excluded ? 'opacity-65' : ''}`}
                                    >
                                        <div className="flex items-start gap-3">
                                            <ItemIcon
                                                src={source.source_item.image_url}
                                                alt={source.source_item.name}
                                                rarity={source.source_item.rarity}
                                                size="sm"
                                                qtyBadge={source.have_qty > 0 ? source.have_qty : null}
                                            />
                                            <div className="min-w-0 flex-1">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <Link
                                                        href={`/items/${source.source_item.slug}`}
                                                        className="truncate font-display text-base font-bold tracking-wide uppercase text-[#F4EDE0] hover:text-[#FFBC13] hover:underline"
                                                    >
                                                        {source.source_item.name}
                                                    </Link>
                                                    <RarityBadge rarity={source.source_item.rarity} compact />
                                                </div>
                                                <div className="mt-1 flex flex-wrap gap-1 font-mono text-[10px] font-bold uppercase">
                                                    {source.methods.map((method) => (
                                                        <span
                                                            key={method}
                                                            className={`px-1.5 py-0.5 ${
                                                                method === 'recycling'
                                                                    ? 'bg-[#00A9E0] text-[#0C0C0B]'
                                                                    : method === 'salvaging'
                                                                      ? 'bg-[#F37021] text-[#0C0C0B]'
                                                                      : 'bg-[#26BF57] text-[#0C0C0B]'
                                                            }`}
                                                        >
                                                            {method === 'recycling'
                                                                ? 'RECYCLE'
                                                                : method === 'salvaging'
                                                                  ? 'SALVAGE'
                                                                  : method}
                                                        </span>
                                                    ))}
                                                    {source.direct_output_qty !== null && (
                                                        <span className="border border-[#FFBC13] bg-[#0C0C0B] px-1.5 py-0.5 text-[#FFBC13] tabular-nums">
                                                            YIELD ×{source.direct_output_qty}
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

                                        {source.paths.length > 0 && (
                                            <div className="mt-2.5 border-t border-[#262520] pt-2">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setExpandedSources((prev) => ({
                                                            ...prev,
                                                            [source.source_item.slug]: !open,
                                                        }))
                                                    }
                                                    className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#FFBC13] hover:underline"
                                                >
                                                    {open ? '[-]' : '[+]'} {source.paths.length} CONVERSION CHAIN
                                                    {source.paths.length === 1 ? '' : 'S'}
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

                {/* SEC.05 // Used In Recipes & Workshop Upgrades */}
                {(explorer.used_in_recipes.length > 0 || explorer.used_in_upgrades.length > 0) && (
                    <section className="grid gap-4 lg:grid-cols-2">
                        <div className="arc-frame">
                            <div className="border-b border-[#2F2E28] bg-[#121210] px-4 py-2.5">
                                <h2 className="font-display text-lg font-bold tracking-[0.05em] uppercase text-[#F4EDE0]">
                                    USED IN CRAFTING RECIPES ({explorer.used_in_recipes.length})
                                </h2>
                            </div>
                            <div className="divide-y divide-[#2F2E28]">
                                {explorer.used_in_recipes.length === 0 ? (
                                    <p className="p-4 font-mono text-xs uppercase text-[#6E6A60]">
                                        NOT USED AS A CRAFTING INGREDIENT.
                                    </p>
                                ) : (
                                    explorer.used_in_recipes.map((recipe) => (
                                        <Link
                                            key={recipe.recipe_id}
                                            href={`/items/${recipe.result_item.slug}`}
                                            className="flex items-center justify-between gap-3 bg-[#181815] p-3 transition hover:bg-[#1F1F1B]"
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
                                                    <div className="truncate text-sm font-bold text-[#F4EDE0]">
                                                        {recipe.result_item.name}
                                                    </div>
                                                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase text-[#969184]">
                                                        <span>{recipe.station || 'WORKBENCH'}</span>
                                                        {recipe.require_blueprint && (
                                                            <span className="bg-[#FFBC13] px-1 font-bold text-[#0C0C0B]">
                                                                BP
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                            <span className="shrink-0 font-mono text-xs font-bold text-[#FFBC13] tabular-nums">
                                                USES ×{recipe.ingredient_qty}
                                            </span>
                                        </Link>
                                    ))
                                )}
                            </div>
                        </div>

                        <div className="arc-frame">
                            <div className="border-b border-[#2F2E28] bg-[#121210] px-4 py-2.5">
                                <h2 className="font-display text-lg font-bold tracking-[0.05em] uppercase text-[#F4EDE0]">
                                    USED IN WORKSHOP UPGRADES ({explorer.used_in_upgrades.length})
                                </h2>
                            </div>
                            <div className="divide-y divide-[#2F2E28]">
                                {explorer.used_in_upgrades.length === 0 ? (
                                    <p className="p-4 font-mono text-xs uppercase text-[#6E6A60]">
                                        NOT REQUIRED FOR WORKBENCH UPGRADES.
                                    </p>
                                ) : (
                                    explorer.used_in_upgrades.map((upg) => (
                                        <Link
                                            key={upg.upgrade_id}
                                            href="/needs"
                                            className="flex items-center justify-between gap-3 bg-[#181815] p-3 transition hover:bg-[#1F1F1B]"
                                        >
                                            <div className="flex items-center gap-3">
                                                <ItemIcon
                                                    src={upg.station_image_url}
                                                    alt={upg.station}
                                                    rarity="Rare"
                                                    size="sm"
                                                />
                                                <div>
                                                    <div className="font-display text-base font-bold uppercase text-[#F4EDE0]">
                                                        {upg.station} — LV {upg.level}
                                                    </div>
                                                    <div className="font-mono text-[10px] uppercase text-[#969184]">
                                                        WORKBENCH UPGRADE
                                                    </div>
                                                </div>
                                            </div>
                                            <span className="font-mono text-xs font-bold text-[#FFBC13] tabular-nums">
                                                REQ ×{upg.required_qty}
                                            </span>
                                        </Link>
                                    ))
                                )}
                            </div>
                        </div>
                    </section>
                )}
            </div>
        </AppLayout>
    );
}
