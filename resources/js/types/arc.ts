export const ARC_ARTWORK = {
    heroKeyArt: 'https://assets.arcraiders.com/static/features/features-keyart.jpg',
    stripes: 'https://assets.arcraiders.com/static/stripes/stripes.png',
    feature1: 'https://assets.arcraiders.com/static/features/feature-1.jpg',
    feature2: 'https://assets.arcraiders.com/static/features/feature-2.jpg',
    feature3: 'https://assets.arcraiders.com/static/features/feature-3.jpg',
} as const;

export type OwnerKey = 'shared' | 'raider_1' | 'raider_2';
export type GoalCategory = 'upgrade' | 'arms' | 'play' | 'quest';
export type GoalPriority = 'high' | 'normal' | 'low';

export type StepKind = 'recycle' | 'salvage' | 'craft';

export type TopsideAction =
    | 'keep_direct'
    | 'keep_for_recycle'
    | 'salvage_topside'
    | 'craft_ingredient'
    | 'excluded'
    | 'safe_to_skip';

export interface SquadSettings {
    id: number;
    raider_one_name: string;
    raider_two_name: string;
    allow_speranza_recycling: boolean;
    allow_topside_salvaging: boolean;
    max_craft_depth: number;
}

export interface NavStats {
    active_goals: number;
    topside_targets: number;
    stash_actions: number;
    stash_items: number;
    excluded_items: number;
    catalog_items: number;
    maps_count?: number;
}

export interface SharedPageProps {
    [key: string]: unknown;
    appName?: string;
    name?: string;
    status?: string | null;
    squadSettings: SquadSettings;
    navStats: NavStats;
    zoneIcons?: Record<string, string>;
    productionMcpUrl: string;
    mcpEndpointUrl: string;
}

export interface ItemSummary {
    id: number;
    slug: string;
    name: string;
    image_url: string;
    rarity: string;
    rarity_sort: number;
    item_type: string;
    locations: string[];
    sell_price: number | null;
    weight: number | null;
    is_weapon: boolean;
    base_weapon: string | null;
    tier: number | null;
}

export interface TraderOffer {
    trader: string;
    price: number | null;
    currency: string | null;
    daily_limit: number | null;
}

export interface MapCallout {
    map_slug: string;
    poi_name: string | null;
    note: string;
}

export interface ItemFindingData {
    source_methods: string[];
    arc_sources: string[];
    container_sources: string[];
    trader_offers: TraderOffer[];
    map_callouts: MapCallout[];
    wiki_guide: string | null;
}

export interface RecommendedPoi {
    slug: string;
    name: string;
    layer: string;
    loot_tier: string;
    loot_zones: string[];
    matched_zones: string[];
    x_pct: number;
    y_pct: number;
    key_or_puzzle: string | null;
    notes: string | null;
    is_explicit_callout: boolean;
    callout_note: string | null;
}

export interface ItemMapRecommendation {
    map_slug: string;
    map_name: string;
    difficulty: number;
    is_dynamic_loot: boolean;
    banner_url: string;
    tactical_map_url: string;
    secondary_map_url: string | null;
    primary_layer_label: string;
    secondary_layer_label: string | null;
    score: number;
    matched_zones: string[];
    callouts: MapCallout[];
    recommended_pois: RecommendedPoi[];
}

export interface PoiMatchedItem {
    item: ItemSummary;
    best_action: TopsideAction;
    direct_remaining_qty: number;
    matched_zones: string[];
    callout_note: string | null;
}

export interface RaidPoiHit {
    slug: string;
    name: string;
    layer: string;
    loot_tier: string;
    loot_zones: string[];
    x_pct: number;
    y_pct: number;
    key_or_puzzle: string | null;
    notes: string | null;
    matched_item_count: number;
    matched_items: PoiMatchedItem[];
}

export interface RaidMapRecommendation {
    map_slug: string;
    map_name: string;
    difficulty: number;
    raid_minutes: number;
    is_dynamic_loot: boolean;
    banner_url: string;
    tactical_map_url: string;
    score: number;
    matched_target_count: number;
    direct_need_count: number;
    explicit_callout_count: number;
    top_zones: string[];
    top_pois: RaidPoiHit[];
    top_items: ItemSummary[];
}

export interface InteractivePoiView {
    slug: string;
    name: string;
    layer: string;
    loot_tier: string;
    loot_zones: string[];
    x_pct: number;
    y_pct: number;
    key_or_puzzle: string | null;
    notes: string | null;
    matched_items: PoiMatchedItem[];
    highlight_match: boolean;
    highlight_callout: string | null;
}

