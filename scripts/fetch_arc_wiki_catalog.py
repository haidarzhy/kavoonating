#!/usr/bin/env python3
"""Fetch the live ARC Raiders catalog from arcraiders.wiki MediaWiki Cargo API.

Generates database/data/arc_raiders_catalog.json with:
- All 13 official loot zone icons (zone_icons)
- All 7 playable ARC Raiders maps with verified tactical/secondary maps and POIs (maps)
- All Cargo items + all Category:Weapons base weapons + weapon tiers & any referenced items
- Structured per-item finding_data parsed from batched MediaWiki wikitext revisions
- All crafting recipes (including weapon craft/upgrade tiers and Research Station blueprints)
- All Speranza recycling and Topside salvaging outputs
- All Workshop / Hideout station upgrades
- Canonical direct https://arcraiders.wiki/w/images/... URLs via batched imageinfo queries

Uses sequential polite requests (~0.35s delay + retries) to avoid wiki rate-limit timeouts.
"""

from __future__ import annotations

import datetime as dt
import html
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

API_URL = "https://arcraiders.wiki/w/api.php"
SOURCE_URL = "https://arcraiders.wiki"
USER_AGENT = "KavoonatingCatalogSync/1.0 (https://arcraiders.wiki; polite-sequential)"
REQUEST_DELAY_SEC = 0.35

RARITY_SORT_MAP = {
    "common": 1,
    "uncommon": 2,
    "rare": 3,
    "epic": 4,
    "legendary": 5,
    "amplified": 6,
}

ROMAN_TIERS = {"I": 1, "II": 2, "III": 3, "IV": 4}

STATION_IMAGE_FILES = {
    "Explosives Station": "File:Explosives Station 1.png",
    "Gear Bench": "File:Gear Bench 1.png",
    "Gunsmith": "File:Gunsmith 1.png",
    "Medical Lab": "File:Medical Lab 1.png",
    "Refiner": "File:Refiner 1.png",
    "Research Station": "File:Research Station 1.png",
    "Scrappy": "File:Scrappy.png",
    "Utility Station": "File:Utility Station 1.png",
    "Workbench": "File:Workbench 1.png",
}

OFFICIAL_LOOT_ZONES = (
    "ARC",
    "Commercial",
    "Electrical",
    "Exodus",
    "Industrial",
    "Mechanical",
    "Medical",
    "Nature",
    "Old World",
    "Raider",
    "Residential",
    "Security",
    "Technological",
)

ZONE_ICON_FILES = {zone: f"File:Icon {zone}.png" for zone in OFFICIAL_LOOT_ZONES}

