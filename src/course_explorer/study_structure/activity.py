"""The activity rule of the module lists.

A module list keeps a version unless every one of the version's member courses is inactive. The
member list comes from the stored study fragment entry of that version, and the active course rows
come from the opened lookup projection, so no second activity store exists. A version with no member
is not "all inactive", because the rule speaks about the members that exist.
"""

from __future__ import annotations

from collections.abc import Container, Iterable
from typing import Protocol


class ModuleMemberLookup(Protocol):
    """The stored member list of one module version."""

    def version_members(self, version_id: str) -> tuple[str, ...]:
        """Return the member course group ids of one module version."""
        ...


def has_only_inactive_members(
    members: ModuleMemberLookup,
    active_group_ids: Container[str],
    version_id: str,
) -> bool:
    """Return whether one module version has members and none of them is active."""
    member_ids = members.version_members(version_id)
    return bool(member_ids) and not any(member_id in active_group_ids for member_id in member_ids)


def inactive_module_versions(
    members: ModuleMemberLookup,
    active_group_ids: Container[str],
    version_ids: Iterable[str],
) -> frozenset[str]:
    """Return the supplied module versions whose stored members are all inactive.

    A version with no member stays outside the set, and a version absent from the member lookup
    raises its ``ValueError``.
    """
    return frozenset(
        version_id
        for version_id in version_ids
        if has_only_inactive_members(members, active_group_ids, version_id)
    )