export interface InteractiveMapData {
    slug: string;
    name: string;
    wiki_page: string;
    difficulty: number;
    unlock_rounds: number;
    raid_minutes: number;
    is_dynamic_loot: boolean;
    banner_url: string;
    tactical_map_url: string;
    secondary_map_url: string | null;
    primary_layer_label: string;
    secondary_layer_label: string | null;
    description: string;
    conditions: string[];
    score: number;
    matched_target_count: number;
    direct_need_count: number;
    top_zones: string[];
    pois: InteractivePoiView[];
}

export interface MapHighlightItem {
    item: ItemSummary;
    finding_data: ItemFindingData;
    matched_zones: string[];
}

export interface LootPathStep {
    kind: StepKind;
    from_slug: string;
    from_name: string;
    from_image_url: string;
    to_slug: string;
    to_name: string;
    to_image_url: string;
    input_qty: number;
    output_qty: number;
    method: string | null;
    station: string | null;
    require_blueprint: boolean;
}

export interface LootPath {
    target_slug: string;
    target_name: string;
    goal_labels: string[];
    steps: LootPathStep[];
    summary: string;
    hop_count: number;
    uses_salvage_topside: boolean;
    uses_speranza_recycle: boolean;
    uses_craft: boolean;
    net_yield_per_source: number;
}

export interface SalvageOutputSummary {
    item: ItemSummary;
    output_qty: number;
    method: string;
    is_needed_material: boolean;
}

export interface GoalRequirementProgress {
    item: ItemSummary;
    required_qty: number;
    have_qty: number;
    remaining_qty: number;
    excluded: boolean;
}

export interface ActiveGoalProgress {
    goal_id: number;
    goal_type: string;
    label: string;
    category: string;
    priority: string;
    owner: string;
    quantity: number;
    completed: boolean;
    notes: string | null;
    item: ItemSummary | null;
    workshop_upgrade_id: number | null;
    station: string | null;
    station_slug: string | null;
    station_level: number | null;
    station_image_url: string | null;
    requirements: GoalRequirementProgress[];
    total_required: number;
    total_have: number;
    ready_to_complete: boolean;
}

export interface DirectNeedSummary {
    item: ItemSummary;
    required_qty: number;
    have_qty: number;
    remaining_qty: number;
    excluded: boolean;
    highest_priority: string;
    categories: string[];
    goal_labels: string[];
}

export interface TopsideTarget {
    item: ItemSummary;
    direct_required_qty: number;
    direct_remaining_qty: number;
    have_qty: number;
    is_direct_need: boolean;
    is_craft_ingredient: boolean;
    is_salvage_source: boolean;
    best_action: TopsideAction;
    highest_priority: string;
    goal_labels: string[];
    paths: LootPath[];
    recycle_outputs: SalvageOutputSummary[];
    salvage_outputs: SalvageOutputSummary[];
}

export interface StashActionYield {
    item: ItemSummary;
    qty_per_unit: number;
    total_possible_qty: number;
    needed_qty: number;
}

export interface StashAction {
    action_kind: string;
    item: ItemSummary;
    available_surplus_qty: number;
    description: string;
    station: string | null;
    yields: StashActionYield[];
    goal_labels: string[];
}

export interface LootPlanStats {
    active_goal_count: number;
    direct_need_count: number;
    topside_target_count: number;
    stash_action_count: number;
    excluded_count: number;
}

export interface LootPlan {
    owner_filter: string | null;
    active_goals: ActiveGoalProgress[];
    direct_needs: DirectNeedSummary[];
    topside_targets: TopsideTarget[];
    stash_actions: StashAction[];
    excluded_slugs: string[];
    map_recommendations?: RaidMapRecommendation[];
    stats: LootPlanStats;
}

export interface TopsideItemVerdict {
    query: string;
    matched: boolean;
    item: ItemSummary | null;
    verdict: TopsideAction;
    reason: string;
    have_qty: number;
    direct_needed_qty: number;
    direct_remaining_qty: number;
    excluded_reason: string | null;
    goal_labels: string[];
    paths: LootPath[];
    recycle_outputs: SalvageOutputSummary[];
    salvage_outputs: SalvageOutputSummary[];
    recycle_vs_salvage_note: string | null;
}

export interface CraftRecipeNode {
    recipe_id: number;
    result_qty: number;
    station: string | null;
    require_blueprint: boolean;
    require_skill: string | null;
    ingredients: CraftTreeNode[];
}

export interface CraftTreeNode {
    item: ItemSummary;
    qty_needed: number;
    have_qty: number;
    excluded: boolean;
    recipes: CraftRecipeNode[];
}

