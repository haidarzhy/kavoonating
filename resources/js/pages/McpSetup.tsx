import { useForm, usePage } from '@inertiajs/react';
import { type FormEvent, useState } from 'react';
import { AppLayout } from '@/layouts/AppLayout';
import { ARC_ARTWORK, type McpToolSummary, type SharedPageProps } from '@/types/arc';

interface McpSetupProps {
    productionUrl: string;
    productionMcpUrl: string;
    currentMcpUrl: string;
    tools: McpToolSummary[];
}

interface DiscoveredTool {
    name: string;
    description?: string;
    annotations?: {
        readOnlyHint?: boolean;
        destructiveHint?: boolean;
        idempotentHint?: boolean;
    };
}

interface LiveTestState {
    status: 'idle' | 'running' | 'ok' | 'error';
    latencyMs?: number;
    protocolVersion?: string;
    serverName?: string;
    serverVersion?: string;
    tools?: DiscoveredTool[];
    error?: string;
}

function CopySnippetCard({
    title,
    subtitle,
    code,
    badge,
}: {
    title: string;
    subtitle: string;
    code: string;
    badge: string;
}) {
    const [copied, setCopied] = useState(false);

    function handleCopy() {
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
            void navigator.clipboard.writeText(code).then(() => {
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1800);
            });
        }
    }

    return (
        <div className="flex flex-col justify-between rounded-xl border border-[#352F42] bg-[#17161B] p-4">
            <div>
                <div className="flex items-start justify-between gap-2">
                    <div>
                        <span className="rounded border border-[#26BF57]/40 bg-[#26BF57]/12 px-2 py-0.5 font-mono text-[10px] uppercase text-[#5EE089]">
                            {badge}
                        </span>
                        <h3 className="mt-2 font-display text-lg font-bold tracking-wide uppercase text-[#ECE2D0]">
                            {title}
                        </h3>
                        <p className="mt-0.5 text-xs text-[#A89FB5]">{subtitle}</p>
                    </div>
                    <button
                        type="button"
                        onClick={handleCopy}
                        className={`shrink-0 rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold transition ${
                            copied
                                ? 'border-[#26BF57] bg-[#26BF57]/20 text-[#5EE089]'
                                : 'border-[#352F42] bg-[#262230] text-[#ECE2D0] hover:border-[#FFBC13] hover:text-[#FFBC13]'
                        }`}
                    >
                        {copied ? 'Copied!' : 'Copy'}
                    </button>
                </div>
                <pre className="mt-3 overflow-x-auto rounded-lg border border-[#2B2636] bg-[#130918] p-3 font-mono text-xs leading-relaxed text-[#ECE2D0]">
                    <code>{code}</code>
                </pre>
            </div>
        </div>
    );
}

