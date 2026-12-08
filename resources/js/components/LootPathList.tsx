import { Link } from '@inertiajs/react';
import { ItemIcon } from '@/components/ItemIcon';
import type { LootPath, LootPathStep } from '@/types/arc';

function stepBadgeMeta(step: LootPathStep): { label: string; classes: string } {
    if (step.kind === 'recycle') {
        return {
            label: 'Recycle · Speranza',
            classes: 'border-[#00A9F2]/45 bg-[#00A9F2]/15 text-[#5CD0FF]',
        };
    }
    if (step.kind === 'salvage') {
        return {
            label: 'Salvage · Topside',
            classes: 'border-[#26BF57]/45 bg-[#26BF57]/15 text-[#5EE089]',
        };
    }
    return {
        label: step.station ? `Craft · ${step.station}` : 'Craft',
        classes: 'border-[#CC3099]/45 bg-[#CC3099]/18 text-[#F58CD0]',
    };
}

export function LootPathList({ paths, maxVisible = 6 }: { paths: LootPath[]; maxVisible?: number }) {
    if (paths.length === 0) {
        return null;
    }

    const visiblePaths = paths.slice(0, maxVisible);

    return (
        <div className="space-y-2.5">
            {visiblePaths.map((path, pathIdx) => (
                <div
                    key={`${path.target_slug}-${pathIdx}`}
                    className="rounded-xl border border-[#352F42] bg-[#16131D] p-3"
                >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[10px] uppercase tracking-wider text-[#A89FB5]">
                                {path.hop_count === 0 ? 'Direct Target' : `${path.hop_count}-Hop Chain`}
                            </span>
                            <span className="text-[#352F42]">•</span>
                            <Link
                                href={`/items/${path.target_slug}`}
                                className="text-xs font-semibold text-[#FFBC13] hover:underline"
                            >
                                Target: {path.target_name}
                            </Link>
                            {path.net_yield_per_source > 0 && (
                                <span className="rounded bg-[#262230] px-1.5 py-0.5 font-mono text-[10px] text-[#ECE2D0]/85">
                                    yield{' '}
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
                                        className="rounded border border-[#FFBC13]/30 bg-[#FFBC13]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#FFD15C]"
                                    >
                                        {label}
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>

                    {path.steps.length === 0 ? (
                        <p className="text-xs text-[#A89FB5]">{path.summary}</p>
                    ) : (
                        <div className="flex flex-wrap items-center gap-2">
                            {path.steps.map((step, stepIdx) => {
                                const badge = stepBadgeMeta(step);
                                return (
                                    <div
                                        key={`${step.from_slug}-${step.to_slug}-${stepIdx}`}
                                        className="flex flex-wrap items-center gap-2"
                                    >
                                        {stepIdx === 0 && (
                                            <Link
                                                href={`/items/${step.from_slug}`}
                                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#352F42] bg-[#1E1B24] px-2 py-1 text-xs transition hover:border-[#FFBC13]/50"
                                            >
                                                <ItemIcon src={step.from_image_url} alt={step.from_name} size="xs" />
                                                <span className="font-medium text-[#ECE2D0]">{step.from_name}</span>
                                                <span className="font-mono text-[11px] text-[#A89FB5]">
                                                    ×{step.input_qty}
                                                </span>
                                            </Link>
                                        )}

                                        <div className="flex items-center gap-1">
                                            <span className="font-mono text-xs text-[#A89FB5]">→</span>
                                            <span
                                                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide ${badge.classes}`}
                                            >
                                                {badge.label}
                                                {step.require_blueprint && (
                                                    <span className="rounded bg-[#FFBC13]/25 px-1 text-[9px] text-[#FFD15C]">
                                                        BP
                                                    </span>
                                                )}
                                            </span>
                                            <span className="font-mono text-xs text-[#A89FB5]">→</span>
                                        </div>

                                        <Link
                                            href={`/items/${step.to_slug}`}
                                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#352F42] bg-[#1E1B24] px-2 py-1 text-xs transition hover:border-[#FFBC13]/50"
                                        >
                                            <ItemIcon src={step.to_image_url} alt={step.to_name} size="xs" />
                                            <span className="font-medium text-[#ECE2D0]">{step.to_name}</span>
                                            <span className="font-mono text-[11px] text-[#FFBC13]">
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
                <p className="font-mono text-[11px] text-[#A89FB5]">
                    + {paths.length - maxVisible} more path{paths.length - maxVisible === 1 ? '' : 's'} available on
                    item detail page.
                </p>
            )}
        </div>
    );
}
