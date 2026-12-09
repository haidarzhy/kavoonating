import { Link, router } from '@inertiajs/react';
import { useState } from 'react';
import { ActionBadge, LocationPill, RarityBadge } from '@/components/Badges';
import { ItemIcon } from '@/components/ItemIcon';
import { ItemPicker } from '@/components/ItemPicker';
import { LootPathList } from '@/components/LootPathList';
import type { ItemSummary, TopsideItemVerdict } from '@/types/arc';

interface TopsideCheckResponse {
    verdicts: TopsideItemVerdict[];
}

export function TopsideChecker() {
    const [rawInput, setRawInput] = useState('');
    const [verdicts, setVerdicts] = useState<TopsideItemVerdict[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [expandedQueries, setExpandedQueries] = useState<Record<string, boolean>>({});

    function appendFromPicker(item: ItemSummary) {
        setRawInput((prev) => {
            const parts = prev
                .split(/[\n,]+/)
                .map((s) => s.trim())
                .filter(Boolean);
            if (parts.some((p) => p.toLowerCase() === item.name.toLowerCase())) {
                return prev;
            }
            return parts.length === 0 ? item.name : `${parts.join(', ')}, ${item.name}`;
        });
    }

    async function runCheck(inputText?: string) {
        const text = inputText ?? rawInput;
        const queries = text
            .split(/[\n,]+/)
            .map((s) => s.trim())
            .filter(Boolean);

        if (queries.length === 0) {
            setError('ENTER OR PICK AT LEAST ONE TOPSIDE ITEM TO EVALUATE.');
            return;
        }

        setLoading(true);
        setError(null);

        try {
            const response = await fetch('/api/topside-check', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                },
                body: JSON.stringify({ queries }),
            });

            if (!response.ok) {
                throw new Error(`CHECK FAILED (HTTP ${response.status})`);
            }

            const data = (await response.json()) as TopsideCheckResponse;
            setVerdicts(data.verdicts ?? []);
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'UNABLE TO EVALUATE TOPSIDE ITEMS.');
        } finally {
            setLoading(false);
        }
    }

    function quickAddToStash(slug: string) {
        router.post(
            '/stash',
            { item_slug: slug, owner: 'shared', quantity: 1, mode: 'delta' },
            {
                preserveScroll: true,
                onSuccess: () => {
                    if (rawInput.trim().length > 0) {
                        void runCheck(rawInput);
                    }
                },
            },
        );
    }

    function quickExclude(slug: string) {
        router.post(
            '/excluded',
            { item_slug: slug, reason: 'Skipped during topside raid check' },
            {
                preserveScroll: true,
                onSuccess: () => {
                    if (rawInput.trim().length > 0) {
                        void runCheck(rawInput);
                    }
                },
            },
        );
    }

    return (
        <section className="arc-frame">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2F2E28] bg-[#121210] px-4 py-2.5">
                <div className="flex items-center gap-2.5">
                    <span className="h-2.5 w-2.5 bg-[#00A9E0]" />
                    <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#969184]">
                        SEC.01 //
                    </span>
                    <h2 className="font-display text-lg font-bold tracking-[0.05em] uppercase text-[#F4EDE0]">
                        INSTANT TOPSIDE RAID CHECKER
                    </h2>
                </div>
                <div className="flex items-center gap-2">
                    <span className="hidden font-mono text-[10px] uppercase tracking-wider text-[#6E6A60] sm:inline">
                        POST /API/TOPSIDE-CHECK
                    </span>
                    {verdicts.length > 0 && (
                        <button
                            type="button"
                            onClick={() => {
                                setVerdicts([]);
                                setRawInput('');
                                setError(null);
                            }}
                            className="border border-[#3E3D35] bg-[#181815] px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#969184] transition hover:border-[#ECE2D0] hover:text-[#F4EDE0]"
                        >
                            CLEAR [{verdicts.length}]
                        </button>
                    )}
                </div>
            </div>

            <div className="p-4">
                <div className="grid gap-3 lg:grid-cols-12">
                    <div className="lg:col-span-5">
                        <label className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-[#969184]">
                            QUICK PICK FROM CATALOG
                        </label>
                        <ItemPicker
                            clearOnSelect
                            placeholder="SEARCH & CLICK TO QUEUE ITEM..."
                            onSelect={appendFromPicker}
                        />
                    </div>

                    <div className="lg:col-span-7">
                        <label
                            htmlFor="topside-checker-input"
                            className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-[#969184]"
                        >
                            ITEMS FOUND IN CRATE (COMMA OR NEWLINE SEPARATED)
                        </label>
                        <div className="flex flex-col gap-2 sm:flex-row">
                            <textarea
                                id="topside-checker-input"
                                rows={1}
                                value={rawInput}
                                onChange={(event) => setRawInput(event.target.value)}
                                onKeyDown={(event) => {
                                    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                                        event.preventDefault();
                                        void runCheck();
                                    }
                                }}
                                placeholder="Rusted Tools, Damaged ARC Motion Core, Toaster, Dog Collar..."
                                className="min-h-[38px] flex-1 border border-[#3E3D35] bg-[#0C0C0B] px-3 py-2 font-mono text-xs text-[#F4EDE0] placeholder:text-[#6E6A60] focus:border-[#FFBC13] focus:outline-none"
                            />
                            <button
                                type="button"
                                disabled={loading}
                                onClick={() => void runCheck()}
                                className="arc-chamfer-sm shrink-0 bg-[#FFBC13] px-5 py-2 font-display text-sm font-extrabold tracking-[0.08em] uppercase text-[#0C0C0B] transition hover:bg-[#F4EDE0] disabled:opacity-50"
                            >
                                {loading ? 'SCANNING...' : 'EVALUATE'}
                            </button>
                        </div>
                    </div>
                </div>

                {error && (
                    <div className="mt-3 border border-[#E62E2D] bg-[#E62E2D]/15 px-3 py-2 font-mono text-xs text-[#FF6B6A]">
                        {error}
                    </div>
                )}

                {verdicts.length > 0 && (
                    <div className="mt-4 divide-y divide-[#2F2E28] border border-[#2F2E28] bg-[#121210]">
                        {verdicts.map((result, idx) => {
                            const rowKey = `${result.query}-${idx}`;
                            const isExpanded = expandedQueries[rowKey] ?? result.paths.length <= 2;

                            return (
                                <div key={rowKey} className="p-3.5">
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div className="flex min-w-0 items-start gap-3">
                                            <ItemIcon
                                                src={result.item?.image_url}
                                                alt={result.item?.name ?? result.query}
                                                rarity={result.item?.rarity}
                                                size="md"
                                                isWeapon={result.item?.is_weapon}
                                            />
                                            <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <ActionBadge action={result.verdict} />
                                                    {result.item ? (
                                                        <Link
                                                            href={`/items/${result.item.slug}`}
                                                            className="font-display text-lg font-bold tracking-wide uppercase text-[#F4EDE0] hover:text-[#FFBC13] hover:underline"
                                                        >
                                                            {result.item.name}
                                                        </Link>
                                                    ) : (
                                                        <span className="font-display text-lg font-bold uppercase text-[#E62E2D]">
                                                            {result.query} // UNMATCHED
                                                        </span>
                                                    )}
                                                    {result.item && <RarityBadge rarity={result.item.rarity} compact />}
                                                </div>
                                                <p className="mt-1 text-sm text-[#ECE2D0]/90">{result.reason}</p>
                                                {result.excluded_reason && (
                                                    <p className="mt-1 font-mono text-[11px] uppercase text-[#E62E2D]">
                                                        EXCL.NOTE: {result.excluded_reason}
                                                    </p>
                                                )}
                                                {result.recycle_vs_salvage_note && (
                                                    <p className="mt-1.5 border-l-2 border-[#00A9E0] bg-[#181815] px-2.5 py-1 font-mono text-[11px] text-[#ECE2D0]">
                                                        {result.recycle_vs_salvage_note}
                                                    </p>
                                                )}
                                                {result.item && result.item.locations.length > 0 && (
                                                    <div className="mt-2 flex flex-wrap gap-1">
                                                        {result.item.locations.map((loc) => (
                                                            <LocationPill key={loc} location={loc} />
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {result.item && (
                                            <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs tabular-nums">
                                                <span className="border border-[#3E3D35] bg-[#181815] px-2.5 py-1 text-[#F4EDE0]">
                                                    STASH {result.have_qty}
                                                    {result.direct_needed_qty > 0
                                                        ? ` / REQ ${result.direct_needed_qty}`
                                                        : ''}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => quickAddToStash(result.item!.slug)}
                                                    className="border border-[#26BF57] bg-[#26BF57] px-2.5 py-1 font-bold text-[#0C0C0B] transition hover:bg-[#F4EDE0] hover:border-[#F4EDE0]"
                                                >
                                                    +1 STASH
                                                </button>
                                                {result.verdict !== 'excluded' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => quickExclude(result.item!.slug)}
                                                        className="border border-[#3E3D35] bg-[#181815] px-2.5 py-1 text-[#969184] transition hover:border-[#E62E2D] hover:text-[#E62E2D]"
                                                    >
                                                        EXCL
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    {(result.recycle_outputs.length > 0 || result.salvage_outputs.length > 0) && (
                                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                                            <div className="border border-[#2F2E28] border-l-2 border-l-[#00A9E0] bg-[#181815] p-2.5">
                                                <div className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#00A9E0]">
                                                    SPERANZA RECYCLE YIELD
                                                </div>
                                                {result.recycle_outputs.length === 0 ? (
                                                    <span className="font-mono text-[11px] text-[#6E6A60]">NONE</span>
                                                ) : (
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {result.recycle_outputs.map((out) => (
                                                            <Link
                                                                key={`rec-${out.item.slug}`}
                                                                href={`/items/${out.item.slug}`}
                                                                className={`inline-flex items-center gap-1 border px-2 py-0.5 font-mono text-[11px] tabular-nums ${
                                                                    out.is_needed_material
                                                                        ? 'border-[#FFBC13] bg-[#FFBC13] font-bold text-[#0C0C0B]'
                                                                        : 'border-[#3E3D35] bg-[#121210] text-[#ECE2D0]'
                                                                }`}
                                                            >
                                                                <span>{out.item.name}</span>
                                                                <span>×{out.output_qty}</span>
                                                            </Link>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>

                                            <div className="border border-[#2F2E28] border-l-2 border-l-[#F37021] bg-[#181815] p-2.5">
                                                <div className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#F37021]">
                                                    TOPSIDE SALVAGE YIELD
                                                </div>
                                                {result.salvage_outputs.length === 0 ? (
                                                    <span className="font-mono text-[11px] text-[#6E6A60]">NONE</span>
                                                ) : (
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {result.salvage_outputs.map((out) => (
                                                            <Link
                                                                key={`sal-${out.item.slug}`}
                                                                href={`/items/${out.item.slug}`}
                                                                className={`inline-flex items-center gap-1 border px-2 py-0.5 font-mono text-[11px] tabular-nums ${
                                                                    out.is_needed_material
                                                                        ? 'border-[#FFBC13] bg-[#FFBC13] font-bold text-[#0C0C0B]'
                                                                        : 'border-[#3E3D35] bg-[#121210] text-[#ECE2D0]'
                                                                }`}
                                                            >
                                                                <span>{out.item.name}</span>
                                                                <span>×{out.output_qty}</span>
                                                            </Link>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}

                                    {result.paths.length > 0 && (
                                        <div className="mt-3">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setExpandedQueries((prev) => ({
                                                        ...prev,
                                                        [rowKey]: !isExpanded,
                                                    }))
                                                }
                                                className="mb-2 inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#FFBC13] hover:underline"
                                            >
                                                <span>{isExpanded ? '[-]' : '[+]'}</span>
                                                <span>
                                                    {result.paths.length} CRAFT / SALVAGE CHAIN
                                                    {result.paths.length === 1 ? '' : 'S'}
                                                </span>
                                            </button>
                                            {isExpanded && <LootPathList paths={result.paths} />}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </section>
    );
}
