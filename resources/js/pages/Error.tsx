import { Head, Link } from '@inertiajs/react';

interface Props {
    error: {
        status: number;
        message: string;
    };
}

export default function Error({ error }: Props) {
    return (
        <div className="flex min-h-screen flex-col bg-[#0C0C0B] text-[#ECE2D0]">
            <Head title={`${error.status} // KAVOONATING`} />
            <div className="arc-stripes-h h-1 w-full" />
            <main className="flex flex-1 items-center justify-center px-6">
                <div className="arc-frame relative w-full max-w-md p-8">
                    <div className="arc-stripes-v absolute inset-y-0 left-0 w-1.5" />
                    <div className="pl-3">
                        <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#E62E2D]">
                            ERR // SPERANZA UPLINK FAULT
                        </div>
                        <div className="mt-2 font-display text-7xl font-extrabold leading-none text-[#F4EDE0] tabular-nums">
                            {error.status}
                        </div>
                        <p className="mt-3 font-mono text-xs uppercase tracking-wider text-[#969184]">
                            {error.message}
                        </p>
                        <Link
                            href="/"
                            className="arc-chamfer-sm mt-6 inline-block bg-[#FFBC13] px-5 py-2.5 font-display text-sm font-bold tracking-wider uppercase text-[#0C0C0B] transition hover:bg-[#F4EDE0]"
                        >
                            Return to Topside Plan
                        </Link>
                    </div>
                </div>
            </main>
        </div>
    );
}
