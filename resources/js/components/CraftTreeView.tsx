import { Link } from '@inertiajs/react';
import { useState } from 'react';
import { ItemIcon } from '@/components/ItemIcon';
import { RarityBadge } from '@/components/Badges';
import type { CraftTreeNode } from '@/types/arc';

interface CraftTreeViewProps {
    node: CraftTreeNode;
    depth?: number;
}

export function CraftTreeView({ node, depth = 0 }: CraftTreeViewProps) {
    const [collapsed, setCollapsed] = useState(depth >= 2);
    const hasRecipes = node.recipes.length > 0;
    const isCovered = node.have_qty >= node.qty_needed;

    return (
        <div className={depth > 0 ? 'ml-4 border-l border-[#352F42] pl-4 sm:ml-6 sm:pl-5' : ''}>
            <div
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 ${
                    node.excluded
                        ? 'border-[#E53935]/40 bg-[#E53935]/10'
                        : isCovered
                          ? 'border-[#26BF57]/35 bg-[#26BF57]/8'
                          : 'border-[#352F42] bg-[#1A1722]'
                }`}
            >
                <div className="flex min-w-0 items-center gap-3">
                    {hasRecipes ? (
                        <button
                            type="button"
                            onClick={() => setCollapsed((prev) => !prev)}
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[#352F42] bg-[#262230] font-mono text-xs text-[#ECE2D0] transition hover:border-[#FFBC13]"
                            aria-label={collapsed ? 'Expand recipes' : 'Collapse recipes'}
                        >
                            {collapsed ? '+' : '−'}
                        </button>
                    ) : (
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center font-mono text-[10px] text-[#A89FB5]/60">
                            ●
                        </span>
                    )}

                    <ItemIcon
                        src={node.item.image_url}
                        alt={node.item.name}
                        rarity={node.item.rarity}
                        size="sm"
                        isWeapon={node.item.is_weapon}
                    />

                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <Link
                                href={`/items/${node.item.slug}`}
                                className="truncate text-sm font-semibold text-[#ECE2D0] hover:text-[#FFBC13] hover:underline"
                            >
                                {node.item.name}
                            </Link>
                            <RarityBadge rarity={node.item.rarity} compact />
                            {node.excluded && (
                                <span className="rounded border border-[#E53935]/50 bg-[#E53935]/15 px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#FF8A80]">
                                    Excluded
                                </span>
                            )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#A89FB5]">
                            <span>{node.item.item_type}</span>
                            {node.item.locations.length > 0 && (
                                <span className="font-mono text-[10px] text-[#A89FB5]/75">
                                    Zones: {node.item.locations.slice(0, 3).join(', ')}
                                </span>
                            )}
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-2 font-mono text-xs">
                    <span
                        className={`rounded-lg border px-2.5 py-1 ${
                            isCovered
                                ? 'border-[#26BF57]/45 bg-[#26BF57]/15 text-[#5EE089]'
                                : 'border-[#FFBC13]/35 bg-[#FFBC13]/10 text-[#FFD15C]'
                        }`}
                    >
                        Have {node.have_qty} / Need {node.qty_needed}
                    </span>
                </div>
            </div>

            {hasRecipes && !collapsed && (
                <div className="mt-2.5 space-y-3">
                    {node.recipes.map((recipe, idx) => (
                        <div key={recipe.recipe_id} className="rounded-xl border border-[#2D283A] bg-[#14101C]/80 p-3">
                            <div className="mb-2.5 flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-mono text-[10px] uppercase tracking-wider text-[#A89FB5]">
                                    Recipe {node.recipes.length > 1 ? `#${idx + 1}` : ''}
                                </span>
                                <span className="rounded border border-[#CC3099]/40 bg-[#CC3099]/15 px-2 py-0.5 font-mono text-[10px] text-[#F58CD0]">
                                    {recipe.station || 'Workbench'}
                                </span>
                                <span className="rounded bg-[#262230] px-2 py-0.5 font-mono text-[10px] text-[#ECE2D0]">
                                    Crafts ×{recipe.result_qty}
                                </span>
                                {recipe.require_blueprint && (
                                    <span className="rounded border border-[#FFBC13]/45 bg-[#FFBC13]/15 px-2 py-0.5 font-mono text-[10px] uppercase text-[#FFD15C]">
                                        Blueprint Required
                                    </span>
                                )}
                                {recipe.require_skill && (
                                    <span className="rounded border border-[#00A9F2]/40 bg-[#00A9F2]/15 px-2 py-0.5 font-mono text-[10px] text-[#5CD0FF]">
                                        Skill: {recipe.require_skill}
                                    </span>
                                )}
                            </div>
                            <div className="space-y-2">
                                {recipe.ingredients.map((ingredient) => (
                                    <CraftTreeView
                                        key={`${recipe.recipe_id}-${ingredient.item.slug}`}
                                        node={ingredient}
                                        depth={depth + 1}
                                    />
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