# Verified against arcraiders.wiki @Cartotect tactical maps & Frozen Trail 2.0 map pages
MAPS_DEFINITION: list[dict[str, Any]] = [
    {
        "slug": "dam-battlegrounds",
        "name": "Dam Battlegrounds",
        "wiki_page": "Dam Battlegrounds",
        "difficulty": 2,
        "unlock_rounds": 0,
        "raid_minutes": 30,
        "is_dynamic_loot": False,
        "banner_file": "File:Dam Battlegrounds.png",
        "tactical_map_file": "File:Dam Battlegrounds Map.jpg",
        "secondary_map_file": None,
        "primary_layer_label": "Surface",
        "secondary_layer_label": None,
        "description": (
            'Alcantara Power Plant, or "The Dam", stands as a silent sentinel amidst a toxic, '
            "waterlogged land, nourishing a riot of resilient vegetation and fauna."
        ),
        "conditions": [
            "Lush Blooms",
            "Uncovered Caches",
            "Harvester",
            "Husk Graveyard",
            "Matriarch",
            "Prospecting Probes",
            "Night Raid",
            "Electromagnetic Storm",
            "Cold Snap",
            "Hurricane",
            "Close Scrutiny",
            "ARC Frigate",
        ],
        "pois": [
            {
                "name": "Hydroponic Dome Complex",
                "layer": "primary",
                "loot_tier": "high",
                "loot_zones": ["Nature", "Industrial", "Security"],
                "x_pct": 48.0,
                "y_pct": 29.0,
                "key_or_puzzle": None,
                "notes": "High-value domes with Industrial Batteries, Mushrooms on sandy shores/planters, and Moss.",
            },
            {
                "name": "Controlled Access Zone",
                "layer": "primary",
                "loot_tier": "high",
                "loot_zones": ["ARC", "Mechanical"],
                "x_pct": 63.0,
                "y_pct": 27.0,
                "key_or_puzzle": "Dam Controlled Access Zone Key / 4-Switch Fuel Cell & Resource Lock Puzzle",
                "notes": "High-value fortified wing with 4-button team switch puzzle and randomized deposit door.",
            },
            {
                "name": "Control Tower",
                "layer": "primary",
                "loot_tier": "high",
                "loot_zones": ["Technological", "Security"],
                "x_pct": 57.0,
                "y_pct": 55.0,
                "key_or_puzzle": "Dam Control Tower Key",
                "notes": "Central dam tower with Weapon Case, Ammo Case, Medical Bag, and Sensors.",
            },
            {
                "name": "Research & Administration",
                "layer": "primary",
                "loot_tier": "high",
                "loot_zones": ["Commercial", "Technological"],
                "x_pct": 56.0,
                "y_pct": 60.0,
                "key_or_puzzle": "Dam Staff Room Key",
                "notes": "Rich office complex for Cooling Fans, Wires, Batteries, and Plastic Parts.",
            },
            {
                "name": "Power Generation Complex",
                "layer": "primary",
                "loot_tier": "medium",
                "loot_zones": ["Electrical", "Industrial"],
                "x_pct": 69.0,
                "y_pct": 23.0,
                "key_or_puzzle": "Power Rod (east door)",
                "notes": "Includes Generator Hall; strong shelves/carts for Industrial Batteries, Wires, and Light Bulbs.",
            },
            {
                "name": "Water Treatment Control",
                "layer": "primary",
                "loot_tier": "medium",
                "loot_zones": ["Industrial", "Mechanical"],
                "x_pct": 39.0,
                "y_pct": 51.0,
                "key_or_puzzle": "Dam Surveillance Key",
                "notes": "Consistent Motors, Steel Springs, Rusted Gears, and Mushrooms growing on pipes.",
            },
            {
                "name": "Testing Annex",
                "layer": "primary",
                "loot_tier": "medium",
                "loot_zones": ["Medical", "Commercial"],
                "x_pct": 69.0,
                "y_pct": 72.0,
                "key_or_puzzle": "Dam Testing Annex Key",
                "notes": "Southern facility with two single-use locked rooms and strong medical/durable cloth spawns.",
            },
            {
                "name": "Primary Facility",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Mechanical", "Industrial"],
                "x_pct": 52.0,
                "y_pct": 53.0,
                "key_or_puzzle": None,
                "notes": "Dam interior corridors connecting Floodgates and Control Tower.",
            },
            {
                "name": "Old Battleground",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["ARC"],
                "x_pct": 28.0,
                "y_pct": 38.0,
                "key_or_puzzle": None,
                "notes": "Western swamp littered with ARC husks and Couriers for ARC Alloy.",
            },
            {
                "name": "Electrical Substation",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Electrical"],
                "x_pct": 39.0,
                "y_pct": 67.0,
                "key_or_puzzle": None,
                "notes": "Wiki-recommended car spawns for Light Bulbs and Electrical materials.",
            },
            {
                "name": "Scrap Yard",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Mechanical", "Industrial"],
                "x_pct": 51.0,
                "y_pct": 79.0,
                "key_or_puzzle": None,
                "notes": "Dense vehicle/bus wrecks for Rusted Gears and mechanical scrap.",
            },
            {
                "name": "Ruby Residence",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Residential"],
                "x_pct": 38.0,
                "y_pct": 13.0,
                "key_or_puzzle": None,
                "notes": "Northern residential houses for Humidifiers, Coffee Pots, and trinkets.",
            },
            {
                "name": "Pale Apartments",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Residential"],
                "x_pct": 28.0,
                "y_pct": 20.0,
                "key_or_puzzle": None,
                "notes": "Northwestern apartment blocks rich in residential drawers and trinkets.",
            },
            {
                "name": "Pattern House",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Residential"],
                "x_pct": 64.0,
                "y_pct": 9.0,
                "key_or_puzzle": None,
                "notes": "Northern residential house near North Complex Elevator.",
            },
        ],
    },
    {
        "slug": "buried-city",
        "name": "Buried City",
        "wiki_page": "Buried City",
        "difficulty": 3,
        "unlock_rounds": 8,
        "raid_minutes": 30,
        "is_dynamic_loot": False,
        "banner_file": "File:Buried City.png",
        "tactical_map_file": "File:Buried City Map.jpg",
        "secondary_map_file": None,
        "primary_layer_label": "Surface",
        "secondary_layer_label": None,
        "description": (
            "Amidst the sand dunes in this arid wasteland you will find a remnant of the old world "
            "quite unlike the cold steel spires of the Exodus age."
        ),
        "conditions": [
            "Lush Blooms",
            "Uncovered Caches",
            "Bird City",
            "Husk Graveyard",
            "Prospecting Probes",
            "Night Raid",
            "Cold Snap",
            "Hurricane",
            "Close Scrutiny",
            "ARC Frigate",
        ],
        "pois": [
            {
                "name": "Hospital",
                "layer": "primary",
                "loot_tier": "high",
                "loot_zones": ["Medical"],
                "x_pct": 52.0,
                "y_pct": 27.0,
                "key_or_puzzle": "Buried City Hospital Key",
                "notes": "Premier medical interior for Antiseptics, Rusted Shut Medical Kits, and blueprints.",
            },
            {
                "name": "Space Travel",
                "layer": "primary",
                "loot_tier": "high",
                "loot_zones": ["Commercial", "Technological"],
                "x_pct": 59.0,
                "y_pct": 40.0,
                "key_or_puzzle": "Buried City JKV Employee Access Card",
                "notes": "J Kozma Ventures headquarters with high-tier commercial and tech containers.",
            },
            {
                "name": "Town Hall",
                "layer": "primary",
                "loot_tier": "high",
                "loot_zones": ["Old World"],
                "x_pct": 55.0,
                "y_pct": 53.0,
                "key_or_puzzle": "Buried City Town Hall Key",
                "notes": "Locked room holds Security Lockers and Weapon Case plus Old World valuables.",
            },
            {
                "name": "Library",
                "layer": "primary",
                "loot_tier": "medium",
                "loot_zones": ["Commercial", "Old World"],
                "x_pct": 44.0,
                "y_pct": 33.0,
                "key_or_puzzle": None,
                "notes": "Multi-floor commercial and Old World trinket/document shelves.",
            },
            {
                "name": "Research",
                "layer": "primary",
                "loot_tier": "medium",
                "loot_zones": ["Medical", "Technological"],
                "x_pct": 57.0,
                "y_pct": 43.0,
                "key_or_puzzle": None,
                "notes": "Adjacent to Space Travel with dense medical and laboratory tech spawns.",
            },
            {
                "name": "Grandioso Apartments",
                "layer": "primary",
                "loot_tier": "medium",
                "loot_zones": ["Residential"],
                "x_pct": 29.0,
                "y_pct": 64.0,
                "key_or_puzzle": "Buried City Residential Master Key",
                "notes": "Dense residential apartment stacks for Dog Collars, Toasters, and Humidifiers.",
            },
            {
                "name": "Plaza Rosa",
                "layer": "primary",
                "loot_tier": "medium",
                "loot_zones": ["Medical", "Commercial"],
                "x_pct": 52.0,
                "y_pct": 73.0,
                "key_or_puzzle": "Buried City Residential Master Key (nearby Old Town door)",
                "notes": "Breachable pharmacy and compact commercial interiors right above Southern Station.",
            },
            {
                "name": "Parking Garage",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Mechanical"],
                "x_pct": 55.0,
                "y_pct": 35.0,
                "key_or_puzzle": None,
                "notes": "Vehicle decks recommended on the wiki for Rusted Gears and car-hood loot.",
            },
            {
                "name": "Piazza Arbusto",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Medical", "Commercial"],
                "x_pct": 68.0,
                "y_pct": 58.0,
                "key_or_puzzle": None,
                "notes": "Breachable pharmacy and cash registers near Eastern Station.",
            },
            {
                "name": "Santa Maria Houses",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Residential", "Old World"],
                "x_pct": 51.0,
                "y_pct": 65.0,
                "key_or_puzzle": None,
                "notes": "Tight rooftop-connected homes rich in drawers and Old World trinkets.",
            },
            {
                "name": "Red Tower",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Residential"],
                "x_pct": 60.0,
                "y_pct": 71.0,
                "key_or_puzzle": None,
                "notes": "Residential tower with weapon crate spawns and rooftop sightlines.",
            },
            {
                "name": "Marano Park",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Nature"],
                "x_pct": 49.0,
                "y_pct": 44.0,
                "key_or_puzzle": None,
                "notes": "Central vegetated plaza for Nature items and fruit trees/baskets.",
            },
        ],
    },
    {
        "slug": "spaceport",
        "name": "Spaceport",
        "wiki_page": "Spaceport",
        "difficulty": 3,
        "unlock_rounds": 12,
        "raid_minutes": 30,
        "is_dynamic_loot": False,
        "banner_file": "File:Spaceport.png",
        "tactical_map_file": "File:Acerra Spaceport Map.jpg",
        "secondary_map_file": "File:Acerra Spaceport Underground Map.jpg",
        "primary_layer_label": "Surface",
        "secondary_layer_label": "Underground",
        "description": (
            "Acerra Spaceport is a majestic testament to humanity's past ambitions, where the Exodus "
            "shuttles once roared into the heavens—now a derelict trove of pre-Collapse tech."
        ),
        "conditions": [
            "Lush Blooms",
            "Uncovered Caches",
            "Prospecting Probes",
            "Harvester",
            "Husk Graveyard",
            "Launch Tower Loot",
            "Matriarch",
            "Electromagnetic Storm",
            "Night Raid",
            "Cold Snap",
            "Hidden Bunker",
            "Hurricane",
            "Close Scrutiny",
            "ARC Frigate",
        ],
        "pois": [
            {
                "name": "Launch Towers",
                "layer": "primary",
                "loot_tier": "high",
                "loot_zones": ["Technological", "Security"],
                "x_pct": 47.0,
                "y_pct": 35.0,
                "key_or_puzzle": "Launch Tower Loot event (top deck)",
                "notes": "Central landmark with heavy ARC defense and high-value tech/security loot.",
            },
            {
                "name": "Arrival Building",
                "layer": "primary",
                "loot_tier": "high",
                "loot_zones": ["Commercial", "Technological"],
                "x_pct": 36.0,
                "y_pct": 26.0,
                "key_or_puzzle": None,
                "notes": "Large terminal packed with computers, lockers, and commercial tech.",
            },
            {
                "name": "Departure Building",
                "layer": "primary",
                "loot_tier": "high",
                "loot_zones": ["Commercial", "Technological"],
                "x_pct": 36.0,
                "y_pct": 39.0,
                "key_or_puzzle": None,
                "notes": "High-density terminal lockers and commercial/technological electronics.",
            },
            {
                "name": "Control Tower A6",
                "layer": "primary",
                "loot_tier": "high",
                "loot_zones": ["Technological", "Commercial"],
                "x_pct": 52.0,
                "y_pct": 49.0,
                "key_or_puzzle": "Spaceport Control Tower Key",
                "notes": "Ground Control Tower key room with high-value electronics and security containers.",
            },
            {
                "name": "Container Storage",
                "layer": "primary",
                "loot_tier": "high",
                "loot_zones": ["Industrial", "Mechanical"],
                "x_pct": 60.0,
                "y_pct": 52.0,
                "key_or_puzzle": "Spaceport Container Storage Key",
                "notes": "Stacked shipping containers rich in Industrial/Mechanical crates and key room.",
            },
            {
                "name": "Rocket Assembly",
                "layer": "primary",
                "loot_tier": "medium",
                "loot_zones": ["Exodus", "Industrial"],
                "x_pct": 64.0,
                "y_pct": 37.0,
                "key_or_puzzle": None,
                "notes": "Top Exodus farming hangar for Exodus Modules, Rocket Thrusters, and Rusted Gears.",
            },
            {
                "name": "Vehicle Maintenance",
                "layer": "primary",
                "loot_tier": "medium",
                "loot_zones": ["Mechanical", "Industrial"],
                "x_pct": 51.0,
                "y_pct": 55.0,
                "key_or_puzzle": None,
                "notes": "Service bays with car hoods, tool cabinets, and Rusted Gear spawns.",
            },
            {
                "name": "North & South Trench Towers",
                "layer": "primary",
                "loot_tier": "medium",
                "loot_zones": ["Technological"],
                "x_pct": 55.0,
                "y_pct": 20.0,
                "key_or_puzzle": "Spaceport Trench Tower Key",
                "notes": "Paired northern trench towers flanking The Trench with locked tech rooms.",
            },
            {
                "name": "Shipping Warehouse",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Industrial", "Mechanical"],
                "x_pct": 43.0,
                "y_pct": 19.0,
                "key_or_puzzle": "Spaceport Warehouse Key",
                "notes": "Northern freight warehouse with locked room and industrial crates.",
            },
            {
                "name": "Fuel Control",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Mechanical", "Electrical"],
                "x_pct": 61.0,
                "y_pct": 32.0,
                "key_or_puzzle": None,
                "notes": "Electrical and mechanical equipment just northwest of Rocket Assembly.",
            },
            {
                "name": "Electrical Substation",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Electrical"],
                "x_pct": 58.0,
                "y_pct": 78.0,
                "key_or_puzzle": None,
                "notes": "Southern power transformers and electrical panels.",
            },
            {
                "name": "Security Checkpoint",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Security"],
                "x_pct": 65.0,
                "y_pct": 75.0,
                "key_or_puzzle": None,
                "notes": "Southern gatehouse with security lockers and weapon/ammo spawns.",
            },
            {
                "name": "Underground Tunnels",
                "layer": "secondary",
                "loot_tier": "standard",
                "loot_zones": ["Nature", "Industrial"],
                "x_pct": 33.0,
                "y_pct": 56.0,
                "key_or_puzzle": None,
                "notes": "Subsurface service tunnels linking Central Elevator to Departures Hatch; Mushrooms spawn inside.",
            },
        ],
    },
    {
        "slug": "the-blue-gate",
        "name": "The Blue Gate",
        "wiki_page": "The Blue Gate",
        "difficulty": 4,
        "unlock_rounds": 18,
        "raid_minutes": 30,
        "is_dynamic_loot": False,
        "banner_file": "File:Blue Gate.png",
        "tactical_map_file": "File:Blue Gate Map.jpg",
        "secondary_map_file": "File:Blue Gate Underground Map.jpg",
        "primary_layer_label": "Surface",
        "secondary_layer_label": "Underground",
        "description": (
            "Once a steadfast symbol of defiant connection, the Blue Gate now serves as a daunting "
            "entryway into the perilous mountain ranges with abandoned towns, orchards, and deep ARC tunnels."
        ),
        "conditions": [
            "Lush Blooms",
            "Uncovered Caches",
            "Harvester",
            "Husk Graveyard",
            "Matriarch",
            "Electromagnetic Storm",
            "Night Raid",
            "Cold Snap",
            "Locked Gate",
            "Hurricane",
            "Close Scrutiny",
            "ARC Frigate",
        ],
        "pois": [
            {
                "name": "Checkpoint",
                "layer": "primary",
                "loot_tier": "high",
                "loot_zones": ["Mechanical"],
                "x_pct": 46.0,
                "y_pct": 48.0,
                "key_or_puzzle": "Locked Gate (4 Security Codes)",
                "notes": "High density of cars and buses—wiki's #1 Rusted Gear farming zone.",
            },
            {
                "name": "Pilgrim's Peak",
                "layer": "primary",
                "loot_tier": "high",
                "loot_zones": ["Technological", "Electrical"],
                "x_pct": 76.0,
                "y_pct": 21.0,
                "key_or_puzzle": "Blue Gate Communication Tower Key",
                "notes": "Summit relay station with server racks, Light Bulbs, and basement key room.",
            },
            {
                "name": "Village",
                "layer": "primary",
                "loot_tier": "medium",
                "loot_zones": ["Commercial", "Residential"],
                "x_pct": 39.0,
                "y_pct": 19.0,
                "key_or_puzzle": "Blue Gate Village Key",
                "notes": "Dense old-world village homes for residential trinkets, toasters, and commercial loot.",
            },
            {
                "name": "Raider's Refuge",
                "layer": "primary",
                "loot_tier": "medium",
                "loot_zones": ["Residential", "Raider"],
                "x_pct": 30.0,
                "y_pct": 29.0,
                "key_or_puzzle": "Church 4-button hatch puzzle",
                "notes": "Refuge settlement and church rooftop/shed button puzzle.",
            },
            {
                "name": "Warehouse Complex",
                "layer": "primary",
                "loot_tier": "medium",
                "loot_zones": ["Industrial"],
                "x_pct": 62.0,
                "y_pct": 40.0,
                "key_or_puzzle": None,
                "notes": "Industrial depots and trucks paired with Checkpoint for gears and industrial parts.",
            },
            {
                "name": "Ancient Fort",
                "layer": "primary",
                "loot_tier": "medium",
                "loot_zones": ["Old World", "Technological"],
                "x_pct": 53.0,
                "y_pct": 79.0,
                "key_or_puzzle": "3-Battery Fort Puzzle",
                "notes": "Southern ruins with Old World trinkets, tech gear, and 3-battery hatch puzzle.",
            },
            {
                "name": "Reinforced Reception",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Security", "Technological"],
                "x_pct": 51.0,
                "y_pct": 26.0,
                "key_or_puzzle": None,
                "notes": "Security checkpoint guarding the northern approach to the underground complex.",
            },
            {
                "name": "Olive Grove",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Nature"],
                "x_pct": 43.0,
                "y_pct": 67.0,
                "key_or_puzzle": None,
                "notes": "Wiki's top orchard for Olives, Lemons, and Apricots.",
            },
            {
                "name": "Trapper's Glade",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Nature"],
                "x_pct": 29.0,
                "y_pct": 37.0,
                "key_or_puzzle": "Blue Gate Cellar Key (nearby cellar)",
                "notes": "Forested glade rich in Nature spawns and cellar access.",
            },
            {
                "name": "Adorned Wreckage",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Industrial", "Mechanical"],
                "x_pct": 26.0,
                "y_pct": 44.0,
                "key_or_puzzle": None,
                "notes": "Western salvage yard with industrial and mechanical containers.",
            },
            {
                "name": "Ruined Homestead",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Residential", "Old World"],
                "x_pct": 47.0,
                "y_pct": 71.0,
                "key_or_puzzle": "Blue Gate Cellar Key",
                "notes": "Southern homestead west/south of Olive Grove with cellar key door.",
            },
            {
                "name": "Security Wing",
                "layer": "secondary",
                "loot_tier": "high",
                "loot_zones": ["Security", "Technological"],
                "x_pct": 40.0,
                "y_pct": 33.0,
                "key_or_puzzle": "Blue Gate Confiscation Room Key",
                "notes": "Underground high-value security wing housing the Confiscation Room.",
            },
            {
                "name": "Maintenance Wing",
                "layer": "secondary",
                "loot_tier": "high",
                "loot_zones": ["Mechanical", "Electrical"],
                "x_pct": 53.0,
                "y_pct": 50.0,
                "key_or_puzzle": None,
                "notes": "Underground high-value mechanical and electrical maintenance tunnels.",
            },
            {
                "name": "Traffic Tunnel",
                "layer": "secondary",
                "loot_tier": "standard",
                "loot_zones": ["ARC", "Mechanical"],
                "x_pct": 47.0,
                "y_pct": 28.0,
                "key_or_puzzle": "Patrol Car Key",
                "notes": "Central subterranean tunnel packed with vehicles, Patrol Cars, and heavy ARC.",
            },
        ],
    },
    {
        "slug": "riven-tides",
        "name": "Riven Tides",
        "wiki_page": "Riven Tides",
        "difficulty": 5,
        "unlock_rounds": 20,
        "raid_minutes": 30,
        "is_dynamic_loot": False,
        "banner_file": "File:Riven Tides.png",
        "tactical_map_file": "File:Riven Tides Map.jpg",
        "secondary_map_file": None,
        "primary_layer_label": "Surface",
        "secondary_layer_label": None,
        "description": (
            "A twice-abandoned coastal paradise and harbor resort packed with aggressive ARC and "
            "tight sightlines (+15% overall loot value in Frozen Trail 2.0)."
        ),
        "conditions": [
            "Lush Blooms",
            "Uncovered Caches",
            "Husk Graveyard",
            "Prospecting Probes",
            "Night Raid",
            "Cold Snap",
            "ARC Frigate",
        ],
        "pois": [
            {
                "name": "Hotel Panorama Azzurro",
                "layer": "primary",
                "loot_tier": "high",
                "loot_zones": ["Commercial", "Residential"],
                "x_pct": 25.0,
                "y_pct": 55.0,
                "key_or_puzzle": "Riven Tides Hotel Keycards (102/107/113/205/208/311/404)",
                "notes": "Four-storey resort hotel with 7 numbered keycard suites and dense drawers.",
            },
            {
                "name": "Port Authority Building",
                "layer": "primary",
                "loot_tier": "high",
                "loot_zones": ["Technological", "Exodus"],
                "x_pct": 43.0,
                "y_pct": 31.0,
                "key_or_puzzle": "Classified Records Keycard / Secure Storage Keycard",
                "notes": "Heavily guarded northern harbor HQ with high-tier Exodus and Technological loot.",
            },
            {
                "name": "Stacking Yard",
                "layer": "primary",
                "loot_tier": "medium",
                "loot_zones": ["Industrial", "Exodus"],
                "x_pct": 65.0,
                "y_pct": 43.0,
                "key_or_puzzle": "4-Button Switch + Battery/Wires Lift Repair Puzzle",
                "notes": "Container crane yard hiding two sequential puzzle-locked loot rooms.",
            },
            {
                "name": "Customs House",
                "layer": "primary",
                "loot_tier": "medium",
                "loot_zones": ["Industrial", "Electrical"],
                "x_pct": 49.0,
                "y_pct": 68.0,
                "key_or_puzzle": None,
                "notes": "Take the east-side ziplines down to the underground locker/container vault.",
            },
            {
                "name": "Azzurro Beach",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Residential"],
                "x_pct": 24.0,
                "y_pct": 37.0,
                "key_or_puzzle": None,
                "notes": "Coastal cabanas and beachfront dig spots.",
            },
            {
                "name": "Seabed",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Nature"],
                "x_pct": 34.0,
                "y_pct": 27.0,
                "key_or_puzzle": None,
                "notes": "Exposed tidal flats with Nature materials.",
            },
            {
                "name": "Wreckage",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["ARC"],
                "x_pct": 51.0,
                "y_pct": 33.0,
                "key_or_puzzle": None,
                "notes": "Harbor ARC debris field for ARC parts and husks.",
            },
            {
                "name": "Weighing Checkpoint",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Industrial", "Mechanical"],
                "x_pct": 61.0,
                "y_pct": 61.0,
                "key_or_puzzle": "Riven Tides Crane House Keycard (nearby)",
                "notes": "Freight scales and railyard checkpoint with mechanical/industrial crates.",
            },
            {
                "name": "Dried Riverbed",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Nature"],
                "x_pct": 35.0,
                "y_pct": 70.0,
                "key_or_puzzle": None,
                "notes": "Wiki-recommended Mushroom spawns growing on trees.",
            },
        ],
    },
    {
        "slug": "stella-montis",
        "name": "Stella Montis",
        "wiki_page": "Stella Montis",
        "difficulty": 4,
        "unlock_rounds": 24,
        "raid_minutes": 30,
        "is_dynamic_loot": False,
        "banner_file": "File:Stella Montis.png",
        "tactical_map_file": "File:Stella Montis Upper Level Map.jpg",
        "secondary_map_file": "File:Stella Montis Lower Level Map.jpg",
        "primary_layer_label": "Upper Level",
        "secondary_layer_label": "Lower Level",
        "description": (
            "A secluded multi-level research facility carved into snow-draped northern peaks, "
            "packed with rare Exodus, Medical, and Technological laboratory hardware."
        ),
        "conditions": [
            "Night Raid",
        ],
        "pois": [
            {
                "name": "Medical Research",
                "layer": "primary",
                "loot_tier": "high",
                "loot_zones": ["Medical", "Technological"],
                "x_pct": 17.0,
                "y_pct": 60.0,
                "key_or_puzzle": "Stella Montis Medical Storage Key",
                "notes": "High-value upper-level labs for Microscopes, Mini Centrifuges, and medical supplies.",
            },
            {
                "name": "Cultural Archives",
                "layer": "primary",
                "loot_tier": "high",
                "loot_zones": ["Old World"],
                "x_pct": 79.0,
                "y_pct": 61.0,
                "key_or_puzzle": "Stella Montis Archives Key",
                "notes": "Eastern preservation vaults with high-value Old World artifacts and Storage Room.",
            },
            {
                "name": "Assembly Workshops",
                "layer": "primary",
                "loot_tier": "medium",
                "loot_zones": ["Technological"],
                "x_pct": 29.0,
                "y_pct": 15.0,
                "key_or_puzzle": None,
                "notes": "Server rooms and tech benches producing Flow Controllers, Ion Sputters, and Magnetrons.",
            },
            {
                "name": "Lobby",
                "layer": "primary",
                "loot_tier": "medium",
                "loot_zones": ["Security", "Technological"],
                "x_pct": 61.0,
                "y_pct": 34.0,
                "key_or_puzzle": "Stella Montis Security Checkpoint Key",
                "notes": "Includes Security Bridge; strong security rooms and tech terminals.",
            },
            {
                "name": "Assembly",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Technological", "Exodus"],
                "x_pct": 28.0,
                "y_pct": 29.0,
                "key_or_puzzle": "Stella Montis Assembly Admin Key",
                "notes": "Exodus and high-tech fabrication wing with locked Admin room.",
            },
            {
                "name": "Business Center",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Commercial", "Exodus"],
                "x_pct": 75.0,
                "y_pct": 43.0,
                "key_or_puzzle": None,
                "notes": "Executive offices with Exodus components and commercial electronics.",
            },
            {
                "name": "Communications",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Electrical", "Technological"],
                "x_pct": 64.0,
                "y_pct": 56.0,
                "key_or_puzzle": None,
                "notes": "Signal relays, server racks, and Telemetry/Frequency equipment.",
            },
            {
                "name": "Loading Bay",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Industrial"],
                "x_pct": 35.0,
                "y_pct": 53.0,
                "key_or_puzzle": None,
                "notes": "Spans Upper and Lower levels around Cargo Dock A/B with heavy industrial crates.",
            },
            {
                "name": "Cafeteria",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Nature", "Commercial"],
                "x_pct": 53.0,
                "y_pct": 63.0,
                "key_or_puzzle": "Unpowered door (Fuel Cell)",
                "notes": "Wiki notes Wicker Baskets can spawn behind the unpowered Cafeteria door.",
            },
            {
                "name": "Seed Vault",
                "layer": "secondary",
                "loot_tier": "high",
                "loot_zones": ["Nature"],
                "x_pct": 74.0,
                "y_pct": 91.0,
                "key_or_puzzle": "Seed Vault Fuel Cell / Airshaft access",
                "notes": "High-value lower-level botanical vault with Seed Drawer Boxes and Nature items.",
            },
            {
                "name": "Sandbox",
                "layer": "secondary",
                "loot_tier": "medium",
                "loot_zones": ["Mechanical", "Technological"],
                "x_pct": 50.0,
                "y_pct": 56.0,
                "key_or_puzzle": None,
                "notes": "Robotic Sandbox A/B & Control Room on the Lower Level.",
            },
            {
                "name": "Lobby Metro",
                "layer": "secondary",
                "loot_tier": "standard",
                "loot_zones": ["Industrial", "Technological"],
                "x_pct": 60.0,
                "y_pct": 26.0,
                "key_or_puzzle": None,
                "notes": "Lower-level transit platform with industrial and tech equipment.",
            },
            {
                "name": "Western Tunnel",
                "layer": "secondary",
                "loot_tier": "standard",
                "loot_zones": ["Electrical"],
                "x_pct": 40.0,
                "y_pct": 28.0,
                "key_or_puzzle": None,
                "notes": "Lower-level service bore lined with electrical cabinets.",
            },
            {
                "name": "Eastern Tunnel",
                "layer": "secondary",
                "loot_tier": "standard",
                "loot_zones": ["Electrical", "Old World"],
                "x_pct": 77.0,
                "y_pct": 61.0,
                "key_or_puzzle": None,
                "notes": "Lower tunnel linking Seed Vault and Eastern Tunnel Hatch.",
            },
        ],
    },
    {
        "slug": "pendola-pass",
        "name": "Pendola Pass",
        "wiki_page": "Pendola Pass",
        "difficulty": 3,
        "unlock_rounds": 25,
        "raid_minutes": 30,
        "is_dynamic_loot": True,
        "banner_file": "File:Pendola Pass.png",
        "tactical_map_file": "File:Pendola Pass Map Blank.png",
        "secondary_map_file": None,
        "primary_layer_label": "Surface",
        "secondary_layer_label": None,
        "description": (
            "A frozen summit observatory and alpine rail corridor featuring Dynamic Loot Zones "
            "(red/yellow value tiers shuffle each raid while zone types stay fixed), Flash Freeze storms, "
            "the walk-in Fallen Emperor, and Ballistic Gondola extractions."
        ),
        "conditions": [
            "Redirection",
            "Uncovered Caches",
            "Night Raid",
            "Snowblind",
            "ARC Frigate",
        ],
        "pois": [
            {
                "name": "Old Town",
                "layer": "primary",
                "loot_tier": "dynamic",
                "loot_zones": ["Old World", "Residential"],
                "x_pct": 35.0,
                "y_pct": 64.0,
                "key_or_puzzle": "Pendola Pass Old Town Key / Church 4-Button Secret Room",
                "notes": "Highest container count on Pendola Pass (~77 containers); top spot for trinkets & Research items.",
            },
            {
                "name": "Railyard",
                "layer": "primary",
                "loot_tier": "dynamic",
                "loot_zones": ["Industrial", "Mechanical"],
                "x_pct": 64.0,
                "y_pct": 61.0,
                "key_or_puzzle": "Pendola Pass Railyard Key",
                "notes": "~49 containers with lockers, weapon/augment crates, and Great Mullein.",
            },
            {
                "name": "Commissary Supermarket",
                "layer": "primary",
                "loot_tier": "dynamic",
                "loot_zones": ["Commercial", "Medical"],
                "x_pct": 50.0,
                "y_pct": 55.0,
                "key_or_puzzle": None,
                "notes": "~36 containers; best medical/commercial interior on Pendola Pass.",
            },
            {
                "name": "Cielo Sereno Observatory",
                "layer": "primary",
                "loot_tier": "dynamic",
                "loot_zones": ["Exodus", "Technological"],
                "x_pct": 73.0,
                "y_pct": 37.0,
                "key_or_puzzle": "Pendola Pass Observatory Key",
                "notes": "~28 containers with breachable Exodus/Tech hardware and Batteries.",
            },
            {
                "name": "Loading Platforms",
                "layer": "primary",
                "loot_tier": "dynamic",
                "loot_zones": ["Exodus", "Industrial"],
                "x_pct": 69.0,
                "y_pct": 72.0,
                "key_or_puzzle": None,
                "notes": "~27 containers combining Exodus and Industrial drops south of Railyard.",
            },
            {
                "name": "Almatera Station",
                "layer": "primary",
                "loot_tier": "dynamic",
                "loot_zones": ["Commercial"],
                "x_pct": 44.0,
                "y_pct": 43.0,
                "key_or_puzzle": "Pendola Pass Train Station Key",
                "notes": "~21 commercial containers along the alpine rail concourse.",
            },
            {
                "name": "Deep Space Telescope",
                "layer": "primary",
                "loot_tier": "dynamic",
                "loot_zones": ["Exodus"],
                "x_pct": 72.0,
                "y_pct": 30.0,
                "key_or_puzzle": None,
                "notes": "~17 Exodus containers overlooking the Northern Tracks.",
            },
            {
                "name": "Old Hamlet",
                "layer": "primary",
                "loot_tier": "dynamic",
                "loot_zones": ["Old World"],
                "x_pct": 63.0,
                "y_pct": 84.0,
                "key_or_puzzle": None,
                "notes": "~16 Old World containers in the Southern Pass ruins.",
            },
            {
                "name": "Railroad Junction",
                "layer": "primary",
                "loot_tier": "dynamic",
                "loot_zones": ["Electrical", "Mechanical"],
                "x_pct": 57.0,
                "y_pct": 36.0,
                "key_or_puzzle": None,
                "notes": "~12 containers with electrical and mechanical switchyard gear.",
            },
            {
                "name": "Fallen Emperor",
                "layer": "primary",
                "loot_tier": "high",
                "loot_zones": ["ARC"],
                "x_pct": 28.0,
                "y_pct": 50.0,
                "key_or_puzzle": "Emperor Gateway Conduit",
                "notes": "Walk-in colossal ARC machine holding the rarest ARC tech & Amplification Modules.",
            },
            {
                "name": "Storm Huts (Avalanche Shelters)",
                "layer": "primary",
                "loot_tier": "standard",
                "loot_zones": ["Raider", "Industrial"],
                "x_pct": 51.0,
                "y_pct": 24.0,
                "key_or_puzzle": "Flash Freeze / Storm Hut Override Code (Snowblind)",
                "notes": "Shelters that unseal during Flash Freeze (or via Override Codes during Snowblind) with outpost materials.",
            },
        ],
    },
]

