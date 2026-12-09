import { Link, router } from '@inertiajs/react';
import { ItemIcon } from '@/components/ItemIcon';
import { AppLayout } from '@/layouts/AppLayout';
import type { Bench, BenchLevel } from '@/types/arc';

interface WorkshopProps {
    benches: Bench[];
}

export default function Workshop({ benches }: WorkshopProps) {
    function track(level: BenchLevel) {
        router.post(
            '/needs',
            {
                goal_type: 'upgrade',
                workshop_upgrade_id: level.upgrade_id,
                category: 'upgrade',
                priority: 'normal',
                owner: 'shared',
                quantity: 1,
            },
            { preserveScroll: true },
        );
    }

    function setBuilt(level: BenchLevel, built: boolean) {
        if (level.goal_id) {
            router.patch(`/needs/${level.goal_id}`, { completed: built }, { preserveScroll: true });
        }
    }

    return (
        <AppLayout title="Workshop">
            <div className="space-y-5">
                <section>
                    <div className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#FFBC13]">
                        Speranza benches
                    </div>
                    <h1 className="font-display text-4xl font-extrabold uppercase leading-none tracking-[0.04em] text-[#F4EDE0] sm:text-5xl">
                        Workshop upgrades
                    </h1>
                    <p className="mt-2 max-w-2xl text-[#969184]">
                        Track the next level of a bench to add its parts to the duo plan, then mark it built once you
                        upgrade it in game.
                    </p>
                </section>

                <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(320px,1fr))]">
                    {benches.map((bench) => {
                        const next = bench.levels.find((l) => l.level > bench.built_level && !l.built);
                        return (
                            <article key={bench.station} className="arc-frame flex flex-col bg-[#121210]">
                                <header className="flex items-center gap-4 p-4">
                                    <div className="flex h-18 w-18 shrink-0 items-center justify-center border border-[#2F2E28] bg-[#181815]">
                                        <img
                                            src={bench.image_url}
                                            alt=""
                                            loading="lazy"
                                            className="h-16 w-16 object-contain"
                                        />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <h2 className="font-display text-2xl font-bold uppercase leading-none text-[#F4EDE0]">
                                            {bench.station}
                                        </h2>
                                        <div className="mt-2 flex gap-1">
                                            {bench.levels.map((level) => {
                                                const tracked = level.goal_id !== null && !level.built;
                                                return (
                                                    <span
                                                        key={level.level}
                                                        title={
                                                            level.built ? 'Built' : tracked ? 'Tracked' : 'Not tracked'
                                                        }
                                                        className={`flex h-7 w-8 items-center justify-center border font-mono text-xs ${
                                                            level.built
                                                                ? 'border-[#00A9E0] bg-[#00A9E0]/20 text-[#F4EDE0]'
                                                                : tracked
                                                                  ? 'border-[#F37021] text-[#F37021]'
                                                                  : 'border-[#3E3D35] text-[#969184]'
                                                        }`}
                                                    >
                                                        {level.level}
                                                    </span>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </header>

                                <div className="flex flex-1 flex-col gap-3 px-4 pb-4">
                                    {next ? (
                                        <>
                                            <div className="font-mono text-[11px] uppercase tracking-wider text-[#969184]">
                                                Level {next.level} needs
                                            </div>
                                            <div className="flex flex-wrap gap-2">
                                                {next.requirements.map((req) => {
                                                    const done = req.have >= req.qty;
                                                    return (
                                                        <Link
                                                            key={req.item.slug}
                                                            href={`/items/${req.item.slug}`}
                                                            className="flex items-center gap-2 border border-[#2F2E28] bg-[#181815] py-1 pr-2 pl-1 hover:border-[#F37021]"
                                                        >
                                                            <ItemIcon
                                                                src={req.item.image_url}
                                                                alt={req.item.name}
                                                                rarity={req.item.rarity}
                                                                size="xs"
                                                            />
                                                            <span className="text-xs text-[#C9BFAE]">
                                                                {req.item.name}
                                                            </span>
                                                            <span
                                                                className={`font-mono text-xs ${done ? 'text-[#26BF57]' : 'text-[#FFBC13]'}`}
                                                            >
                                                                {Math.min(req.have, req.qty)}/{req.qty}
                                                            </span>
                                                        </Link>
                                                    );
                                                })}
                                            </div>
                                            <div className="mt-auto flex gap-2 pt-1">
                                                {next.goal_id ? (
                                                    <>
                                                        <Link
                                                            href={`/recipe-tree?goal=${next.goal_id}`}
                                                            className="flex-1 border border-[#F37021] px-3 py-2.5 text-center font-mono text-xs uppercase tracking-wider text-[#F37021] hover:bg-[#F37021] hover:text-[#0C0C0B]"
                                                        >
                                                            Tracked · tree
                                                        </Link>
                                                        <button
                                                            type="button"
                                                            onClick={() => setBuilt(next, true)}
                                                            className="flex-1 bg-[#00A9E0] px-3 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#0C0C0B] hover:bg-[#F4EDE0]"
                                                        >
                                                            Mark built
                                                        </button>
                                                    </>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => track(next)}
                                                        className="flex-1 bg-[#F37021] px-3 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#0C0C0B] hover:bg-[#FFBC13]"
                                                    >
                                                        Track level {next.level}
                                                    </button>
                                                )}
                                            </div>
                                        </>
                                    ) : (
                                        <div className="mt-auto flex items-center justify-between gap-2">
                                            <span className="font-mono text-xs uppercase tracking-wider text-[#26BF57]">
                                                Maxed out
                                            </span>
                                            {bench.levels.at(-1)?.goal_id && (
                                                <button
                                                    type="button"
                                                    onClick={() => setBuilt(bench.levels.at(-1) as BenchLevel, false)}
                                                    className="font-mono text-xs text-[#969184] underline hover:text-[#F4EDE0]"
                                                >
                                                    Undo last level
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </article>
                        );
                    })}
                </div>
            </div>
        </AppLayout>
    );
}
