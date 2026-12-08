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
}

export interface SharedPageProps {
    [key: string]: unknown;
    appName?: string;
    name?: string;
    status?: string | null;
    squadSettings: SquadSettings;
    navStats: NavStats;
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
}

// Page-specific ViewModels matching #16 contract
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
    bg: string;
    border: string;
    text: string;
}

const DEFAULT_RARITY: RarityStyle = {
    color: '#6c6c6c',
    label: 'Common',
    bg: 'bg-[#6c6c6c]/15',
    border: 'border-[#6c6c6c]/45',
    text: 'text-[#b8b5be]',
};

const RARITY_MAP: Record<string, RarityStyle> = {
    common: DEFAULT_RARITY,
    uncommon: {
        color: '#26bf57',
        label: 'Uncommon',
        bg: 'bg-[#26bf57]/15',
        border: 'border-[#26bf57]/45',
        text: 'text-[#4ade80]',
    },
    rare: {
        color: '#00a9f2',
        label: 'Rare',
        bg: 'bg-[#00a9f2]/15',
        border: 'border-[#00a9f2]/45',
        text: 'text-[#38bdf8]',
    },
    epic: {
        color: '#cc3099',
        label: 'Epic',
        bg: 'bg-[#cc3099]/18',
        border: 'border-[#cc3099]/50',
        text: 'text-[#f472b6]',
    },
    legendary: {
        color: '#ffc600',
        label: 'Legendary',
        bg: 'bg-[#ffc600]/16',
        border: 'border-[#ffc600]/55',
        text: 'text-[#ffd84d]',
    },
    amplified: {
        color: '#e88629',
        label: 'Amplified',
        bg: 'bg-[#e88629]/18',
        border: 'border-[#e88629]/55',
        text: 'text-[#fb923c]',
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
    bg: string;
    border: string;
    text: string;
    accent: string;
}

export const ACTION_META: Record<TopsideAction, ActionStyle> = {
    keep_direct: {
        label: 'KEEP DIRECT',
        shortLabel: 'Direct Need',
        bg: 'bg-[#FFBC13]/18',
        border: 'border-[#FFBC13]/55',
        text: 'text-[#FFD15C]',
        accent: '#FFBC13',
    },
    keep_for_recycle: {
        label: 'KEEP FOR RECYCLE',
        shortLabel: 'Recycle in Speranza',
        bg: 'bg-[#00A9F2]/16',
        border: 'border-[#00A9F2]/50',
        text: 'text-[#5CD0FF]',
        accent: '#00A9F2',
    },
    salvage_topside: {
        label: 'SALVAGE TOPSIDE',
        shortLabel: 'Salvage Topside',
        bg: 'bg-[#26BF57]/16',
        border: 'border-[#26BF57]/50',
        text: 'text-[#5EE089]',
        accent: '#26BF57',
    },
    craft_ingredient: {
        label: 'CRAFT INGREDIENT',
        shortLabel: 'Craft Ingredient',
        bg: 'bg-[#CC3099]/18',
        border: 'border-[#CC3099]/50',
        text: 'text-[#F58CD0]',
        accent: '#CC3099',
    },
    excluded: {
        label: 'EXCLUDED',
        shortLabel: 'Not Needed',
        bg: 'bg-[#E53935]/16',
        border: 'border-[#E53935]/50',
        text: 'text-[#FF8A80]',
        accent: '#E53935',
    },
    safe_to_skip: {
        label: 'SAFE TO SKIP',
        shortLabel: 'Safe to Skip',
        bg: 'bg-[#352F42]/50',
        border: 'border-[#4D445E]',
        text: 'text-[#A89FB5]',
        accent: '#6C6C6C',
    },
};

export function ownerDisplayName(owner: string, settings?: SquadSettings): string {
    if (owner === 'raider_1') {
        return settings?.raider_one_name || 'Raider 1';
    }
    if (owner === 'raider_2') {
        return settings?.raider_two_name || 'Raider 2';
    }
    return 'Shared Squad';
}

export function categoryLabel(category: string): string {
    switch (category) {
        case 'upgrade':
            return 'Workshop Upgrade';
        case 'arms':
            return 'Arms / Weapons';
        case 'play':
            return 'Normal Play';
        case 'quest':
            return 'Quest';
        default:
            return category;
    }
}

export function priorityStyle(priority: string): string {
    switch (priority) {
        case 'high':
            return 'border-[#E53935]/50 bg-[#E53935]/15 text-[#FF8A80]';
        case 'low':
            return 'border-[#352F42] bg-[#262230] text-[#A89FB5]';
        default:
            return 'border-[#FFBC13]/35 bg-[#FFBC13]/10 text-[#FFD15C]';
    }
}