export interface ReverseSalvageSource {
    source_item: ItemSummary;
    direct_output_qty: number | null;
    methods: string[];
    paths: LootPath[];
    excluded: boolean;
    have_qty: number;
}

export interface UsedInRecipeSummary {
    recipe_id: number;
    result_item: ItemSummary;
    result_qty: number;
    ingredient_qty: number;
    station: string | null;
    require_blueprint: boolean;
}

export interface UsedInUpgradeSummary {
    upgrade_id: number;
    station: string;
    station_slug: string;
    level: number;
    station_image_url: string;
    required_qty: number;
}

export interface ItemInventoryBreakdown {
    shared: number;
    raider_1: number;
    raider_2: number;
    total: number;
}

export interface ItemExplorerData {
    item: ItemSummary;
    description: string;
    wiki_page: string;
    stack_size: number | null;
    inventory: ItemInventoryBreakdown;
    direct_needed_qty: number;
    direct_remaining_qty: number;
    excluded: boolean;
    excluded_reason: string | null;
    verdict: TopsideAction;
    active_paths_to_goals: LootPath[];
    craft_tree: CraftTreeNode;
    salvage_sources: ReverseSalvageSource[];
    recycle_outputs: SalvageOutputSummary[];
    salvage_outputs: SalvageOutputSummary[];
    used_in_recipes: UsedInRecipeSummary[];
    used_in_upgrades: UsedInUpgradeSummary[];
    finding_data?: ItemFindingData;
    map_recommendations?: ItemMapRecommendation[];
}

export interface RequirementProgress {
    item: ItemSummary;
    needed_qty: number;
    have_qty: number;
    remaining_qty: number;
}

export interface WorkshopUpgradeSummary {
    id: number;
    station: string;
    station_slug: string;
    level: number;
    station_image_url: string;
}

export interface NeedGoalView {
    id: number;
    goal_type: string;
    category: string;
    priority: string;
    owner: string;
    completed: boolean;
    quantity: number;
    notes: string | null;
    item: ItemSummary | null;
    workshop_upgrade: WorkshopUpgradeSummary | null;
    requirements_progress: RequirementProgress[];
}

export interface WorkshopUpgradeView {
    id: number;
    station: string;
    station_slug: string;
    level: number;
    station_image_url: string;
    tracked_goal_id: number | null;
    completed: boolean;
    requirements: RequirementProgress[];
}

export interface ExcludedItemView {
    id: number;
    item: ItemSummary;
    reason: string | null;
}

export interface InventoryRowView {
    id: number;
    item: ItemSummary;
    owner: string;
    quantity: number;
    notes: string | null;
    verdict: TopsideAction;
    verdict_reason: string;
    direct_needed_qty: number;
}

export interface CatalogItemCard {
    slug: string;
    name: string;
    image_url: string;
    rarity: string;
    rarity_sort: number;
    item_type: string;
    locations: string[];
    is_weapon: boolean;
    base_weapon: string | null;
    tier: number | null;
    sell_price: number | null;
    stack_size: number | null;
    have_qty: number;
    is_needed: boolean;
    is_excluded: boolean;
    craft_recipe_count: number;
    recycle_output_count: number;
    salvage_output_count: number;
}

export interface McpToolSummary {
    name: string;
    description: string;
    read_only: boolean;
}

export interface RarityStyle {
    color: string;
    label: string;
    text: string;
}

const DEFAULT_RARITY: RarityStyle = {
    color: '#8A8A84',
    label: 'Common',
    text: 'text-[#B5B2A8]',
};

const RARITY_MAP: Record<string, RarityStyle> = {
    common: DEFAULT_RARITY,
    uncommon: {
        color: '#26BF57',
        label: 'Uncommon',
        text: 'text-[#26BF57]',
    },
    rare: {
        color: '#00A9F2',
        label: 'Rare',
        text: 'text-[#00A9F2]',
    },
    epic: {
        color: '#CC3099',
        label: 'Epic',
        text: 'text-[#E35AB5]',
    },
    legendary: {
        color: '#FFC600',
        label: 'Legendary',
        text: 'text-[#FFC600]',
    },
    amplified: {
        color: '#E88629',
        label: 'Amplified',
        text: 'text-[#E88629]',
    },
};

export function getRarityStyle(rarity: string | null | undefined): RarityStyle {
    if (!rarity) {
        return DEFAULT_RARITY;
    }
    const key = rarity.trim().toLowerCase();
    return RARITY_MAP[key] ?? { ...DEFAULT_RARITY, label: rarity };
}