MAP_NAME_TO_SLUG = {
    "dam battlegrounds": "dam-battlegrounds",
    "buried city": "buried-city",
    "spaceport": "spaceport",
    "acerra spaceport": "spaceport",
    "the blue gate": "the-blue-gate",
    "blue gate": "the-blue-gate",
    "riven tides": "riven-tides",
    "stella montis": "stella-montis",
    "pendola pass": "pendola-pass",
}

ARC_NAME_NORMALIZATION = {
    "arc courier": "ARC Courier",
    "courier": "ARC Courier",
    "arc probe": "ARC Probe",
    "probe": "ARC Probe",
    "arc surveyor": "Surveyor",
    "surveyor": "Surveyor",
    "arc turbine": "ARC Turbine",
    "turbine": "ARC Turbine",
    "arc frigate": "ARC Frigate",
    "arc assessor": "ARC Assessor",
    "baron husk": "Baron Husk",
    "bastion": "Bastion",
    "bombardier": "Bombardier",
    "bully": "Bully",
    "comet": "Comet",
    "deforester husk": "Deforester Husk",
    "erratic wasp": "Erratic Wasp",
    "fallen emperor": "Fallen Emperor",
    "fallen emporer": "Fallen Emperor",
    "fireball": "Fireball",
    "firefly": "Firefly",
    "harvester": "Harvester",
    "harvester payload": "Harvester Payload",
    "hornet": "Hornet",
    "hornets": "Hornet",
    "leaper": "Leaper",
    "matriarch": "Matriarch",
    "pop": "Pop",
    "queen": "Queen",
    "queen's core": "Queen",
    "rocketeer": "Rocketeer",
    "rocketeer husk": "Rocketeer Husk",
    "sentinel": "Sentinel",
    "sentinels": "Sentinel",
    "shredder": "Shredder",
    "shredders": "Shredder",
    "skulker": "Skulker",
    "snitch": "Snitch",
    "spotter": "Spotter",
    "tick": "Tick",
    "turret": "Turret",
    "turrets": "Turret",
    "vaporizer": "Vaporizer",
    "wasp": "Wasp",
    "wasps": "Wasp",
    "wasp husk": "Wasp Husk",
}

