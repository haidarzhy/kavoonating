import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getLootTierStyle, zoneMicroCode } from '@/types/arc';

export interface TacticalMapPoi {
    slug: string;
    name: string;
    layer: string;
    loot_tier: string;
    loot_zones: string[];
    matched_zones?: string[];
    x_pct: number;
    y_pct: number;
    key_or_puzzle: string | null;
    notes: string | null;
    match_count?: number;
    is_highlighted?: boolean;
    is_explicit_callout?: boolean;
    callout_note?: string | null;
}

export interface InteractiveTacticalMapProps {
    mapName: string;
    tacticalMapUrl: string;
    secondaryMapUrl?: string | null;
    primaryLayerLabel?: string;
    secondaryLayerLabel?: string | null;
    isDynamicLoot?: boolean;
    pois: TacticalMapPoi[];
    selectedPoiSlug?: string | null;
    onSelectPoi?: (poi: TacticalMapPoi) => void;
    zoneIcons?: Record<string, string>;
    compact?: boolean;
    activeLayer?: 'primary' | 'secondary';
    onLayerChange?: (layer: 'primary' | 'secondary') => void;
    footerRight?: React.ReactNode;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 3.2;
const ZOOM_STEP = 0.35;

function normalizeLayer(layer: string | null | undefined): 'primary' | 'secondary' {
    const val = (layer ?? 'primary').trim().toLowerCase();
    if (val === 'secondary' || val === 'underground' || val === 'lower') {
        return 'secondary';
    }
    return 'primary';
}

function clamp(val: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, val));
}

