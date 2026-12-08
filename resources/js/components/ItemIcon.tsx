import { useState } from 'react';
import { getRarityStyle } from '@/types/arc';

interface ItemIconProps {
    src?: string | null;
    alt: string;
    rarity?: string | null;
    size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
    className?: string;
    isWeapon?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<ItemIconProps['size']>, string> = {
    xs: 'h-7 w-7 rounded-md p-0.5',
    sm: 'h-10 w-10 rounded-lg p-1',
    md: 'h-12 w-12 rounded-lg p-1.5',
    lg: 'h-16 w-16 rounded-xl p-2',
    xl: 'h-24 w-24 rounded-2xl p-2.5',
};

export function ItemIcon({ src, alt, rarity, size = 'md', className = '', isWeapon = false }: ItemIconProps) {
    const [failed, setFailed] = useState(false);
    const rarityStyle = getRarityStyle(rarity);

    const initials = alt
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word[0]?.toUpperCase() ?? '')
        .join('');

    return (
        <div
            className={`relative flex shrink-0 items-center justify-center overflow-hidden border bg-[#17161B] ${SIZE_CLASSES[size]} ${className}`}
            style={{
                borderColor: `${rarityStyle.color}66`,
                boxShadow: `inset 0 0 18px ${rarityStyle.color}22`,
            }}
        >
            <div
                className="pointer-events-none absolute inset-y-0 left-0 w-1"
                style={{ backgroundColor: rarityStyle.color }}
            />
            {src && !failed ? (
                <img
                    src={src}
                    alt={alt}
                    loading="lazy"
                    onError={() => setFailed(true)}
                    className={`h-full w-full ${isWeapon ? 'object-contain scale-105' : 'object-contain'}`}
                />
            ) : (
                <span className="font-mono text-xs font-semibold tracking-wider text-[#A89FB5]">
                    {initials || 'AR'}
                </span>
            )}
        </div>
    );
}
