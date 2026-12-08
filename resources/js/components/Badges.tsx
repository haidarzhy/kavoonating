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
            className={`inline-flex items-center gap-1.5 rounded border font-mono uppercase tracking-wider ${
                compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
            } ${style.bg} ${style.border} ${style.text}`}
        >
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: style.color }} />
            {style.label}
        </span>
    );
}

export function ActionBadge({ action, compact = false }: { action: TopsideAction; compact?: boolean }) {
    const meta = ACTION_META[action] ?? ACTION_META.safe_to_skip;
    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded border font-mono font-semibold uppercase tracking-wider ${
                compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
            } ${meta.bg} ${meta.border} ${meta.text}`}
        >
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.accent }} />
            {meta.label}
        </span>
    );
}

export function LocationPill({ location }: { location: string }) {
    return (
        <span className="inline-flex items-center rounded border border-[#352F42] bg-[#17161B] px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#A89FB5]">
            {location}
        </span>
    );
}

export function PriorityBadge({ priority }: { priority: string }) {
    return (
        <span
            className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${priorityStyle(priority)}`}
        >
            {priority}
        </span>
    );
}

export function CategoryBadge({ category }: { category: string }) {
    return (
        <span className="inline-flex items-center rounded border border-[#352F42] bg-[#262230] px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#ECE2D0]/85">
            {categoryLabel(category)}
        </span>
    );
}

export function OwnerBadge({ owner, settings }: { owner: string; settings?: SquadSettings }) {
    return (
        <span className="inline-flex items-center rounded border border-[#FFBC13]/25 bg-[#FFBC13]/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#FFD15C]">
            {ownerDisplayName(owner, settings)}
        </span>
    );
}
