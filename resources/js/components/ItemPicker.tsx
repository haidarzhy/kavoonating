import { useEffect, useRef, useState } from 'react';
import { RarityBadge } from '@/components/Badges';
import { ItemIcon } from '@/components/ItemIcon';
import type { ItemSummary } from '@/types/arc';

interface ItemPickerProps {
    placeholder?: string;
    selected?: ItemSummary | null;
    onSelect: (item: ItemSummary) => void;
    onClear?: () => void;
    clearOnSelect?: boolean;
    weaponsOnly?: boolean;
    className?: string;
    id?: string;
}

interface ApiItemsResponse {
    items: ItemSummary[];
}

export function ItemPicker({
    placeholder = 'SEARCH ITEM, MATERIAL, OR WEAPON...',
    selected = null,
    onSelect,
    onClear,
    clearOnSelect = false,
    weaponsOnly = false,
    className = '',
    id,
}: ItemPickerProps) {
    const [query, setQuery] = useState(selected ? selected.name : '');
    const [results, setResults] = useState<ItemSummary[]>([]);
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [activeIndex, setActiveIndex] = useState(0);
    const containerRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!clearOnSelect) {
            setQuery(selected ? selected.name : '');
        }
    }, [selected, clearOnSelect]);

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        const trimmed = query.trim();
        if (!open || trimmed.length === 0) {
            setResults([]);
            setLoading(false);
            return;
        }

        if (selected && trimmed === selected.name && !clearOnSelect) {
            return;
        }

        const controller = new AbortController();
        const timer = window.setTimeout(() => {
            setLoading(true);
            const params = new URLSearchParams({
                q: trimmed,
                limit: '12',
            });
            if (weaponsOnly) {
                params.set('weapons_only', 'true');
            }

            void fetch(`/api/items?${params.toString()}`, {
                headers: { Accept: 'application/json' },
                signal: controller.signal,
            })
                .then(async (response) => {
                    if (!response.ok) {
                        return { items: [] } as ApiItemsResponse;
                    }
                    return (await response.json()) as ApiItemsResponse;
                })
                .then((payload) => {
                    setResults(payload.items ?? []);
                    setActiveIndex(0);
                    setLoading(false);
                })
                .catch((err: unknown) => {
                    if (err instanceof DOMException && err.name === 'AbortError') {
                        return;
                    }
                    setLoading(false);
                });
        }, 140);

        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [query, open, weaponsOnly, selected, clearOnSelect]);

    function chooseItem(item: ItemSummary) {
        onSelect(item);
        if (clearOnSelect) {
            setQuery('');
            setResults([]);
        } else {
            setQuery(item.name);
        }
        setOpen(false);
    }

    return (
        <div ref={containerRef} className={`relative ${className}`}>
            <div className="relative flex items-center">
                {selected && !clearOnSelect && (
                    <div className="pointer-events-none absolute left-2 flex items-center">
                        <ItemIcon
                            src={selected.image_url}
                            alt={selected.name}
                            rarity={selected.rarity}
                            size="xs"
                            isWeapon={selected.is_weapon}
                        />
                    </div>
                )}
                <input
                    id={id}
                    type="text"
                    value={query}
                    autoComplete="off"
                    placeholder={placeholder}
                    onFocus={() => setOpen(true)}
                    onChange={(event) => {
                        setQuery(event.target.value);
                        setOpen(true);
                        if (selected && onClear && event.target.value !== selected.name) {
                            onClear();
                        }
                    }}
                    onKeyDown={(event) => {
                        if (!open || results.length === 0) {
                            return;
                        }
                        if (event.key === 'ArrowDown') {
                            event.preventDefault();
                            setActiveIndex((prev) => (prev + 1) % results.length);
                        } else if (event.key === 'ArrowUp') {
                            event.preventDefault();
                            setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
                        } else if (event.key === 'Enter') {
                            event.preventDefault();
                            const chosen = results[activeIndex];
                            if (chosen) {
                                chooseItem(chosen);
                            }
                        } else if (event.key === 'Escape') {
                            setOpen(false);
                        }
                    }}
                    className={`w-full border border-[#3E3D35] bg-[#0C0C0B] py-2 pr-8 font-mono text-xs text-[#F4EDE0] placeholder:text-[#6E6A60] focus:border-[#FFBC13] focus:outline-none ${
                        selected && !clearOnSelect ? 'pl-11' : 'pl-3'
                    }`}
                />
                {(query.length > 0 || selected) && (
                    <button
                        type="button"
                        onClick={() => {
                            setQuery('');
                            setResults([]);
                            onClear?.();
                        }}
                        aria-label="Clear search"
                        className="absolute right-2 px-1.5 py-0.5 font-mono text-xs text-[#969184] transition hover:bg-[#1F1F1B] hover:text-[#F4EDE0]"
                    >
                        ×
                    </button>
                )}
            </div>

            {open && query.trim().length > 0 && (
                <div className="absolute z-40 mt-1 max-h-80 w-full overflow-y-auto border border-[#ECE2D0]/40 bg-[#121210]">
                    {loading ? (
                        <div className="px-3 py-2.5 font-mono text-[11px] uppercase tracking-wider text-[#969184]">
                            SCANNING CATALOG...
                        </div>
                    ) : results.length === 0 ? (
                        <div className="px-3 py-2.5 font-mono text-[11px] text-[#969184]">
                            NO MATCH FOR <span className="text-[#F4EDE0]">&quot;{query.trim()}&quot;</span>
                        </div>
                    ) : (
                        <ul className="divide-y divide-[#2F2E28]">
                            {results.map((item, idx) => (
                                <li key={item.slug}>
                                    <button
                                        type="button"
                                        onMouseEnter={() => setActiveIndex(idx)}
                                        onClick={() => chooseItem(item)}
                                        className={`flex w-full items-center gap-3 px-3 py-2 text-left transition ${
                                            idx === activeIndex ? 'bg-[#2A2925]' : 'hover:bg-[#1F1F1B]'
                                        }`}
                                    >
                                        <ItemIcon
                                            src={item.image_url}
                                            alt={item.name}
                                            rarity={item.rarity}
                                            size="xs"
                                            isWeapon={item.is_weapon}
                                        />
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-2">
                                                <span className="truncate text-sm font-semibold text-[#F4EDE0]">
                                                    {item.name}
                                                </span>
                                                {item.is_weapon && (
                                                    <span className="bg-[#FFBC13] px-1 py-0.5 font-mono text-[9px] font-bold uppercase text-[#0C0C0B]">
                                                        ARMS
                                                    </span>
                                                )}
                                            </div>
                                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase text-[#969184]">
                                                <span>{item.item_type}</span>
                                                {item.locations.length > 0 && (
                                                    <span className="text-[#6E6A60]">
                                                        // {item.locations.slice(0, 3).join(', ')}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <RarityBadge rarity={item.rarity} compact />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}
        </div>
    );
}