export default function McpSetup({ productionMcpUrl, currentMcpUrl, tools }: McpSetupProps) {
    const { squadSettings } = usePage<SharedPageProps>().props;
    const [testState, setTestState] = useState<LiveTestState>({ status: 'idle' });
    const [urlCopied, setUrlCopied] = useState(false);

    const settingsForm = useForm({
        raider_one_name: squadSettings?.raider_one_name ?? 'Raider 1',
        raider_two_name: squadSettings?.raider_two_name ?? 'Raider 2',
        allow_speranza_recycling: squadSettings?.allow_speranza_recycling ?? true,
        allow_topside_salvaging: squadSettings?.allow_topside_salvaging ?? true,
        max_craft_depth: squadSettings?.max_craft_depth ?? 5,
    });

    const endpointForSnippets = productionMcpUrl || currentMcpUrl;

    const claudeCodeSnippet = `claude mcp add --transport http kavoonating ${endpointForSnippets}`;

    const antigravitySnippet = JSON.stringify(
        {
            mcpServers: {
                kavoonating: {
                    serverUrl: endpointForSnippets,
                },
            },
        },
        null,
        2,
    );

    const codexTomlSnippet = `[mcp_servers.kavoonating]\nurl = "${endpointForSnippets}"`;

    function copyEndpointUrl() {
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
            void navigator.clipboard.writeText(endpointForSnippets).then(() => {
                setUrlCopied(true);
                window.setTimeout(() => setUrlCopied(false), 1800);
            });
        }
    }

    async function runLiveMcpTest() {
        setTestState({ status: 'running' });
        const started = performance.now();

        try {
            const initRes = await fetch('/mcp', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                },
                body: JSON.stringify({
                    jsonrpc: '2.0',
                    id: 1,
                    method: 'initialize',
                    params: {
                        protocolVersion: '2025-11-25',
                        capabilities: {},
                        clientInfo: { name: 'kavoonating-web-tester', version: '1.0.0' },
                    },
                }),
            });

            if (!initRes.ok) {
                throw new Error(`initialize returned HTTP ${initRes.status}`);
            }

            const initJson = (await initRes.json()) as {
                result?: {
                    protocolVersion?: string;
                    serverInfo?: { name?: string; version?: string };
                };
                error?: { message?: string };
            };

            if (initJson.error) {
                throw new Error(initJson.error.message ?? 'initialize error');
            }

            const toolsRes = await fetch('/mcp', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                },
                body: JSON.stringify({
                    jsonrpc: '2.0',
                    id: 2,
                    method: 'tools/list',
                    params: {},
                }),
            });

            if (!toolsRes.ok) {
                throw new Error(`tools/list returned HTTP ${toolsRes.status}`);
            }

            const toolsJson = (await toolsRes.json()) as {
                result?: { tools?: DiscoveredTool[] };
                error?: { message?: string };
            };

            if (toolsJson.error) {
                throw new Error(toolsJson.error.message ?? 'tools/list error');
            }

            const latencyMs = Math.round(performance.now() - started);

            setTestState({
                status: 'ok',
                latencyMs,
                protocolVersion: initJson.result?.protocolVersion ?? 'unknown',
                serverName: initJson.result?.serverInfo?.name ?? 'kavoonating-arc-raiders',
                serverVersion: initJson.result?.serverInfo?.version ?? '0.1.0',
                tools: toolsJson.result?.tools ?? [],
            });
        } catch (err: unknown) {
            setTestState({
                status: 'error',
                error: err instanceof Error ? err.message : 'MCP handshake failed',
            });
        }
    }

    function submitSettings(event: FormEvent) {
        event.preventDefault();
        settingsForm.patch('/squad-settings', { preserveScroll: true });
    }

    return (
        <AppLayout title="MCP Connect & Squad Settings">
            <div className="space-y-6">
                {/* Hero */}
                <section className="relative overflow-hidden rounded-2xl border border-[#352F42] bg-[#1A1622]">
                    <img
                        src={ARC_ARTWORK.feature3}
                        alt="ARC Raiders MCP Relay"
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-28"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#130918] via-[#130918]/92 to-[#130918]/65" />

                    <div className="relative z-10 p-6 sm:p-8">
                        <div className="inline-flex items-center gap-2 rounded-full border border-[#26BF57]/45 bg-[#26BF57]/15 px-3 py-1 font-mono text-[11px] uppercase tracking-widest text-[#5EE089]">
                            <span className="h-2 w-2 rounded-full bg-[#26BF57]" />
                            Authless Read-Write Streamable HTTP MCP
                        </div>
                        <h1 className="mt-3 font-display text-3xl font-bold tracking-wide uppercase text-[#ECE2D0] sm:text-4xl">
                            Paste Screenshots Straight Into Your AI
                        </h1>
                        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#ECE2D0]/85 sm:text-base">
                            No accounts, no OAuth dance, no PINs. Connect{' '}
                            <strong className="text-[#FFBC13]">Claude</strong>,{' '}
                            <strong className="text-[#FFBC13]">Antigravity</strong>, or{' '}
                            <strong className="text-[#FFBC13]">ChatGPT</strong> directly to Kavoonating&apos;s MCP
                            server — then drop a screenshot of your Speranza stash, workshop upgrades, weapon
                            blueprints, or topside loot crate to inspect and update your live tracker in seconds.
                        </p>

                        <div className="mt-5 flex flex-wrap items-center gap-2.5">
                            <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-[#352F42] bg-[#130918]/90 px-4 py-2.5 sm:max-w-xl">
                                <span className="font-mono text-[10px] uppercase tracking-wider text-[#A89FB5]">
                                    MCP URL
                                </span>
                                <code className="truncate font-mono text-xs text-[#FFBC13] sm:text-sm">
                                    {endpointForSnippets}
                                </code>
                            </div>
                            <button
                                type="button"
                                onClick={copyEndpointUrl}
                                className="rounded-xl bg-[#FFBC13] px-4 py-2.5 font-display text-sm font-bold tracking-wider uppercase text-[#130918] transition hover:bg-[#FFD15C]"
                            >
                                {urlCopied ? 'Copied URL!' : 'Copy MCP URL'}
                            </button>
                        </div>

                        {currentMcpUrl && currentMcpUrl !== endpointForSnippets && (
                            <p className="mt-2 font-mono text-xs text-[#A89FB5]">
                                Current host endpoint: <span className="text-[#5CD0FF]">{currentMcpUrl}</span>
                            </p>
                        )}
                    </div>
                </section>

                {/* Copy-Paste Setup Cards */}
                <section className="tactical-panel rounded-2xl p-5">
                    <h2 className="mb-4 font-display text-xl font-bold tracking-wide uppercase text-[#ECE2D0]">
                        1-Minute Client Setup (Zero Auth)
                    </h2>

                    <div className="grid gap-4 lg:grid-cols-2">
                        <CopySnippetCard
                            badge="Claude Web & Desktop"
                            title="Claude.ai Custom Connector"
                            subtitle="Settings → Connectors → Add Custom Connector → paste URL and leave Auth as 'No sign-in'."
                            code={`Name: Kavoonating ARC Raiders\nURL:  ${endpointForSnippets}\nAuth: None (No sign-in)`}
                        />

                        <CopySnippetCard
                            badge="Claude Code CLI"
                            title="Claude Code Terminal"
                            subtitle="Run once in your terminal to attach all 10 read-write ARC Raiders tools."
                            code={claudeCodeSnippet}
                        />

                        <CopySnippetCard
                            badge="Antigravity"
                            title="Antigravity MCP Config"
                            subtitle="Add to ~/.gemini/config/mcp_config.json (or Antigravity Customizations → MCP Servers)."
                            code={antigravitySnippet}
                        />

                        <CopySnippetCard
                            badge="ChatGPT & Codex CLI"
                            title="ChatGPT Custom MCP / Codex"
                            subtitle="In ChatGPT (Settings → Connectors / chatgpt.com/plugins) select 'No authentication' with the URL above, or add to Codex config.toml:"
                            code={codexTomlSnippet}
                        />
                    </div>
                </section>

                {/* Live MCP Endpoint Tester */}
                <section className="tactical-panel rounded-2xl p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="font-display text-xl font-bold tracking-wide uppercase text-[#ECE2D0]">
                                Live MCP Endpoint Tester &amp; Tool Catalog
                            </h2>
                            <p className="mt-0.5 text-sm text-[#A89FB5]">
                                Sends real JSON-RPC 2.0{' '}
                                <code className="font-mono text-xs text-[#FFBC13]">initialize</code> +{' '}
                                <code className="font-mono text-xs text-[#FFBC13]">tools/list</code> requests to{' '}
                                <code className="font-mono text-xs text-[#5CD0FF]">POST /mcp</code> from your browser.
                            </p>
                        </div>
                        <button
                            type="button"
                            disabled={testState.status === 'running'}
                            onClick={() => void runLiveMcpTest()}
                            className="rounded-lg bg-[#26BF57] px-4 py-2 font-display text-sm font-bold tracking-wider uppercase text-[#130918] transition hover:bg-[#5EE089] disabled:opacity-50"
                        >
                            {testState.status === 'running' ? 'Testing /mcp...' : 'Run Live MCP Test'}
                        </button>
                    </div>

                    {testState.status === 'error' && (
                        <div className="mt-4 rounded-xl border border-[#E53935]/50 bg-[#E53935]/15 p-3.5 font-mono text-xs text-[#FF8A80]">
                            Error: {testState.error}
                        </div>
                    )}

                    {testState.status === 'ok' && (
                        <div className="mt-4 rounded-xl border border-[#26BF57]/45 bg-[#26BF57]/12 p-4">
                            <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
                                <span className="rounded bg-[#26BF57]/25 px-2 py-0.5 font-bold text-[#5EE089]">
                                    ONLINE
                                </span>
                                <span className="text-[#ECE2D0]">
                                    Server: <strong>{testState.serverName}</strong> v{testState.serverVersion}
                                </span>
                                <span className="text-[#5CD0FF]">Protocol: {testState.protocolVersion}</span>
                                <span className="text-[#FFD15C]">Latency: {testState.latencyMs} ms</span>
                                <span className="text-[#5EE089]">
                                    Discovered {testState.tools?.length ?? 0} live tools
                                </span>
                            </div>
                        </div>
                    )}

                    {/* Tool List (live discovered tools if tested, else server-rendered tool_summaries) */}
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        {(testState.status === 'ok' && testState.tools && testState.tools.length > 0
                            ? testState.tools.map((t) => ({
                                  name: t.name,
                                  description: t.description ?? '',
                                  read_only: t.annotations?.readOnlyHint ?? true,
                              }))
                            : tools
                        ).map((tool) => (
                            <div key={tool.name} className="rounded-xl border border-[#352F42] bg-[#17161B] p-3.5">
                                <div className="flex items-center justify-between gap-2">
                                    <code className="font-mono text-xs font-bold text-[#FFBC13]">{tool.name}</code>
                                    <span
                                        className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                                            tool.read_only
                                                ? 'border-[#00A9F2]/40 bg-[#00A9F2]/15 text-[#5CD0FF]'
                                                : 'border-[#CC3099]/45 bg-[#CC3099]/18 text-[#F58CD0]'
                                        }`}
                                    >
                                        {tool.read_only ? 'Read' : 'Write'}
                                    </span>
                                </div>
                                <p className="mt-1.5 text-xs leading-relaxed text-[#A89FB5]">{tool.description}</p>
                            </div>
                        ))}
                    </div>
                </section>

                {/* Squad & Solver Settings Form */}
                <section className="tactical-panel rounded-2xl p-5">
                    <h2 className="font-display text-xl font-bold tracking-wide uppercase text-[#ECE2D0]">
                        Squad &amp; Loot Solver Settings
                    </h2>
                    <p className="mt-0.5 text-sm text-[#A89FB5]">
                        Customize your duo callsigns and control how the multi-level craft / Speranza recycle / topside
                        salvage planner computes recommendations.
                    </p>

                    <form onSubmit={submitSettings} className="mt-4 space-y-4">
                        <div className="grid gap-4 sm:grid-cols-3">
                            <div>
                                <label
                                    htmlFor="raider-one-name"
                                    className="mb-1 block font-mono text-[11px] uppercase tracking-wider text-[#A89FB5]"
                                >
                                    Raider 1 Name
                                </label>
                                <input
                                    id="raider-one-name"
                                    type="text"
                                    value={settingsForm.data.raider_one_name}
                                    onChange={(event) => settingsForm.setData('raider_one_name', event.target.value)}
                                    className="w-full rounded-lg border border-[#352F42] bg-[#130918] px-3.5 py-2 text-sm text-[#ECE2D0] focus:border-[#FFBC13] focus:outline-none"
                                />
                                {settingsForm.errors.raider_one_name && (
                                    <p className="mt-1 text-xs text-[#FF8A80]">{settingsForm.errors.raider_one_name}</p>
                                )}
                            </div>

                            <div>
                                <label
                                    htmlFor="raider-two-name"
                                    className="mb-1 block font-mono text-[11px] uppercase tracking-wider text-[#A89FB5]"
                                >
                                    Raider 2 Name
                                </label>
                                <input
                                    id="raider-two-name"
                                    type="text"
                                    value={settingsForm.data.raider_two_name}
                                    onChange={(event) => settingsForm.setData('raider_two_name', event.target.value)}
                                    className="w-full rounded-lg border border-[#352F42] bg-[#130918] px-3.5 py-2 text-sm text-[#ECE2D0] focus:border-[#FFBC13] focus:outline-none"
                                />
                                {settingsForm.errors.raider_two_name && (
                                    <p className="mt-1 text-xs text-[#FF8A80]">{settingsForm.errors.raider_two_name}</p>
                                )}
                            </div>

                            <div>
                                <label
                                    htmlFor="max-craft-depth"
                                    className="mb-1 block font-mono text-[11px] uppercase tracking-wider text-[#A89FB5]"
                                >
                                    Max Craft Chain Depth (1–10)
                                </label>
                                <input
                                    id="max-craft-depth"
                                    type="number"
                                    min={1}
                                    max={10}
                                    value={settingsForm.data.max_craft_depth}
                                    onChange={(event) =>
                                        settingsForm.setData(
                                            'max_craft_depth',
                                            Math.min(10, Math.max(1, Number(event.target.value) || 5)),
                                        )
                                    }
                                    className="w-full rounded-lg border border-[#352F42] bg-[#130918] px-3.5 py-2 font-mono text-sm text-[#ECE2D0] focus:border-[#FFBC13] focus:outline-none"
                                />
                            </div>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#352F42] bg-[#17161B] p-3.5">
                                <input
                                    type="checkbox"
                                    checked={settingsForm.data.allow_speranza_recycling}
                                    onChange={(event) =>
                                        settingsForm.setData('allow_speranza_recycling', event.target.checked)
                                    }
                                    className="mt-1 h-4 w-4 accent-[#FFBC13]"
                                />
                                <div>
                                    <div className="text-sm font-semibold text-[#ECE2D0]">
                                        Allow Speranza Recycling Paths
                                    </div>
                                    <p className="text-xs text-[#A89FB5]">
                                        Include topside items you extract and recycle back in Speranza for higher
                                        yields.
                                    </p>
                                </div>
                            </label>

                            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#352F42] bg-[#17161B] p-3.5">
                                <input
                                    type="checkbox"
                                    checked={settingsForm.data.allow_topside_salvaging}
                                    onChange={(event) =>
                                        settingsForm.setData('allow_topside_salvaging', event.target.checked)
                                    }
                                    className="mt-1 h-4 w-4 accent-[#FFBC13]"
                                />
                                <div>
                                    <div className="text-sm font-semibold text-[#ECE2D0]">
                                        Allow Topside In-Raid Salvaging Paths
                                    </div>
                                    <p className="text-xs text-[#A89FB5]">
                                        Include items you can salvage directly in-raid to save backpack weight.
                                    </p>
                                </div>
                            </label>
                        </div>

                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={settingsForm.processing}
                                className="rounded-lg bg-[#FFBC13] px-5 py-2.5 font-display text-sm font-bold tracking-wider uppercase text-[#130918] transition hover:bg-[#FFD15C] disabled:opacity-50"
                            >
                                {settingsForm.processing ? 'Saving...' : 'Save Squad Settings'}
                            </button>
                        </div>
                    </form>
                </section>
            </div>
        </AppLayout>
    );
}
