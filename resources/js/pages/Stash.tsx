import { Link, router, useForm, usePage } from '@inertiajs/react';
import { type FormEvent, useMemo, useState } from 'react';
import { ActionBadge, OwnerBadge, RarityBadge } from '@/components/Badges';
import { ItemIcon } from '@/components/ItemIcon';
import { ItemPicker } from '@/components/ItemPicker';
import { AppLayout } from '@/layouts/AppLayout';
import {
    ARC_ARTWORK,
    type InventoryRowView,
    type ItemSummary,
    type OwnerKey,
    type SharedPageProps,
    type StashAction,
} from '@/types/arc';

interface StashProps {
    inventory: InventoryRowView[];
    stashActions: StashAction[];
}

type VerdictFilter = 'all' | 'needed' | 'recycle' | 'surplus';

export default function Stash({ inventory, stashActions }: StashProps) {
    const { squadSettings } = usePage<SharedPageProps>().props;
    const [selectedItem, setSelectedItem] = useState<ItemSummary | null>(null);
    const [search, setSearch] = useState('');
    const [ownerFilter, setOwnerFilter] = useState<'all' | OwnerKey>('all');
    const [verdictFilter, setVerdictFilter] = useState<VerdictFilter>('all');
    const [qtyDrafts, setQtyDrafts] = useState<Record<number, string>>({});

    const addForm = useForm<{
        item_slug: string;
        owner: OwnerKey;
        quantity: number;
        mode: 'set' | 'delta';
        notes: string;
    }>({
        item_slug: '',
        owner: 'shared',
        quantity: 1,
        mode: 'delta',
        notes: '',
    });

    function submitAdd(event: FormEvent) {
        event.preventDefault();
        if (!addForm.data.item_slug) {
            return;
        }
        addForm.post('/stash', {
            preserveScroll: true,
            onSuccess: () => {
                setSelectedItem(null);
                addForm.reset('item_slug', 'notes');
                addForm.setData('quantity', 1);
            },
        });
    }

    function adjustRow(row: InventoryRowView, delta: number) {
        router.post(
            '/stash',
            {
                item_slug: row.item.slug,
                owner: row.owner,
                quantity: delta,
                mode: 'delta',
            },
            { preserveScroll: true },
        );
    }

    function setRowQty(row: InventoryRowView, qty: number) {
        if (Number.isNaN(qty)) {
            return;
        }
        router.post(
            '/stash',
            {
                item_slug: row.item.slug,
                owner: row.owner,
                quantity: Math.max(0, qty),
                mode: 'set',
            },
            { preserveScroll: true },
        );
    }

    function deleteRow(id: number) {
        router.delete(`/stash/${id}`, { preserveScroll: true });
    }

    const filteredInventory = useMemo(() => {
        const needle = search.trim().toLowerCase();
        return inventory.filter((row) => {
            if (ownerFilter !== 'all' && row.owner !== ownerFilter) {
                return false;
            }
            if (verdictFilter === 'needed' && row.verdict !== 'keep_direct' && row.verdict !== 'craft_ingredient') {
                return false;
            }
            if (
                verdictFilter === 'recycle' &&
                row.verdict !== 'keep_for_recycle' &&
                row.verdict !== 'salvage_topside'
            ) {
                return false;
            }
            if (verdictFilter === 'surplus' && row.verdict !== 'safe_to_skip' && row.verdict !== 'excluded') {
                return false;
            }
            if (needle.length > 0) {
                const text =
                    `${row.item.name} ${row.item.item_type} ${row.notes ?? ''} ${row.verdict_reason}`.toLowerCase();
                if (!text.includes(needle)) {
                    return false;
                }
            }
            return true;
        });
    }, [inventory, ownerFilter, verdictFilter, search]);

    const totalUnits = useMemo(() => inventory.reduce((sum, r) => sum + r.quantity, 0), [inventory]);

    return (
        <AppLayout title="Speranza Stash">
            <div className="space-y-6">
                {/* Banner */}
                <section className="relative overflow-hidden rounded-2xl border border-[#352F42] bg-[#1A1622]">
                    <img
                        src={ARC_ARTWORK.feature2}
                        alt="ARC Raiders Stash Banner"
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#130918] via-[#130918]/90 to-[#130918]/65" />
                    <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 p-6">
                        <div>
                            <span className="font-mono text-[11px] uppercase tracking-widest text-[#FFBC13]">
                                Speranza Inventory Ledger
                            </span>
                            <h1 className="mt-1 font-display text-3xl font-bold tracking-wide uppercase text-[#ECE2D0]">
                                Squad Stash
                            </h1>
                            <p className="mt-1 text-sm text-[#A89FB5]">
                                Track what you have — or paste a stash screenshot into Claude / Antigravity / ChatGPT
                                via MCP to sync in bulk!
                            </p>
                        </div>
                        <div className="flex gap-3">
                            <div className="rounded-xl border border-[#352F42] bg-[#130918]/85 px-4 py-2.5 text-right">
                                <div className="font-mono text-[10px] uppercase text-[#A89FB5]">Tracked Stacks</div>
                                <div className="font-mono text-xl font-bold text-[#FFBC13]">{inventory.length}</div>
                            </div>
                            <div className="rounded-xl border border-[#352F42] bg-[#130918]/85 px-4 py-2.5 text-right">
                                <div className="font-mono text-[10px] uppercase text-[#A89FB5]">Total Units</div>
                                <div className="font-mono text-xl font-bold text-[#ECE2D0]">{totalUnits}</div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Ready in Stash Actions */}
                {stashActions.length > 0 && (
                    <section className="rounded-2xl border border-[#26BF57]/40 bg-gradient-to-r from-[#26BF57]/12 via-[#1E1B24] to-[#1E1B24] p-5">
                        <div className="mb-3 flex items-center gap-2">
                            <span className="h-2.5 w-2.5 rounded-full bg-[#26BF57]" />
                            <h2 className="font-display text-lg font-bold tracking-wide uppercase text-[#ECE2D0]">
                                Ready in Stash ({stashActions.length} actionable right now)
                            </h2>
                        </div>
                        <div className="grid gap-3 md:grid-cols-2">
                            {stashActions.map((action, idx) => (
                                <div
                                    key={`${action.item.slug}-${idx}`}
                                    className="flex items-start justify-between gap-3 rounded-xl border border-[#352F42] bg-[#17161B] p-3.5"
                                >
                                    <div className="flex min-w-0 items-start gap-3">
                                        <ItemIcon
                                            src={action.item.image_url}
                                            alt={action.item.name}
                                            rarity={action.item.rarity}
                                            size="sm"
                                        />
                                        <div className="min-w-0">
                                            <Link
                                                href={`/items/${action.item.slug}`}
                                                className="text-sm font-bold text-[#ECE2D0] hover:text-[#FFBC13]"
                                            >
                                                {action.item.name}
                                            </Link>
                                            <p className="mt-0.5 text-xs text-[#A89FB5]">{action.description}</p>
                                            <div className="mt-2 flex flex-wrap gap-1.5">
                                                {action.yields.map((y) => (
                                                    <span
                                                        key={y.item.slug}
                                                        className="rounded border border-[#26BF57]/35 bg-[#26BF57]/12 px-2 py-0.5 font-mono text-[11px] text-[#5EE089]"
                                                    >
                                                        +{y.total_possible_qty} {y.item.name}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {/* Quick Add to Stash */}
                <section className="tactical-panel rounded-2xl p-5">
                    <h2 className="font-display text-lg font-bold tracking-wide uppercase text-[#ECE2D0]">
                        Quick Add / Update Stash
                    </h2>
                    <form onSubmit={submitAdd} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
                        <div className="sm:col-span-2 lg:col-span-4">
                            <ItemPicker
                                selected={selectedItem}
                                placeholder="Search item to add to stash..."
                                onSelect={(item) => {
                                    setSelectedItem(item);
                                    addForm.setData('item_slug', item.slug);
                                }}
                                onClear={() => {
                                    setSelectedItem(null);
                                    addForm.setData('item_slug', '');
                                }}
                            />
                        </div>
                        <div className="lg:col-span-2">
                            <select
                                value={addForm.data.owner}
                                onChange={(event) => addForm.setData('owner', event.target.value as OwnerKey)}
                                className="w-full rounded-lg border border-[#352F42] bg-[#130918] px-3 py-2.5 text-sm text-[#ECE2D0] focus:border-[#FFBC13] focus:outline-none"
                            >
                                <option value="shared">Shared Squad</option>
                                <option value="raider_1">{squadSettings?.raider_one_name ?? 'Raider 1'}</option>
                                <option value="raider_2">{squadSettings?.raider_two_name ?? 'Raider 2'}</option>
                            </select>
                        </div>
                        <div className="lg:col-span-2">
                            <select
                                value={addForm.data.mode}
                                onChange={(event) => addForm.setData('mode', event.target.value as 'set' | 'delta')}
                                className="w-full rounded-lg border border-[#352F42] bg-[#130918] px-3 py-2.5 text-sm text-[#ECE2D0] focus:border-[#FFBC13] focus:outline-none"
                            >
                                <option value="delta">Add (+)</option>
                                <option value="set">Set Exact (=)</option>
                            </select>
                        </div>
                        <div className="lg:col-span-1">
                            <input
                                type="number"
                                min={1}
                                value={addForm.data.quantity}
                                onChange={(event) =>
                                    addForm.setData('quantity', Math.max(1, Number(event.target.value) || 1))
                                }
                                className="w-full rounded-lg border border-[#352F42] bg-[#130918] px-3 py-2.5 font-mono text-sm text-[#ECE2D0] focus:border-[#FFBC13] focus:outline-none"
                            />
                        </div>
                        <div className="lg:col-span-3">
                            <button
                                type="submit"
                                disabled={addForm.processing || !addForm.data.item_slug}
                                className="w-full rounded-lg bg-[#FFBC13] px-4 py-2.5 font-display text-sm font-bold tracking-wider uppercase text-[#130918] transition hover:bg-[#FFD15C] disabled:opacity-45"
                            >
                                {addForm.processing ? 'Saving...' : 'Save to Stash'}
                            </button>
                        </div>
                        <div className="sm:col-span-2 lg:col-span-12">
                            <input
                                type="text"
                                value={addForm.data.notes}
                                onChange={(event) => addForm.setData('notes', event.target.value)}
                                placeholder="Optional note (e.g. 'Keep for Gunsmith Lv 3')"
                                className="w-full rounded-lg border border-[#352F42] bg-[#130918] px-3.5 py-2 text-sm text-[#ECE2D0] placeholder:text-[#A89FB5]/55 focus:border-[#FFBC13] focus:outline-none"
                            />
                        </div>
                    </form>
                </section>

                {/* Stash Table / Cards */}
                <section className="tactical-panel rounded-2xl p-5">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                            <input
                                type="text"
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                placeholder="Filter stash..."
                                className="w-56 rounded-lg border border-[#352F42] bg-[#130918] px-3.5 py-2 text-sm text-[#ECE2D0] placeholder:text-[#A89FB5]/55 focus:border-[#FFBC13] focus:outline-none"
                            />
                            <select
                                value={ownerFilter}
                                onChange={(event) => setOwnerFilter(event.target.value as 'all' | OwnerKey)}
                                className="rounded-lg border border-[#352F42] bg-[#130918] px-3 py-2 font-mono text-xs text-[#ECE2D0] focus:border-[#FFBC13] focus:outline-none"
                            >
                                <option value="all">All Owners</option>
                                <option value="shared">Shared Squad</option>
                                <option value="raider_1">{squadSettings?.raider_one_name ?? 'Raider 1'}</option>
                                <option value="raider_2">{squadSettings?.raider_two_name ?? 'Raider 2'}</option>
                            </select>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                            {(
                                [
                                    ['all', 'All'],
                                    ['needed', 'Needed'],
                                    ['recycle', 'Recycle for Goal'],
                                    ['surplus', 'Surplus'],
                                ] as [VerdictFilter, string][]
                            ).map(([value, label]) => (
                                <button
                                    key={value}
                                    type="button"
                                    onClick={() => setVerdictFilter(value)}
                                    className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs transition ${
                                        verdictFilter === value
                                            ? 'border-[#FFBC13] bg-[#FFBC13]/18 font-semibold text-[#FFD866]'
                                            : 'border-[#352F42] bg-[#17161B] text-[#A89FB5] hover:text-[#ECE2D0]'
                                    }`}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {filteredInventory.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-[#352F42] p-8 text-center text-sm text-[#A89FB5]">
                            {inventory.length === 0
                                ? 'Your Speranza stash is empty. Add items above or sync from a screenshot via MCP!'
                                : 'No stash entries match your current filters.'}
                        </div>
                    ) : (
                        <div className="space-y-2.5">
                            {filteredInventory.map((row) => {
                                const draft = qtyDrafts[row.id] ?? String(row.quantity);
                                return (
                                    <div
                                        key={row.id}
                                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#352F42] bg-[#17161B] p-3.5 transition hover:border-[#4D445E]"
                                    >
                                        <div className="flex min-w-0 flex-1 items-center gap-3">
                                            <ItemIcon
                                                src={row.item.image_url}
                                                alt={row.item.name}
                                                rarity={row.item.rarity}
                                                size="md"
                                                isWeapon={row.item.is_weapon}
                                            />
                                            <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <Link
                                                        href={`/items/${row.item.slug}`}
                                                        className="truncate text-sm font-bold text-[#ECE2D0] hover:text-[#FFBC13] hover:underline"
                                                    >
                                                        {row.item.name}
                                                    </Link>
                                                    <RarityBadge rarity={row.item.rarity} compact />
                                                    <OwnerBadge owner={row.owner} settings={squadSettings} />
                                                    <ActionBadge action={row.verdict} compact />
                                                </div>
                                                <p className="mt-1 text-xs text-[#A89FB5]">
                                                    {row.verdict_reason}
                                                    {row.direct_needed_qty > 0
                                                        ? ` · Direct need: ${row.direct_needed_qty}`
                                                        : ''}
                                                </p>
                                                {row.notes && (
                                                    <p className="mt-0.5 font-mono text-[11px] text-[#FFD15C]/85">
                                                        Note: {row.notes}
                                                    </p>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => adjustRow(row, -1)}
                                                className="rounded-lg border border-[#352F42] bg-[#262230] px-2.5 py-1 font-mono text-xs text-[#ECE2D0] transition hover:border-[#FFBC13]"
                                            >
                                                −1
                                            </button>
                                            <input
                                                type="number"
                                                min={0}
                                                value={draft}
                                                onChange={(event) =>
                                                    setQtyDrafts((prev) => ({
                                                        ...prev,
                                                        [row.id]: event.target.value,
                                                    }))
                                                }
                                                onBlur={() => {
                                                    const parsed = Number(draft);
                                                    if (!Number.isNaN(parsed) && parsed !== row.quantity) {
                                                        setRowQty(row, parsed);
                                                    }
                                                }}
                                                onKeyDown={(event) => {
                                                    if (event.key === 'Enter') {
                                                        const parsed = Number(draft);
                                                        if (!Number.isNaN(parsed) && parsed !== row.quantity) {
                                                            setRowQty(row, parsed);
                                                        }
                                                    }
                                                }}
                                                className="w-16 rounded-lg border border-[#352F42] bg-[#130918] px-2 py-1 text-center font-mono text-xs font-bold text-[#FFBC13] focus:border-[#FFBC13] focus:outline-none"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => adjustRow(row, 1)}
                                                className="rounded-lg border border-[#26BF57]/45 bg-[#26BF57]/15 px-2.5 py-1 font-mono text-xs font-semibold text-[#5EE089] transition hover:bg-[#26BF57]/25"
                                            >
                                                +1
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => adjustRow(row, 5)}
                                                className="rounded-lg border border-[#26BF57]/35 bg-[#26BF57]/10 px-2.5 py-1 font-mono text-xs text-[#5EE089] transition hover:bg-[#26BF57]/20"
                                            >
                                                +5
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => deleteRow(row.id)}
                                                className="ml-1 rounded-lg border border-[#352F42] bg-[#262230] px-2.5 py-1 font-mono text-xs text-[#A89FB5] transition hover:border-[#E53935]/50 hover:text-[#FF8A80]"
                                                title="Remove from stash"
                                            >
                                                ✕
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>
            </div>
        </AppLayout>
    );
}
