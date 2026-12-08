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
            setError('Type or pick at least one item found topside.');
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
                throw new Error(`Check failed (${response.status})`);
            }

            const data = (await response.json()) as TopsideCheckResponse;
            setVerdicts(data.verdicts ?? []);
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Unable to evaluate topside items.');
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
        <section className="tactical-panel rounded-2xl p-5">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                    <div className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-[#00A9F2]" />
                        <h2 className="font-display text-lg font-bold tracking-wide uppercase text-[#ECE2D0]">
                            Instant Topside Raid Checker
                        </h2>
                    </div>
                    <p className="mt-0.5 text-sm text-[#A89FB5]">
                        Found loot in a crate? Type or pick item names to get instant Keep / Speranza Recycle / Topside
                        Salvage verdicts with multi-hop paths.
                    </p>
                </div>
                {verdicts.length > 0 && (
                    <button
                        type="button"
                        onClick={() => {
                            setVerdicts([]);
                            setRawInput('');
                            setError(null);
                        }}
                        className="rounded-lg border border-[#352F42] bg-[#17161B] px-3 py-1.5 font-mono text-xs text-[#A89FB5] transition hover:border-[#FFBC13]/50 hover:text-[#ECE2D0]"
                    >
                        Clear Results
                    </button>
                )}
            </div>

            <div className="grid gap-3 lg:grid-cols-12">
                <div className="lg:col-span-5">
                    <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-[#A89FB5]">
                        Quick Pick from Catalog
                    </label>
                    <ItemPicker
                        clearOnSelect
                        placeholder="Search & click to add to raid check..."
                        onSelect={appendFromPicker}
                    />
                </div>

                <div className="lg:col-span-7">
                    <label
                        htmlFor="topside-checker-input"
                        className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-[#A89FB5]"
                    >
                        Items Found Topside (comma or newline separated)
                    </label>
                    <div className="flex flex-col gap-2 sm:flex-row">
                        <textarea
                            id="topside-checker-input"
                            rows={2}
                            value={rawInput}
                            onChange={(event) => setRawInput(event.target.value)}
                            onKeyDown={(event) => {
                                if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                                    event.preventDefault();
                                    void runCheck();
                                }
                            }}
                            placeholder="e.g. Dog Collar, Rusted Tools, Toaster, Mechanical Components"
                            className="min-h-[44px] flex-1 rounded-lg border border-[#352F42] bg-[#130918] px-3.5 py-2 text-sm text-[#ECE2D0] placeholder:text-[#A89FB5]/55 focus:border-[#FFBC13] focus:ring-1 focus:ring-[#FFBC13]/40 focus:outline-none"
                        />
                        <button
                            type="button"
                            disabled={loading}
                            onClick={() => void runCheck()}
                            className="inline-flex shrink-0 items-center justify-center rounded-lg bg-[#FFBC13] px-5 py-2.5 font-display text-sm font-bold tracking-wider uppercase text-[#130918] transition hover:bg-[#FFD15C] disabled:opacity-50"
                        >
                            {loading ? 'Scanning...' : 'Check Loot'}
                        </button>
                    </div>
                </div>
            </div>

            {error && (
                <div className="mt-3 rounded-lg border border-[#E53935]/50 bg-[#E53935]/15 px-3.5 py-2 text-xs text-[#FF8A80]">
                    {error}
                </div>
            )}

            {verdicts.length > 0 && (
                <div className="mt-5 space-y-3">
                    {verdicts.map((result, idx) => {
                        const rowKey = `${result.query}-${idx}`;
                        const isExpanded = expandedQueries[rowKey] ?? result.paths.length <= 2;

                        return (
                            <div key={rowKey} className="rounded-xl border border-[#352F42] bg-[#17161B] p-4">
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
                                                {result.item ? (
                                                    <Link
                                                        href={`/items/${result.item.slug}`}
                                                        className="text-base font-bold text-[#ECE2D0] hover:text-[#FFBC13] hover:underline"
                                                    >
                                                        {result.item.name}
                                                    </Link>
                                                ) : (
                                                    <span className="text-base font-bold text-[#FF8A80]">
                                                        {result.query} (Unmatched)
                                                    </span>
                                                )}
                                                <ActionBadge action={result.verdict} />
                                                {result.item && <RarityBadge rarity={result.item.rarity} compact />}
                                            </div>
                                            <p className="mt-1 text-sm text-[#ECE2D0]/90">{result.reason}</p>
                                            {result.excluded_reason && (
                                                <p className="mt-1 font-mono text-xs text-[#FF8A80]">
                                                    Exclusion note: {result.excluded_reason}
                                                </p>
                                            )}
                                            {result.recycle_vs_salvage_note && (
                                                <p className="mt-1.5 rounded-lg border border-[#00A9F2]/30 bg-[#00A9F2]/10 px-2.5 py-1.5 text-xs text-[#8AD9FF]">
                                                    {result.recycle_vs_salvage_note}
                                                </p>
                                            )}
                                            {result.item && result.item.locations.length > 0 && (
                                                <div className="mt-2 flex flex-wrap gap-1.5">
                                                    {result.item.locations.map((loc) => (
                                                        <LocationPill key={loc} location={loc} />
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {result.item && (
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="rounded-lg border border-[#352F42] bg-[#1E1B24] px-2.5 py-1 font-mono text-xs text-[#ECE2D0]">
                                                Have {result.have_qty}
                                                {result.direct_needed_qty > 0
                                                    ? ` / Need ${result.direct_needed_qty}`
                                                    : ''}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => quickAddToStash(result.item!.slug)}
                                                className="rounded-lg border border-[#26BF57]/45 bg-[#26BF57]/15 px-2.5 py-1 font-mono text-xs font-semibold text-[#5EE089] transition hover:bg-[#26BF57]/25"
                                            >
                                                +1 Stash
                                            </button>
                                            {result.verdict !== 'excluded' && (
                                                <button
                                                    type="button"
                                                    onClick={() => quickExclude(result.item!.slug)}
                                                    className="rounded-lg border border-[#352F42] bg-[#262230] px-2.5 py-1 font-mono text-xs text-[#A89FB5] transition hover:border-[#E53935]/50 hover:text-[#FF8A80]"
                                                >
                                                    Exclude
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {(result.recycle_outputs.length > 0 || result.salvage_outputs.length > 0) && (
                                    <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                                        <div className="rounded-lg border border-[#00A9F2]/25 bg-[#130918]/75 p-2.5">
                                            <div className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#5CD0FF]">
                                                Recycle in Speranza
                                            </div>
                                            {result.recycle_outputs.length === 0 ? (
                                                <span className="text-xs text-[#A89FB5]/70">
                                                    No Speranza recycle yield
                                                </span>
                                            ) : (
                                                <div className="flex flex-wrap gap-1.5">
                                                    {result.recycle_outputs.map((out) => (
                                                        <Link
                                                            key={`rec-${out.item.slug}`}
                                                            href={`/items/${out.item.slug}`}
                                                            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs ${
                                                                out.is_needed_material
                                                                    ? 'border-[#FFBC13]/50 bg-[#FFBC13]/15 text-[#FFD866]'
                                                                    : 'border-[#352F42] bg-[#1E1B24] text-[#ECE2D0]/85'
                                                            }`}
                                                        >
                                                            <span>{out.item.name}</span>
                                                            <span className="font-mono font-semibold">
                                                                ×{out.output_qty}
                                                            </span>
                                                        </Link>
                                                    ))}
                                                </div>
                                            )}
                                        </div>

                                        <div className="rounded-lg border border-[#26BF57]/25 bg-[#130918]/75 p-2.5">
                                            <div className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#5EE089]">
                                                Salvage Topside
                                            </div>
                                            {result.salvage_outputs.length === 0 ? (
                                                <span className="text-xs text-[#A89FB5]/70">
                                                    No topside salvage yield
                                                </span>
                                            ) : (
                                                <div className="flex flex-wrap gap-1.5">
                                                    {result.salvage_outputs.map((out) => (
                                                        <Link
                                                            key={`sal-${out.item.slug}`}
                                                            href={`/items/${out.item.slug}`}
                                                            className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs ${
                                                                out.is_needed_material
                                                                    ? 'border-[#FFBC13]/50 bg-[#FFBC13]/15 text-[#FFD866]'
                                                                    : 'border-[#352F42] bg-[#1E1B24] text-[#ECE2D0]/85'
                                                            }`}
                                                        >
                                                            <span>{out.item.name}</span>
                                                            <span className="font-mono font-semibold">
                                                                ×{out.output_qty}
                                                            </span>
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
                                            className="mb-2 inline-flex items-center gap-1.5 font-mono text-xs text-[#FFBC13] hover:underline"
                                        >
                                            <span>{isExpanded ? '▾' : '▸'}</span>
                                            <span>
                                                {result.paths.length} Multi-Level Path
                                                {result.paths.length === 1 ? '' : 's'} to Active Goals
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
        </section>
    );
}
