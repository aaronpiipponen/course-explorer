"""Member courses of a projected module version, the one walk every module member read shares.

A module's members are the courses its projected structure displays: every resolved course in the
rule tree, including those inside resolved nested modules at any depth. Unresolved references and
any-course or any-module rules name no course, so they add no member.
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from typing import TYPE_CHECKING

import numpy

if TYPE_CHECKING:
    from course_explorer.study_structure.service import (
        StudyStructureModule,
        StudyStructureRule,
    )


def _collect(rule: StudyStructureRule, found: set[str]) -> None:
    """Add the course group ids of one rule and everything below it to `found`."""
    if rule.course is not None:
        found.add(rule.course.group_id)
    if rule.module is not None:
        _collect(rule.module.rule, found)
    for child in rule.children:
        _collect(child, found)


def module_member_group_ids(root: StudyStructureModule) -> tuple[str, ...]:
    """Return the sorted distinct course group ids of one projected module version."""
    found: set[str] = set()
    _collect(root.rule, found)
    return tuple(sorted(found))


@dataclass(frozen=True, slots=True)
class ModuleMemberSets:
    """The member course group ids of many module versions in one flat array with per-version offsets.

    Module version `i` owns `member_group_ids[offsets[i]:offsets[i + 1]]`, which is empty for a
    version with no member.
    """

    version_ids: tuple[str, ...]
    offsets: numpy.ndarray
    member_group_ids: tuple[str, ...]

    @classmethod
    def from_members(cls, entries: Iterable[tuple[str, Sequence[str]]]) -> ModuleMemberSets:
        """Build the sets from `(module version id, member group ids)` pairs in order."""
        version_ids: list[str] = []
        sizes: list[int] = []
        flat: list[str] = []
        for version_id, members in entries:
            version_ids.append(version_id)
            sizes.append(len(members))
            flat.extend(members)
        offsets = numpy.zeros(len(version_ids) + 1, dtype=numpy.int64)
        numpy.cumsum(sizes, out=offsets[1:])
        return cls(tuple(version_ids), offsets, tuple(flat))
