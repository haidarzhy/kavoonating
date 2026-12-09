import { Link } from '@inertiajs/react';
import { useState } from 'react';
import { RarityBadge } from '@/components/Badges';
import { ItemIcon } from '@/components/ItemIcon';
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
        <div className={depth > 0 ? 'ml-4 border-l border-[#3E3D35] pl-4 sm:ml-6 sm:pl-5' : ''}>
            <div
                className={`flex flex-wrap items-center justify-between gap-3 border p-3 ${
                    node.excluded
                        ? 'border-[#E62E2D] bg-[#E62E2D]/10'
                        : isCovered
                          ? 'border-[#26BF57]/60 bg-[#181815]'
                          : 'border-[#2F2E28] bg-[#181815]'
                }`}
            >
                <div className="flex min-w-0 items-center gap-3">
                    {hasRecipes ? (
                        <button
                            type="button"
                            onClick={() => setCollapsed((prev) => !prev)}
                            className="flex h-6 w-6 shrink-0 items-center justify-center border border-[#3E3D35] bg-[#121210] font-mono text-xs font-bold text-[#F4EDE0] transition hover:border-[#FFBC13] hover:text-[#FFBC13]"
                            aria-label={collapsed ? 'Expand recipes' : 'Collapse recipes'}
                        >
                            {collapsed ? '+' : '−'}
                        </button>
                    ) : (
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center font-mono text-[10px] text-[#6E6A60]">
                            ▪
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
                                className="truncate text-sm font-bold text-[#F4EDE0] hover:text-[#FFBC13] hover:underline"
                            >
                                {node.item.name}
                            </Link>
                            <RarityBadge rarity={node.item.rarity} compact />
                            {node.excluded && (
                                <span className="border border-[#E62E2D] bg-[#0C0C0B] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#E62E2D]">
                                    EXCLUDED
                                </span>
                            )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase text-[#969184]">
                            <span>{node.item.item_type}</span>
                            {node.item.locations.length > 0 && (
                                <span className="text-[#6E6A60]">
                                    // ZONES: {node.item.locations.slice(0, 3).join(', ')}
                                </span>
                            )}
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                    <span
                        className={`border px-2.5 py-1 font-bold ${
                            isCovered
                                ? 'border-[#26BF57] bg-[#26BF57] text-[#0C0C0B]'
                                : 'border-[#3E3D35] bg-[#121210] text-[#FFBC13]'
                        }`}
                    >
                        {String(node.have_qty).padStart(2, '0')} / {String(node.qty_needed).padStart(2, '0')}
                    </span>
                </div>
            </div>

            {hasRecipes && !collapsed && (
                <div className="mt-2 space-y-2.5">
                    {node.recipes.map((recipe, idx) => (
                        <div key={recipe.recipe_id} className="border border-[#2F2E28] bg-[#121210] p-3">
                            <div className="mb-2.5 flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase">
                                <span className="text-[#969184]">
                                    RECIPE {node.recipes.length > 1 ? `0${idx + 1}` : '01'}
                                </span>
                                <span className="bg-[#26BF57] px-2 py-0.5 font-bold text-[#0C0C0B]">
                                    {recipe.station || 'WORKBENCH'}
                                </span>
                                <span className="border border-[#3E3D35] bg-[#181815] px-2 py-0.5 text-[#F4EDE0] tabular-nums">
                                    OUTPUT ×{recipe.result_qty}
                                </span>
                                {recipe.require_blueprint && (
                                    <span className="bg-[#FFBC13] px-2 py-0.5 font-bold text-[#0C0C0B]">
                                        BLUEPRINT REQ
                                    </span>
                                )}
                                {recipe.require_skill && (
                                    <span className="bg-[#00A9E0] px-2 py-0.5 font-bold text-[#0C0C0B]">
                                        SKILL: {recipe.require_skill}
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