CONTAINER_SINGULAR_MAP = {
    "car hoods": "Car Hood",
    "metal crates": "Metal Crate",
    "industrial drawers": "Industrial Drawer",
    "control panels": "Control Panel",
    "car tool cabinets": "Car Tool Cabinet",
    "mobile generators": "Mobile Generator",
    "wicker baskets": "Wicker Basket",
    "buses": "Bus Rear Trunk",
    "first wave caches": "First Wave Cache",
    "chimneys": "Chimney",
}

HARVEST_PROSE_HEADINGS = {
    "apricot tree",
    "candleberry bush",
    "garden beds",
    "great mullein plant",
    "lemon tree",
    "olive tree",
    "prickly pear cactus",
}

POI_ALIASES_BY_MAP: dict[str, dict[str, str]] = {
    "dam-battlegrounds": {
        "generator hall": "Power Generation Complex",
        "power generation": "Power Generation Complex",
        "hydroponic dome": "Hydroponic Dome Complex",
        "hydroponic domes": "Hydroponic Dome Complex",
        "water treatment": "Water Treatment Control",
        "research and administration": "Research & Administration",
    },
    "buried-city": {
        "grandioso": "Grandioso Apartments",
    },
    "spaceport": {
        "underground tunnels": "Underground Tunnels",
        "trench towers": "North & South Trench Towers",
        "north trench tower": "North & South Trench Towers",
        "south trench tower": "North & South Trench Towers",
        "control tower": "Control Tower A6",
    },
    "the-blue-gate": {
        "warehouse": "Warehouse Complex",
        "confiscation room": "Security Wing",
        "communication tower": "Pilgrim's Peak",
    },
    "stella-montis": {
        "security bridge": "Lobby",
        "security checkpoint": "Lobby",
        "archives": "Cultural Archives",
    },
    "riven-tides": {
        "hotel": "Hotel Panorama Azzurro",
        "port authority": "Port Authority Building",
    },
    "pendola-pass": {
        "observatory": "Cielo Sereno Observatory",
        "supermarket": "Commissary Supermarket",
        "storm huts": "Storm Huts (Avalanche Shelters)",
        "avalanche shelters": "Storm Huts (Avalanche Shelters)",
    },
}

KNOWN_TRADER_NAMES = ("Celeste", "Lance", "Shani", "Tian Wen", "Apollo")

NON_CONTAINER_LINK_LOWER = {
    "scavenging",
    "harvesting",
    "crafting",
    "recycling",
    "salvaging",
    "arc",
    "raider",
    "raiders",
    "speranza",
    "topside",
    "scrappy",
    "blueprint",
    "blueprints",
    "quest",
    "quests",
    "project",
    "projects",
    "research station",
    "workshop",
    "safe pocket",
    "free loadout",
    "bird city",
    "lush blooms",
    "uncovered caches",
    "harvester",
    "husk graveyard",
    "matriarch",
    "prospecting probes",
    "night raid",
    "electromagnetic storm",
    "cold snap",
    "hurricane",
    "close scrutiny",
    "arc frigate",
    "launch tower loot",
    "hidden bunker",
    "locked gate",
    "redirection",
    "snowblind",
    "flash freeze",
    "expedition",
    "trials",
    "celeste",
    "lance",
    "shani",
    "tian wen",
    "apollo",
    "skill",
    "skills",
} | {z.lower() for z in OFFICIAL_LOOT_ZONES}


def _build_poi_lookups() -> tuple[dict[str, dict[str, str]], dict[str, tuple[str, str]]]:
    by_map: dict[str, dict[str, str]] = {}
    global_counts: dict[str, list[tuple[str, str]]] = {}
    for m in MAPS_DEFINITION:
        mslug = m["slug"]
        table: dict[str, str] = {}
        for poi in m["pois"]:
            pname = poi["name"]
            low = pname.lower()
            table[low] = pname
            global_counts.setdefault(low, []).append((mslug, pname))
        for alias, target in POI_ALIASES_BY_MAP.get(mslug, {}).items():
            table[alias.lower()] = target
        by_map[mslug] = table
    unique_global = {low: hits[0] for low, hits in global_counts.items() if len(hits) == 1}
    return by_map, unique_global


POI_LOOKUP_BY_MAP, UNIQUE_GLOBAL_POI_LOOKUP = _build_poi_lookups()
VALID_MAP_SLUGS = {m["slug"] for m in MAPS_DEFINITION}
MAP_SLUG_TO_NAME = {m["slug"]: m["name"] for m in MAPS_DEFINITION}


def empty_finding_data() -> dict[str, Any]:
    return {
        "source_methods": [],
        "arc_sources": [],
        "container_sources": [],
        "trader_offers": [],
        "map_callouts": [],
        "wiki_guide": None,
    }


def _remove_file_links(text: str) -> str:
    """Remove [[File:...]] / [[Image:...]] embeds including nested [[...]] captions."""
    out: list[str] = []
    i = 0
    n = len(text)
    lower = text.lower()
    while i < n:
        if lower.startswith("[[file:", i) or lower.startswith("[[image:", i):
            depth = 2
            i += 2
            while i < n and depth > 0:
                if text[i : i + 2] == "[[":
                    depth += 2
                    i += 2
                elif text[i : i + 2] == "]]":
                    depth -= 2
                    i += 2
                else:
                    i += 1
        else:
            out.append(text[i])
            i += 1
    return "".join(out)


def _replace_price_templates(text: str) -> str:
    def repl(m: re.Match[str]) -> str:
        inner = m.group(1)
        parts = [p.strip() for p in inner.split("|") if p.strip() and "=" not in p]
        if not parts:
            return ""
        amount = parts[0]
        currency = parts[1] if len(parts) >= 2 else "Coins"
        return f"{amount} {currency}"

    return re.sub(r"\{\{\s*Price\s*\|([^}]*)\}\}", repl, text, flags=re.IGNORECASE)


def _strip_templates(text: str) -> str:
    text = _replace_price_templates(text)
    prev = None
    while prev != text:
        prev = text
        text = re.sub(r"\{\{[^{}]*\}\}", "", text)
    return text


def strip_wikitext_to_plain(raw: str) -> str:
    """Clean MediaWiki prose/list markup into readable plain text."""
    text = html.unescape(raw)
    text = re.sub(r"<!--.*?-->", "", text, flags=re.DOTALL)
    text = re.sub(r"<ref[^>]*>.*?</ref>", "", text, flags=re.IGNORECASE | re.DOTALL)
    text = re.sub(r"<ref[^>]*/\s*>", "", text, flags=re.IGNORECASE)
    text = _remove_file_links(text)
    text = _strip_templates(text)
    text = re.sub(r"<br\s*/?>", "\n", text, flags=re.IGNORECASE)
    text = re.sub(r"<[^>]+>", "", text)
    # [[Page|Label]] -> Label, [[Page]] -> Page
    text = re.sub(r"\[\[[^|\]]+\|([^\]]+)\]\]", r"\1", text)
    text = re.sub(r"\[\[([^\]]+)\]\]", r"\1", text)
    text = re.sub(r"'''?", "", text)
    # Convert wikitext bullets to clean "- " bullets
    cleaned_lines: list[str] = []
    for line in text.splitlines():
        s = line.strip()
        if not s:
            if cleaned_lines and cleaned_lines[-1] != "":
                cleaned_lines.append("")
            continue
        m_b = re.match(r"^(\*+)\s*(.*)$", s)
        if m_b:
            body = re.sub(r"\s+", " ", m_b.group(2)).strip()
            if body:
                indent = "  " * (len(m_b.group(1)) - 1)
                cleaned_lines.append(f"{indent}- {body}")
        else:
            cleaned_lines.append(re.sub(r"\s+", " ", s))
    while cleaned_lines and cleaned_lines[-1] == "":
        cleaned_lines.pop()
    return "\n".join(cleaned_lines).strip()


def split_wikitext_sections(wikitext: str) -> list[tuple[str, str]]:
    """Split wikitext into top-level (== Heading ==) sections as (heading, body)."""
    sections: list[tuple[str, str]] = []
    heading_re = re.compile(r"^==\s*([^=\n]+?)\s*==\s*$", re.MULTILINE)
    matches = list(heading_re.finditer(wikitext))
    for idx, m in enumerate(matches):
        heading = clean_text(m.group(1))
        start = m.end()
        end = matches[idx + 1].start() if idx + 1 < len(matches) else len(wikitext)
        body = wikitext[start:end].strip()
        sections.append((heading, body))
    return sections


def _extract_wiki_links(line: str) -> list[tuple[str, str]]:
    """Return list of (target, display_with_suffix) for [[target|label]]suffix links."""
    out: list[tuple[str, str]] = []
    for m in re.finditer(r"\[\[([^|\]]+)(?:\|([^\]]+))?\]\]([a-zA-Z]*)", line):
        target = clean_text(m.group(1).split("#", 1)[0])
        label = clean_text(m.group(2)) if m.group(2) else target
        suffix = m.group(3) or ""
        if target.lower().startswith(("file:", "image:", "category:")):
            continue
        out.append((target, f"{label}{suffix}"))
    return out


def _detect_map_slugs_in_text(text: str) -> list[str]:
    low = text.lower()
    found: list[str] = []
    # Match longest aliases first to avoid partial matches
    for name in sorted(MAP_NAME_TO_SLUG.keys(), key=len, reverse=True):
        if re.search(rf"(?<![a-z0-9]){re.escape(name)}(?![a-z0-9])", low):
            slug = MAP_NAME_TO_SLUG[name]
            if slug not in found:
                found.append(slug)
    return found


def _match_pois_in_text(map_slug: str, text: str) -> list[str]:
    low = text.lower()
    poi_table = POI_LOOKUP_BY_MAP.get(map_slug, {})
    matched: list[str] = []
    for alias in sorted(poi_table.keys(), key=len, reverse=True):
        if re.search(rf"(?<![a-z0-9]){re.escape(alias)}(?![a-z0-9])", low):
            canon = poi_table[alias]
            if canon not in matched:
                matched.append(canon)
    return matched


def _normalize_arc_name(raw: str) -> str | None:
    cleaned = clean_text(raw).strip(" .,;:-")
    if not cleaned:
        return None
    low = cleaned.lower()
    if low in ARC_NAME_NORMALIZATION:
        return ARC_NAME_NORMALIZATION[low]
    if low.endswith("s") and low[:-1] in ARC_NAME_NORMALIZATION:
        return ARC_NAME_NORMALIZATION[low[:-1]]
    return None


def _normalize_container_name(target: str, display: str) -> str | None:
    for candidate in (target, display):
        c = clean_text(candidate).strip(" .,;:-")
        low = c.lower()
        if not c or low in NON_CONTAINER_LINK_LOWER or low in MAP_NAME_TO_SLUG:
            return None
        if low in ARC_NAME_NORMALIZATION:
            return None
        if low in UNIQUE_GLOBAL_POI_LOOKUP:
            return None
        if low in CONTAINER_SINGULAR_MAP:
            return CONTAINER_SINGULAR_MAP[low]
    c = clean_text(target).strip(" .,;:-")
    low = c.lower()
    if low in CONTAINER_SINGULAR_MAP:
        return CONTAINER_SINGULAR_MAP[low]
    if low.endswith("s") and not low.endswith("ss") and len(c) > 4:
        # e.g. "Wicker Baskets" -> "Wicker Basket"
        if c.endswith("es") and c[:-2].lower().endswith(("ch", "sh", "x", "z", "s")):
            return c[:-2]
        return c[:-1]
    return c


def _parse_trader_offer(line: str) -> dict[str, Any] | None:
    trader: str | None = None
    for target, label in _extract_wiki_links(line):
        for known in KNOWN_TRADER_NAMES:
            if target.lower() == known.lower() or label.lower() == known.lower():
                trader = known
                break
        if trader:
            break
    if not trader:
        m = re.search(r"(?:sold by|purchased from|bought from)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)", line, re.IGNORECASE)
        if m:
            cand = m.group(1).strip()
            for known in KNOWN_TRADER_NAMES:
                if cand.lower() == known.lower():
                    trader = known
                    break
            if not trader:
                trader = cand
    if not trader:
        return None

    price: int | None = None
    currency = ""
    pm = re.search(r"\{\{\s*Price\s*\|([^}]*)\}\}", line, re.IGNORECASE)
    if pm:
        parts = [p.strip() for p in pm.group(1).split("|") if p.strip() and "=" not in p]
        if parts:
            price = parse_int(parts[0])
            currency = clean_text(parts[1]) if len(parts) >= 2 else "Coins"
    else:
        plain = strip_wikitext_to_plain(line)
        m_coins = re.search(r"(\d[\d,]*)\s*(Coins?|Assorted Seeds|Creds?|Raider Tokens?)", plain, re.IGNORECASE)
        if m_coins:
            price = parse_int(m_coins.group(1))
            currency = m_coins.group(2).strip()
            if currency.lower().startswith("coin"):
                currency = "Coins"

    daily_limit: int | None = None
    lm = re.search(r"(\d+)\s*(?:per\s+day|/\s*day|daily)", line, re.IGNORECASE)
    if lm:
        daily_limit = int(lm.group(1))

    return {
        "trader": trader,
        "price": price,
        "currency": currency,
        "daily_limit": daily_limit,
    }