export function InteractiveTacticalMap({
    mapName,
    tacticalMapUrl,
    secondaryMapUrl = null,
    primaryLayerLabel = 'Surface',
    secondaryLayerLabel = null,
    isDynamicLoot = false,
    pois,
    selectedPoiSlug = null,
    onSelectPoi,
    zoneIcons = {},
    compact = false,
    activeLayer: controlledLayer,
    onLayerChange,
    footerRight,
}: InteractiveTacticalMapProps) {
    const hasSecondaryLayer = Boolean(secondaryMapUrl && secondaryMapUrl.trim().length > 0);

    const [internalLayer, setInternalLayer] = useState<'primary' | 'secondary'>('primary');
    const activeLayer = hasSecondaryLayer ? (controlledLayer ?? internalLayer) : 'primary';

    const setLayer = useCallback(
        (next: 'primary' | 'secondary') => {
            if (!hasSecondaryLayer && next === 'secondary') {
                return;
            }
            if (onLayerChange) {
                onLayerChange(next);
            } else {
                setInternalLayer(next);
            }
        },
        [hasSecondaryLayer, onLayerChange],
    );

    const [zoom, setZoom] = useState(1);
    const [pan, setPan] = useState({ x: 0, y: 0 });
    const [isDragging, setIsDragging] = useState(false);
    const [hoveredSlug, setHoveredSlug] = useState<string | null>(null);
    const [showAllLabels, setShowAllLabels] = useState(false);
    const [imageLoaded, setImageLoaded] = useState(false);
    const [imageFailed, setImageFailed] = useState(false);

    const viewportRef = useRef<HTMLDivElement | null>(null);
    const imgRef = useRef<HTMLImageElement | null>(null);
    const prevSelectedPoiRef = useRef<string | null>(selectedPoiSlug);
    const dragRef = useRef<{
        pointerId: number;
        startX: number;
        startY: number;
        originPanX: number;
        originPanY: number;
    } | null>(null);

    const activeMapUrl = useMemo(() => {
        if (activeLayer === 'secondary' && secondaryMapUrl && secondaryMapUrl.trim().length > 0) {
            return secondaryMapUrl.trim();
        }
        return tacticalMapUrl && tacticalMapUrl.trim().length > 0 ? tacticalMapUrl.trim() : null;
    }, [activeLayer, secondaryMapUrl, tacticalMapUrl]);

    const primaryCount = useMemo(() => pois.filter((poi) => normalizeLayer(poi.layer) === 'primary').length, [pois]);
    const secondaryCount = useMemo(
        () => pois.filter((poi) => normalizeLayer(poi.layer) === 'secondary').length,
        [pois],
    );

    const visiblePois = useMemo(
        () => pois.filter((poi) => normalizeLayer(poi.layer) === activeLayer),
        [pois, activeLayer],
    );

    // Reset zoom/pan and image loading state when map image changes
    useEffect(() => {
        setZoom(1);
        setPan({ x: 0, y: 0 });
        setHoveredSlug(null);
        setImageFailed(false);
        if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
            setImageLoaded(true);
        } else {
            setImageLoaded(false);
        }
    }, [activeMapUrl]);

    // Auto-switch layer ONLY when selectedPoiSlug actually changes to a new POI (never override manual layer toggles)
    useEffect(() => {
        if (prevSelectedPoiRef.current === selectedPoiSlug) {
            return;
        }
        prevSelectedPoiRef.current = selectedPoiSlug;

        if (!selectedPoiSlug || !hasSecondaryLayer || controlledLayer !== undefined) {
            return;
        }
        const selected = pois.find((p) => p.slug === selectedPoiSlug);
        if (!selected) {
            return;
        }
        setInternalLayer(normalizeLayer(selected.layer));
    }, [selectedPoiSlug, pois, hasSecondaryLayer, controlledLayer]);

    const clampPan = useCallback((nextX: number, nextY: number, targetZoom: number) => {
        if (targetZoom <= 1.01) {
            return { x: 0, y: 0 };
        }
        const rect = viewportRef.current?.getBoundingClientRect();
        const width = rect?.width ?? 720;
        const height = rect?.height ?? 520;
        const maxPanX = Math.max(80, (width * (targetZoom - 1)) / 2 + 48);
        const maxPanY = Math.max(80, (height * (targetZoom - 1)) / 2 + 48);
        return {
            x: clamp(nextX, -maxPanX, maxPanX),
            y: clamp(nextY, -maxPanY, maxPanY),
        };
    }, []);

    const applyZoom = useCallback(
        (updater: (prev: number) => number) => {
            setZoom((prevZoom) => {
                const nextZoom = Number(clamp(updater(prevZoom), MIN_ZOOM, MAX_ZOOM).toFixed(2));
                setPan((prevPan) => {
                    if (nextZoom <= 1.01) {
                        return { x: 0, y: 0 };
                    }
                    const ratio = nextZoom / prevZoom;
                    return clampPan(prevPan.x * ratio, prevPan.y * ratio, nextZoom);
                });
                return nextZoom;
            });
        },
        [clampPan],
    );

    const resetView = useCallback(() => {
        setZoom(1);
        setPan({ x: 0, y: 0 });
    }, []);

    // Smooth wheel zoom on full-page map (or Ctrl/Meta+wheel in compact mode so page scroll isn't hijacked)
    useEffect(() => {
        const el = viewportRef.current;
        if (!el) {
            return;
        }
        function handleWheel(event: WheelEvent) {
            if (compact && !event.ctrlKey && !event.metaKey) {
                return;
            }
            event.preventDefault();
            const direction = event.deltaY < 0 ? 1 : -1;
            const delta = direction * 0.22;
            applyZoom((prev) => prev + delta);
        }

        el.addEventListener('wheel', handleWheel, { passive: false });
        return () => {
            el.removeEventListener('wheel', handleWheel);
        };
    }, [compact, applyZoom]);

    function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
        if (event.button !== 0) {
            return;
        }
        const target = event.target as HTMLElement | null;
        if (target?.closest('button') || target?.closest('a')) {
            return;
        }
        if (zoom <= 1.01) {
            return;
        }
        event.currentTarget.setPointerCapture(event.pointerId);
        dragRef.current = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            originPanX: pan.x,
            originPanY: pan.y,
        };
        setIsDragging(true);
    }

    function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) {
            return;
        }
        const dx = event.clientX - drag.startX;
        const dy = event.clientY - drag.startY;
        setPan(clampPan(drag.originPanX + dx, drag.originPanY + dy, zoom));
    }

    function handlePointerEnd(event: React.PointerEvent<HTMLDivElement>) {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) {
            return;
        }
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
        }
        dragRef.current = null;
        setIsDragging(false);
    }

    function handlePoiClick(poi: TacticalMapPoi) {
        onSelectPoi?.(poi);
        if (zoom > 1.05 && imgRef.current) {
            const imgW = imgRef.current.clientWidth;
            const imgH = imgRef.current.clientHeight;
            if (imgW > 0 && imgH > 0) {
                const offsetX = (0.5 - poi.x_pct / 100) * imgW * zoom;
                const offsetY = (0.5 - poi.y_pct / 100) * imgH * zoom;
                setPan(clampPan(offsetX, offsetY, zoom));
            }
        }
    }

    const markerCounterScale = 1 / Math.pow(zoom, 0.72);
    const viewportHeightClass = compact ? 'h-[360px] sm:h-[420px]' : 'h-[480px] sm:h-[580px] lg:h-[620px]';
    const imgMaxHeightClass = compact
        ? 'max-h-[344px] sm:max-h-[404px]'
        : 'max-h-[464px] sm:max-h-[564px] lg:max-h-[604px]';

    return (
        <div className="arc-frame flex flex-col overflow-hidden">
            {/* Top Telemetry HUD Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2F2E28] bg-[#121210] px-3 py-2">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="h-2 w-2 bg-[#FFBC13]" />
                    <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#969184]">
                        SECTOR RADAR //
                    </span>
                    <span className="font-display text-base font-extrabold tracking-[0.05em] uppercase text-[#F4EDE0]">
                        {mapName}
                    </span>
                    {isDynamicLoot && (
                        <span className="bg-[#00A9E0] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-[#0C0C0B]">
                            DYNAMIC LOOT
                        </span>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                    {/* Layer Switcher for Dual-Layer Maps */}
                    {hasSecondaryLayer && (
                        <div className="mr-1 inline-flex border border-[#3E3D35] bg-[#0C0C0B]">
                            <button
                                type="button"
                                onClick={() => setLayer('primary')}
                                className={`px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wider transition ${
                                    activeLayer === 'primary'
                                        ? 'bg-[#ECE2D0] text-[#0C0C0B]'
                                        : 'text-[#969184] hover:text-[#F4EDE0]'
                                }`}
                            >
                                {primaryLayerLabel.toUpperCase()} ({primaryCount})
                            </button>
                            <button
                                type="button"
                                onClick={() => setLayer('secondary')}
                                className={`border-l border-[#3E3D35] px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wider transition ${
                                    activeLayer === 'secondary'
                                        ? 'bg-[#00A9E0] text-[#0C0C0B]'
                                        : 'text-[#969184] hover:text-[#F4EDE0]'
                                }`}
                            >
                                {(secondaryLayerLabel || 'Underground').toUpperCase()} ({secondaryCount})
                            </button>
                        </div>
                    )}

                    <button
                        type="button"
                        onClick={() => setShowAllLabels((prev) => !prev)}
                        className={`border px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wider transition ${
                            showAllLabels
                                ? 'border-[#FFBC13] bg-[#FFBC13] text-[#0C0C0B]'
                                : 'border-[#3E3D35] bg-[#181815] text-[#969184] hover:border-[#ECE2D0]/60 hover:text-[#F4EDE0]'
                        }`}
                        title="Toggle persistent POI name labels"
                    >
                        LABELS
                    </button>

                    {/* Zoom Controls */}
                    <div className="inline-flex items-center border border-[#3E3D35] bg-[#0C0C0B] font-mono text-[10px] font-bold tabular-nums">
                        <button
                            type="button"
                            onClick={() => applyZoom((z) => z - ZOOM_STEP)}
                            disabled={zoom <= MIN_ZOOM}
                            aria-label="Zoom out"
                            className="px-2 py-1 text-[#ECE2D0] transition hover:bg-[#1F1F1B] hover:text-[#FFBC13] disabled:opacity-35"
                        >
                            −
                        </button>
                        <span className="border-x border-[#2F2E28] px-2 py-1 text-[#FFBC13]">{zoom.toFixed(1)}X</span>
                        <button
                            type="button"
                            onClick={() => applyZoom((z) => z + ZOOM_STEP)}
                            disabled={zoom >= MAX_ZOOM}
                            aria-label="Zoom in"
                            className="px-2 py-1 text-[#ECE2D0] transition hover:bg-[#1F1F1B] hover:text-[#FFBC13] disabled:opacity-35"
                        >
                            +
                        </button>
                        <button
                            type="button"
                            onClick={resetView}
                            disabled={zoom === 1 && pan.x === 0 && pan.y === 0}
                            className="border-l border-[#2F2E28] px-2 py-1 uppercase text-[#969184] transition hover:bg-[#1F1F1B] hover:text-[#F4EDE0] disabled:opacity-35"
                        >
                            RESET
                        </button>
                    </div>
                </div>
            </div>

            {/* Interactive Map Viewport */}
            <div
                ref={viewportRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerEnd}
                onPointerCancel={handlePointerEnd}
                onDoubleClick={() => applyZoom((z) => (z < 1.8 ? 2.0 : 1.0))}
                className={`arc-drafting-grid relative flex w-full items-center justify-center overflow-hidden bg-[#0C0C0B] select-none ${viewportHeightClass} ${
                    zoom > 1.01 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-default'
                }`}
            >
                {/* Corner Aerospace Reticle Brackets */}
                <div className="pointer-events-none absolute top-2.5 left-2.5 z-20 h-4 w-4 border-t-2 border-l-2 border-[#ECE2D0]/45" />
                <div className="pointer-events-none absolute top-2.5 right-2.5 z-20 h-4 w-4 border-t-2 border-r-2 border-[#ECE2D0]/45" />
                <div className="pointer-events-none absolute bottom-2.5 left-2.5 z-20 h-4 w-4 border-b-2 border-l-2 border-[#ECE2D0]/45" />
                <div className="pointer-events-none absolute right-2.5 bottom-2.5 z-20 h-4 w-4 border-r-2 border-b-2 border-[#ECE2D0]/45" />

                {/* Subtle HUD Telemetry Stamp */}
                <div className="pointer-events-none absolute top-3 left-4 z-20 bg-[#0C0C0B]/85 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.16em] text-[#969184]">
                    LAYER:{' '}
                    <span className="text-[#ECE2D0]">
                        {activeLayer === 'secondary'
                            ? (secondaryLayerLabel || 'UNDERGROUND').toUpperCase()
                            : primaryLayerLabel.toUpperCase()}
                    </span>{' '}
                    // POIS: <span className="text-[#FFBC13] tabular-nums">{visiblePois.length}</span>
                </div>

                {zoom > 1.01 && (
                    <div className="pointer-events-none absolute top-3 right-4 z-20 bg-[#0C0C0B]/85 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-[#00A9E0]">
                        DRAG TO PAN
                    </div>
                )}

                {/* Zoomable & Pannable Map Stage */}
                <div
                    className="relative flex max-h-full max-w-full items-center justify-center p-2"
                    style={{
                        transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
                        transformOrigin: 'center center',
                        transition: isDragging ? 'none' : 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                >
                    <div className="relative inline-block">
                        {activeMapUrl && !imageFailed ? (
                            <>
                                {!imageLoaded && (
                                    <div className="flex h-[320px] w-[480px] max-w-full items-center justify-center border border-[#2F2E28] bg-[#121210] font-mono text-[11px] uppercase tracking-widest text-[#969184]">
                                        LOADING TACTICAL RECON FEED...
                                    </div>
                                )}
                                <img
                                    ref={imgRef}
                                    src={activeMapUrl}
                                    alt={`${mapName} tactical map`}
                                    draggable={false}
                                    onLoad={() => setImageLoaded(true)}
                                    onError={() => {
                                        setImageFailed(true);
                                        setImageLoaded(true);
                                    }}
                                    className={`block h-auto w-auto max-w-full border border-[#2F2E28] object-contain select-none ${imgMaxHeightClass} ${
                                        imageLoaded ? 'opacity-100' : 'h-0 opacity-0'
                                    }`}
                                />
                            </>
                        ) : (
                            <div className="arc-drafting-grid flex h-[360px] w-[540px] max-w-full flex-col items-center justify-center border border-[#3E3D35] bg-[#121210] p-6 text-center">
                                <span className="font-mono text-xs font-bold uppercase tracking-widest text-[#FFBC13]">
                                    TACTICAL GRID FALLBACK // {mapName.toUpperCase()}
                                </span>
                                <span className="mt-1 font-mono text-[10px] uppercase text-[#6E6A60]">
                                    SELECT WAYPOINTS BELOW TO INSPECT POI TELEMETRY
                                </span>
                            </div>
                        )}

                        {/* POI Waypoint Overlay (aligned 1:1 with the map image rectangle) */}
                        {(imageLoaded || imageFailed || !activeMapUrl) && (
                            <div className="pointer-events-none absolute inset-0">
                                {visiblePois.map((poi) => {
                                    const tierStyle = getLootTierStyle(poi.loot_tier);
                                    const isSelected = selectedPoiSlug === poi.slug;
                                    const isHovered = hoveredSlug === poi.slug;
                                    const matchCount = poi.match_count ?? 0;
                                    const isGoalHit = Boolean(
                                        poi.is_highlighted || poi.is_explicit_callout || matchCount > 0,
                                    );
                                    const showCallout = isSelected || isHovered;
                                    const flipCalloutBelow = poi.y_pct < 22;
                                    const alignCalloutLeft = poi.x_pct < 22;
                                    const alignCalloutRight = poi.x_pct > 78;

                                    const calloutPosClasses = [
                                        flipCalloutBelow ? 'top-full mt-2' : 'bottom-full mb-2',
                                        alignCalloutLeft
                                            ? 'left-0'
                                            : alignCalloutRight
                                              ? 'right-0'
                                              : 'left-1/2 -translate-x-1/2',
                                    ].join(' ');

                                    return (
                                        <div
                                            key={poi.slug}
                                            className={`pointer-events-auto absolute ${
                                                isSelected ? 'z-30' : isHovered ? 'z-25' : isGoalHit ? 'z-20' : 'z-10'
                                            }`}
                                            style={{
                                                left: `${clamp(poi.x_pct, 2, 98)}%`,
                                                top: `${clamp(poi.y_pct, 2, 98)}%`,
                                                transform: `translate(-50%, -50%) scale(${markerCounterScale})`,
                                            }}
                                        >
                                            <button
                                                type="button"
                                                onPointerDown={(e) => e.stopPropagation()}
                                                onMouseEnter={() => setHoveredSlug(poi.slug)}
                                                onMouseLeave={() =>
                                                    setHoveredSlug((prev) => (prev === poi.slug ? null : prev))
                                                }
                                                onFocus={() => setHoveredSlug(poi.slug)}
                                                onBlur={() =>
                                                    setHoveredSlug((prev) => (prev === poi.slug ? null : prev))
                                                }
                                                onClick={() => handlePoiClick(poi)}
                                                aria-label={`${poi.name} (${tierStyle.label})`}
                                                className="group relative flex items-center justify-center p-1 focus:outline-none"
                                            >
                                                {/* Pulsing ARC Yellow Target Reticle for Active Goal / Callout Hits */}
                                                {isGoalHit && (
                                                    <span
                                                        className="pointer-events-none absolute -inset-1.5 animate-ping border border-[#FFBC13]/80 opacity-60"
                                                        style={{ animationDuration: '2.4s' }}
                                                    />
                                                )}

                                                {/* Selected Targeting Bracket */}
                                                {isSelected && (
                                                    <span className="pointer-events-none absolute -inset-2 border-2 border-[#FFBC13] shadow-[0_0_0_2px_rgba(12,12,11,0.9)]" />
                                                )}

                                                {/* Core Tactical Waypoint Marker */}
                                                <span
                                                    className={`relative flex items-center justify-center border-2 bg-[#0C0C0B]/95 shadow-[0_2px_8px_rgba(0,0,0,0.85)] transition-transform group-hover:scale-115 ${
                                                        isSelected ? 'h-6 w-6' : isGoalHit ? 'h-5 w-5' : 'h-4 w-4'
                                                    }`}
                                                    style={{
                                                        borderColor: isSelected
                                                            ? '#FFBC13'
                                                            : poi.is_explicit_callout
                                                              ? '#FFBC13'
                                                              : tierStyle.color,
                                                    }}
                                                >
                                                    <span
                                                        className={`block rotate-45 ${
                                                            isSelected || isGoalHit ? 'h-2 w-2' : 'h-1.5 w-1.5'
                                                        }`}
                                                        style={{
                                                            backgroundColor: poi.is_explicit_callout
                                                                ? '#FFBC13'
                                                                : tierStyle.color,
                                                        }}
                                                    />
                                                </span>

                                                {/* Goal / Match Count Badge */}
                                                {(matchCount > 0 || poi.is_explicit_callout) && (
                                                    <span className="pointer-events-none absolute -top-2 -right-2.5 border border-[#0C0C0B] bg-[#FFBC13] px-1 py-0 font-mono text-[9px] leading-[14px] font-extrabold text-[#0C0C0B] tabular-nums shadow">
                                                        {poi.is_explicit_callout && matchCount === 0
                                                            ? '★'
                                                            : `+${matchCount}`}
                                                    </span>
                                                )}

                                                {/* Key / Puzzle Micro Indicator */}
                                                {poi.key_or_puzzle && (
                                                    <span
                                                        className="pointer-events-none absolute -right-2 -bottom-2 flex h-3.5 w-3.5 items-center justify-center border border-[#0C0C0B] bg-[#F37021] text-[#0C0C0B] shadow"
                                                        title={`Key / Puzzle: ${poi.key_or_puzzle}`}
                                                    >
                                                        <svg
                                                            viewBox="0 0 12 12"
                                                            className="h-2.5 w-2.5"
                                                            fill="currentColor"
                                                            aria-hidden="true"
                                                        >
                                                            <path d="M4.2 2a2.2 2.2 0 1 0 1.98 3.15H8.5v1.35h1.2V5.15H11V3.85H6.18A2.2 2.2 0 0 0 4.2 2Zm0 3a.8.8 0 1 1 0-1.6.8.8 0 0 1 0 1.6Z" />
                                                        </svg>
                                                    </span>
                                                )}
                                            </button>

                                            {/* Compact Persistent Label (when LABELS toggle is on and not hovered/selected) */}
                                            {showAllLabels && !showCallout && (
                                                <div className="pointer-events-none absolute top-full left-1/2 mt-1 -translate-x-1/2 whitespace-nowrap border border-[#3E3D35] bg-[#0C0C0B]/92 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-[#ECE2D0]">
                                                    {poi.name}
                                                </div>
                                            )}

                                            {/* Rich Floating Callout Card on Hover or Selection */}
                                            {showCallout && (
                                                <div
                                                    className={`pointer-events-none absolute z-40 w-max max-w-[230px] border border-[#ECE2D0] bg-[#0C0C0B]/96 p-2 shadow-[0_6px_20px_rgba(0,0,0,0.9)] ${calloutPosClasses}`}
                                                    style={{ borderLeftWidth: '3px', borderLeftColor: tierStyle.color }}
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="font-display text-sm leading-tight font-extrabold tracking-wide uppercase text-[#F4EDE0]">
                                                            {poi.name}
                                                        </span>
                                                        <span
                                                            className={`shrink-0 px-1 py-0.5 font-mono text-[8px] font-bold uppercase ${tierStyle.badgeClasses}`}
                                                        >
                                                            {tierStyle.shortLabel}
                                                        </span>
                                                    </div>

                                                    {poi.loot_zones.length > 0 && (
                                                        <div className="mt-1.5 flex flex-wrap gap-1">
                                                            {poi.loot_zones.map((zone) => {
                                                                const iconUrl = zoneIcons[zone];
                                                                const matched = poi.matched_zones?.includes(zone);
                                                                return (
                                                                    <span
                                                                        key={zone}
                                                                        className={`inline-flex items-center gap-1 border px-1 py-0.5 font-mono text-[9px] font-bold uppercase ${
                                                                            matched
                                                                                ? 'border-[#FFBC13] bg-[#FFBC13]/15 text-[#FFBC13]'
                                                                                : 'border-[#2F2E28] bg-[#181815] text-[#ECE2D0]'
                                                                        }`}
                                                                    >
                                                                        {iconUrl && iconUrl.trim().length > 0 ? (
                                                                            <img
                                                                                src={iconUrl}
                                                                                alt=""
                                                                                className="h-3 w-3 shrink-0 object-contain"
                                                                            />
                                                                        ) : (
                                                                            <span className="text-[8px] text-[#969184]">
                                                                                {zoneMicroCode(zone)}
                                                                            </span>
                                                                        )}
                                                                        <span>{zone}</span>
                                                                    </span>
                                                                );
                                                            })}
                                                        </div>
                                                    )}

                                                    {poi.key_or_puzzle && (
                                                        <div className="mt-1.5 border border-[#F37021]/60 bg-[#F37021]/12 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-[#F37021]">
                                                            KEY // {poi.key_or_puzzle}
                                                        </div>
                                                    )}

                                                    {poi.callout_note && (
                                                        <div className="mt-1.5 border border-[#FFBC13]/50 bg-[#FFBC13]/12 px-1.5 py-0.5 font-mono text-[9px] leading-snug text-[#FFBC13]">
                                                            WIKI CALLOUT: {poi.callout_note}
                                                        </div>
                                                    )}

                                                    {matchCount > 0 && (
                                                        <div className="mt-1 font-mono text-[9px] font-bold uppercase text-[#26BF57]">
                                                            {matchCount} ACTIVE GOAL TARGET
                                                            {matchCount === 1 ? '' : 'S'} HERE
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Bottom Tactical Legend Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2F2E28] bg-[#121210] px-3 py-2 font-mono text-[10px] uppercase tracking-wider text-[#969184]">
                <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 border border-[#E62E2D] bg-[#E62E2D]/35" />
                        <span className="text-[#ECE2D0]">HIGH</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 border border-[#FFBC13] bg-[#FFBC13]/35" />
                        <span className="text-[#ECE2D0]">MED</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 border border-[#ECE2D0] bg-[#ECE2D0]/25" />
                        <span>STD</span>
                    </span>
                    {isDynamicLoot && (
                        <span className="inline-flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 border border-[#00A9E0] bg-[#00A9E0]/35" />
                            <span className="text-[#00A9E0]">DYNAMIC</span>
                        </span>
                    )}
                    <span className="inline-flex items-center gap-1.5">
                        <span className="bg-[#FFBC13] px-1 text-[8px] font-extrabold text-[#0C0C0B]">+N</span>
                        <span className="text-[#FFBC13]">GOAL / MATCH</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 bg-[#F37021]" />
                        <span className="text-[#F37021]">KEY / PUZZLE</span>
                    </span>
                </div>

                <div className="flex items-center gap-2 text-[#6E6A60]">
                    {footerRight ?? (
                        <span>{compact ? 'USE +/- TO ZOOM' : 'WHEEL TO ZOOM // CLICK POI TO INSPECT'}</span>
                    )}
                </div>
            </div>
        </div>
    );
}
