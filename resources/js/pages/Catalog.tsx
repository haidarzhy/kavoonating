import { Link, router } from '@inertiajs/react';
import { type FormEvent, useState } from 'react';
import { LocationPill, RarityBadge } from '@/components/Badges';
import { ItemIcon } from '@/components/ItemIcon';
import { AppLayout } from '@/layouts/AppLayout';
import type { CatalogItemCard } from '@/types/arc';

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
        <AppLayout title="ARC Raiders Wiki Catalog">
            <div className="space-y-6">
                <section className="tactical-panel rounded-2xl p-6">
                    <div className="flex flex-wrap items-end justify-between gap-4">
                        <div>
                            <span className="font-mono text-[11px] uppercase tracking-widest text-[#FFBC13]">
                                Full arcraiders.wiki Database
                            </span>
                            <h1 className="mt-1 font-display text-3xl font-bold tracking-wide uppercase text-[#ECE2D0]">
                                Wiki Catalog &amp; Weapons ({items.length})
                            </h1>
                            <p className="mt-1 text-sm text-[#A89FB5]">
                                Browse all items, weapons I–IV, crafting recipes, Speranza recycling yields, and topside
                                salvaging data. Click any item for its interactive multi-level craft tree.
                            </p>
                        </div>
                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={clearAllFilters}
                                className="rounded-lg border border-[#352F42] bg-[#17161B] px-3 py-1.5 font-mono text-xs text-[#A89FB5] transition hover:border-[#FFBC13] hover:text-[#ECE2D0]"
                            >
                                Reset Filters
                            </button>
                        )}
                    </div>

                    <form onSubmit={submitSearch} className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
                        <div className="sm:col-span-2 lg:col-span-4">
                            <div className="flex gap-2">
                                <input
                                    type="text"
                                    value={q}
                                    onChange={(event) => setQ(event.target.value)}
                                    placeholder="Search items, weapons, blueprints..."
                                    className="w-full rounded-lg border border-[#352F42] bg-[#130918] px-3.5 py-2 text-sm text-[#ECE2D0] placeholder:text-[#A89FB5]/55 focus:border-[#FFBC13] focus:outline-none"
                                />
                                <button
                                    type="submit"
                                    className="shrink-0 rounded-lg bg-[#FFBC13] px-4 py-2 font-display text-xs font-bold tracking-wider uppercase text-[#130918] transition hover:bg-[#FFD15C]"
                                >
                                    Search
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
                                className="w-full rounded-lg border border-[#352F42] bg-[#130918] px-3 py-2 font-mono text-xs text-[#ECE2D0] focus:border-[#FFBC13] focus:outline-none"
                            >
                                <option value="">All Item Types</option>
                                {itemTypes.map((type) => (
                                    <option key={type} value={type}>
                                        {type}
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
                                className="w-full rounded-lg border border-[#352F42] bg-[#130918] px-3 py-2 font-mono text-xs text-[#ECE2D0] focus:border-[#FFBC13] focus:outline-none"
                            >
                                <option value="">All Rarities</option>
                                {rarities.map((r) => (
                                    <option key={r} value={r}>
                                        {r}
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
                                className="w-full rounded-lg border border-[#352F42] bg-[#130918] px-3 py-2 font-mono text-xs text-[#ECE2D0] focus:border-[#FFBC13] focus:outline-none"
                            >
                                <option value="">All Loot Zones</option>
                                {locations.map((loc) => (
                                    <option key={loc} value={loc}>
                                        {loc}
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
                                className={`flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-2 font-mono text-xs font-semibold uppercase transition ${
                                    weaponsOnly
                                        ? 'border-[#FFBC13] bg-[#FFBC13]/20 text-[#FFD866]'
                                        : 'border-[#352F42] bg-[#130918] text-[#A89FB5] hover:border-[#FFBC13]/50 hover:text-[#ECE2D0]'
                                }`}
                            >
                                <span>{weaponsOnly ? '✓' : '○'}</span>
                                <span>Weapons Only</span>
                            </button>
                        </div>
                    </form>
                </section>

                {items.length === 0 ? (
                    <div className="tactical-panel rounded-2xl p-10 text-center">
                        <p className="text-sm text-[#A89FB5]">No catalog items matched those filters.</p>
                        <button
                            type="button"
                            onClick={clearAllFilters}
                            className="mt-3 rounded-lg bg-[#FFBC13] px-4 py-2 font-mono text-xs font-bold uppercase text-[#130918]"
                        >
                            Clear Filters
                        </button>
                    </div>
                ) : (
                    <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                        {items.map((item) => (
                            <article
                                key={item.slug}
                                className="flex flex-col justify-between rounded-xl border border-[#352F42] bg-[#1E1B24] p-4 transition hover:border-[#4D445E]"
                            >
                                <div>
                                    <div className="flex items-start gap-3">
                                        <Link href={`/items/${item.slug}`} className="shrink-0">
                                            <ItemIcon
                                                src={item.image_url}
                                                alt={item.name}
                                                rarity={item.rarity}
                                                size="md"
                                                isWeapon={item.is_weapon}
                                            />
                                        </Link>
                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <Link
                                                    href={`/items/${item.slug}`}
                                                    className="truncate text-base font-bold text-[#ECE2D0] hover:text-[#FFBC13] hover:underline"
                                                >
                                                    {item.name}
                                                </Link>
                                            </div>
                                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                                <RarityBadge rarity={item.rarity} compact />
                                                <span className="font-mono text-[11px] text-[#A89FB5]">
                                                    {item.item_type}
                                                </span>
                                                {item.is_weapon && (
                                                    <span className="rounded bg-[#FFBC13]/15 px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#FFBC13]">
                                                        Arms
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Status Badges */}
                                    {(item.have_qty > 0 || item.is_needed || item.is_excluded) && (
                                        <div className="mt-3 flex flex-wrap gap-1.5 font-mono text-[10px] uppercase">
                                            {item.have_qty > 0 && (
                                                <span className="rounded border border-[#26BF57]/40 bg-[#26BF57]/12 px-2 py-0.5 text-[#5EE089]">
                                                    In Stash: {item.have_qty}
                                                </span>
                                            )}
                                            {item.is_needed && (
                                                <span className="rounded border border-[#FFBC13]/45 bg-[#FFBC13]/15 px-2 py-0.5 text-[#FFD866]">
                                                    Needed Topside
                                                </span>
                                            )}
                                            {item.is_excluded && (
                                                <span className="rounded border border-[#E53935]/45 bg-[#E53935]/15 px-2 py-0.5 text-[#FF8A80]">
                                                    Excluded
                                                </span>
                                            )}
                                        </div>
                                    )}

                                    {item.locations.length > 0 && (
                                        <div className="mt-2.5 flex flex-wrap gap-1">
                                            {item.locations.slice(0, 4).map((loc) => (
                                                <LocationPill key={loc} location={loc} />
                                            ))}
                                        </div>
                                    )}

                                    <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#A89FB5]">
                                        {item.craft_recipe_count > 0 && (
                                            <span className="rounded bg-[#17161B] px-2 py-0.5 text-[#F58CD0]">
                                                {item.craft_recipe_count} recipe
                                                {item.craft_recipe_count === 1 ? '' : 's'}
                                            </span>
                                        )}
                                        {item.recycle_output_count > 0 && (
                                            <span className="rounded bg-[#17161B] px-2 py-0.5 text-[#5CD0FF]">
                                                Recycles → {item.recycle_output_count}
                                            </span>
                                        )}
                                        {item.salvage_output_count > 0 && (
                                            <span className="rounded bg-[#17161B] px-2 py-0.5 text-[#5EE089]">
                                                Salvages → {item.salvage_output_count}
                                            </span>
                                        )}
                                        {item.sell_price !== null && (
                                            <span className="ml-auto text-[#FFD15C]">
                                                {item.sell_price.toLocaleString()} cr
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div className="mt-3.5 flex items-center gap-1.5 border-t border-[#2B2636] pt-3">
                                    <button
                                        type="button"
                                        onClick={() => quickAddNeed(item)}
                                        className="flex-1 rounded-lg border border-[#FFBC13]/45 bg-[#FFBC13]/14 px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[#FFD866] transition hover:bg-[#FFBC13]/25"
                                    >
                                        + Need
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => quickAddStash(item.slug)}
                                        className="flex-1 rounded-lg border border-[#26BF57]/45 bg-[#26BF57]/12 px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[#5EE089] transition hover:bg-[#26BF57]/22"
                                    >
                                        +1 Stash
                                    </button>
                                    {!item.is_excluded && (
                                        <button
                                            type="button"
                                            onClick={() => quickExclude(item.slug)}
                                            className="rounded-lg border border-[#352F42] bg-[#262230] px-2.5 py-1.5 font-mono text-[11px] text-[#A89FB5] transition hover:border-[#E53935]/50 hover:text-[#FF8A80]"
                                        >
                                            Exclude
                                        </button>
                                    )}
                                </div>
                            </article>
                        ))}
                    </div>
                )}
            </div>
        </AppLayout>
    );
}