def fetch_page_wikitexts(titles: list[str], preloaded: dict[str, str] | None = None) -> dict[str, str]:
    """Batch-fetch main-slot MediaWiki wikitext for page titles (50/call, redirects resolved)."""
    result: dict[str, str] = dict(preloaded or {})
    missing = sorted({t for t in titles if t and t not in result})
    batch_size = 50
    for i in range(0, len(missing), batch_size):
        batch = missing[i : i + batch_size]
        res = mw_api(
            {
                "action": "query",
                "prop": "revisions",
                "rvprop": "content",
                "rvslots": "main",
                "redirects": 1,
                "titles": "|".join(batch),
            }
        )
        query = res.get("query", {})
        norm_map = {n["from"]: n["to"] for n in query.get("normalized", [])}
        redir_map = {r["from"]: r["to"] for r in query.get("redirects", [])}
        by_title: dict[str, str] = {}
        for page in query.get("pages", {}).values():
            revs = page.get("revisions") or []
            wt = revs[0].get("slots", {}).get("main", {}).get("*", "") if revs else ""
            if wt:
                by_title[page["title"]] = wt
        for orig in batch:
            cur = norm_map.get(orig, orig)
            cur = redir_map.get(cur, cur)
            if cur in by_title:
                result[orig] = by_title[cur]
                result[cur] = by_title[cur]
    return result


def parse_finding_data(wikitext: str, item_name: str = "") -> dict[str, Any]:
    """Parse == Sources == and finding prose sections into structured ItemFindingData."""
    if not wikitext:
        return empty_finding_data()

    source_methods: list[str] = []
    arc_sources: list[str] = []
    container_sources: list[str] = []
    trader_offers: list[dict[str, Any]] = []
    map_callouts: list[dict[str, Any]] = []

    def add_unique(lst: list[str], val: str | None) -> None:
        if val and val not in lst:
            lst.append(val)

    def add_callout(map_slug: str, poi_name: str | None, note: str) -> None:
        if map_slug not in VALID_MAP_SLUGS:
            return
        clean_note = re.sub(r"\s+", " ", note).strip(" :-")
        clean_poi = poi_name.strip() if poi_name else None
        # Deduplicate exact (map_slug, poi_name, note) or avoid adding a generic map-only callout
        # when a more specific callout for the same map already exists.
        for existing in map_callouts:
            if existing["map_slug"] == map_slug and existing["poi_name"] == clean_poi and existing["note"] == clean_note:
                return
        map_callouts.append(
            {
                "map_slug": map_slug,
                "poi_name": clean_poi,
                "note": clean_note,
            }
        )

    sections = split_wikitext_sections(wikitext)
    sources_body = ""
    guide_parts: list[str] = []

    for heading, body in sections:
        h_low = heading.lower()
        if h_low == "sources" or h_low == "source":
            sources_body = body
        elif h_low == "guide" or h_low.startswith("finding ") or h_low.startswith("farming "):
            cleaned = strip_wikitext_to_plain(body)
            if cleaned:
                guide_parts.append(cleaned)
            # Extract explicit map/POI callouts mentioned in == Guide ==
            for raw_line in body.splitlines():
                line_plain = strip_wikitext_to_plain(raw_line).lstrip("- ").strip()
                if not line_plain:
                    continue
                mslugs = _detect_map_slugs_in_text(raw_line)
                if len(mslugs) == 1:
                    mslug = mslugs[0]
                    pois = _match_pois_in_text(mslug, line_plain)
                    if pois:
                        for p in pois:
                            add_callout(mslug, p, line_plain)
                    elif raw_line.lstrip().startswith("*"):
                        add_callout(mslug, None, line_plain)
        elif h_low in HARVEST_PROSE_HEADINGS:
            cleaned = strip_wikitext_to_plain(body)
            if cleaned:
                guide_parts.append(f"{heading}: {cleaned}")
        elif h_low in ("location", "loot containers"):
            cleaned_lines = [
                ln
                for ln in strip_wikitext_to_plain(body).splitlines()
                if ln.strip().lower() not in ("in-game location", "in-game door", "map location")
            ]
            # Collapse trailing/duplicate blank lines
            compact_lines: list[str] = []
            for ln in cleaned_lines:
                if not ln.strip():
                    if compact_lines and compact_lines[-1] != "":
                        compact_lines.append("")
                else:
                    compact_lines.append(ln)
            while compact_lines and compact_lines[-1] == "":
                compact_lines.pop()
            cleaned = "\n".join(compact_lines).strip()
            if cleaned:
                guide_parts.append(f"{heading}:\n{cleaned}")
            if h_low == "location":
                for raw_line in body.splitlines():
                    line_plain = strip_wikitext_to_plain(raw_line).lstrip("- ").strip()
                    if not line_plain or line_plain.lower() in ("in-game location", "in-game door", "map location"):
                        continue
                    mslugs = _detect_map_slugs_in_text(raw_line)
                    if len(mslugs) == 1:
                        pois = _match_pois_in_text(mslugs[0], line_plain)
                        add_callout(mslugs[0], pois[0] if pois else None, line_plain)
                    else:
                        # Check for a unique global POI name (e.g. "West of Olive Grove" -> the-blue-gate)
                        for poi_low, (mslug, poi_canon) in UNIQUE_GLOBAL_POI_LOOKUP.items():
                            if re.search(rf"(?<![a-z0-9]){re.escape(poi_low)}(?![a-z0-9])", line_plain.lower()):
                                add_callout(mslug, poi_canon, line_plain)
                                break

    if sources_body:
        top_ctx: str | None = None
        sub_ctx: str | None = None  # "arc" | "map:<slug>" | None
        pending_map_header: str | None = None
        pending_map_had_children = False

        def flush_pending_map() -> None:
            nonlocal pending_map_header, pending_map_had_children
            if pending_map_header and not pending_map_had_children:
                map_label = MAP_SLUG_TO_NAME.get(pending_map_header, pending_map_header)
                add_callout(pending_map_header, None, f"Found on {map_label}.")
            pending_map_header = None
            pending_map_had_children = False

        for raw_line in sources_body.splitlines():
            s = raw_line.strip()
            if not s:
                continue
            bm = re.match(r"^(\*+)\s*(.*)$", s)
            if not bm:
                continue
            level = len(bm.group(1))
            content = bm.group(2).strip()
            plain = strip_wikitext_to_plain(content)
            low = plain.lower()
            links = _extract_wiki_links(content)

            if level == 1:
                flush_pending_map()
                sub_ctx = None
                top_ctx = None
                if low.startswith("scavenging") or "found in " in low:
                    top_ctx = "scavenging"
                    add_unique(source_methods, "scavenging")
                elif low.startswith("harvesting"):
                    top_ctx = "harvesting"
                    add_unique(source_methods, "harvesting")
                elif low.startswith("crafting"):
                    top_ctx = "crafting"
                    add_unique(source_methods, "crafting")
                elif low.startswith("recycling"):
                    top_ctx = "recycling"
                    add_unique(source_methods, "recycling")
                elif low.startswith(("sold by", "purchased from", "bought from")) or any(
                    t.lower() in {k.lower() for k in KNOWN_TRADER_NAMES} for t, _ in links
                ):
                    top_ctx = "trader"
                    add_unique(source_methods, "trader")
                    offer = _parse_trader_offer(content)
                    if offer and offer not in trader_offers:
                        trader_offers.append(offer)
                elif low.startswith("scrappy") or any(t.lower() == "scrappy" for t, _ in links):
                    top_ctx = "scrappy"
                    add_unique(source_methods, "scrappy")
                elif "research station" in low:
                    top_ctx = "research_station"
                    add_unique(source_methods, "research_station")
                elif low.startswith("quest"):
                    top_ctx = "quest"
                    add_unique(source_methods, "quest")
                elif low.startswith("project"):
                    top_ctx = "project"
                    add_unique(source_methods, "project")
                elif low.startswith("trial"):
                    top_ctx = "trials"
                    add_unique(source_methods, "trials")
                elif "expedition" in low:
                    top_ctx = "project"
                    add_unique(source_methods, "project")
                continue

            # Level >= 2
            if level == 2:
                flush_pending_map()
                sub_ctx = None

                if re.fullmatch(r"arc(?:\s+(?:enemies|machines|units|drops))?:?", low):
                    sub_ctx = "arc"
                    continue

                if low.startswith(("sold by", "purchased from", "bought from")):
                    add_unique(source_methods, "trader")
                    offer = _parse_trader_offer(content)
                    if offer and offer not in trader_offers:
                        trader_offers.append(offer)
                    continue

                # Check for Map > POI > Detail or standalone Map bullet
                mslugs = _detect_map_slugs_in_text(content)
                if mslugs and (
                    ">" in plain
                    or re.fullmatch(r"[a-z\s]+:?", low)
                    and low.rstrip(":") in MAP_NAME_TO_SLUG
                    or (len(links) >= 1 and links[0][0].lower() in MAP_NAME_TO_SLUG)
                ):
                    mslug = mslugs[0]
                    sub_ctx = f"map:{mslug}"
                    if ">" in plain:
                        segs = [seg.strip() for seg in plain.split(">") if seg.strip()]
                        # Drop leading map segment (including shorthand like "Dam")
                        rest = (
                            segs[1:]
                            if len(segs) > 1 and (segs[0].lower() in MAP_NAME_TO_SLUG or segs[0].lower() == "dam")
                            else segs
                        )
                        poi_cand = rest[0] if rest else None
                        matched_pois = _match_pois_in_text(mslug, poi_cand or " > ".join(rest) or plain)
                        poi_name = matched_pois[0] if matched_pois else poi_cand
                        note = " > ".join(rest) if rest else plain
                        add_callout(mslug, poi_name, note)
                    elif low.rstrip(":") in MAP_NAME_TO_SLUG:
                        pending_map_header = mslug
                        pending_map_had_children = False
                    else:
                        matched_pois = _match_pois_in_text(mslug, plain)
                        add_callout(mslug, matched_pois[0] if matched_pois else None, plain)
                    continue

            # Level >= 2 (non-header) or Level >= 3
            if sub_ctx == "arc":
                matched_any_arc = False
                for target, label in links:
                    norm = _normalize_arc_name(target) or _normalize_arc_name(label)
                    if norm:
                        add_unique(arc_sources, norm)
                        matched_any_arc = True
                if not matched_any_arc:
                    norm = _normalize_arc_name(plain)
                    if norm:
                        add_unique(arc_sources, norm)
                    elif plain and len(plain) <= 40 and not plain.lower().startswith(("requires ", "found ", "can be ")):
                        add_unique(arc_sources, plain.rstrip("s") if plain.endswith("s") and not plain.endswith("ss") else plain)
                continue

            if sub_ctx and sub_ctx.startswith("map:"):
                mslug = sub_ctx.split(":", 1)[1]
                pending_map_had_children = True
                # Check if this sub-bullet is purely a container link (e.g. *** [[Car Hood]] under Map > POI > Cars)
                if level >= 3 and len(links) == 1 and plain.lower() == links[0][1].lower():
                    arc_norm = _normalize_arc_name(links[0][0]) or _normalize_arc_name(links[0][1])
                    if arc_norm:
                        add_unique(arc_sources, arc_norm)
                        continue
                    cont = _normalize_container_name(links[0][0], links[0][1])
                    if cont:
                        add_unique(container_sources, cont)
                        continue

                # Also extract any ARC or container links mentioned inside map callout
                for target, label in links:
                    arc_norm = _normalize_arc_name(target) or _normalize_arc_name(label)
                    if arc_norm:
                        add_unique(arc_sources, arc_norm)

                # Parse "POI: details" or match known POI on mslug
                poi_name: str | None = None
                note_text = plain
                if ":" in plain:
                    prefix, rest = plain.split(":", 1)
                    matched = _match_pois_in_text(mslug, prefix)
                    if matched:
                        poi_name = matched[0]
                    elif len(prefix.strip()) <= 45:
                        poi_name = prefix.strip()
                    note_text = rest.strip() or plain
                else:
                    matched = _match_pois_in_text(mslug, plain)
                    if matched:
                        poi_name = matched[0]
                add_callout(mslug, poi_name, note_text)
                continue

            # Not in arc or map sub_ctx: check inline map mentions, ARC mentions, unique POI links, or containers
            mslugs = _detect_map_slugs_in_text(content)
            if mslugs:
                for mslug in mslugs:
                    matched_pois = _match_pois_in_text(mslug, plain)
                    add_callout(mslug, matched_pois[0] if matched_pois else None, plain)

            if top_ctx in ("scavenging", "harvesting"):
                for target, label in links:
                    # ARC source link?
                    arc_norm = _normalize_arc_name(target) or _normalize_arc_name(label)
                    if arc_norm:
                        add_unique(arc_sources, arc_norm)
                        continue
                    # Unique POI link (e.g. [[Seed Vault]])?
                    poi_hit = UNIQUE_GLOBAL_POI_LOOKUP.get(target.lower()) or UNIQUE_GLOBAL_POI_LOOKUP.get(label.lower())
                    if poi_hit:
                        add_callout(poi_hit[0], poi_hit[1], plain)
                        continue
                    # Skip map links & non-containers; otherwise record container!
                    if top_ctx == "scavenging" or "basket" in target.lower() or "cache" in target.lower():
                        cont = _normalize_container_name(target, label)
                        if cont:
                            add_unique(container_sources, cont)

        flush_pending_map()

    wiki_guide = "\n\n".join(part for part in guide_parts if part).strip() or None

    return {
        "source_methods": source_methods,
        "arc_sources": arc_sources,
        "container_sources": container_sources,
        "trader_offers": trader_offers,
        "map_callouts": map_callouts,
        "wiki_guide": wiki_guide,
    }




