import { Link, router, usePage } from '@inertiajs/react';
import { ItemIcon } from '@/components/ItemIcon';
import { AppLayout } from '@/layouts/AppLayout';
import {
    type BomLeaf,
    type BomMode,
    type BomNode,
    type RecipeTree as RecipeTreeData,
    type SharedPageProps,
    alternativeText,
    ownerDisplayName,
} from '@/types/arc';

interface RecipeTreeProps {
    trees: RecipeTreeData[];
    shoppingList: BomLeaf[];
    selectedGoalId: number | null;
}

const MODE_STYLE: Record<BomMode, { label: string; color: string }> = {
    goal: { label: 'goal', color: '#F37021' },
    craft: { label: 'craft', color: '#F37021' },
    loot: { label: 'topside loot', color: '#FFBC13' },
    stash: { label: 'in stash', color: '#26BF57' },
    excluded: { label: 'marked not needed', color: '#6E6A60' },
    cycle: { label: 'loop cut', color: '#E62E2D' },
};

export default function RecipeTree({ trees, shoppingList, selectedGoalId }: RecipeTreeProps) {
    const { squadSettings } = usePage<SharedPageProps>().props;
    const tree = trees.find((t) => t.goal_id === selectedGoalId) ?? trees[0];

    function selectGoal(goalId: number | null) {
        router.get('/recipe-tree', goalId ? { goal: goalId } : {}, { preserveScroll: true, preserveState: true });
    }

    return (
        <AppLayout title="Recipe Tree">
            <div className="space-y-5">
                <section className="flex flex-wrap items-end gap-3">
                    <div className="mr-4">
                        <div className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#FFBC13]">
                            Full bill of materials
                        </div>
                        <h1 className="font-display text-4xl font-extrabold uppercase leading-none tracking-[0.04em] text-[#F4EDE0] sm:text-5xl">
                            Recipe tree
                        </h1>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {trees.map((t) => {
                            const active = t.goal_id === tree?.goal_id;
                            return (
                                <button
                                    key={t.goal_id ?? t.label}
                                    type="button"
                                    onClick={() => selectGoal(t.goal_id)}
                                    className={`border px-3 py-2 font-mono text-xs uppercase tracking-wider transition ${
                                        active
                                            ? 'border-[#F37021] bg-[#1F1F1B] text-[#F4EDE0]'
                                            : 'border-[#2F2E28] text-[#969184] hover:border-[#ECE2D0]/60 hover:text-[#F4EDE0]'
                                    }`}
                                >
                                    {t.label}
                                </button>
                            );
                        })}
                    </div>
                </section>

                {!tree ? (
                    <section className="arc-frame p-8 text-center">
                        <p className="text-[#969184]">No active goals yet.</p>
                        <Link
                            href="/needs"
                            className="mt-4 inline-block bg-[#F37021] px-4 py-2.5 font-display text-sm font-extrabold uppercase tracking-[0.08em] text-[#0C0C0B]"
                        >
                            Track a need
                        </Link>
                    </section>
                ) : (
                    <div className="flex flex-wrap items-start gap-5">
                        <section className="arc-frame min-w-0 flex-[999_1_640px] overflow-hidden">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2F2E28] bg-[#121210] px-4 py-3">
                                <div className="font-mono text-xs text-[#969184]">
                                    {tree.label} · {ownerDisplayName(tree.owner, squadSettings)} · {tree.craft_steps}{' '}
                                    crafts · {tree.total_to_collect} units to loot · stash applied
                                </div>
                                <div className="flex flex-wrap gap-3 font-mono text-[11px] text-[#969184]">
                                    {(['craft', 'loot', 'stash'] as BomMode[]).map((mode) => (
                                        <span key={mode} className="flex items-center gap-1.5">
                                            <span
                                                className="h-2 w-2"
                                                style={{ backgroundColor: MODE_STYLE[mode].color }}
                                            />
                                            {MODE_STYLE[mode].label}
                                        </span>
                                    ))}
                                    <span className="flex items-center gap-1.5">
                                        <span className="h-2 w-2 bg-[#00A9E0]" />
                                        recycle / salvage option
                                    </span>
                                </div>
                            </div>
                            <ol className="py-1">
                                {tree.nodes.map((node, index) => (
                                    <TreeRow key={index} node={node} />
                                ))}
                            </ol>
                            {tree.cycles_cut > 0 && (
                                <p className="border-t border-[#2F2E28] px-4 py-2 font-mono text-[11px] text-[#E62E2D]">
                                    {tree.cycles_cut} recipe loop{tree.cycles_cut === 1 ? '' : 's'} cut: an item that
                                    needs itself further down is treated as loot.
                                </p>
                            )}
                        </section>

                        <aside className="flex flex-[1_1_340px] flex-col gap-5">
                            <LeafList title="Collect topside for this goal" leaves={tree.leaves} />
                            <LeafList title="Whole duo shopping list" leaves={shoppingList} compact />
                        </aside>
                    </div>
                )}
            </div>
        </AppLayout>
    );
}

