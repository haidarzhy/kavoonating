import {
    ACTION_META,
    type SquadSettings,
    type TopsideAction,
    categoryLabel,
    getRarityStyle,
    ownerDisplayName,
    priorityStyle,
} from '@/types/arc';

export function RarityBadge({ rarity, compact = false }: { rarity: string; compact?: boolean }) {
    const style = getRarityStyle(rarity);
    return (
        <span
            className={`inline-flex items-center gap-1.5 border border-[#2F2E28] bg-[#121210] font-mono font-semibold uppercase tracking-wider ${
                compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
            } ${style.text}`}
        >
            <span className="h-2 w-1 shrink-0" style={{ backgroundColor: style.color }} />
            {style.label}
        </span>
    );
}

export function ActionBadge({ action, compact = false }: { action: TopsideAction; compact?: boolean }) {
    const meta = ACTION_META[action] ?? ACTION_META.safe_to_skip;
    return (
        <span
            className={`inline-flex items-center border font-mono font-bold uppercase tracking-wider ${
                compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
            } ${meta.classes}`}
        >
            {meta.label}
        </span>
    );
}

export function LocationPill({ location }: { location: string }) {
    return (
        <span className="inline-flex items-center border border-[#2F2E28] bg-[#121210] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#969184]">
            {location}
        </span>
    );
}

export function PriorityBadge({ priority }: { priority: string }) {
    return (
        <span
            className={`inline-flex items-center border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${priorityStyle(priority)}`}
        >
            {priority}
        </span>
    );
}

export function CategoryBadge({ category }: { category: string }) {
    return (
        <span className="inline-flex items-center border border-[#3E3D35] bg-[#1F1F1B] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#ECE2D0]">
            {categoryLabel(category)}
        </span>
    );
}

export function OwnerBadge({ owner, settings }: { owner: string; settings?: SquadSettings }) {
    return (
        <span className="inline-flex items-center border border-[#3E3D35] bg-[#0C0C0B] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#FFBC13]">
            {ownerDisplayName(owner, settings)}
        </span>
    );
}
