import { Link, router, useForm, usePage } from '@inertiajs/react';
import { type FormEvent, useMemo, useState } from 'react';
import { CategoryBadge, OwnerBadge, PriorityBadge, RarityBadge } from '@/components/Badges';
import { ItemIcon } from '@/components/ItemIcon';
import { ItemPicker } from '@/components/ItemPicker';
import { AppLayout } from '@/layouts/AppLayout';
import {
    ARC_ARTWORK,
    type ExcludedItemView,
    type GoalCategory,
    type GoalPriority,
    type ItemSummary,
    type NeedGoalView,
    type OwnerKey,
    type SharedPageProps,
    type WorkshopUpgradeView,
} from '@/types/arc';

interface NeedsProps {
    goals: NeedGoalView[];
    upgrades: WorkshopUpgradeView[];
    excluded: ExcludedItemView[];
    itemTypes: string[];
}

export default function Needs({ goals, upgrades, excluded }: NeedsProps) {
    const { squadSettings } = usePage<SharedPageProps>().props;
    const [selectedStationLevels, setSelectedStationLevels] = useState<Record<string, number>>({});
    const [goalOwner, setGoalOwner] = useState<OwnerKey>('shared');
    const [selectedGoalItem, setSelectedGoalItem] = useState<ItemSummary | null>(null);
    const [selectedExcludeItem, setSelectedExcludeItem] = useState<ItemSummary | null>(null);
    const [showCompleted, setShowCompleted] = useState(false);
    const [expandedGoalIds, setExpandedGoalIds] = useState<Record<number, boolean>>({});
    const [editingQty, setEditingQty] = useState<Record<number, string>>({});

    const goalForm = useForm<{
        goal_type: string;
        item_slug: string;
        quantity: number;
        category: GoalCategory;
        priority: GoalPriority;
        owner: OwnerKey;
        notes: string;
    }>({
        goal_type: 'item',
        item_slug: '',
        quantity: 1,
        category: 'play',
        priority: 'normal',
        owner: 'shared',
        notes: '',
    });

    const excludeForm = useForm<{
        item_slug: string;
        reason: string;
    }>({
        item_slug: '',
        reason: '',
    });

    const stationGroups = useMemo(() => {
        const map = new Map<string, WorkshopUpgradeView[]>();
        for (const upgrade of upgrades) {
            const list = map.get(upgrade.station) ?? [];
            list.push(upgrade);
            map.set(upgrade.station, list);
        }
        return Array.from(map.entries())
            .map(([station, levels]) => ({
                station,
                stationImageUrl: levels[0]?.station_image_url ?? '',
                levels: [...levels].sort((a, b) => a.level - b.level),
            }))
            .sort((a, b) => a.station.localeCompare(b.station));
    }, [upgrades]);

    const activeGoals = useMemo(() => goals.filter((g) => !g.completed), [goals]);
    const completedGoals = useMemo(() => goals.filter((g) => g.completed), [goals]);

    function submitItemGoal(event: FormEvent) {
        event.preventDefault();
        if (!goalForm.data.item_slug) {
            return;
        }
        goalForm.post('/needs', {
            preserveScroll: true,
            onSuccess: () => {
                setSelectedGoalItem(null);
                goalForm.reset('item_slug', 'notes');
                goalForm.setData('quantity', 1);
            },
        });
    }

    function submitExclude(event: FormEvent) {
        event.preventDefault();
        if (!excludeForm.data.item_slug) {
            return;
        }
        excludeForm.post('/excluded', {
            preserveScroll: true,
            onSuccess: () => {
                setSelectedExcludeItem(null);
                excludeForm.reset();
            },
        });
    }

    function trackUpgrade(upgradeId: number) {
        router.post(
            '/needs',
            {
                goal_type: 'upgrade',
                workshop_upgrade_id: upgradeId,
                category: 'upgrade',
                priority: 'high',
                owner: goalOwner,
            },
            { preserveScroll: true },
        );
    }

    function toggleGoalCompleted(goalId: number, completed: boolean) {
        router.patch(`/needs/${goalId}`, { completed }, { preserveScroll: true });
    }

    function updateGoalQty(goalId: number, nextQty: number) {
        if (Number.isNaN(nextQty) || nextQty < 1) {
            return;
        }
        router.patch(`/needs/${goalId}`, { quantity: nextQty }, { preserveScroll: true });
    }

    function deleteGoal(goalId: number) {
        router.delete(`/needs/${goalId}`, { preserveScroll: true });
    }

    function removeExcluded(excludedId: number) {
        router.delete(`/excluded/${excludedId}`, { preserveScroll: true });
    }

    return (
        <AppLayout title="Needs & Workshop Upgrades">
            <div className="space-y-6">
                {/* Section Hero */}
                <section className="relative overflow-hidden rounded-2xl border border-[#352F42] bg-[#1A1622]">
                    <img
                        src={ARC_ARTWORK.feature1}
                        alt="ARC Raiders Workshop Banner"
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#130918] via-[#130918]/90 to-[#130918]/65" />
                    <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 p-6">
                        <div>
                            <span className="font-mono text-[11px] uppercase tracking-widest text-[#FFBC13]">
                                Speranza Objectives &amp; Exclusions
                            </span>
                            <h1 className="mt-1 font-display text-3xl font-bold tracking-wide uppercase text-[#ECE2D0]">
                                Needs, Workshop Upgrades &amp; Not Needed
                            </h1>
                            <p className="mt-1 max-w-2xl text-sm text-[#A89FB5]">
                                Track bench upgrades, weapon builds, raid consumables, and mark items you never want
                                highlighted topside.
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="font-mono text-xs text-[#A89FB5]">Track Upgrades For:</span>
                            <select
                                value={goalOwner}
                                onChange={(event) => setGoalOwner(event.target.value as OwnerKey)}
                                className="rounded-lg border border-[#352F42] bg-[#130918] px-3 py-1.5 font-mono text-xs text-[#ECE2D0] focus:border-[#FFBC13] focus:outline-none"
                            >
                                <option value="shared">Shared Squad</option>
                                <option value="raider_1">{squadSettings?.raider_one_name ?? 'Raider 1'}</option>
                                <option value="raider_2">{squadSettings?.raider_two_name ?? 'Raider 2'}</option>
                            </select>
                        </div>
                    </div>
                </section>

                {/* Workshop Upgrades Grid */}
                <section className="tactical-panel rounded-2xl p-5">
                    <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
                        <div>
                            <h2 className="font-display text-xl font-bold tracking-wide uppercase text-[#ECE2D0]">
                                Workshop Stations ({stationGroups.length})
                            </h2>
                            <p className="mt-0.5 text-sm text-[#A89FB5]">
                                Select any bench level to inspect required materials against your stash and track it in
                                one click.
                            </p>
                        </div>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                        {stationGroups.map((group) => {
                            const defaultUpgrade =
                                group.levels.find((u) => u.tracked_goal_id !== null && !u.completed) ??
                                group.levels.find((u) => !u.completed) ??
                                group.levels[0];
                            const selectedLevel = selectedStationLevels[group.station] ?? defaultUpgrade?.level ?? 1;
                            const current = group.levels.find((u) => u.level === selectedLevel) ?? defaultUpgrade;

                            if (!current) {
                                return null;
                            }

                            const allRequirementsMet =
                                current.requirements.length > 0 &&
                                current.requirements.every((req) => req.remaining_qty <= 0);

                            return (
                                <div
                                    key={group.station}
                                    className="flex flex-col rounded-xl border border-[#352F42] bg-[#17161B] p-4"
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex items-center gap-3">
                                            <ItemIcon
                                                src={group.stationImageUrl}
                                                alt={group.station}
                                                rarity="Rare"
                                                size="md"
                                            />
                                            <div>
                                                <h3 className="font-display text-lg font-bold tracking-wide uppercase text-[#ECE2D0]">
                                                    {group.station}
                                                </h3>
                                                <div className="mt-1 flex flex-wrap gap-1">
                                                    {group.levels.map((lvl) => {
                                                        const isSelected = lvl.level === current.level;
                                                        const isTracked =
                                                            lvl.tracked_goal_id !== null && !lvl.completed;
                                                        return (
                                                            <button
                                                                key={lvl.id}
                                                                type="button"
                                                                onClick={() =>
                                                                    setSelectedStationLevels((prev) => ({
                                                                        ...prev,
                                                                        [group.station]: lvl.level,
                                                                    }))
                                                                }
                                                                className={`rounded border px-2 py-0.5 font-mono text-[11px] transition ${
                                                                    isSelected
                                                                        ? 'border-[#FFBC13] bg-[#FFBC13]/20 font-bold text-[#FFD866]'
                                                                        : lvl.completed
                                                                          ? 'border-[#26BF57]/40 bg-[#26BF57]/12 text-[#5EE089]'
                                                                          : isTracked
                                                                            ? 'border-[#00A9F2]/45 bg-[#00A9F2]/15 text-[#5CD0FF]'
                                                                            : 'border-[#352F42] bg-[#1E1B24] text-[#A89FB5] hover:text-[#ECE2D0]'
                                                                }`}
                                                            >
                                                                Lv {lvl.level}
                                                                {lvl.completed ? ' ✓' : isTracked ? ' •' : ''}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-1.5">
                                            {current.tracked_goal_id === null ? (
                                                <button
                                                    type="button"
                                                    onClick={() => trackUpgrade(current.id)}
                                                    className="rounded-lg bg-[#FFBC13] px-3 py-1.5 font-mono text-xs font-bold uppercase text-[#130918] transition hover:bg-[#FFD15C]"
                                                >
                                                    Track Lv {current.level}
                                                </button>
                                            ) : (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            toggleGoalCompleted(
                                                                current.tracked_goal_id!,
                                                                !current.completed,
                                                            )
                                                        }
                                                        className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs font-semibold transition ${
                                                            current.completed
                                                                ? 'border-[#FFBC13]/45 bg-[#FFBC13]/12 text-[#FFD15C]'
                                                                : 'border-[#26BF57]/50 bg-[#26BF57]/15 text-[#5EE089] hover:bg-[#26BF57]/25'
                                                        }`}
                                                    >
                                                        {current.completed ? 'Reopen' : 'Complete'}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => deleteGoal(current.tracked_goal_id!)}
                                                        className="rounded-lg border border-[#352F42] bg-[#262230] px-2.5 py-1.5 font-mono text-xs text-[#A89FB5] transition hover:border-[#E53935]/50 hover:text-[#FF8A80]"
                                                    >
                                                        Remove
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </div>

                                    <div className="mt-3.5 space-y-2">
                                        {current.requirements.map((req) => {
                                            const done = req.remaining_qty <= 0;
                                            return (
                                                <div
                                                    key={req.item.slug}
                                                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                                                        done
                                                            ? 'border-[#26BF57]/30 bg-[#26BF57]/8'
                                                            : 'border-[#2B2636] bg-[#130918]/75'
                                                    }`}
                                                >
                                                    <Link
                                                        href={`/items/${req.item.slug}`}
                                                        className="flex min-w-0 items-center gap-2 hover:text-[#FFBC13]"
                                                    >
                                                        <ItemIcon
                                                            src={req.item.image_url}
                                                            alt={req.item.name}
                                                            rarity={req.item.rarity}
                                                            size="xs"
                                                        />
                                                        <span className="truncate text-xs font-medium text-[#ECE2D0]">
                                                            {req.item.name}
                                                        </span>
                                                    </Link>
                                                    <span
                                                        className={`shrink-0 font-mono text-xs ${
                                                            done ? 'font-semibold text-[#5EE089]' : 'text-[#FFD15C]'
                                                        }`}
                                                    >
                                                        {req.have_qty} / {req.needed_qty}
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </div>

                                    {allRequirementsMet && !current.completed && (
                                        <div className="mt-2.5 rounded-lg border border-[#26BF57]/40 bg-[#26BF57]/12 px-3 py-1.5 font-mono text-[11px] text-[#5EE089]">
                                            All materials in stash — ready to upgrade!
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </section>

                {/* Add Item / Arms / Play / Quest Goal Form */}
                <section className="tactical-panel rounded-2xl p-5">
                    <h2 className="font-display text-xl font-bold tracking-wide uppercase text-[#ECE2D0]">
                        Add Item, Weapon, Play, or Quest Goal
                    </h2>
                    <p className="mt-0.5 text-sm text-[#A89FB5]">
                        Track any weapon tier (e.g. Ferro IV, Anvil), refined material, mod, or quest item. The solver
                        automatically expands crafting recipes and topside salvage sources.
                    </p>

                    <form onSubmit={submitItemGoal} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
                        <div className="sm:col-span-2 lg:col-span-4">
                            <label className="mb-1 block font-mono text-[11px] uppercase tracking-wider text-[#A89FB5]">
                                Target Item or Weapon
                            </label>
                            <ItemPicker
                                selected={selectedGoalItem}
                                onSelect={(item) => {
                                    setSelectedGoalItem(item);
                                    goalForm.setData('item_slug', item.slug);
                                    if (item.is_weapon) {
                                        goalForm.setData('category', 'arms');
                                    }
                                }}
                                onClear={() => {
                                    setSelectedGoalItem(null);
                                    goalForm.setData('item_slug', '');
                                }}
                            />
                        </div>

                        <div className="lg:col-span-2">
                            <label className="mb-1 block font-mono text-[11px] uppercase tracking-wider text-[#A89FB5]">
                                Category
                            </label>
                            <select
                                value={goalForm.data.category}
                                onChange={(event) => goalForm.setData('category', event.target.value as GoalCategory)}
                                className="w-full rounded-lg border border-[#352F42] bg-[#130918] px-3 py-2.5 text-sm text-[#ECE2D0] focus:border-[#FFBC13] focus:outline-none"
                            >
                                <option value="upgrade">Upgrade</option>
                                <option value="arms">Arms / Weapons</option>
                                <option value="play">Normal Play</option>
                                <option value="quest">Quest</option>
                            </select>
                        </div>

                        <div className="lg:col-span-1">
                            <label className="mb-1 block font-mono text-[11px] uppercase tracking-wider text-[#A89FB5]">
                                Qty
                            </label>
                            <input
                                type="number"
                                min={1}
                                max={999}
                                value={goalForm.data.quantity}
                                onChange={(event) =>
                                    goalForm.setData('quantity', Math.max(1, Number(event.target.value) || 1))
                                }
                                className="w-full rounded-lg border border-[#352F42] bg-[#130918] px-3 py-2.5 font-mono text-sm text-[#ECE2D0] focus:border-[#FFBC13] focus:outline-none"
                            />
                        </div>

                        <div className="lg:col-span-2">
                            <label className="mb-1 block font-mono text-[11px] uppercase tracking-wider text-[#A89FB5]">
                                Priority
                            </label>
                            <select
                                value={goalForm.data.priority}
                                onChange={(event) => goalForm.setData('priority', event.target.value as GoalPriority)}
                                className="w-full rounded-lg border border-[#352F42] bg-[#130918] px-3 py-2.5 text-sm text-[#ECE2D0] focus:border-[#FFBC13] focus:outline-none"
                            >
                                <option value="high">High</option>
                                <option value="normal">Normal</option>
                                <option value="low">Low</option>
                            </select>
                        </div>

                        <div className="lg:col-span-3">
                            <label className="mb-1 block font-mono text-[11px] uppercase tracking-wider text-[#A89FB5]">
                                Owner
                            </label>
                            <select
                                value={goalForm.data.owner}
                                onChange={(event) => goalForm.setData('owner', event.target.value as OwnerKey)}
                                className="w-full rounded-lg border border-[#352F42] bg-[#130918] px-3 py-2.5 text-sm text-[#ECE2D0] focus:border-[#FFBC13] focus:outline-none"
                            >
                                <option value="shared">Shared Squad</option>
                                <option value="raider_1">{squadSettings?.raider_one_name ?? 'Raider 1'}</option>
                                <option value="raider_2">{squadSettings?.raider_two_name ?? 'Raider 2'}</option>
                            </select>
                        </div>

                        <div className="sm:col-span-2 lg:col-span-9">
                            <input
                                type="text"
                                value={goalForm.data.notes}
                                onChange={(event) => goalForm.setData('notes', event.target.value)}
                                placeholder="Optional notes (e.g. 'For Queen boss loadout' or 'Need before next expedition')"
                                className="w-full rounded-lg border border-[#352F42] bg-[#130918] px-3.5 py-2 text-sm text-[#ECE2D0] placeholder:text-[#A89FB5]/55 focus:border-[#FFBC13] focus:outline-none"
                            />
                        </div>

                        <div className="sm:col-span-2 lg:col-span-3">
                            <button
                                type="submit"
                                disabled={goalForm.processing || !goalForm.data.item_slug}
                                className="w-full rounded-lg bg-[#FFBC13] px-4 py-2 font-display text-sm font-bold tracking-wider uppercase text-[#130918] transition hover:bg-[#FFD15C] disabled:cursor-not-allowed disabled:opacity-45"
                            >
                                {goalForm.processing ? 'Adding...' : '+ Add Goal'}
                            </button>
                        </div>
                    </form>
                </section>

                {/* Active & Completed Goals List */}
                <section className="tactical-panel rounded-2xl p-5">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                        <h2 className="font-display text-xl font-bold tracking-wide uppercase text-[#ECE2D0]">
                            Tracked Goals ({activeGoals.length} active)
                        </h2>
                        {completedGoals.length > 0 && (
                            <button
                                type="button"
                                onClick={() => setShowCompleted((prev) => !prev)}
                                className="rounded-lg border border-[#352F42] bg-[#17161B] px-3 py-1 font-mono text-xs text-[#A89FB5] transition hover:border-[#FFBC13]/50 hover:text-[#ECE2D0]"
                            >
                                {showCompleted
                                    ? `Hide Completed (${completedGoals.length})`
                                    : `Show Completed (${completedGoals.length})`}
                            </button>
                        )}
                    </div>

                    {activeGoals.length === 0 && !showCompleted ? (
                        <div className="rounded-xl border border-dashed border-[#352F42] p-6 text-center text-sm text-[#A89FB5]">
                            No active goals yet. Track a workshop station above or pick an item/weapon!
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {[...activeGoals, ...(showCompleted ? completedGoals : [])].map((goal) => {
                                const isUpgrade = goal.goal_type === 'upgrade' && goal.workshop_upgrade !== null;
                                const title = isUpgrade
                                    ? `${goal.workshop_upgrade!.station} Lv ${goal.workshop_upgrade!.level}`
                                    : (goal.item?.name ?? 'Unknown Goal');
                                const expanded = expandedGoalIds[goal.id] ?? false;
                                const draftQty = editingQty[goal.id] ?? String(goal.quantity);

                                return (
                                    <div
                                        key={goal.id}
                                        className={`rounded-xl border p-4 ${
                                            goal.completed
                                                ? 'border-[#26BF57]/35 bg-[#17161B]/60 opacity-75'
                                                : 'border-[#352F42] bg-[#17161B]'
                                        }`}
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                            <div className="flex min-w-0 items-center gap-3">
                                                <ItemIcon
                                                    src={
                                                        isUpgrade
                                                            ? goal.workshop_upgrade!.station_image_url
                                                            : goal.item?.image_url
                                                    }
                                                    alt={title}
                                                    rarity={goal.item?.rarity ?? 'Rare'}
                                                    size="sm"
                                                    isWeapon={goal.item?.is_weapon}
                                                />
                                                <div className="min-w-0">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        {goal.item ? (
                                                            <Link
                                                                href={`/items/${goal.item.slug}`}
                                                                className="text-base font-bold text-[#ECE2D0] hover:text-[#FFBC13] hover:underline"
                                                            >
                                                                {title}
                                                            </Link>
                                                        ) : (
                                                            <span className="text-base font-bold text-[#ECE2D0]">
                                                                {title}
                                                            </span>
                                                        )}
                                                        {goal.item && <RarityBadge rarity={goal.item.rarity} compact />}
                                                        <CategoryBadge category={goal.category} />
                                                        <PriorityBadge priority={goal.priority} />
                                                        <OwnerBadge owner={goal.owner} settings={squadSettings} />
                                                        {goal.completed && (
                                                            <span className="rounded border border-[#26BF57]/45 bg-[#26BF57]/15 px-2 py-0.5 font-mono text-[10px] uppercase text-[#5EE089]">
                                                                Completed
                                                            </span>
                                                        )}
                                                    </div>
                                                    {goal.notes && (
                                                        <p className="mt-1 text-xs text-[#A89FB5]">{goal.notes}</p>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-2">
                                                {!isUpgrade && (
                                                    <div className="flex items-center gap-1 rounded-lg border border-[#352F42] bg-[#130918] p-1">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                updateGoalQty(goal.id, Math.max(1, goal.quantity - 1))
                                                            }
                                                            className="h-6 w-6 rounded bg-[#262230] font-mono text-xs text-[#ECE2D0] hover:bg-[#352F42]"
                                                        >
                                                            −
                                                        </button>
                                                        <input
                                                            type="number"
                                                            min={1}
                                                            value={draftQty}
                                                            onChange={(event) =>
                                                                setEditingQty((prev) => ({
                                                                    ...prev,
                                                                    [goal.id]: event.target.value,
                                                                }))
                                                            }
                                                            onBlur={() => {
                                                                const parsed = Number(draftQty);
                                                                if (parsed >= 1 && parsed !== goal.quantity) {
                                                                    updateGoalQty(goal.id, parsed);
                                                                }
                                                            }}
                                                            className="w-12 bg-transparent text-center font-mono text-xs text-[#ECE2D0] focus:outline-none"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => updateGoalQty(goal.id, goal.quantity + 1)}
                                                            className="h-6 w-6 rounded bg-[#262230] font-mono text-xs text-[#ECE2D0] hover:bg-[#352F42]"
                                                        >
                                                            +
                                                        </button>
                                                    </div>
                                                )}

                                                <button
                                                    type="button"
                                                    onClick={() => toggleGoalCompleted(goal.id, !goal.completed)}
                                                    className={`rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold transition ${
                                                        goal.completed
                                                            ? 'border-[#FFBC13]/40 bg-[#FFBC13]/12 text-[#FFD15C]'
                                                            : 'border-[#26BF57]/45 bg-[#26BF57]/15 text-[#5EE089] hover:bg-[#26BF57]/25'
                                                    }`}
                                                >
                                                    {goal.completed ? 'Reopen' : 'Mark Done'}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => deleteGoal(goal.id)}
                                                    className="rounded-lg border border-[#352F42] bg-[#262230] px-2.5 py-1.5 font-mono text-xs text-[#A89FB5] transition hover:border-[#E53935]/50 hover:text-[#FF8A80]"
                                                >
                                                    Delete
                                                </button>
                                            </div>
                                        </div>

                                        {goal.requirements_progress.length > 0 && (
                                            <div className="mt-3 border-t border-[#282334] pt-2.5">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setExpandedGoalIds((prev) => ({
                                                            ...prev,
                                                            [goal.id]: !expanded,
                                                        }))
                                                    }
                                                    className="font-mono text-xs text-[#FFBC13] hover:underline"
                                                >
                                                    {expanded ? '▾ Hide' : '▸ Show'} Requirements Progress (
                                                    {goal.requirements_progress.length})
                                                </button>
                                                {expanded && (
                                                    <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                                        {goal.requirements_progress.map((req) => (
                                                            <Link
                                                                key={req.item.slug}
                                                                href={`/items/${req.item.slug}`}
                                                                className="flex items-center justify-between gap-2 rounded-lg border border-[#2D283A] bg-[#130918] px-3 py-2 hover:border-[#FFBC13]/40"
                                                            >
                                                                <div className="flex min-w-0 items-center gap-2">
                                                                    <ItemIcon
                                                                        src={req.item.image_url}
                                                                        alt={req.item.name}
                                                                        rarity={req.item.rarity}
                                                                        size="xs"
                                                                    />
                                                                    <span className="truncate text-xs text-[#ECE2D0]">
                                                                        {req.item.name}
                                                                    </span>
                                                                </div>
                                                                <span
                                                                    className={`font-mono text-xs ${
                                                                        req.remaining_qty <= 0
                                                                            ? 'text-[#5EE089]'
                                                                            : 'text-[#FFD15C]'
                                                                    }`}
                                                                >
                                                                    {req.have_qty}/{req.needed_qty}
                                                                </span>
                                                            </Link>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>

                {/* Excluded / Not Needed Items Section */}
                <section className="tactical-panel rounded-2xl p-5">
                    <div className="mb-4">
                        <div className="flex items-center gap-2">
                            <span className="h-2 w-2 rounded-full bg-[#E53935]" />
                            <h2 className="font-display text-xl font-bold tracking-wide uppercase text-[#ECE2D0]">
                                Not Needed / Excluded Items ({excluded.length})
                            </h2>
                        </div>
                        <p className="mt-0.5 text-sm text-[#A89FB5]">
                            Excluded items are automatically skipped by the Topside Shopping List and flagged{' '}
                            <span className="font-mono text-xs text-[#FF8A80]">EXCLUDED</span> in Instant Raid Checks
                            and MCP queries.
                        </p>
                    </div>

                    <form onSubmit={submitExclude} className="grid gap-3 md:grid-cols-12">
                        <div className="md:col-span-5">
                            <ItemPicker
                                selected={selectedExcludeItem}
                                placeholder="Search item to mark as Not Needed..."
                                onSelect={(item) => {
                                    setSelectedExcludeItem(item);
                                    excludeForm.setData('item_slug', item.slug);
                                }}
                                onClear={() => {
                                    setSelectedExcludeItem(null);
                                    excludeForm.setData('item_slug', '');
                                }}
                            />
                        </div>
                        <div className="md:col-span-5">
                            <input
                                type="text"
                                value={excludeForm.data.reason}
                                onChange={(event) => excludeForm.setData('reason', event.target.value)}
                                placeholder="Optional reason (e.g. 'Already drowning in these' or 'Too heavy')"
                                className="w-full rounded-lg border border-[#352F42] bg-[#130918] px-3.5 py-2.5 text-sm text-[#ECE2D0] placeholder:text-[#A89FB5]/55 focus:border-[#E53935] focus:outline-none"
                            />
                        </div>
                        <div className="md:col-span-2">
                            <button
                                type="submit"
                                disabled={excludeForm.processing || !excludeForm.data.item_slug}
                                className="w-full rounded-lg border border-[#E53935]/55 bg-[#E53935]/20 px-4 py-2.5 font-display text-sm font-bold tracking-wider uppercase text-[#FF8A80] transition hover:bg-[#E53935]/30 disabled:opacity-45"
                            >
                                Exclude Item
                            </button>
                        </div>
                    </form>

                    {excluded.length > 0 && (
                        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                            {excluded.map((entry) => (
                                <div
                                    key={entry.id}
                                    className="flex items-center justify-between gap-3 rounded-xl border border-[#E53935]/30 bg-[#17161B] p-3"
                                >
                                    <div className="flex min-w-0 items-center gap-2.5">
                                        <ItemIcon
                                            src={entry.item.image_url}
                                            alt={entry.item.name}
                                            rarity={entry.item.rarity}
                                            size="sm"
                                        />
                                        <div className="min-w-0">
                                            <Link
                                                href={`/items/${entry.item.slug}`}
                                                className="block truncate text-sm font-semibold text-[#ECE2D0] hover:text-[#FFBC13]"
                                            >
                                                {entry.item.name}
                                            </Link>
                                            {entry.reason && (
                                                <p className="truncate text-xs text-[#A89FB5]">{entry.reason}</p>
                                            )}
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => removeExcluded(entry.id)}
                                        className="shrink-0 rounded-lg border border-[#352F42] bg-[#262230] px-2.5 py-1 font-mono text-xs text-[#A89FB5] transition hover:border-[#FFBC13] hover:text-[#ECE2D0]"
                                    >
                                        Restore
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            </div>
        </AppLayout>
    );
}