def mw_api(params: dict[str, Any], retries: int = 4) -> dict[str, Any]:
    query = dict(params)
    query["format"] = "json"
    url = f"{API_URL}?{urllib.parse.urlencode(query)}"
    for attempt in range(retries):
        try:
            time.sleep(REQUEST_DELAY_SEC)
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=25) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except Exception as exc:
            if attempt == retries - 1:
                raise RuntimeError(f"MediaWiki API failed after {retries} tries: {url}") from exc
            wait = 1.5 * (attempt + 1)
            print(f"  [retry {attempt + 1}/{retries}] {exc} — sleeping {wait:.1f}s", file=sys.stderr)
            time.sleep(wait)
    raise AssertionError("unreachable")


def cargo_query_all(tables: str, fields: str, order_by: str | None = None) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    offset = 0
    while True:
        params: dict[str, Any] = {
            "action": "cargoquery",
            "tables": tables,
            "fields": fields,
            "limit": 500,
            "offset": offset,
        }
        if order_by:
            params["order_by"] = order_by
        data = mw_api(params)
        batch = [entry["title"] for entry in data.get("cargoquery", [])]
        rows.extend(batch)
        if len(batch) < 500:
            break
        offset += 500
    return rows


def clean_text(raw: Any) -> str:
    if raw is None:
        return ""
    text = html.unescape(str(raw))
    text = re.sub(r"<br\s*/?>", " ", text, flags=re.IGNORECASE)
    text = re.sub(r"<[^>]+>", "", text)
    # Strip [[Page|Label]] -> Label and [[Page]] -> Page
    text = re.sub(r"\[\[[^|\]]+\|([^\]]+)\]\]", r"\1", text)
    text = re.sub(r"\[\[([^\]]+)\]\]", r"\1", text)
    text = re.sub(r"'''?", "", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def slugify(name: str) -> str:
    s = html.unescape(name).strip().lower()
    s = s.replace("&", " and ")
    s = re.sub(r"['\"`’“”]", "", s)
    s = re.sub(r"[^a-z0-9]+", "-", s)
    s = re.sub(r"-+", "-", s).strip("-")
    return s


def parse_float(raw: Any) -> float | None:
    s = clean_text(raw).replace(",", "")
    m = re.search(r"-?\d+(?:\.\d+)?", s)
    return float(m.group(0)) if m else None


def parse_int(raw: Any) -> int | None:
    s = clean_text(raw).replace(",", "")
    m = re.search(r"-?\d+", s)
    return int(m.group(0)) if m else None


def normalize_rarity(raw_rarity: Any, raw_sort: Any = None, item_type: str = "") -> tuple[str, int]:
    r = clean_text(raw_rarity)
    if r:
        key = r.lower()
        canonical = r.title() if key in RARITY_SORT_MAP else r
        sort_val = RARITY_SORT_MAP.get(key)
        if sort_val is None:
            sort_val = parse_int(raw_sort) or 0
        return canonical, sort_val
    sort_val = parse_int(raw_sort)
    if sort_val and sort_val > 0:
        inv = {v: k.title() for k, v in RARITY_SORT_MAP.items()}
        return inv.get(sort_val, "Common"), sort_val
    if item_type in ("Blueprint", "Quest Item"):
        return "Common", 1
    return "Common", 1


def normalize_file_title(raw: str | None) -> str | None:
    if not raw:
        return None
    val = clean_text(raw)
    if not val:
        return None
    if not val.lower().startswith("file:"):
        val = f"File:{val}"
    return val


def resolve_image_urls(file_titles: set[str]) -> dict[str, str]:
    """Batch-resolve MediaWiki File: titles to canonical direct image URLs."""
    resolved: dict[str, str] = {}
    unique_titles = sorted({t for t in file_titles if t})
    batch_size = 50
    for i in range(0, len(unique_titles), batch_size):
        batch = unique_titles[i : i + batch_size]
        res = mw_api(
            {
                "action": "query",
                "prop": "imageinfo",
                "iiprop": "url",
                "redirects": 1,
                "titles": "|".join(batch),
            }
        )
        query = res.get("query", {})
        norm_map = {n["from"]: n["to"] for n in query.get("normalized", [])}
        redir_map = {r["from"]: r["to"] for r in query.get("redirects", [])}
        pages_by_title: dict[str, str] = {}
        for page in query.get("pages", {}).values():
            ii = page.get("imageinfo")
            if ii and ii[0].get("url"):
                pages_by_title[page["title"]] = ii[0]["url"]

        for orig in batch:
            cur = norm_map.get(orig, orig)
            cur = redir_map.get(cur, cur)
            if cur in pages_by_title:
                resolved[orig] = pages_by_title[cur]
                resolved[cur] = pages_by_title[cur]
    return resolved


def parse_infobox_weapon(wikitext: str) -> dict[str, str]:
    """Extract key=value fields from {{Infobox weapon ...}}."""
    m = re.search(r"\{\{\s*Infobox\s+weapon\b", wikitext, re.IGNORECASE)
    if not m:
        return {}
    start = m.end()
    depth = 2
    idx = start
    while idx < len(wikitext) and depth > 0:
        if wikitext[idx : idx + 2] == "{{":
            depth += 2
            idx += 2
        elif wikitext[idx : idx + 2] == "}}":
            depth -= 2
            idx += 2
        else:
            idx += 1
    block = wikitext[start : max(start, idx - 2)]
    fields: dict[str, str] = {}
    for line in block.splitlines():
        line = line.strip()
        if not line.startswith("|"):
            continue
        if "=" not in line:
            continue
        k, v = line[1:].split("=", 1)
        fields[k.strip().lower()] = v.strip()
    return fields


def fetch_weapons() -> list[dict[str, Any]]:
    cm = mw_api(
        {
            "action": "query",
            "list": "categorymembers",
            "cmtitle": "Category:Weapons",
            "cmnamespace": 0,
            "cmlimit": 100,
        }
    )
    titles = sorted(p["title"] for p in cm.get("query", {}).get("categorymembers", []))
    weapons: list[dict[str, Any]] = []
    for i in range(0, len(titles), 50):
        batch = titles[i : i + 50]
        res = mw_api(
            {
                "action": "query",
                "prop": "revisions",
                "rvprop": "content",
                "rvslots": "main",
                "titles": "|".join(batch),
            }
        )
        for page in res.get("query", {}).get("pages", {}).values():
            title = page["title"]
            revs = page.get("revisions", [])
            wikitext = revs[0].get("slots", {}).get("main", {}).get("*", "") if revs else ""
            box = parse_infobox_weapon(wikitext)
            name = clean_text(box.get("name")) or title
            rarity, rarity_sort = normalize_rarity(box.get("rarity"))
            weapon_class = clean_text(box.get("type"))
            ammo = clean_text(box.get("ammo"))
            quote = clean_text(box.get("weaponquote"))
            desc_parts = [p for p in [quote, f"{weapon_class} ({ammo})" if weapon_class and ammo else weapon_class] if p]
            description = " — ".join(desc_parts) if desc_parts else f"{name} weapon."
            raw_sell = html.unescape(box.get("sellprice", ""))
            tier_prices = [
                parse_int(part)
                for part in re.split(r"<br\s*/?>|\n", raw_sell, flags=re.IGNORECASE)
                if parse_int(part) is not None
            ]
            weapons.append(
                {
                    "name": name,
                    "wiki_page": title,
                    "image_file": normalize_file_title(box.get("image")),
                    "rarity": rarity,
                    "rarity_sort": rarity_sort,
                    "description": description,
                    "weight": parse_float(box.get("weight")),
                    "stack_size": 1,
                    "sell_price": tier_prices[0] if tier_prices else None,
                    "tier_prices": tier_prices,
                    "wikitext": wikitext,
                }
            )
    weapons.sort(key=lambda w: w["name"])
    return weapons


def split_weapon_tier(name: str, base_weapons_by_lower: dict[str, dict[str, Any]]) -> tuple[dict[str, Any], int] | None:
    m = re.match(r"^(.+?)\s+(I|II|III|IV)$", name.strip())
    if not m:
        return None
    base_name = m.group(1).strip()
    tier = ROMAN_TIERS[m.group(2)]
    base = base_weapons_by_lower.get(base_name.lower())
    if base:
        return base, tier
    return None


EXTRA_IMAGE_FALLBACKS = {
    "Gun Parts": "File:Simple Gun Parts.png",
}


def main() -> None:
    repo_root = Path(__file__).resolve().parent.parent
    out_path = repo_root / "database" / "data" / "arc_raiders_catalog.json"

    print("1/7 Fetching Cargo table: items...")
    raw_items = cargo_query_all(
        "items",
        "_pageName=page,name,image,rarity,description,type,raritysort,location,weight,stacksize,sellprice",
        order_by="_pageName",
    )
    print(f"    -> {len(raw_items)} Cargo items")

    print("2/7 Fetching Category:Weapons pages...")
    base_weapons = fetch_weapons()
    print(f"    -> {len(base_weapons)} base weapons")

    print("3/7 Fetching Cargo table: crafting...")
    raw_crafting = cargo_query_all(
        "crafting",
        "_pageName=page,resultItem,resultQty,ingredients,requireBlueprint,requireStation,requireSkill",
        order_by="resultItem",
    )
    print(f"    -> {len(raw_crafting)} crafting rows")

    print("4/7 Fetching Cargo table: recycling...")
    raw_recycling = cargo_query_all(
        "recycling",
        "_pageName=page,recipeType,inputItem,outputItem,outputQty",
        order_by="inputItem",
    )
    print(f"    -> {len(raw_recycling)} recycling/salvaging rows")

    print("5/7 Fetching Cargo table: workshopUpgrades...")
    raw_upgrades = cargo_query_all(
        "workshopUpgrades",
        "_pageName=page,station,stationLevel,itemPage,itemName,qty",
        order_by="station,stationLevel",
    )
    print(f"    -> {len(raw_upgrades)} workshop upgrade rows")

    # Detect duplicate display names in Cargo items (e.g. "Colorful Shoes (Rare/Epic/Legendary)")
    raw_name_counts: dict[str, int] = {}
    for row in raw_items:
        n = (clean_text(row.get("name")) or clean_text(row.get("page"))).lower()
        if n:
            raw_name_counts[n] = raw_name_counts.get(n, 0) + 1

    # Build item registry keyed by lowercase name AND slug
    items_by_slug: dict[str, dict[str, Any]] = {}
    name_to_slug: dict[str, str] = {}
    file_requests: set[str] = (
        set(STATION_IMAGE_FILES.values())
        | set(EXTRA_IMAGE_FALLBACKS.values())
        | set(ZONE_ICON_FILES.values())
    )
    for m_def in MAPS_DEFINITION:
        file_requests.add(m_def["banner_file"])
        file_requests.add(m_def["tactical_map_file"])
        if m_def.get("secondary_map_file"):
            file_requests.add(m_def["secondary_map_file"])

    item_file_map: dict[str, str] = {}  # slug -> File:...
    tier_candidate_files: dict[str, str] = {}  # slug -> optional File:WeaponName I.png

    def register_item(record: dict[str, Any], image_file: str | None) -> str:
        name = clean_text(record["name"])
        slug = slugify(name)
        if not slug:
            raise ValueError(f"Empty slug for item name: {record!r}")

        # Avoid name or slug collisions cleanly
        if name.lower() in name_to_slug:
            return name_to_slug[name.lower()]
        if slug in items_by_slug:
            existing = items_by_slug[slug]
            name_to_slug[name.lower()] = existing["slug"]
            return existing["slug"]

        record["name"] = name
        record["slug"] = slug
        record.setdefault("finding_data", empty_finding_data())
        items_by_slug[slug] = record
        name_to_slug[name.lower()] = slug
        wiki_page = record.get("wiki_page") or name
        if wiki_page.lower() not in name_to_slug:
            name_to_slug[wiki_page.lower()] = slug
        if image_file:
            item_file_map[slug] = image_file
            file_requests.add(image_file)
        return slug

    # Register Cargo items
    for row in raw_items:
        base_name = clean_text(row.get("name")) or clean_text(row.get("page"))
        if not base_name:
            continue
        wiki_page = clean_text(row.get("page")) or base_name
        name = wiki_page if raw_name_counts.get(base_name.lower(), 0) > 1 else base_name
        item_type = clean_text(row.get("type")) or "Misc"
        rarity, rarity_sort = normalize_rarity(row.get("rarity"), row.get("raritysort"), item_type)
        raw_locs = clean_text(row.get("location"))
        locations = sorted({loc.strip() for loc in raw_locs.split(",") if loc.strip()})
        image_file = normalize_file_title(row.get("image"))
        register_item(
            {
                "slug": "",
                "name": name,
                "wiki_page": wiki_page,
                "image_url": "",
                "rarity": rarity,
                "rarity_sort": rarity_sort,
                "item_type": item_type,
                "locations": locations,
                "finding_data": empty_finding_data(),
                "description": clean_text(row.get("description")),
                "weight": parse_float(row.get("weight")),
                "stack_size": parse_int(row.get("stacksize")),
                "sell_price": parse_int(row.get("sellprice")),
                "is_weapon": False,
                "base_weapon": None,
                "tier": None,
            },
            image_file,
        )

    # Register base weapons
    base_weapons_by_lower: dict[str, dict[str, Any]] = {}
    preloaded_wikitexts: dict[str, str] = {}
    for w in base_weapons:
        base_weapons_by_lower[w["name"].lower()] = w
        base_weapons_by_lower[w["wiki_page"].lower()] = w
        if w.get("wikitext"):
            preloaded_wikitexts[w["wiki_page"]] = w["wikitext"]
        register_item(
            {
                "slug": "",
                "name": w["name"],
                "wiki_page": w["wiki_page"],
                "image_url": "",
                "rarity": w["rarity"],
                "rarity_sort": w["rarity_sort"],
                "item_type": "Weapon",
                "locations": [],
                "finding_data": empty_finding_data(),
                "description": w["description"],
                "weight": w["weight"],
                "stack_size": w["stack_size"],
                "sell_price": w["sell_price"],
                "is_weapon": True,
                "base_weapon": w["name"],
                "tier": None,
            },
            w["image_file"],
        )

    # Collect every item name referenced in crafting, recycling, and workshopUpgrades
    referenced_names: dict[str, str] = {}  # lower -> display name

    def note_ref(raw_name: str, wiki_page_hint: str | None = None) -> str:
        name = clean_text(raw_name)
        if not name:
            return ""
        if name.lower() not in referenced_names:
            referenced_names[name.lower()] = name
        return name

    parsed_crafting_raw: list[dict[str, Any]] = []
    for row in raw_crafting:
        result_name = note_ref(row.get("resultItem", ""))
        if not result_name:
            continue
        result_qty = parse_int(row.get("resultQty")) or 1
        if result_qty < 1:
            result_qty = 1
        station = clean_text(row.get("requireStation")) or None
        require_blueprint = bool(clean_text(row.get("requireBlueprint")))
        require_skill = clean_text(row.get("requireSkill")) or None

        raw_ing = html.unescape(row.get("ingredients") or "")
        ing_counts: dict[str, int] = {}
        ing_order: list[str] = []
        for token in raw_ing.split(","):
            token = token.strip()
            if not token:
                continue
            parts = [p.strip() for p in token.split(":")]
            if len(parts) < 2:
                continue
            ing_name = note_ref(parts[0], parts[2] if len(parts) >= 3 else None)
            qty = parse_int(parts[1])
            if not ing_name or qty is None or qty <= 0:
                continue
            if ing_name not in ing_counts:
                ing_order.append(ing_name)
                ing_counts[ing_name] = 0
            ing_counts[ing_name] += qty

        if not ing_order:
            continue

        parsed_crafting_raw.append(
            {
                "result_name": result_name,
                "result_qty": result_qty,
                "station": station,
                "require_blueprint": require_blueprint,
                "require_skill": require_skill,
                "ingredients": [(n, ing_counts[n]) for n in ing_order],
            }
        )

    parsed_salvage_raw: list[tuple[str, str, int, str]] = []
    for row in raw_recycling:
        method = clean_text(row.get("recipeType")).lower()
        if method not in ("recycling", "salvaging"):
            continue
        in_name = note_ref(row.get("inputItem", ""))
        out_name = note_ref(row.get("outputItem", ""))
        qty = parse_int(row.get("outputQty"))
        if not in_name or not out_name or qty is None or qty <= 0:
            continue
        parsed_salvage_raw.append((in_name, out_name, qty, method))

    parsed_upgrades_raw: dict[tuple[str, int], dict[str, int]] = {}
    for row in raw_upgrades:
        station = clean_text(row.get("station"))
        level = parse_int(row.get("stationLevel"))
        item_name = note_ref(row.get("itemName") or row.get("itemPage") or "")
        qty = parse_int(row.get("qty"))
        if not station or level is None or level < 1 or not item_name or qty is None or qty <= 0:
            continue
        key = (station, level)
        reqs = parsed_upgrades_raw.setdefault(key, {})
        reqs[item_name] = reqs.get(item_name, 0) + qty

    # Resolve any referenced items not yet in items_by_slug (weapon tiers + currencies/extras)
    missing_non_weapon: list[str] = []
    for lower_name, display_name in sorted(referenced_names.items()):
        if lower_name in name_to_slug or slugify(display_name) in items_by_slug:
            if lower_name not in name_to_slug:
                name_to_slug[lower_name] = slugify(display_name)
            continue
        tier_match = split_weapon_tier(display_name, base_weapons_by_lower)
        if tier_match:
            base, tier = tier_match
            tier_prices = base.get("tier_prices", [])
            sell_price = tier_prices[tier - 1] if 0 <= tier - 1 < len(tier_prices) else base["sell_price"]
            tier_slug = register_item(
                {
                    "slug": "",
                    "name": display_name,
                    "wiki_page": base["wiki_page"],
                    "image_url": "",
                    "rarity": base["rarity"],
                    "rarity_sort": base["rarity_sort"],
                    "item_type": "Weapon",
                    "locations": [],
                    "finding_data": empty_finding_data(),
                    "description": base["description"],
                    "weight": base["weight"],
                    "stack_size": 1,
                    "sell_price": sell_price,
                    "is_weapon": True,
                    "base_weapon": base["name"],
                    "tier": tier,
                },
                base["image_file"],
            )
            # Also try tier-specific wiki file if it exists (e.g. File:Ferro I.png)
            cand_file = f"File:{display_name}.png"
            tier_candidate_files[tier_slug] = cand_file
            file_requests.add(cand_file)
        else:
            missing_non_weapon.append(display_name)

    # Fetch extra metadata/image guesses for any non-weapon referenced items (e.g. Research Points)
    if missing_non_weapon:
        print(f"    -> Resolving {len(missing_non_weapon)} extra referenced items: {missing_non_weapon}")
        extra_meta: dict[str, dict[str, Any]] = {}
        for i in range(0, len(missing_non_weapon), 50):
            batch = missing_non_weapon[i : i + 50]
            res = mw_api(
                {
                    "action": "query",
                    "prop": "pageimages|extracts",
                    "piprop": "original",
                    "exintro": 1,
                    "explaintext": 1,
                    "exsentences": 2,
                    "redirects": 1,
                    "titles": "|".join(batch),
                }
            )
            query = res.get("query", {})
            norm_map = {n["from"]: n["to"] for n in query.get("normalized", [])}
            redir_map = {r["from"]: r["to"] for r in query.get("redirects", [])}
            by_title = {p["title"]: p for p in query.get("pages", {}).values()}
            for name in batch:
                cur = redir_map.get(norm_map.get(name, name), norm_map.get(name, name))
                if cur in by_title:
                    extra_meta[name] = by_title[cur]

        for name in missing_non_weapon:
            page = extra_meta.get(name, {})
            page_title = page.get("title", name)
            desc = clean_text(page.get("extract", ""))
            orig_url = page.get("original", {}).get("source", "")
            cand_file = EXTRA_IMAGE_FALLBACKS.get(name, f"File:{name}.png")
            file_requests.add(cand_file)
            item_type = "Currency" if "point" in name.lower() or "coin" in name.lower() else "Misc"
            slug = register_item(
                {
                    "slug": "",
                    "name": name,
                    "wiki_page": page_title,
                    "image_url": orig_url,
                    "rarity": "Common",
                    "rarity_sort": 1,
                    "item_type": item_type,
                    "locations": [],
                    "finding_data": empty_finding_data(),
                    "description": desc,
                    "weight": None,
                    "stack_size": None,
                    "sell_price": None,
                    "is_weapon": False,
                    "base_weapon": None,
                    "tier": None,
                },
                cand_file,
            )
            # Also try Icon_{name}.png for currencies like Research Points
            icon_cand = f"File:Icon {name}.png"
            tier_candidate_files[slug] = icon_cand
            file_requests.add(icon_cand)

    unique_wiki_pages = sorted({it["wiki_page"] for it in items_by_slug.values() if it.get("wiki_page")})
    to_fetch_count = len([p for p in unique_wiki_pages if p not in preloaded_wikitexts])
    print(f"6/7 Fetching wikitext revisions for {to_fetch_count} item pages ({len(preloaded_wikitexts)} weapons preloaded)...")
    page_wikitexts = fetch_page_wikitexts(unique_wiki_pages, preloaded=preloaded_wikitexts)
    print(f"    -> Retrieved wikitext for {len(page_wikitexts)} pages")

    parsed_finding_by_page: dict[str, dict[str, Any]] = {}
    for slug, item in items_by_slug.items():
        wp = item.get("wiki_page") or ""
        if wp not in parsed_finding_by_page:
            parsed_finding_by_page[wp] = parse_finding_data(page_wikitexts.get(wp, ""), item["name"])
        # Copy so each item owns an independent dict
        fd = parsed_finding_by_page[wp]
        item["finding_data"] = {
            "source_methods": list(fd["source_methods"]),
            "arc_sources": list(fd["arc_sources"]),
            "container_sources": list(fd["container_sources"]),
            "trader_offers": [dict(o) for o in fd["trader_offers"]],
            "map_callouts": [dict(c) for c in fd["map_callouts"]],
            "wiki_guide": fd["wiki_guide"],
        }

    print(f"7/7 Resolving {len(file_requests)} wiki image URLs via batched imageinfo...")
    resolved_urls = resolve_image_urls(file_requests)
    print(f"    -> Resolved {len(resolved_urls)} canonical file mappings")

    # Apply canonical image URLs to items
    for slug, item in items_by_slug.items():
        # Prefer tier-specific image if present on wiki, else registered image_file, else existing image_url
        tier_cand = tier_candidate_files.get(slug)
        base_file = item_file_map.get(slug)
        if tier_cand and tier_cand in resolved_urls:
            item["image_url"] = resolved_urls[tier_cand]
        elif base_file and base_file in resolved_urls:
            item["image_url"] = resolved_urls[base_file]
        elif not item.get("image_url"):
            item["image_url"] = ""

    # Finalize zone_icons (all 13 official loot zone icons)
    zone_icons: dict[str, str] = {}
    for zone in OFFICIAL_LOOT_ZONES:
        file_title = ZONE_ICON_FILES[zone]
        zone_icons[zone] = resolved_urls.get(file_title, "")

    # Finalize playable maps & verified POIs
    maps_list: list[dict[str, Any]] = []
    for m_def in MAPS_DEFINITION:
        banner_url = resolved_urls.get(m_def["banner_file"], "")
        tactical_map_url = resolved_urls.get(m_def["tactical_map_file"], "")
        secondary_map_file = m_def.get("secondary_map_file")
        secondary_map_url = resolved_urls.get(secondary_map_file, "") if secondary_map_file else None
        pois_out: list[dict[str, Any]] = []
        for p in m_def["pois"]:
            pois_out.append(
                {
                    "slug": slugify(p["name"]),
                    "name": p["name"],
                    "layer": p["layer"],
                    "loot_tier": p["loot_tier"],
                    "loot_zones": list(p["loot_zones"]),
                    "x_pct": float(p["x_pct"]),
                    "y_pct": float(p["y_pct"]),
                    "key_or_puzzle": p.get("key_or_puzzle"),
                    "notes": p.get("notes"),
                }
            )
        maps_list.append(
            {
                "slug": m_def["slug"],
                "name": m_def["name"],
                "wiki_page": m_def["wiki_page"],
                "difficulty": int(m_def["difficulty"]),
                "unlock_rounds": int(m_def["unlock_rounds"]),
                "raid_minutes": int(m_def["raid_minutes"]),
                "is_dynamic_loot": bool(m_def["is_dynamic_loot"]),
                "banner_url": banner_url,
                "tactical_map_url": tactical_map_url,
                "secondary_map_url": secondary_map_url,
                "primary_layer_label": m_def["primary_layer_label"],
                "secondary_layer_label": m_def.get("secondary_layer_label"),
                "description": m_def["description"],
                "conditions": list(m_def["conditions"]),
                "pois": pois_out,
            }
        )

    def resolve_slug(name: str) -> str:
        key = clean_text(name).lower()
        if key in name_to_slug:
            return name_to_slug[key]
        s = slugify(name)
        if s in items_by_slug:
            return s
        raise KeyError(f"Unresolved item reference: {name!r}")

    # Finalize crafting_recipes (deduplicate exact duplicate recipes)
    crafting_recipes: list[dict[str, Any]] = []
    seen_recipes: set[tuple[Any, ...]] = set()
    for r in parsed_crafting_raw:
        res_slug = resolve_slug(r["result_name"])
        ing_list = [{"item_slug": resolve_slug(n), "qty": q} for n, q in r["ingredients"]]
        dedup_key = (
            res_slug,
            r["result_qty"],
            r["station"],
            r["require_blueprint"],
            r["require_skill"],
            tuple((x["item_slug"], x["qty"]) for x in ing_list),
        )
        if dedup_key in seen_recipes:
            continue
        seen_recipes.add(dedup_key)
        crafting_recipes.append(
            {
                "result_slug": res_slug,
                "result_qty": r["result_qty"],
                "station": r["station"],
                "require_blueprint": r["require_blueprint"],
                "require_skill": r["require_skill"],
                "ingredients": ing_list,
            }
        )
    crafting_recipes.sort(key=lambda x: (x["result_slug"], x["station"] or "", len(x["ingredients"])))

    # Finalize salvage_outputs (deduplicate by (input_slug, output_slug, method))
    salvage_dedup: dict[tuple[str, str, str], int] = {}
    for in_name, out_name, qty, method in parsed_salvage_raw:
        key = (resolve_slug(in_name), resolve_slug(out_name), method)
        if key not in salvage_dedup or qty > salvage_dedup[key]:
            salvage_dedup[key] = qty
    salvage_outputs = [
        {
            "input_slug": inp,
            "output_slug": out,
            "output_qty": qty,
            "method": method,
        }
        for (inp, out, method), qty in sorted(salvage_dedup.items())
    ]

    # Finalize workshop_upgrades
    workshop_upgrades: list[dict[str, Any]] = []
    for (station, level), req_map in sorted(parsed_upgrades_raw.items(), key=lambda kv: (slugify(kv[0][0]), kv[0][1])):
        station_slug = slugify(station)
        station_file = STATION_IMAGE_FILES.get(station, f"File:{station} 1.png")
        station_image_url = resolved_urls.get(station_file, "")
        reqs = sorted(
            [{"item_slug": resolve_slug(n), "qty": q} for n, q in req_map.items()],
            key=lambda x: x["item_slug"],
        )
        workshop_upgrades.append(
            {
                "station": station,
                "station_slug": station_slug,
                "level": level,
                "station_image_url": station_image_url,
                "requirements": reqs,
            }
        )

    items_list = sorted(items_by_slug.values(), key=lambda x: x["slug"])

    catalog = {
        "generated_at": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "source": SOURCE_URL,
        "zone_icons": zone_icons,
        "maps": maps_list,
        "items": items_list,
        "crafting_recipes": crafting_recipes,
        "salvage_outputs": salvage_outputs,
        "workshop_upgrades": workshop_upgrades,
    }

    # --- Strict Integrity Assertions ---
    official_zone_set = set(OFFICIAL_LOOT_ZONES)
    assert len(zone_icons) == 13, f"Expected 13 zone_icons, got {len(zone_icons)}"
    for z_name, z_url in zone_icons.items():
        assert z_name in official_zone_set, f"Unexpected zone_icon key: {z_name}"
        assert z_url.startswith("https://arcraiders.wiki/w/images/"), f"Missing zone icon URL for {z_name}: {z_url}"

    assert len(maps_list) == 7, f"Expected 7 playable maps, got {len(maps_list)}"
    map_slugs = {m["slug"] for m in maps_list}
    assert len(map_slugs) == 7, "Duplicate map slugs detected!"
    assert map_slugs == VALID_MAP_SLUGS, f"Map slug mismatch: {map_slugs} vs {VALID_MAP_SLUGS}"
    total_pois = 0
    for m in maps_list:
        assert re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", m["slug"]), f"Invalid map slug: {m['slug']}"
        assert m["banner_url"].startswith("https://arcraiders.wiki/w/images/"), f"Missing banner_url for {m['slug']}"
        assert m["tactical_map_url"].startswith("https://arcraiders.wiki/w/images/"), (
            f"Missing tactical_map_url for {m['slug']}"
        )
        if m["secondary_map_url"] is not None:
            assert m["secondary_map_url"].startswith("https://arcraiders.wiki/w/images/"), (
                f"Invalid secondary_map_url for {m['slug']}"
            )
            assert m["secondary_layer_label"], f"Missing secondary_layer_label for {m['slug']}"
        assert len(m["pois"]) >= 5, f"Too few POIs for {m['slug']}: {len(m['pois'])}"
        poi_slugs_in_map: set[str] = set()
        for p in m["pois"]:
            total_pois += 1
            assert re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", p["slug"]), f"Invalid POI slug: {p['slug']}"
            assert p["slug"] not in poi_slugs_in_map, f"Duplicate POI slug {p['slug']} in {m['slug']}"
            poi_slugs_in_map.add(p["slug"])
            assert p["layer"] in ("primary", "secondary"), f"Invalid POI layer: {p}"
            if p["layer"] == "secondary":
                assert m["secondary_map_url"] is not None, f"Secondary POI {p['name']} on map without secondary_map_url"
            assert p["loot_tier"] in ("high", "medium", "standard", "dynamic"), f"Invalid loot_tier: {p}"
            assert len(p["loot_zones"]) >= 1, f"Empty loot_zones on POI: {p}"
            for lz in p["loot_zones"]:
                assert lz in official_zone_set, f"Invalid POI loot_zone {lz!r} on {m['slug']}/{p['name']}"
            assert 0.0 <= p["x_pct"] <= 100.0, f"x_pct out of range on {m['slug']}/{p['name']}: {p['x_pct']}"
            assert 0.0 <= p["y_pct"] <= 100.0, f"y_pct out of range on {m['slug']}/{p['name']}: {p['y_pct']}"

    item_slugs = {it["slug"] for it in items_list}
    item_names = {it["name"] for it in items_list}
    assert len(item_slugs) == len(items_list), "Duplicate item slugs detected!"
    assert len(item_names) == len(items_list), "Duplicate item names detected!"
    assert all(re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", s) for s in item_slugs), "Invalid slug format!"

    for it in items_list:
        fd = it.get("finding_data")
        assert isinstance(fd, dict), f"Missing finding_data on {it['slug']}"
        for arr_key in ("source_methods", "arc_sources", "container_sources", "trader_offers", "map_callouts"):
            assert isinstance(fd.get(arr_key), list), f"finding_data.{arr_key} not a list on {it['slug']}"
        assert fd["wiki_guide"] is None or isinstance(fd["wiki_guide"], str), (
            f"Invalid wiki_guide type on {it['slug']}"
        )
        for offer in fd["trader_offers"]:
            assert isinstance(offer.get("trader"), str) and offer["trader"], f"Invalid trader offer on {it['slug']}: {offer}"
            assert offer["price"] is None or isinstance(offer["price"], int), f"Invalid offer price on {it['slug']}: {offer}"
            assert isinstance(offer.get("currency"), str), f"Invalid offer currency on {it['slug']}: {offer}"
            assert offer["daily_limit"] is None or isinstance(offer["daily_limit"], int), (
                f"Invalid offer daily_limit on {it['slug']}: {offer}"
            )
        for callout in fd["map_callouts"]:
            assert callout["map_slug"] in map_slugs, f"Invalid map_slug in callout for {it['slug']}: {callout}"
            assert callout["poi_name"] is None or isinstance(callout["poi_name"], str), (
                f"Invalid callout poi_name on {it['slug']}: {callout}"
            )
            assert isinstance(callout.get("note"), str), f"Invalid callout note on {it['slug']}: {callout}"

    for r in crafting_recipes:
        assert r["result_slug"] in item_slugs, f"Dangling recipe result_slug: {r['result_slug']}"
        assert r["result_qty"] >= 1, f"Invalid result_qty: {r}"
        assert len(r["ingredients"]) >= 1, f"Empty ingredients: {r}"
        for ing in r["ingredients"]:
            assert ing["item_slug"] in item_slugs, f"Dangling ingredient slug: {ing['item_slug']}"
            assert ing["qty"] >= 1, f"Invalid ingredient qty: {ing}"

    seen_salvage: set[tuple[str, str, str]] = set()
    for s in salvage_outputs:
        assert s["input_slug"] in item_slugs, f"Dangling salvage input_slug: {s['input_slug']}"
        assert s["output_slug"] in item_slugs, f"Dangling salvage output_slug: {s['output_slug']}"
        assert s["output_qty"] >= 1, f"Invalid salvage output_qty: {s}"
        assert s["method"] in ("recycling", "salvaging"), f"Invalid method: {s['method']}"
        k = (s["input_slug"], s["output_slug"], s["method"])
        assert k not in seen_salvage, f"Duplicate salvage row: {k}"
        seen_salvage.add(k)

    seen_upgrades: set[tuple[str, int]] = set()
    for u in workshop_upgrades:
        k = (u["station_slug"], u["level"])
        assert k not in seen_upgrades, f"Duplicate workshop upgrade: {k}"
        seen_upgrades.add(k)
        assert u["level"] >= 1
        assert u["station_image_url"].startswith("https://arcraiders.wiki/w/images/"), (
            f"Missing station image URL for {u['station']}: {u['station_image_url']}"
        )
        assert len(u["requirements"]) >= 1
        for req in u["requirements"]:
            assert req["item_slug"] in item_slugs, f"Dangling upgrade requirement slug: {req['item_slug']}"
            assert req["qty"] >= 1

    assert len(items_list) >= 600, f"Unexpectedly low item count: {len(items_list)}"
    assert len(crafting_recipes) >= 250, f"Unexpectedly low recipe count: {len(crafting_recipes)}"
    assert len(salvage_outputs) >= 900, f"Unexpectedly low salvage count: {len(salvage_outputs)}"
    assert len(workshop_upgrades) >= 20, f"Unexpectedly low upgrade count: {len(workshop_upgrades)}"

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(catalog, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    weapons_total = sum(1 for i in items_list if i["is_weapon"])
    base_weapons_total = sum(1 for i in items_list if i["is_weapon"] and i["tier"] is None)
    weapon_tiers_total = sum(1 for i in items_list if i["is_weapon"] and i["tier"] is not None)
    missing_images = [i["name"] for i in items_list if not i["image_url"]]
    rec_count = sum(1 for s in salvage_outputs if s["method"] == "recycling")
    salv_count = sum(1 for s in salvage_outputs if s["method"] == "salvaging")
    items_with_finding = sum(
        1
        for i in items_list
        if i["finding_data"]["source_methods"]
        or i["finding_data"]["arc_sources"]
        or i["finding_data"]["container_sources"]
        or i["finding_data"]["trader_offers"]
        or i["finding_data"]["map_callouts"]
        or i["finding_data"]["wiki_guide"]
    )
    items_with_rich_finding = sum(
        1
        for i in items_list
        if i["finding_data"]["arc_sources"]
        or i["finding_data"]["container_sources"]
        or i["finding_data"]["trader_offers"]
        or i["finding_data"]["map_callouts"]
        or i["finding_data"]["wiki_guide"]
        or len(i["finding_data"]["source_methods"]) > 1
        or (len(i["finding_data"]["source_methods"]) == 1 and i["finding_data"]["source_methods"][0] != "scavenging")
    )
    items_with_callouts = sum(1 for i in items_list if i["finding_data"]["map_callouts"])
    items_with_guide = sum(1 for i in items_list if i["finding_data"]["wiki_guide"])
    items_with_traders = sum(1 for i in items_list if i["finding_data"]["trader_offers"])
    items_with_arc = sum(1 for i in items_list if i["finding_data"]["arc_sources"])
    items_with_containers = sum(1 for i in items_list if i["finding_data"]["container_sources"])

    print("\n=== CATALOG GENERATED & VERIFIED ===")
    print(f"Output: {out_path} ({out_path.stat().st_size // 1024} KB)")
    print(f"Zone icons: {len(zone_icons)}")
    print(f"Maps: {len(maps_list)} ({total_pois} total POIs)")
    print(f"Items total: {len(items_list)} (weapons: {weapons_total} = {base_weapons_total} base + {weapon_tiers_total} tiers)")
    print(f"Items with image_url: {len(items_list) - len(missing_images)}/{len(items_list)}")
    if missing_images:
        print(f"Items missing image_url ({len(missing_images)}): {missing_images}")
    print(
        f"Finding data: {items_with_finding} any / {items_with_rich_finding} rich "
        f"(map_callouts={items_with_callouts}, wiki_guide={items_with_guide}, "
        f"trader_offers={items_with_traders}, arc_sources={items_with_arc}, containers={items_with_containers})"
    )
    print(f"Crafting recipes: {len(crafting_recipes)}")
    print(f"Salvage outputs: {len(salvage_outputs)} (recycling={rec_count}, salvaging={salv_count})")
    print(f"Workshop upgrades: {len(workshop_upgrades)} across {len({u['station'] for u in workshop_upgrades})} stations")


if __name__ == "__main__":
    main()

