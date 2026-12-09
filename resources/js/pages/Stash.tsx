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
    zoneMicroCode,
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
        <AppLayout title="Stash.DB">
            <div className="space-y-5">
                {/* Framed Dossier Header */}
                <section className="arc-frame relative overflow-hidden">
                    <img
                        src={ARC_ARTWORK.feature2}
                        alt="ARC Raiders Stash Ledger"
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35 grayscale contrast-125"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0C0C0B] via-[#0C0C0B]/92 to-[#0C0C0B]/40" />
                    <div className="arc-stripes-v pointer-events-none absolute inset-y-0 left-0 w-1.5" />

                    <div className="relative z-10 flex flex-wrap items-end justify-between gap-4 p-5 pl-6 sm:p-6 sm:pl-7">
                        <div>
                            <span className="bg-[#ECE2D0] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#0C0C0B]">
                                STASH.DB // SPERANZA INVENTORY
                            </span>
                            <h1 className="mt-2 font-display text-3xl font-extrabold leading-none tracking-[0.04em] uppercase text-[#F4EDE0] sm:text-4xl">
                                SQUAD STASH LEDGER
                            </h1>
                            <p className="mt-1.5 font-mono text-xs uppercase tracking-wider text-[#969184]">
                                LIVE INVENTORY COUNTS // BULK SYNC VIA MCP SCREENSHOTS
                            </p>
                        </div>

                        <div className="flex divide-x divide-[#2F2E28] border border-[#2F2E28] bg-[#0C0C0B]">
                            <div className="px-4 py-2 text-right">
                                <div className="font-mono text-[10px] uppercase text-[#6E6A60]">STACKS</div>
                                <div className="font-mono text-2xl font-bold text-[#FFBC13] tabular-nums">
                                    {String(inventory.length).padStart(2, '0')}
                                </div>
                            </div>
                            <div className="px-4 py-2 text-right">
                                <div className="font-mono text-[10px] uppercase text-[#6E6A60]">UNITS</div>
                                <div className="font-mono text-2xl font-bold text-[#F4EDE0] tabular-nums">
                                    {String(totalUnits).padStart(2, '0')}
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Ready in Stash Actions */}
                {stashActions.length > 0 && (
                    <section className="arc-frame border-[#26BF57]/70">
                        <div className="flex items-center gap-2.5 bg-[#ECE2D0] px-4 py-2 text-[#0C0C0B]">
                            <span className="h-2.5 w-2.5 bg-[#26BF57]" />
                            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#0C0C0B]/65">
                                SEC.01 //
                            </span>
                            <h2 className="font-display text-lg font-extrabold tracking-[0.05em] uppercase">
                                READY IN STASH ({stashActions.length} ACTIONABLE RIGHT NOW)
                            </h2>
                        </div>
                        <div className="grid divide-y divide-[#2F2E28] md:grid-cols-2 md:divide-x md:divide-y-0">
                            {stashActions.map((action, idx) => (
                                <div key={`${action.item.slug}-${idx}`} className="bg-[#181815] p-3.5">
                                    <div className="flex items-start gap-3">
                                        <ItemIcon
                                            src={action.item.image_url}
                                            alt={action.item.name}
                                            rarity={action.item.rarity}
                                            size="sm"
                                            qtyBadge={action.available_surplus_qty}
                                        />
                                        <div className="min-w-0 flex-1">
                                            <Link
                                                href={`/items/${action.item.slug}`}
                                                className="font-display text-base font-bold tracking-wide uppercase text-[#F4EDE0] hover:text-[#FFBC13]"
                                            >
                                                {action.item.name}
                                            </Link>
                                            <p className="mt-0.5 text-xs text-[#969184]">{action.description}</p>
                                            <div className="mt-2 flex flex-wrap gap-1.5">
                                                {action.yields.map((y) => (
                                                    <span
                                                        key={y.item.slug}
                                                        className="border border-[#26BF57]/50 bg-[#121210] px-2 py-0.5 font-mono text-[11px] font-bold text-[#26BF57] tabular-nums"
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
                <section className="arc-frame">
                    <div className="flex items-center gap-2.5 border-b border-[#2F2E28] bg-[#121210] px-4 py-2.5">
                        <span className="h-2.5 w-2.5 bg-[#FFBC13]" />
                        <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#969184]">
                            SEC.02 //
                        </span>
                        <h2 className="font-display text-lg font-bold tracking-[0.05em] uppercase text-[#F4EDE0]">
                            QUICK ADD / UPDATE STASH
                        </h2>
                    </div>

                    <form onSubmit={submitAdd} className="grid gap-2.5 p-4 sm:grid-cols-2 lg:grid-cols-12">
                        <div className="sm:col-span-2 lg:col-span-4">
                            <ItemPicker
                                selected={selectedItem}
                                placeholder="SEARCH ITEM TO ADD TO STASH..."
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
                                className="w-full border border-[#3E3D35] bg-[#0C0C0B] px-2.5 py-2 font-mono text-xs uppercase text-[#F4EDE0] focus:border-[#FFBC13] focus:outline-none"
                            >
                                <option value="shared">SHARED SQUAD</option>
                                <option value="raider_1">
                                    {(squadSettings?.raider_one_name ?? 'Raider 1').toUpperCase()}
                                </option>
                                <option value="raider_2">
                                    {(squadSettings?.raider_two_name ?? 'Raider 2').toUpperCase()}
                                </option>
                            </select>
                        </div>
                        <div className="lg:col-span-2">
                            <select
                                value={addForm.data.mode}
                                onChange={(event) => addForm.setData('mode', event.target.value as 'set' | 'delta')}
                                className="w-full border border-[#3E3D35] bg-[#0C0C0B] px-2.5 py-2 font-mono text-xs uppercase text-[#F4EDE0] focus:border-[#FFBC13] focus:outline-none"
                            >
                                <option value="delta">ADD (+)</option>
                                <option value="set">SET EXACT (=)</option>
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
                                className="w-full border border-[#3E3D35] bg-[#0C0C0B] px-2.5 py-2 font-mono text-xs text-[#F4EDE0] tabular-nums focus:border-[#FFBC13] focus:outline-none"
                            />
                        </div>
                        <div className="lg:col-span-3">
                            <button
                                type="submit"
                                disabled={addForm.processing || !addForm.data.item_slug}
                                className="arc-chamfer-sm w-full bg-[#FFBC13] px-4 py-2 font-display text-sm font-extrabold tracking-[0.08em] uppercase text-[#0C0C0B] transition hover:bg-[#F4EDE0] disabled:opacity-45"
                            >
                                {addForm.processing ? 'WRITING...' : 'COMMIT TO STASH'}
                            </button>
                        </div>
                        <div className="sm:col-span-2 lg:col-span-12">
                            <input
                                type="text"
                                value={addForm.data.notes}
                                onChange={(event) => addForm.setData('notes', event.target.value)}
                                placeholder="OPTIONAL NOTE (E.G. RESERVED FOR GUNSMITH LV3)..."
                                className="w-full border border-[#3E3D35] bg-[#0C0C0B] px-3 py-1.5 font-mono text-xs text-[#F4EDE0] placeholder:text-[#6E6A60] focus:border-[#FFBC13] focus:outline-none"
                            />
                        </div>
                    </form>
                </section>

                {/* Stash Table / Ledger */}
                <section className="arc-frame">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2F2E28] bg-[#121210] px-4 py-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                            <input
                                type="text"
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                placeholder="FILTER STASH..."
                                className="w-52 border border-[#3E3D35] bg-[#0C0C0B] px-3 py-1.5 font-mono text-xs text-[#F4EDE0] placeholder:text-[#6E6A60] focus:border-[#FFBC13] focus:outline-none"
                            />
                            <select
                                value={ownerFilter}
                                onChange={(event) => setOwnerFilter(event.target.value as 'all' | OwnerKey)}
                                className="border border-[#3E3D35] bg-[#0C0C0B] px-2.5 py-1.5 font-mono text-xs uppercase text-[#F4EDE0] focus:border-[#FFBC13] focus:outline-none"
                            >
                                <option value="all">ALL OWNERS</option>
                                <option value="shared">SHARED</option>
                                <option value="raider_1">
                                    {(squadSettings?.raider_one_name ?? 'Raider 1').toUpperCase()}
                                </option>
                                <option value="raider_2">
                                    {(squadSettings?.raider_two_name ?? 'Raider 2').toUpperCase()}
                                </option>
                            </select>
                        </div>

                        <div className="flex flex-wrap gap-1">
                            {(
                                [
                                    ['all', 'ALL'],
                                    ['needed', 'NEEDED'],
                                    ['recycle', 'RECYCLE'],
                                    ['surplus', 'SURPLUS'],
                                ] as [VerdictFilter, string][]
                            ).map(([value, label]) => (
                                <button
                                    key={value}
                                    type="button"
                                    onClick={() => setVerdictFilter(value)}
                                    className={`border px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider transition ${
                                        verdictFilter === value
                                            ? 'border-[#ECE2D0] bg-[#ECE2D0] text-[#0C0C0B]'
                                            : 'border-[#2F2E28] bg-[#181815] text-[#969184] hover:text-[#F4EDE0]'
                                    }`}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {filteredInventory.length === 0 ? (
                        <div className="p-8 text-center font-mono text-xs uppercase tracking-wider text-[#969184]">
                            {inventory.length === 0
                                ? 'STASH EMPTY. ADD ITEMS ABOVE OR SYNC FROM A SCREENSHOT VIA MCP.'
                                : 'NO STASH ENTRIES MATCH CURRENT FILTERS.'}
                        </div>
                    ) : (
                        <div className="divide-y divide-[#2F2E28]">
                            {filteredInventory.map((row) => {
                                const draft = qtyDrafts[row.id] ?? String(row.quantity);
                                const primaryZone = row.item.locations[0] ? zoneMicroCode(row.item.locations[0]) : null;
                                return (
                                    <div
                                        key={row.id}
                                        className="flex flex-wrap items-center justify-between gap-3 bg-[#181815] p-3.5 transition hover:bg-[#1F1F1B]"
                                    >
                                        <div className="flex min-w-0 flex-1 items-center gap-3">
                                            <ItemIcon
                                                src={row.item.image_url}
                                                alt={row.item.name}
                                                rarity={row.item.rarity}
                                                size="md"
                                                isWeapon={row.item.is_weapon}
                                                qtyBadge={row.quantity}
                                                zoneCode={primaryZone}
                                            />
                                            <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <ActionBadge action={row.verdict} compact />
                                                    <Link
                                                        href={`/items/${row.item.slug}`}
                                                        className="truncate font-display text-lg font-bold tracking-wide uppercase text-[#F4EDE0] hover:text-[#FFBC13] hover:underline"
                                                    >
                                                        {row.item.name}
                                                    </Link>
                                                    <RarityBadge rarity={row.item.rarity} compact />
                                                    <OwnerBadge owner={row.owner} settings={squadSettings} />
                                                </div>
                                                <p className="mt-0.5 text-xs text-[#969184]">
                                                    {row.verdict_reason}
                                                    {row.direct_needed_qty > 0
                                                        ? ` // DIRECT REQ: ${row.direct_needed_qty}`
                                                        : ''}
                                                </p>
                                                {row.notes && (
                                                    <p className="mt-0.5 font-mono text-[10px] uppercase text-[#FFBC13]">
                                                        NOTE: {row.notes}
                                                    </p>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-1 font-mono text-xs tabular-nums">
                                            <button
                                                type="button"
                                                onClick={() => adjustRow(row, -1)}
                                                className="border border-[#3E3D35] bg-[#121210] px-2.5 py-1 font-bold text-[#F4EDE0] transition hover:border-[#FFBC13]"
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
                                                className="w-14 border border-[#3E3D35] bg-[#0C0C0B] px-2 py-1 text-center font-bold text-[#FFBC13] focus:border-[#FFBC13] focus:outline-none"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => adjustRow(row, 1)}
                                                className="border border-[#26BF57] bg-[#26BF57] px-2.5 py-1 font-bold text-[#0C0C0B] transition hover:border-[#F4EDE0] hover:bg-[#F4EDE0]"
                                            >
                                                +1
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => adjustRow(row, 5)}
                                                className="border border-[#26BF57]/60 bg-[#121210] px-2 py-1 font-bold text-[#26BF57] transition hover:bg-[#26BF57] hover:text-[#0C0C0B]"
                                            >
                                                +5
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => deleteRow(row.id)}
                                                className="ml-1 border border-[#3E3D35] bg-[#121210] px-2 py-1 text-[#969184] transition hover:border-[#E62E2D] hover:text-[#E62E2D]"
                                                title="Remove from stash"
                                            >
                                                ×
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
