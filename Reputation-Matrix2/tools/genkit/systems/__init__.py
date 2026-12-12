"""The system registry.

Adding a system to the cycle is one import and one list entry. That is the
whole contract — no five-file edit, no scheduler change, no GUI change.
"""

from __future__ import annotations

from ..spec import SystemSpec
from . import (
    abilities,
    bros_attacks,
    crafting,
    desk,
    faction_dossiers,
    reputation,
    shop_items,
    wahwire,
    wahwire_topics,
)


def all_systems() -> list[SystemSpec]:
    """Every system the cycler knows about, in registration order.

    Stage 0 systems (WAHwire's prune pass) gate everything else; the scheduler
    enforces that, not this list.
    """
    return [
        wahwire.PRUNE_SPEC,      # stage 0 — must finish before authoring starts
        shop_items.SPEC,         # v2 validator; legacy generated stock quarantined
        wahwire.AUTHOR_SPEC,     # participant + verbatim-evidence gated
        abilities.SPEC,
        reputation.SPEC,
        faction_dossiers.SPEC,  # expand/review stubs minted by reputation
        crafting.SPEC,
        wahwire.DISCUSS_SPEC,    # participant + evidence gated
        wahwire.PROFILE_SPEC,    # bios + the follow graph, 13 accounts
        wahwire_topics.TOPICS_SPEC,   # news desk: events -> trending topics
        wahwire_topics.FORMATS_SPEC,  # polls/threads/ledgers/quotes per topic
        bros_attacks.SPEC,       # only source beats naming both partners
        desk.INJURY_SPEC,        # rewrite the temporary d100 table in place
        desk.LOCATION_SPEC,      # append reviewed location cards
        desk.EVENT_SPEC,         # append foreign past events
        desk.BATTLE_SPEC,        # append foreign past battles
    ]


def by_id() -> dict[str, SystemSpec]:
    return {system.id: system for system in all_systems()}


__all__ = ["all_systems", "by_id"]