export interface ActionStyle {
    label: string;
    shortLabel: string;
    classes: string;
    accent: string;
}

export const ACTION_META: Record<TopsideAction, ActionStyle> = {
    keep_direct: {
        label: 'KEEP DIRECT',
        shortLabel: 'KEEP DIRECT',
        classes: 'bg-[#FFBC13] text-[#0C0C0B] border-[#FFBC13]',
        accent: '#FFBC13',
    },
    keep_for_recycle: {
        label: 'RECYCLE SPERANZA',
        shortLabel: 'RECYCLE SPERANZA',
        classes: 'bg-[#00A9E0] text-[#0C0C0B] border-[#00A9E0]',
        accent: '#00A9E0',
    },
    salvage_topside: {
        label: 'SALVAGE TOPSIDE',
        shortLabel: 'SALVAGE TOPSIDE',
        classes: 'bg-[#F37021] text-[#0C0C0B] border-[#F37021]',
        accent: '#F37021',
    },
    craft_ingredient: {
        label: 'CRAFT COMPONENT',
        shortLabel: 'CRAFT COMPONENT',
        classes: 'bg-[#26BF57] text-[#0C0C0B] border-[#26BF57]',
        accent: '#26BF57',
    },
    excluded: {
        label: 'EXCLUDED',
        shortLabel: 'EXCLUDED',
        classes: 'bg-[#0C0C0B] text-[#E62E2D] border-[#E62E2D]',
        accent: '#E62E2D',
    },
    safe_to_skip: {
        label: 'SAFE TO SKIP',
        shortLabel: 'SKIP',
        classes: 'bg-[#2A2925] text-[#969184] border-[#3E3D35]',
        accent: '#6E6A60',
    },
};

export function ownerDisplayName(owner: string, settings?: SquadSettings): string {
    if (owner === 'raider_1') {
        return settings?.raider_one_name || 'Arkadiy';
    }
    if (owner === 'raider_2') {
        return settings?.raider_two_name || 'Vitalii';
    }
    return 'Shared';
}

export function categoryLabel(category: string): string {
    switch (category) {
        case 'upgrade':
            return 'UPGRADE';
        case 'arms':
            return 'ARMS';
        case 'play':
            return 'PLAY';
        case 'quest':
            return 'QUEST';
        default:
            return category.toUpperCase();
    }
}

export function priorityStyle(priority: string): string {
    switch (priority) {
        case 'high':
            return 'border-[#E62E2D] bg-[#E62E2D]/15 text-[#FF6B6A]';
        case 'low':
            return 'border-[#3E3D35] bg-[#1F1F1B] text-[#969184]';
        default:
            return 'border-[#FFBC13]/60 bg-[#FFBC13]/12 text-[#FFBC13]';
    }
}

export function zoneMicroCode(location: string): string {
    const map: Record<string, string> = {
        ARC: 'ARC',
        Commercial: 'COM',
        Electrical: 'ELC',
        Exodus: 'EXO',
        Industrial: 'IND',
        Mechanical: 'MCH',
        Medical: 'MED',
        Nature: 'NAT',
        'Old World': 'OLD',
        Raider: 'RDR',
        Residential: 'RES',
        Security: 'SEC',
        Technological: 'TEC',
    };
    return map[location] ?? location.slice(0, 3).toUpperCase();
}

export interface LootTierStyle {
    label: string;
    shortLabel: string;
    color: string;
    badgeClasses: string;
    borderClasses: string;
    rank: number;
}

export const LOOT_TIER_META: Record<string, LootTierStyle> = {
    high: {
        label: 'HIGH LOOT',
        shortLabel: 'HIGH',
        color: '#E62E2D',
        badgeClasses: 'bg-[#E62E2D] text-[#0C0C0B] border-[#E62E2D]',
        borderClasses: 'border-[#E62E2D]',
        rank: 4,
    },
    medium: {
        label: 'MEDIUM LOOT',
        shortLabel: 'MED',
        color: '#FFBC13',
        badgeClasses: 'bg-[#FFBC13] text-[#0C0C0B] border-[#FFBC13]',
        borderClasses: 'border-[#FFBC13]',
        rank: 3,
    },
    dynamic: {
        label: 'DYNAMIC LOOT',
        shortLabel: 'DYN',
        color: '#00A9E0',
        badgeClasses: 'bg-[#00A9E0] text-[#0C0C0B] border-[#00A9E0]',
        borderClasses: 'border-[#00A9E0]',
        rank: 2,
    },
    standard: {
        label: 'STANDARD',
        shortLabel: 'STD',
        color: '#ECE2D0',
        badgeClasses: 'bg-[#2A2925] text-[#ECE2D0] border-[#3E3D35]',
        borderClasses: 'border-[#ECE2D0]/70',
        rank: 1,
    },
};

