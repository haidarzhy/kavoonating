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
        <AppLayout title="Needs & Benches">
            <div className="space-y-5">
                {/* Framed Dossier Header */}
                <section className="arc-frame relative overflow-hidden">
                    <img
                        src={ARC_ARTWORK.feature1}
                        alt="ARC Raiders Workshop Dossier"
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35 grayscale contrast-125"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0C0C0B] via-[#0C0C0B]/92 to-[#0C0C0B]/40" />
                    <div className="arc-stripes-v pointer-events-none absolute inset-y-0 left-0 w-1.5" />

                    <div className="relative z-10 flex flex-wrap items-end justify-between gap-4 p-5 pl-6 sm:p-6 sm:pl-7">
                        <div>
                            <span className="bg-[#ECE2D0] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#0C0C0B]">
                                OPS.02 // OBJECTIVES &amp; EXCLUSIONS
                            </span>
                            <h1 className="mt-2 font-display text-3xl font-extrabold leading-none tracking-[0.04em] uppercase text-[#F4EDE0] sm:text-4xl">
                                NEEDS, WORKBENCHES &amp; NOT NEEDED
                            </h1>
                            <p className="mt-1.5 font-mono text-xs uppercase tracking-wider text-[#969184]">
                                TRACK ALL 8 SPERANZA STATIONS // WEAPONS // RAID GEAR // EXCLUSION LIST
                            </p>
                        </div>

                        <div className="flex items-center gap-2 border border-[#3E3D35] bg-[#0C0C0B] px-3 py-1.5">
                            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#969184]">
                                BENCH OWNER:
                            </span>
                            <select
                                value={goalOwner}
                                onChange={(event) => setGoalOwner(event.target.value as OwnerKey)}
                                className="bg-transparent font-mono text-xs font-bold uppercase text-[#FFBC13] focus:outline-none"
                            >
                                <option value="shared" className="bg-[#121210] text-[#F4EDE0]">
                                    SHARED SQUAD
                                </option>
                                <option value="raider_1" className="bg-[#121210] text-[#F4EDE0]">
                                    {(squadSettings?.raider_one_name ?? 'Raider 1').toUpperCase()}
                                </option>
                                <option value="raider_2" className="bg-[#121210] text-[#F4EDE0]">
                                    {(squadSettings?.raider_two_name ?? 'Raider 2').toUpperCase()}
                                </option>
                            </select>
                        </div>
                    </div>
                </section>

                {/* SEC.01 // Workshop Stations Grid */}
                <section className="arc-frame">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2F2E28] bg-[#121210] px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                            <span className="h-2.5 w-2.5 bg-[#FFBC13]" />
                            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#969184]">
                                SEC.01 //
                            </span>
                            <h2 className="font-display text-lg font-bold tracking-[0.05em] uppercase text-[#F4EDE0]">
                                WORKSHOP STATIONS ({stationGroups.length})
                            </h2>
                        </div>
                        <span className="font-mono text-[10px] uppercase tracking-wider text-[#6E6A60]">
                            [•] TRACKED // [✓] COMPLETED
                        </span>
                    </div>

                    <div className="grid divide-y divide-[#2F2E28] md:grid-cols-2 md:divide-x">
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
                                <div key={group.station} className="flex flex-col bg-[#181815] p-4">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex items-center gap-3">
                                            <ItemIcon
                                                src={group.stationImageUrl}
                                                alt={group.station}
                                                rarity="Rare"
                                                size="md"
                                            />
                                            <div>
                                                <h3 className="font-display text-xl font-extrabold leading-none tracking-[0.04em] uppercase text-[#F4EDE0]">
                                                    {group.station}
                                                </h3>
                                                <div className="mt-1.5 flex flex-wrap gap-1">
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
                                                                className={`border px-2 py-0.5 font-mono text-[10px] font-bold uppercase transition ${
                                                                    isSelected
                                                                        ? 'border-[#FFBC13] bg-[#FFBC13] text-[#0C0C0B]'
                                                                        : lvl.completed
                                                                          ? 'border-[#26BF57] bg-[#26BF57]/15 text-[#26BF57]'
                                                                          : isTracked
                                                                            ? 'border-[#00A9E0] bg-[#00A9E0]/15 text-[#00A9E0]'
                                                                            : 'border-[#3E3D35] bg-[#121210] text-[#969184] hover:text-[#F4EDE0]'
                                                                }`}
                                                            >
                                                                LV{lvl.level}
                                                                {lvl.completed ? '✓' : isTracked ? '•' : ''}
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
                                                    className="arc-chamfer-sm bg-[#FFBC13] px-3 py-1.5 font-mono text-[11px] font-bold uppercase text-[#0C0C0B] transition hover:bg-[#F4EDE0]"
                                                >
                                                    TRACK LV{current.level}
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
                                                        className={`border px-2.5 py-1 font-mono text-[10px] font-bold uppercase transition ${
                                                            current.completed
                                                                ? 'border-[#FFBC13] bg-[#121210] text-[#FFBC13]'
                                                                : 'border-[#26BF57] bg-[#26BF57] text-[#0C0C0B] hover:bg-[#F4EDE0] hover:border-[#F4EDE0]'
                                                        }`}
                                                    >
                                                        {current.completed ? 'REOPEN' : 'COMPLETE'}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => deleteGoal(current.tracked_goal_id!)}
                                                        className="border border-[#3E3D35] bg-[#121210] px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#969184] transition hover:border-[#E62E2D] hover:text-[#E62E2D]"
                                                    >
                                                        DEL
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </div>

                                    <div className="mt-3 divide-y divide-[#25241F] border border-[#2F2E28] bg-[#121210]">
                                        {current.requirements.map((req) => {
                                            const done = req.remaining_qty <= 0;
                                            return (
                                                <div
                                                    key={req.item.slug}
                                                    className={`flex items-center justify-between gap-2 px-2.5 py-1.5 ${
                                                        done ? 'bg-[#26BF57]/10' : ''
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
                                                        <span className="truncate text-xs font-semibold text-[#F4EDE0]">
                                                            {req.item.name}
                                                        </span>
                                                    </Link>
                                                    <span
                                                        className={`shrink-0 font-mono text-xs font-bold tabular-nums ${
                                                            done ? 'text-[#26BF57]' : 'text-[#FFBC13]'
                                                        }`}
                                                    >
                                                        {String(req.have_qty).padStart(2, '0')}/
                                                        {String(req.needed_qty).padStart(2, '0')}
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </div>

                                    {allRequirementsMet && !current.completed && (
                                        <div className="mt-2 bg-[#26BF57] px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#0C0C0B]">
                                            ALL MATERIALS IN STASH — READY TO UPGRADE
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </section>

                {/* SEC.02 // Add Item / Weapon / Play / Quest Goal */}
                <section className="arc-frame">
                    <div className="flex items-center gap-2.5 border-b border-[#2F2E28] bg-[#121210] px-4 py-2.5">
                        <span className="h-2.5 w-2.5 bg-[#00A9E0]" />
                        <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#969184]">
                            SEC.02 //
                        </span>
                        <h2 className="font-display text-lg font-bold tracking-[0.05em] uppercase text-[#F4EDE0]">
                            ADD ITEM, WEAPON, PLAY, OR QUEST GOAL
                        </h2>
                    </div>

                    <form onSubmit={submitItemGoal} className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-12">
                        <div className="sm:col-span-2 lg:col-span-4">
                            <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-[#969184]">
                                TARGET ITEM / WEAPON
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
                            <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-[#969184]">
                                CATEGORY
                            </label>
                            <select
                                value={goalForm.data.category}
                                onChange={(event) => goalForm.setData('category', event.target.value as GoalCategory)}
                                className="w-full border border-[#3E3D35] bg-[#0C0C0B] px-2.5 py-2 font-mono text-xs uppercase text-[#F4EDE0] focus:border-[#FFBC13] focus:outline-none"
                            >
                                <option value="upgrade">UPGRADE</option>
                                <option value="arms">ARMS / WEAPONS</option>
                                <option value="play">NORMAL PLAY</option>
                                <option value="quest">QUEST</option>
                            </select>
                        </div>

                        <div className="lg:col-span-1">
                            <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-[#969184]">
                                QTY
                            </label>
                            <input
                                type="number"
                                min={1}
                                max={999}
                                value={goalForm.data.quantity}
                                onChange={(event) =>
                                    goalForm.setData('quantity', Math.max(1, Number(event.target.value) || 1))
                                }
                                className="w-full border border-[#3E3D35] bg-[#0C0C0B] px-2.5 py-2 font-mono text-xs text-[#F4EDE0] tabular-nums focus:border-[#FFBC13] focus:outline-none"
                            />
                        </div>

                        <div className="lg:col-span-2">
                            <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-[#969184]">
                                PRIORITY
                            </label>
                            <select
                                value={goalForm.data.priority}
                                onChange={(event) => goalForm.setData('priority', event.target.value as GoalPriority)}
                                className="w-full border border-[#3E3D35] bg-[#0C0C0B] px-2.5 py-2 font-mono text-xs uppercase text-[#F4EDE0] focus:border-[#FFBC13] focus:outline-none"
                            >
                                <option value="high">HIGH</option>
                                <option value="normal">NORMAL</option>
                                <option value="low">LOW</option>
                            </select>
                        </div>

                        <div className="lg:col-span-3">
                            <label className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-[#969184]">
                                OWNER
                            </label>
                            <select
                                value={goalForm.data.owner}
                                onChange={(event) => goalForm.setData('owner', event.target.value as OwnerKey)}
                                className="w-full border border-[#3E3D35] bg-[#0C0C0B] px-2.5 py-2 font-mono text-xs uppercase text-[#F4EDE0] focus:border-[#FFBC13] focus:outline-none"
                            >
                                <option value="shared">SHARED SQUAD</option>
                                <option value="raider_1">
                                    {(squadSettings?.raider_one_name ?? 'Raider 1').toUpperCase()}
                                </option>
                                <option value="raider_2">
                                    {(squadSettings?.raider_two_name ?? 'Raider 2').toUpperCase()}
                                </option>
                            </select>
                        </div>

                        <div className="sm:col-span-2 lg:col-span-9">
                            <input
                                type="text"
                                value={goalForm.data.notes}
                                onChange={(event) => goalForm.setData('notes', event.target.value)}
                                placeholder="OPTIONAL NOTES (E.G. QUEEN BOSS LOADOUT)..."
                                className="w-full border border-[#3E3D35] bg-[#0C0C0B] px-3 py-2 font-mono text-xs text-[#F4EDE0] placeholder:text-[#6E6A60] focus:border-[#FFBC13] focus:outline-none"
                            />
                        </div>

                        <div className="sm:col-span-2 lg:col-span-3">
                            <button
                                type="submit"
                                disabled={goalForm.processing || !goalForm.data.item_slug}
                                className="arc-chamfer-sm w-full bg-[#FFBC13] px-4 py-2 font-display text-sm font-extrabold tracking-[0.08em] uppercase text-[#0C0C0B] transition hover:bg-[#F4EDE0] disabled:cursor-not-allowed disabled:opacity-45"
                            >
                                {goalForm.processing ? 'LOGGING...' : '+ ADD OBJECTIVE'}
                            </button>
                        </div>
                    </form>
                </section>

                {/* SEC.03 // Tracked Goals List */}
                <section className="arc-frame">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2F2E28] bg-[#121210] px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                            <span className="h-2.5 w-2.5 bg-[#26BF57]" />
                            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#969184]">
                                SEC.03 //
                            </span>
                            <h2 className="font-display text-lg font-bold tracking-[0.05em] uppercase text-[#F4EDE0]">
                                TRACKED OBJECTIVES ({activeGoals.length} ACTIVE)
                            </h2>
                        </div>
                        {completedGoals.length > 0 && (
                            <button
                                type="button"
                                onClick={() => setShowCompleted((prev) => !prev)}
                                className="border border-[#3E3D35] bg-[#181815] px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#969184] transition hover:border-[#ECE2D0] hover:text-[#F4EDE0]"
                            >
                                {showCompleted
                                    ? `HIDE COMPLETED [${completedGoals.length}]`
                                    : `SHOW COMPLETED [${completedGoals.length}]`}
                            </button>
                        )}
                    </div>

                    {activeGoals.length === 0 && !showCompleted ? (
                        <div className="p-6 text-center font-mono text-xs uppercase tracking-wider text-[#969184]">
                            NO ACTIVE OBJECTIVES. TRACK A BENCH ABOVE OR PICK AN ITEM.
                        </div>
                    ) : (
                        <div className="divide-y divide-[#2F2E28]">
                            {[...activeGoals, ...(showCompleted ? completedGoals : [])].map((goal) => {
                                const isUpgrade = goal.goal_type === 'upgrade' && goal.workshop_upgrade !== null;
                                const title = isUpgrade
                                    ? `${goal.workshop_upgrade!.station} LV ${goal.workshop_upgrade!.level}`
                                    : (goal.item?.name ?? 'Unknown Goal');
                                const expanded = expandedGoalIds[goal.id] ?? false;
                                const draftQty = editingQty[goal.id] ?? String(goal.quantity);

                                return (
                                    <div
                                        key={goal.id}
                                        className={`p-3.5 ${goal.completed ? 'bg-[#121210] opacity-70' : 'bg-[#181815]'}`}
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
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        {goal.item ? (
                                                            <Link
                                                                href={`/items/${goal.item.slug}`}
                                                                className="font-display text-lg font-bold tracking-wide uppercase text-[#F4EDE0] hover:text-[#FFBC13] hover:underline"
                                                            >
                                                                {title}
                                                            </Link>
                                                        ) : (
                                                            <span className="font-display text-lg font-bold tracking-wide uppercase text-[#F4EDE0]">
                                                                {title}
                                                            </span>
                                                        )}
                                                        {goal.item && <RarityBadge rarity={goal.item.rarity} compact />}
                                                        <CategoryBadge category={goal.category} />
                                                        <PriorityBadge priority={goal.priority} />
                                                        <OwnerBadge owner={goal.owner} settings={squadSettings} />
                                                        {goal.completed && (
                                                            <span className="bg-[#26BF57] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#0C0C0B]">
                                                                DONE
                                                            </span>
                                                        )}
                                                    </div>
                                                    {goal.notes && (
                                                        <p className="mt-0.5 font-mono text-[11px] text-[#969184]">
                                                            {goal.notes}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-1.5">
                                                {!isUpgrade && (
                                                    <div className="flex items-center border border-[#3E3D35] bg-[#0C0C0B]">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                updateGoalQty(goal.id, Math.max(1, goal.quantity - 1))
                                                            }
                                                            className="px-2 py-1 font-mono text-xs font-bold text-[#F4EDE0] hover:bg-[#1F1F1B]"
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
                                                            className="w-11 bg-transparent text-center font-mono text-xs font-bold text-[#FFBC13] tabular-nums focus:outline-none"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => updateGoalQty(goal.id, goal.quantity + 1)}
                                                            className="px-2 py-1 font-mono text-xs font-bold text-[#F4EDE0] hover:bg-[#1F1F1B]"
                                                        >
                                                            +
                                                        </button>
                                                    </div>
                                                )}

                                                <button
                                                    type="button"
                                                    onClick={() => toggleGoalCompleted(goal.id, !goal.completed)}
                                                    className={`border px-2.5 py-1 font-mono text-[10px] font-bold uppercase transition ${
                                                        goal.completed
                                                            ? 'border-[#FFBC13] bg-[#121210] text-[#FFBC13]'
                                                            : 'border-[#26BF57] bg-[#26BF57] text-[#0C0C0B] hover:border-[#F4EDE0] hover:bg-[#F4EDE0]'
                                                    }`}
                                                >
                                                    {goal.completed ? 'REOPEN' : 'DONE'}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => deleteGoal(goal.id)}
                                                    className="border border-[#3E3D35] bg-[#121210] px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-[#969184] transition hover:border-[#E62E2D] hover:text-[#E62E2D]"
                                                >
                                                    DEL
                                                </button>
                                            </div>
                                        </div>

                                        {goal.requirements_progress.length > 0 && (
                                            <div className="mt-2.5 border-t border-[#262520] pt-2">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setExpandedGoalIds((prev) => ({
                                                            ...prev,
                                                            [goal.id]: !expanded,
                                                        }))
                                                    }
                                                    className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#FFBC13] hover:underline"
                                                >
                                                    {expanded ? '[-]' : '[+]'} REQUIREMENTS (
                                                    {goal.requirements_progress.length})
                                                </button>
                                                {expanded && (
                                                    <div className="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                                                        {goal.requirements_progress.map((req) => (
                                                            <Link
                                                                key={req.item.slug}
                                                                href={`/items/${req.item.slug}`}
                                                                className="flex items-center justify-between gap-2 border border-[#2F2E28] bg-[#121210] px-2.5 py-1.5 hover:border-[#FFBC13]"
                                                            >
                                                                <div className="flex min-w-0 items-center gap-2">
                                                                    <ItemIcon
                                                                        src={req.item.image_url}
                                                                        alt={req.item.name}
                                                                        rarity={req.item.rarity}
                                                                        size="xs"
                                                                    />
                                                                    <span className="truncate text-xs font-medium text-[#F4EDE0]">
                                                                        {req.item.name}
                                                                    </span>
                                                                </div>
                                                                <span
                                                                    className={`font-mono text-xs font-bold tabular-nums ${
                                                                        req.remaining_qty <= 0
                                                                            ? 'text-[#26BF57]'
                                                                            : 'text-[#FFBC13]'
                                                                    }`}
                                                                >
                                                                    {String(req.have_qty).padStart(2, '0')}/
                                                                    {String(req.needed_qty).padStart(2, '0')}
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

                {/* SEC.04 // Not Needed / Excluded Register */}
                <section className="arc-frame border-[#E62E2D]/40">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2F2E28] bg-[#121210] px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                            <span className="h-2.5 w-2.5 bg-[#E62E2D]" />
                            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#969184]">
                                SEC.04 //
                            </span>
                            <h2 className="font-display text-lg font-bold tracking-[0.05em] uppercase text-[#F4EDE0]">
                                NOT NEEDED / EXCLUDED REGISTER ({excluded.length})
                            </h2>
                        </div>
                        <span className="font-mono text-[10px] uppercase text-[#E62E2D]">
                            SKIPPED BY TOPSIDE PLANNER &amp; MCP
                        </span>
                    </div>

                    <div className="p-4">
                        <form onSubmit={submitExclude} className="grid gap-2.5 md:grid-cols-12">
                            <div className="md:col-span-5">
                                <ItemPicker
                                    selected={selectedExcludeItem}
                                    placeholder="SEARCH ITEM TO EXCLUDE..."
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
                                    placeholder="OPTIONAL REASON (E.G. TOO HEAVY / ALREADY STACKED)..."
                                    className="w-full border border-[#3E3D35] bg-[#0C0C0B] px-3 py-2 font-mono text-xs text-[#F4EDE0] placeholder:text-[#6E6A60] focus:border-[#E62E2D] focus:outline-none"
                                />
                            </div>
                            <div className="md:col-span-2">
                                <button
                                    type="submit"
                                    disabled={excludeForm.processing || !excludeForm.data.item_slug}
                                    className="w-full border border-[#E62E2D] bg-[#E62E2D] px-3 py-2 font-display text-sm font-extrabold tracking-[0.08em] uppercase text-[#0C0C0B] transition hover:bg-[#F4EDE0] hover:border-[#F4EDE0] disabled:opacity-45"
                                >
                                    EXCLUDE
                                </button>
                            </div>
                        </form>

                        {excluded.length > 0 && (
                            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                {excluded.map((entry) => (
                                    <div
                                        key={entry.id}
                                        className="flex items-center justify-between gap-3 border border-[#E62E2D]/45 bg-[#121210] p-2.5"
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
                                                    className="block truncate text-sm font-bold text-[#F4EDE0] hover:text-[#FFBC13]"
                                                >
                                                    {entry.item.name}
                                                </Link>
                                                {entry.reason && (
                                                    <p className="truncate font-mono text-[10px] text-[#969184]">
                                                        {entry.reason}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => removeExcluded(entry.id)}
                                            className="shrink-0 border border-[#3E3D35] bg-[#181815] px-2 py-1 font-mono text-[10px] font-bold uppercase text-[#ECE2D0] transition hover:border-[#FFBC13] hover:text-[#FFBC13]"
                                        >
                                            RESTORE
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </section>
            </div>
        </AppLayout>
    );
}