function TreeRow({ node }: { node: BomNode }) {
    const style = MODE_STYLE[node.mode];
    const alt = node.mode === 'loot' || node.mode === 'craft' ? alternativeText(node.alternatives) : '';
    const content = (
        <>
            <span
                className="w-[3px] self-stretch"
                style={{ backgroundColor: style.color, opacity: node.depth ? 0.6 : 1 }}
            />
            <ItemIcon
                src={node.image_url}
                alt={node.label}
                rarity={node.item?.rarity}
                size="sm"
                isWeapon={node.item?.is_weapon}
            />
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-2">
                    <span className="font-semibold text-[#F4EDE0]">{node.label}</span>
                    <span
                        className="border px-1.5 py-px font-mono text-[10px] uppercase tracking-wider"
                        style={{ borderColor: style.color, color: style.color }}
                    >
                        {style.label}
                    </span>
                    {node.require_blueprint && (
                        <span className="font-mono text-[10px] uppercase tracking-wider text-[#CC3099]">blueprint</span>
                    )}
                </div>
                {alt && <div className="text-xs text-[#00A9E0]">or {alt}</div>}
            </div>
            <div className="hidden text-right font-mono text-xs text-[#969184] sm:block">
                {node.station}
                {node.from_stash > 0 && <div className="text-[#26BF57]">stash covers {node.from_stash}</div>}
            </div>
            <div className="min-w-14 text-right font-display text-2xl font-bold text-[#F4EDE0]">
                ×{node.required_qty}
            </div>
        </>
    );

    return (
        <li
            className={`border-b border-[#1A1A17] ${node.depth === 0 ? 'bg-[#181815]' : ''}`}
            style={{ paddingLeft: 16 + node.depth * 28 }}
        >
            {node.item ? (
                <Link
                    href={`/items/${node.item.slug}`}
                    className="flex items-center gap-3 py-1.5 pr-4 hover:bg-[#1F1F1B]"
                >
                    {content}
                </Link>
            ) : (
                <div className="flex items-center gap-3 py-1.5 pr-4">{content}</div>
            )}
        </li>
    );
}

function LeafList({ title, leaves, compact = false }: { title: string; leaves: BomLeaf[]; compact?: boolean }) {
    return (
        <section className="arc-frame overflow-hidden">
            <h2 className="border-b border-[#2F2E28] bg-[#121210] px-4 py-3 font-display text-xl font-bold uppercase tracking-[0.04em] text-[#F4EDE0]">
                {title}
            </h2>
            {leaves.length === 0 ? (
                <p className="px-4 py-4 text-sm text-[#969184]">The stash already covers everything.</p>
            ) : (
                <ul className={compact ? 'max-h-[420px] overflow-auto' : ''}>
                    {leaves.map((leaf) => (
                        <li key={leaf.item.slug} className="border-b border-[#1F1F1B]">
                            <Link
                                href={`/maps?item=${encodeURIComponent(leaf.item.slug)}`}
                                className="flex items-center gap-3 px-4 py-2 hover:bg-[#1F1F1B]"
                            >
                                <ItemIcon
                                    src={leaf.item.image_url}
                                    alt={leaf.item.name}
                                    rarity={leaf.item.rarity}
                                    size="xs"
                                />
                                <div className="min-w-0 flex-1">
                                    <div className="text-sm font-semibold text-[#F4EDE0]">{leaf.item.name}</div>
                                    <div className="truncate text-xs text-[#969184]">
                                        {leaf.item.locations.length
                                            ? `${leaf.item.locations.join(', ')} zones`
                                            : 'ARC drops, quests or traders'}
                                        {leaf.alternatives.length > 0 &&
                                            ` · or ${alternativeText(leaf.alternatives, 1)}`}
                                    </div>
                                </div>
                                <div className="font-display text-xl font-bold text-[#FFBC13]">×{leaf.to_collect}</div>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
