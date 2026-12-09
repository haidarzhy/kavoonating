import { useState } from 'react';
import { getRarityStyle } from '@/types/arc';

interface ItemIconProps {
    src?: string | null;
    alt: string;
    rarity?: string | null;
    size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
    className?: string;
    isWeapon?: boolean;
    qtyBadge?: number | null;
    zoneCode?: string | null;
}

const SIZE_CLASSES: Record<NonNullable<ItemIconProps['size']>, string> = {
    xs: 'h-7 w-7 p-0.5',
    sm: 'h-10 w-10 p-1',
    md: 'h-12 w-12 p-1.5',
    lg: 'h-16 w-16 p-2',
    xl: 'h-24 w-24 p-2.5',
};

export function ItemIcon({
    src,
    alt,
    rarity,
    size = 'md',
    className = '',
    isWeapon = false,
    qtyBadge = null,
    zoneCode = null,
}: ItemIconProps) {
    const [failed, setFailed] = useState(false);
    const rarityStyle = getRarityStyle(rarity);

    const initials = alt
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word[0]?.toUpperCase() ?? '')
        .join('');

    const validSrc = src && src.trim().length > 0 ? src.trim() : null;

    return (
        <div
            className={`arc-slot relative flex shrink-0 items-center justify-center overflow-hidden ${SIZE_CLASSES[size]} ${className}`}
        >
            {/* Solid bottom rarity edge bar (authentic in-game ARC Raiders tile accent) */}
            <div
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px]"
                style={{ backgroundColor: rarityStyle.color }}
            />
            {/* Top-right rarity index tick */}
            <div
                className="pointer-events-none absolute top-0 right-0 h-1.5 w-1.5"
                style={{ backgroundColor: rarityStyle.color }}
            />

            {zoneCode && (
                <span className="pointer-events-none absolute top-0.5 left-0.5 bg-[#0C0C0B]/90 px-1 py-0.5 font-mono text-[8px] font-bold leading-none uppercase tracking-wider text-[#969184]">
                    {zoneCode}
                </span>
            )}

            {validSrc && !failed ? (
                <img
                    src={validSrc}
                    alt={alt}
                    loading="lazy"
                    onError={() => setFailed(true)}
                    className={`h-full w-full ${isWeapon ? 'scale-105 object-contain' : 'object-contain'}`}
                />
            ) : (
                <span className="font-mono text-[11px] font-bold tracking-wider text-[#969184]">
                    {initials || 'AR'}
                </span>
            )}

            {qtyBadge !== null && qtyBadge > 0 && (
                <span className="pointer-events-none absolute right-0.5 bottom-1 bg-[#0C0C0B]/95 px-1 py-0.5 font-mono text-[10px] font-bold leading-none text-[#F4EDE0] tabular-nums">
                    x{qtyBadge}
                </span>
            )}
        </div>
    );
}
