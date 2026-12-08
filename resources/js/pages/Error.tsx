import { Head, Link } from '@inertiajs/react';

interface Props {
    error: {
        status: number;
        message: string;
    };
}

export default function Error({ error }: Props) {
    return (
        <div className="flex min-h-screen flex-col bg-[#130918] text-[#ECE2D0]">
            <Head title={`${error.status} — Kavoonating`} />
            <div className="cassette-stripe-bar h-1.5 w-full" />
            <main className="flex flex-1 items-center justify-center px-6">
                <div className="tactical-panel max-w-md rounded-2xl p-8 text-center">
                    <div className="font-mono text-xs uppercase tracking-[0.2em] text-[#E53935]">
                        Speranza Signal Lost
                    </div>
                    <div className="mt-2 font-display text-6xl font-bold text-[#FFBC13]">{error.status}</div>
                    <p className="mt-3 text-sm text-[#A89FB5]">{error.message}</p>
                    <Link
                        href="/"
                        className="mt-6 inline-block rounded-lg bg-[#FFBC13] px-5 py-2.5 font-display text-sm font-bold tracking-wider uppercase text-[#130918] transition hover:bg-[#FFD15C]"
                    >
                        Return to Topside Plan
                    </Link>
                </div>
            </main>
        </div>
    );
}