export function getLootTierStyle(tier: string | null | undefined): LootTierStyle {
    const key = (tier ?? 'standard').trim().toLowerCase();
    return LOOT_TIER_META[key] ?? LOOT_TIER_META.standard;
}

export function sourceMethodLabel(method: string): string {
    switch (method.trim().toLowerCase()) {
        case 'scavenging':
            return 'SCAVENGING';
        case 'harvesting':
            return 'HARVESTING';
        case 'trader':
            return 'TRADER';
        case 'scrappy':
            return 'SCRAPPY';
        case 'research_station':
            return 'RESEARCH STATION';
        case 'crafting':
            return 'CRAFTING';
        case 'recycling':
            return 'RECYCLING';
        case 'quest':
            return 'QUEST';
        case 'project':
            return 'PROJECT';
        default:
            return method.replace(/_/g, ' ').toUpperCase();
    }
}

export function sourceMethodClasses(method: string): string {
    switch (method.trim().toLowerCase()) {
        case 'scavenging':
            return 'border-[#ECE2D0]/60 bg-[#1F1F1B] text-[#F4EDE0]';
        case 'harvesting':
            return 'border-[#26BF57]/70 bg-[#26BF57]/12 text-[#26BF57]';
        case 'trader':
            return 'border-[#FFBC13]/70 bg-[#FFBC13]/12 text-[#FFBC13]';
        case 'scrappy':
            return 'border-[#F37021]/70 bg-[#F37021]/12 text-[#F37021]';
        case 'research_station':
            return 'border-[#00A9E0]/70 bg-[#00A9E0]/12 text-[#00A9E0]';
        case 'crafting':
            return 'border-[#26BF57]/50 bg-[#121210] text-[#26BF57]';
        case 'recycling':
            return 'border-[#00A9E0]/50 bg-[#121210] text-[#00A9E0]';
        case 'quest':
        case 'project':
            return 'border-[#FFBC13]/50 bg-[#121210] text-[#FFBC13]';
        default:
            return 'border-[#3E3D35] bg-[#121210] text-[#ECE2D0]';
    }
}

const MAP_DISPLAY_NAMES: Record<string, string> = {
    'dam-battlegrounds': 'Dam Battlegrounds',
    'buried-city': 'Buried City',
    spaceport: 'Spaceport',
    'the-blue-gate': 'The Blue Gate',
    'riven-tides': 'Riven Tides',
    'stella-montis': 'Stella Montis',
    'pendola-pass': 'Pendola Pass',
};

export function mapDisplayName(slug: string): string {
    return (
        MAP_DISPLAY_NAMES[slug] ??
        slug
            .split('-')
            .map((part) => (part.length > 0 ? part[0].toUpperCase() + part.slice(1) : ''))
            .join(' ')
    );
}

export type BomMode = 'goal' | 'craft' | 'loot' | 'stash' | 'excluded' | 'cycle';

export interface BomAlternative {
    item: ItemSummary;
    method: string;
    output_qty: number;
    excluded: boolean;
}

export interface BomNode {
    item: ItemSummary | null;
    label: string;
    image_url: string;
    depth: number;
    required_qty: number;
    from_stash: number;
    to_collect: number;
    mode: BomMode;
    station: string | null;
    require_blueprint: boolean;
    alternatives: BomAlternative[];
}

export interface BomLeaf {
    item: ItemSummary;
    to_collect: number;
    alternatives: BomAlternative[];
}

export interface RecipeTree {
    goal_id: number | null;
    label: string;
    owner: OwnerKey;
    category: GoalCategory;
    image_url: string;
    nodes: BomNode[];
    leaves: BomLeaf[];
    total_to_collect: number;
    craft_steps: number;
    cycles_cut: number;
}

export interface BenchRequirement {
    item: ItemSummary;
    qty: number;
    have: number;
}

export interface BenchLevel {
    upgrade_id: number;
    level: number;
    image_url: string;
    requirements: BenchRequirement[];
    goal_id: number | null;
    built: boolean;
}

export interface Bench {
    station: string;
    station_slug: string;
    image_url: string;
    built_level: number;
    levels: BenchLevel[];
}

export function alternativeText(alts: BomAlternative[], limit = 2): string {
    return alts
        .slice(0, limit)
        .map((alt) => `${alt.method === 'salvaging' ? 'salvage' : 'recycle'} ${alt.item.name} → ${alt.output_qty}`)
        .join(' · ');
}
