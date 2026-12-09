import { Link, router } from '@inertiajs/react';
import { type FormEvent, useState } from 'react';
import { LocationPill, RarityBadge } from '@/components/Badges';
import { ItemIcon } from '@/components/ItemIcon';
import { AppLayout } from '@/layouts/AppLayout';
import { type CatalogItemCard, getRarityStyle, zoneMicroCode } from '@/types/arc';

interface CatalogFilters {
    q: string;
    item_type: string;
    rarity: string;
    location: string;
    weapons_only: boolean;
}

interface CatalogProps {
    items: CatalogItemCard[];
    filters: CatalogFilters;
    itemTypes: string[];
    rarities: string[];
    locations: string[];
}

export default function Catalog({ items, filters, itemTypes, rarities, locations }: CatalogProps) {
    const [q, setQ] = useState(filters.q);
    const [itemType, setItemType] = useState(filters.item_type);
    const [rarity, setRarity] = useState(filters.rarity);
    const [location, setLocation] = useState(filters.location);
    const [weaponsOnly, setWeaponsOnly] = useState(filters.weapons_only);

    function applyFilters(next: Partial<CatalogFilters>) {
        const merged: CatalogFilters = {
            q: next.q ?? q,
            item_type: next.item_type ?? itemType,
            rarity: next.rarity ?? rarity,
            location: next.location ?? location,
            weapons_only: next.weapons_only ?? weaponsOnly,
        };

        const params: Record<string, string | boolean> = {};
        if (merged.q.trim()) {
            params.q = merged.q.trim();
        }
        if (merged.item_type) {
            params.item_type = merged.item_type;
        }
        if (merged.rarity) {
            params.rarity = merged.rarity;
        }
        if (merged.location) {
            params.location = merged.location;
        }
        if (merged.weapons_only) {
            params.weapons_only = true;
        }

        router.get('/catalog', params, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    }

    function submitSearch(event: FormEvent) {
        event.preventDefault();
        applyFilters({ q });
    }

    function clearAllFilters() {
        setQ('');
        setItemType('');
        setRarity('');
        setLocation('');
        setWeaponsOnly(false);
        router.get('/catalog', {}, { preserveState: true, replace: true });
    }

    function quickAddNeed(item: CatalogItemCard) {
        router.post(
            '/needs',
            {
                goal_type: 'item',
                item_slug: item.slug,
                quantity: 1,
                category: item.is_weapon ? 'arms' : 'play',
                priority: 'normal',
                owner: 'shared',
            },
            { preserveScroll: true },
        );
    }

    function quickAddStash(slug: string) {
        router.post(
            '/stash',
            { item_slug: slug, owner: 'shared', quantity: 1, mode: 'delta' },
            { preserveScroll: true },
        );
    }

    function quickExclude(slug: string) {
        router.post('/excluded', { item_slug: slug, reason: 'Excluded from catalog' }, { preserveScroll: true });
    }

    const hasActiveFilters = Boolean(q || itemType || rarity || location || weaponsOnly);

    return (
        <AppLayout title="Wiki Catalog">
            <div className="space-y-5">
                {/* Swiss Filter Header */}
                <section className="arc-frame relative">
                    <div className="arc-stripes-v pointer-events-none absolute inset-y-0 left-0 w-1.5" />
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2F2E28] bg-[#121210] px-5 py-3 pl-6">
                        <div>
                            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#FFBC13]">
                                INDEX.DB // ARCRAIDERS.WIKI CATALOG
                            </span>
                            <h1 className="mt-0.5 font-display text-3xl font-extrabold leading-none tracking-[0.04em] uppercase text-[#F4EDE0]">
                                FULL ITEM &amp; ARMS INDEX ({items.length})
                            </h1>
                        </div>
                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={clearAllFilters}
                                className="border border-[#ECE2D0] bg-[#ECE2D0] px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#0C0C0B] transition hover:border-[#FFBC13] hover:bg-[#FFBC13]"
                            >
                                RESET FILTERS
                            </button>
                        )}
                    </div>

                    <form onSubmit={submitSearch} className="grid gap-2.5 p-4 pl-6 sm:grid-cols-2 lg:grid-cols-12">
                        <div className="sm:col-span-2 lg:col-span-4">
                            <div className="flex gap-1.5">
                                <input
                                    type="text"
                                    value={q}
                                    onChange={(event) => setQ(event.target.value)}
                                    placeholder="SEARCH ITEMS, WEAPONS, BLUEPRINTS..."
                                    className="w-full border border-[#3E3D35] bg-[#0C0C0B] px-3 py-2 font-mono text-xs text-[#F4EDE0] placeholder:text-[#6E6A60] focus:border-[#FFBC13] focus:outline-none"
                                />
                                <button
                                    type="submit"
                                    className="arc-chamfer-sm shrink-0 bg-[#FFBC13] px-4 py-2 font-display text-xs font-extrabold tracking-[0.08em] uppercase text-[#0C0C0B] transition hover:bg-[#F4EDE0]"
                                >
                                    FIND
                                </button>
                            </div>
                        </div>

                        <div className="lg:col-span-2">
                            <select
                                value={itemType}
                                onChange={(event) => {
                                    const val = event.target.value;
                                    setItemType(val);
                                    applyFilters({ item_type: val });
                                }}
                                className="w-full border border-[#3E3D35] bg-[#0C0C0B] px-2.5 py-2 font-mono text-xs uppercase text-[#F4EDE0] focus:border-[#FFBC13] focus:outline-none"
                            >
                                <option value="">ALL TYPES</option>
                                {itemTypes.map((type) => (
                                    <option key={type} value={type}>
                                        {type.toUpperCase()}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="lg:col-span-2">
                            <select
                                value={rarity}
                                onChange={(event) => {
                                    const val = event.target.value;
                                    setRarity(val);
                                    applyFilters({ rarity: val });
                                }}
                                className="w-full border border-[#3E3D35] bg-[#0C0C0B] px-2.5 py-2 font-mono text-xs uppercase text-[#F4EDE0] focus:border-[#FFBC13] focus:outline-none"
                            >
                                <option value="">ALL RARITIES</option>
                                {rarities.map((r) => (
                                    <option key={r} value={r}>
                                        {r.toUpperCase()}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="lg:col-span-2">
                            <select
                                value={location}
                                onChange={(event) => {
                                    const val = event.target.value;
                                    setLocation(val);
                                    applyFilters({ location: val });
                                }}
                                className="w-full border border-[#3E3D35] bg-[#0C0C0B] px-2.5 py-2 font-mono text-xs uppercase text-[#F4EDE0] focus:border-[#FFBC13] focus:outline-none"
                            >
                                <option value="">ALL ZONES</option>
                                {locations.map((loc) => (
                                    <option key={loc} value={loc}>
                                        {loc.toUpperCase()}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="lg:col-span-2">
                            <button
                                type="button"
                                onClick={() => {
                                    const next = !weaponsOnly;
                                    setWeaponsOnly(next);
                                    applyFilters({ weapons_only: next });
                                }}
                                className={`flex w-full items-center justify-center gap-2 border px-3 py-2 font-mono text-xs font-bold uppercase tracking-wider transition ${
                                    weaponsOnly
                                        ? 'border-[#FFBC13] bg-[#FFBC13] text-[#0C0C0B]'
                                        : 'border-[#3E3D35] bg-[#0C0C0B] text-[#969184] hover:border-[#ECE2D0] hover:text-[#F4EDE0]'
                                }`}
                            >
                                <span>{weaponsOnly ? '[×]' : '[ ]'}</span>
                                <span>ARMS ONLY</span>
                            </button>
                        </div>
                    </form>
                </section>

                {/* Authentic In-Game Inventory Tile Grid */}
                {items.length === 0 ? (
                    <div className="arc-frame p-10 text-center">
                        <p className="font-mono text-xs uppercase tracking-wider text-[#969184]">
                            NO CATALOG ITEMS MATCH CURRENT FILTERS.
                        </p>
                        <button
                            type="button"
                            onClick={clearAllFilters}
                            className="arc-chamfer-sm mt-3 bg-[#FFBC13] px-4 py-2 font-mono text-xs font-bold uppercase text-[#0C0C0B]"
                        >
                            CLEAR FILTERS
                        </button>
                    </div>
                ) : (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {items.map((item) => {
                            const rarityStyle = getRarityStyle(item.rarity);
                            const primaryZone = item.locations[0] ? zoneMicroCode(item.locations[0]) : null;
                            return (
                                <article
                                    key={item.slug}
                                    className="group relative flex flex-col justify-between border border-[#2F2E28] bg-[#181815] transition hover:border-[#FFBC13]"
                                >
                                    {/* Solid 3px bottom rarity accent bar on tile */}
                                    <div
                                        className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
                                        style={{ backgroundColor: rarityStyle.color }}
                                    />

                                    <div className="p-3.5">
                                        <div className="flex items-start gap-3">
                                            <Link href={`/items/${item.slug}`} className="shrink-0">
                                                <ItemIcon
                                                    src={item.image_url}
                                                    alt={item.name}
                                                    rarity={item.rarity}
                                                    size="md"
                                                    isWeapon={item.is_weapon}
                                                    qtyBadge={item.have_qty > 0 ? item.have_qty : null}
                                                    zoneCode={primaryZone}
                                                />
                                            </Link>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-start justify-between gap-2">
                                                    <Link
                                                        href={`/items/${item.slug}`}
                                                        className="truncate font-display text-lg font-bold leading-tight tracking-wide uppercase text-[#F4EDE0] group-hover:text-[#FFBC13] hover:underline"
                                                    >
                                                        {item.name}
                                                    </Link>
                                                    {item.sell_price !== null && (
                                                        <span className="shrink-0 font-mono text-[11px] font-bold text-[#FFBC13] tabular-nums">
                                                            {item.sell_price.toLocaleString()}¢
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                                    <RarityBadge rarity={item.rarity} compact />
                                                    <span className="font-mono text-[10px] uppercase text-[#969184]">
                                                        {item.item_type}
                                                    </span>
                                                    {item.is_weapon && (
                                                        <span className="bg-[#FFBC13] px-1 py-0.5 font-mono text-[9px] font-bold uppercase text-[#0C0C0B]">
                                                            ARMS
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Live Tracker Status Flags */}
                                        {(item.have_qty > 0 || item.is_needed || item.is_excluded) && (
                                            <div className="mt-2.5 flex flex-wrap gap-1 font-mono text-[10px] font-bold uppercase">
                                                {item.is_needed && (
                                                    <span className="bg-[#FFBC13] px-1.5 py-0.5 text-[#0C0C0B]">
                                                        NEEDED TOPSIDE
                                                    </span>
                                                )}
                                                {item.have_qty > 0 && (
                                                    <span className="bg-[#26BF57] px-1.5 py-0.5 text-[#0C0C0B] tabular-nums">
                                                        STASH ×{item.have_qty}
                                                    </span>
                                                )}
                                                {item.is_excluded && (
                                                    <span className="border border-[#E62E2D] bg-[#0C0C0B] px-1.5 py-0.5 text-[#E62E2D]">
                                                        EXCLUDED
                                                    </span>
                                                )}
                                            </div>
                                        )}

                                        {item.locations.length > 0 && (
                                            <div className="mt-2 flex flex-wrap gap-1">
                                                {item.locations.slice(0, 4).map((loc) => (
                                                    <LocationPill key={loc} location={loc} />
                                                ))}
                                            </div>
                                        )}

                                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase">
                                            {item.craft_recipe_count > 0 && (
                                                <span className="border border-[#26BF57]/40 bg-[#121210] px-1.5 py-0.5 text-[#26BF57]">
                                                    CRAFT:{item.craft_recipe_count}
                                                </span>
                                            )}
                                            {item.recycle_output_count > 0 && (
                                                <span className="border border-[#00A9E0]/40 bg-[#121210] px-1.5 py-0.5 text-[#00A9E0]">
                                                    REC→{item.recycle_output_count}
                                                </span>
                                            )}
                                            {item.salvage_output_count > 0 && (
                                                <span className="border border-[#F37021]/40 bg-[#121210] px-1.5 py-0.5 text-[#F37021]">
                                                    SALV→{item.salvage_output_count}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-3 divide-x divide-[#2F2E28] border-t border-[#2F2E28] bg-[#121210] font-mono text-[10px] font-bold uppercase">
                                        <button
                                            type="button"
                                            onClick={() => quickAddNeed(item)}
                                            className="py-2 text-[#FFBC13] transition hover:bg-[#FFBC13] hover:text-[#0C0C0B]"
                                        >
                                            + NEED
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => quickAddStash(item.slug)}
                                            className="py-2 text-[#26BF57] transition hover:bg-[#26BF57] hover:text-[#0C0C0B]"
                                        >
                                            +1 STASH
                                        </button>
                                        {!item.is_excluded ? (
                                            <button
                                                type="button"
                                                onClick={() => quickExclude(item.slug)}
                                                className="py-2 text-[#969184] transition hover:bg-[#E62E2D] hover:text-[#0C0C0B]"
                                            >
                                                EXCL
                                            </button>
                                        ) : (
                                            <Link
                                                href={`/items/${item.slug}`}
                                                className="py-2 text-center text-[#969184] transition hover:bg-[#ECE2D0] hover:text-[#0C0C0B]"
                                            >
                                                INSPECT
                                            </Link>
                                        )}
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}
            </div>
        </AppLayout>
    );
}
