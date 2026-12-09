import { Link } from '@inertiajs/react';
import { ItemIcon } from '@/components/ItemIcon';
import type { LootPath, LootPathStep } from '@/types/arc';

function stepBadgeMeta(step: LootPathStep): { label: string; classes: string } {
    if (step.kind === 'recycle') {
        return {
            label: 'RECYCLE · SPERANZA',
            classes: 'bg-[#00A9E0] text-[#0C0C0B] border-[#00A9E0]',
        };
    }
    if (step.kind === 'salvage') {
        return {
            label: 'SALVAGE · TOPSIDE',
            classes: 'bg-[#F37021] text-[#0C0C0B] border-[#F37021]',
        };
    }
    return {
        label: step.station ? `CRAFT · ${step.station.toUpperCase()}` : 'CRAFT',
        classes: 'bg-[#26BF57] text-[#0C0C0B] border-[#26BF57]',
    };
}

export function LootPathList({ paths, maxVisible = 6 }: { paths: LootPath[]; maxVisible?: number }) {
    if (paths.length === 0) {
        return null;
    }

    const visiblePaths = paths.slice(0, maxVisible);

    return (
        <div className="space-y-2">
            {visiblePaths.map((path, pathIdx) => (
                <div key={`${path.target_slug}-${pathIdx}`} className="border border-[#2F2E28] bg-[#121210] p-3">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-[#25241F] pb-2">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-wider">
                            <span className="bg-[#1F1F1B] px-1.5 py-0.5 text-[#969184]">
                                {path.hop_count === 0 ? 'DIRECT' : `${path.hop_count}-HOP`}
                            </span>
                            <Link
                                href={`/items/${path.target_slug}`}
                                className="font-bold text-[#FFBC13] hover:underline"
                            >
                                TARGET: {path.target_name}
                            </Link>
                            {path.net_yield_per_source > 0 && (
                                <span className="text-[#969184] tabular-nums">
                                    YIELD{' '}
                                    {path.net_yield_per_source >= 1
                                        ? path.net_yield_per_source.toFixed(1).replace(/\.0$/, '')
                                        : path.net_yield_per_source.toFixed(2)}
                                    ×
                                </span>
                            )}
                        </div>
                        {path.goal_labels.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                                {path.goal_labels.slice(0, 3).map((label) => (
                                    <span
                                        key={label}
                                        className="border border-[#3E3D35] bg-[#181815] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#ECE2D0]"
                                    >
                                        {label}
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>

                    {path.steps.length === 0 ? (
                        <p className="font-mono text-xs text-[#969184]">{path.summary}</p>
                    ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                            {path.steps.map((step, stepIdx) => {
                                const badge = stepBadgeMeta(step);
                                return (
                                    <div
                                        key={`${step.from_slug}-${step.to_slug}-${stepIdx}`}
                                        className="flex flex-wrap items-center gap-1.5"
                                    >
                                        {stepIdx === 0 && (
                                            <Link
                                                href={`/items/${step.from_slug}`}
                                                className="inline-flex items-center gap-1.5 border border-[#2F2E28] bg-[#181815] px-2 py-1 text-xs transition hover:border-[#FFBC13]"
                                            >
                                                <ItemIcon src={step.from_image_url} alt={step.from_name} size="xs" />
                                                <span className="font-semibold text-[#F4EDE0]">{step.from_name}</span>
                                                <span className="font-mono text-[11px] text-[#969184] tabular-nums">
                                                    ×{step.input_qty}
                                                </span>
                                            </Link>
                                        )}

                                        <div className="flex items-center gap-1">
                                            <span className="font-mono text-xs text-[#6E6A60]">→</span>
                                            <span
                                                className={`inline-flex items-center gap-1 border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide ${badge.classes}`}
                                            >
                                                {badge.label}
                                                {step.require_blueprint && (
                                                    <span className="bg-[#0C0C0B] px-1 text-[9px] text-[#FFBC13]">
                                                        BP
                                                    </span>
                                                )}
                                            </span>
                                            <span className="font-mono text-xs text-[#6E6A60]">→</span>
                                        </div>

                                        <Link
                                            href={`/items/${step.to_slug}`}
                                            className="inline-flex items-center gap-1.5 border border-[#2F2E28] bg-[#181815] px-2 py-1 text-xs transition hover:border-[#FFBC13]"
                                        >
                                            <ItemIcon src={step.to_image_url} alt={step.to_name} size="xs" />
                                            <span className="font-semibold text-[#F4EDE0]">{step.to_name}</span>
                                            <span className="font-mono text-[11px] font-bold text-[#FFBC13] tabular-nums">
                                                ×{step.output_qty}
                                            </span>
                                        </Link>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            ))}
            {paths.length > maxVisible && (
                <p className="font-mono text-[11px] uppercase tracking-wider text-[#969184]">
                    + {paths.length - maxVisible} ADDITIONAL CHAIN{paths.length - maxVisible === 1 ? '' : 'S'} ON ITEM
                    DOSSIER
                </p>
            )}
        </div>
    );
}
