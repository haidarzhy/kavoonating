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
    codeTag,
    title,
    subtitle,
    code,
}: {
    codeTag: string;
    title: string;
    subtitle: string;
    code: string;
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
        <div className="flex flex-col justify-between bg-[#181815] p-4">
            <div>
                <div className="flex items-start justify-between gap-2">
                    <div>
                        <span className="bg-[#ECE2D0] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#0C0C0B]">
                            {codeTag}
                        </span>
                        <h3 className="mt-2 font-display text-xl font-extrabold tracking-[0.04em] uppercase text-[#F4EDE0]">
                            {title}
                        </h3>
                        <p className="mt-0.5 text-xs text-[#969184]">{subtitle}</p>
                    </div>
                    <button
                        type="button"
                        onClick={handleCopy}
                        className={`shrink-0 border px-3 py-1.5 font-mono text-[11px] font-bold uppercase transition ${
                            copied
                                ? 'border-[#26BF57] bg-[#26BF57] text-[#0C0C0B]'
                                : 'border-[#3E3D35] bg-[#121210] text-[#F4EDE0] hover:border-[#FFBC13] hover:bg-[#FFBC13] hover:text-[#0C0C0B]'
                        }`}
                    >
                        {copied ? 'COPIED' : 'COPY'}
                    </button>
                </div>
                <pre className="mt-3 overflow-x-auto border border-[#2F2E28] bg-[#0C0C0B] p-3 font-mono text-xs leading-relaxed text-[#ECE2D0]">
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

    const displayedTools =
        testState.status === 'ok' && testState.tools && testState.tools.length > 0
            ? testState.tools.map((t) => ({
                  name: t.name,
                  description: t.description ?? '',
                  read_only: t.annotations?.readOnlyHint ?? true,
              }))
            : tools;

    return (
        <AppLayout title="MCP Link & Config">
            <div className="space-y-5">
                {/* Framed Dossier Hero */}
                <section className="arc-frame relative overflow-hidden">
                    <img
                        src={ARC_ARTWORK.feature3}
                        alt="ARC Raiders MCP Relay"
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35 grayscale contrast-125"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0C0C0B] via-[#0C0C0B]/94 to-[#0C0C0B]/45" />
                    <div className="arc-stripes-v pointer-events-none absolute inset-y-0 left-0 w-1.5" />

                    <div className="relative z-10 p-5 pl-6 sm:p-7 sm:pl-8">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.16em]">
                            <span className="bg-[#26BF57] px-2 py-0.5 text-[#0C0C0B]">AUTHLESS STREAMABLE HTTP</span>
                            <span className="bg-[#ECE2D0] px-2 py-0.5 text-[#0C0C0B]">MCP // READ + WRITE</span>
                        </div>
                        <h1 className="mt-2.5 font-display text-4xl font-extrabold leading-none tracking-[0.04em] uppercase text-[#F4EDE0]">
                            SCREENSHOT-TO-TRACKER AI UPLINK
                        </h1>
                        <p className="mt-2 max-w-3xl text-sm text-[#ECE2D0]/85">
                            No accounts, no OAuth, no PINs. Connect <strong className="text-[#FFBC13]">Claude</strong>,{' '}
                            <strong className="text-[#FFBC13]">Antigravity</strong>, or{' '}
                            <strong className="text-[#FFBC13]">ChatGPT</strong> directly to Kavoonating — then paste a
                            screenshot of your stash, workbench upgrades, weapon blueprints, or topside crate to query
                            and update your live tracker.
                        </p>

                        {/* Inverted Warm-Bone Endpoint Rail */}
                        <div className="mt-5 flex flex-wrap items-stretch gap-2">
                            <div className="flex min-w-0 flex-1 items-center gap-3 border border-[#ECE2D0] bg-[#ECE2D0] px-3.5 py-2 text-[#0C0C0B] sm:max-w-xl">
                                <span className="bg-[#0C0C0B] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#FFBC13]">
                                    URL
                                </span>
                                <code className="truncate font-mono text-xs font-bold sm:text-sm">
                                    {endpointForSnippets}
                                </code>
                            </div>
                            <button
                                type="button"
                                onClick={copyEndpointUrl}
                                className="arc-chamfer-sm bg-[#FFBC13] px-5 py-2 font-display text-sm font-extrabold tracking-[0.08em] uppercase text-[#0C0C0B] transition hover:bg-[#F4EDE0]"
                            >
                                {urlCopied ? 'COPIED URL' : 'COPY MCP URL'}
                            </button>
                        </div>

                        {currentMcpUrl && currentMcpUrl !== endpointForSnippets && (
                            <p className="mt-2 font-mono text-[11px] uppercase text-[#969184]">
                                LOCAL HOST ENDPOINT: <span className="text-[#00A9E0]">{currentMcpUrl}</span>
                            </p>
                        )}
                    </div>
                </section>

                {/* SEC.01 // Client Configuration */}
                <section className="arc-frame">
                    <div className="flex items-center gap-2.5 border-b border-[#2F2E28] bg-[#121210] px-4 py-2.5">
                        <span className="h-2.5 w-2.5 bg-[#FFBC13]" />
                        <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#969184]">
                            SEC.01 //
                        </span>
                        <h2 className="font-display text-lg font-bold tracking-[0.05em] uppercase text-[#F4EDE0]">
                            CLIENT CONFIGURATION (ZERO AUTH)
                        </h2>
                    </div>

                    <div className="grid divide-y divide-[#2F2E28] lg:grid-cols-2 lg:divide-x">
                        <CopySnippetCard
                            codeTag="CLAUDE.AI"
                            title="CLAUDE WEB & DESKTOP"
                            subtitle="Settings → Connectors → Add Custom Connector → paste URL and leave Auth as 'No sign-in'."
                            code={`Name: Kavoonating ARC Raiders\nURL:  ${endpointForSnippets}\nAuth: None (No sign-in)`}
                        />

                        <CopySnippetCard
                            codeTag="CLAUDE CODE"
                            title="CLAUDE CODE CLI"
                            subtitle={`Run once to register all ${displayedTools.length} read-write ARC Raiders tools.`}
                            code={claudeCodeSnippet}
                        />

                        <CopySnippetCard
                            codeTag="ANTIGRAVITY"
                            title="ANTIGRAVITY MCP CONFIG"
                            subtitle="Add to ~/.gemini/config/mcp_config.json (or Customizations → MCP Servers)."
                            code={antigravitySnippet}
                        />

                        <CopySnippetCard
                            codeTag="CHATGPT // CODEX"
                            title="CHATGPT CONNECTOR / CODEX CLI"
                            subtitle="In ChatGPT Connectors choose 'No authentication' with the URL above, or add to Codex config.toml:"
                            code={codexTomlSnippet}
                        />
                    </div>
                </section>

                {/* SEC.02 // Live MCP Endpoint Diagnostic & Tool Catalog */}
                <section className="arc-frame">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2F2E28] bg-[#121210] px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                            <span className="h-2.5 w-2.5 bg-[#26BF57]" />
                            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#969184]">
                                SEC.02 //
                            </span>
                            <h2 className="font-display text-lg font-bold tracking-[0.05em] uppercase text-[#F4EDE0]">
                                LIVE MCP DIAGNOSTIC &amp; TOOL MANIFEST ({displayedTools.length})
                            </h2>
                        </div>
                        <button
                            type="button"
                            disabled={testState.status === 'running'}
                            onClick={() => void runLiveMcpTest()}
                            className="arc-chamfer-sm bg-[#26BF57] px-4 py-1.5 font-display text-sm font-extrabold tracking-[0.08em] uppercase text-[#0C0C0B] transition hover:bg-[#F4EDE0] disabled:opacity-50"
                        >
                            {testState.status === 'running' ? 'PINGING /MCP...' : 'RUN LIVE TEST'}
                        </button>
                    </div>

                    {testState.status === 'error' && (
                        <div className="border-b border-[#E62E2D] bg-[#E62E2D]/15 px-4 py-3 font-mono text-xs text-[#FF6B6A]">
                            FAULT: {testState.error}
                        </div>
                    )}

                    {testState.status === 'ok' && (
                        <div className="flex flex-wrap items-center gap-4 border-b border-[#26BF57]/50 bg-[#26BF57]/12 px-4 py-2.5 font-mono text-xs uppercase tabular-nums">
                            <span className="bg-[#26BF57] px-2 py-0.5 font-bold text-[#0C0C0B]">ONLINE</span>
                            <span className="text-[#F4EDE0]">
                                {testState.serverName} v{testState.serverVersion}
                            </span>
                            <span className="text-[#00A9E0]">PROTO: {testState.protocolVersion}</span>
                            <span className="text-[#FFBC13]">{testState.latencyMs} MS</span>
                            <span className="text-[#26BF57]">TOOLS: {testState.tools?.length ?? 0}</span>
                        </div>
                    )}

                    <div className="grid divide-y divide-[#2F2E28] sm:grid-cols-2 sm:divide-x">
                        {displayedTools.map((tool, idx) => (
                            <div key={tool.name} className="bg-[#181815] p-3.5">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <span className="font-mono text-[10px] text-[#6E6A60] tabular-nums">
                                            {String(idx + 1).padStart(2, '0')}
                                        </span>
                                        <code className="font-mono text-xs font-bold text-[#FFBC13]">{tool.name}</code>
                                    </div>
                                    <span
                                        className={`px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                                            tool.read_only
                                                ? 'bg-[#00A9E0] text-[#0C0C0B]'
                                                : 'bg-[#F37021] text-[#0C0C0B]'
                                        }`}
                                    >
                                        {tool.read_only ? 'READ' : 'WRITE'}
                                    </span>
                                </div>
                                <p className="mt-1.5 text-xs leading-relaxed text-[#969184]">{tool.description}</p>
                            </div>
                        ))}
                    </div>
                </section>

                {/* SEC.03 // Squad & Solver Parameters */}
                <section className="arc-frame">
                    <div className="flex items-center gap-2.5 border-b border-[#2F2E28] bg-[#121210] px-4 py-2.5">
                        <span className="h-2.5 w-2.5 bg-[#00A9E0]" />
                        <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[#969184]">
                            SEC.03 //
                        </span>
                        <h2 className="font-display text-lg font-bold tracking-[0.05em] uppercase text-[#F4EDE0]">
                            SQUAD CALLSIGNS &amp; SOLVER PARAMETERS
                        </h2>
                    </div>

                    <form onSubmit={submitSettings} className="space-y-4 p-4">
                        <div className="grid gap-3 sm:grid-cols-3">
                            <div>
                                <label
                                    htmlFor="raider-one-name"
                                    className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-[#969184]"
                                >
                                    RAIDER 1 CALLSIGN
                                </label>
                                <input
                                    id="raider-one-name"
                                    type="text"
                                    value={settingsForm.data.raider_one_name}
                                    onChange={(event) => settingsForm.setData('raider_one_name', event.target.value)}
                                    className="w-full border border-[#3E3D35] bg-[#0C0C0B] px-3 py-2 font-mono text-xs text-[#F4EDE0] focus:border-[#FFBC13] focus:outline-none"
                                />
                                {settingsForm.errors.raider_one_name && (
                                    <p className="mt-1 font-mono text-[11px] text-[#E62E2D]">
                                        {settingsForm.errors.raider_one_name}
                                    </p>
                                )}
                            </div>

                            <div>
                                <label
                                    htmlFor="raider-two-name"
                                    className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-[#969184]"
                                >
                                    RAIDER 2 CALLSIGN
                                </label>
                                <input
                                    id="raider-two-name"
                                    type="text"
                                    value={settingsForm.data.raider_two_name}
                                    onChange={(event) => settingsForm.setData('raider_two_name', event.target.value)}
                                    className="w-full border border-[#3E3D35] bg-[#0C0C0B] px-3 py-2 font-mono text-xs text-[#F4EDE0] focus:border-[#FFBC13] focus:outline-none"
                                />
                                {settingsForm.errors.raider_two_name && (
                                    <p className="mt-1 font-mono text-[11px] text-[#E62E2D]">
                                        {settingsForm.errors.raider_two_name}
                                    </p>
                                )}
                            </div>

                            <div>
                                <label
                                    htmlFor="max-craft-depth"
                                    className="mb-1 block font-mono text-[10px] font-bold uppercase tracking-wider text-[#969184]"
                                >
                                    MAX CRAFT DEPTH (1–10)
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
                                    className="w-full border border-[#3E3D35] bg-[#0C0C0B] px-3 py-2 font-mono text-xs text-[#FFBC13] tabular-nums focus:border-[#FFBC13] focus:outline-none"
                                />
                            </div>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                            <label className="flex cursor-pointer items-start gap-3 border border-[#2F2E28] bg-[#121210] p-3.5 transition hover:border-[#3E3D35]">
                                <input
                                    type="checkbox"
                                    checked={settingsForm.data.allow_speranza_recycling}
                                    onChange={(event) =>
                                        settingsForm.setData('allow_speranza_recycling', event.target.checked)
                                    }
                                    className="mt-0.5 h-4 w-4 accent-[#FFBC13]"
                                />
                                <div>
                                    <div className="font-mono text-xs font-bold uppercase text-[#F4EDE0]">
                                        ALLOW SPERANZA RECYCLING PATHS
                                    </div>
                                    <p className="mt-0.5 text-xs text-[#969184]">
                                        Include topside items extracted back to Speranza for higher recycle yields.
                                    </p>
                                </div>
                            </label>

                            <label className="flex cursor-pointer items-start gap-3 border border-[#2F2E28] bg-[#121210] p-3.5 transition hover:border-[#3E3D35]">
                                <input
                                    type="checkbox"
                                    checked={settingsForm.data.allow_topside_salvaging}
                                    onChange={(event) =>
                                        settingsForm.setData('allow_topside_salvaging', event.target.checked)
                                    }
                                    className="mt-0.5 h-4 w-4 accent-[#FFBC13]"
                                />
                                <div>
                                    <div className="font-mono text-xs font-bold uppercase text-[#F4EDE0]">
                                        ALLOW TOPSIDE IN-RAID SALVAGING PATHS
                                    </div>
                                    <p className="mt-0.5 text-xs text-[#969184]">
                                        Include items you can salvage topside to save pack weight mid-raid.
                                    </p>
                                </div>
                            </label>
                        </div>

                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={settingsForm.processing}
                                className="arc-chamfer-sm bg-[#FFBC13] px-5 py-2.5 font-display text-sm font-extrabold tracking-[0.08em] uppercase text-[#0C0C0B] transition hover:bg-[#F4EDE0] disabled:opacity-50"
                            >
                                {settingsForm.processing ? 'SAVING...' : 'COMMIT PARAMETERS'}
                            </button>
                        </div>
                    </form>
                </section>
            </div>
        </AppLayout>
    );
}
