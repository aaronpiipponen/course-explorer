"""Disk fragments of the projected study-structure roots of one serving artifact build.

The fragment file stores one entry per module version that holds an academic year: the version's
projected root payload with its member course list, or an unavailable marker when the version holds
no projected root. A version without an academic year has no entry. A group entry
per canonical module answers a read that names no explicit version at the build year. The group entry
holds the root of the policy's one selected version when that version has a projected entry, a
selection marker when the policy returns several versions, and an unavailable marker when it returns
none. A group whose one selected version has no projected entry gets no group entry. The file is
keyed by the serving dataset and academic year, written by the artifact build, and mapped read-only
by every worker. A group the file does not hold, an explicit version it does not hold, and a
selection for a group outside the requested roots are answered by the batched service instead.
"""

from __future__ import annotations

import json
import mmap
import os
import struct
import time
from collections.abc import Callable, Collection, Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path

from pydantic import BaseModel, ConfigDict

from course_explorer.curriculum import (
    CatalogueModuleLookup,
    CatalogueModuleVersionIdentity,
    module_projection_year,
    module_version_candidates,
    module_version_selection,
    module_version_years,
    module_year_universe,
)
from course_explorer.study_structure.members import ModuleMemberSets
from course_explorer.study_structure.service import (
    StudyStructureBatch,
    StudyStructureModule,
    StudyStructureService,
)

# Fragment file identity: the magic bytes and format version the reader checks, and the name the
# artifact build writes under its build directory.
MAGIC = b"CSTFRAG1"
FORMAT_VERSION = 4
FILE_NAME = "study-fragments.bin"

_ROOT = 0
_UNAVAILABLE = 1
_SELECTION = 2


class StudyFragmentBuildReport(BaseModel):
    """The fragment file's group and version composition, size and build cost.

    ``roots`` counts the module groups and ``versions`` the version entries that hold a projected
    root. ``largest_member_set`` is the longest member list among those versions, 0 when none.
    """

    model_config = ConfigDict(extra="forbid", frozen=True)

    path: str
    roots: int
    projectable: int
    unavailable: int
    selection_required: int
    versions: int
    largest_member_set: int
    bytes: int
    build_wall_seconds: float
    build_core_seconds: float


@dataclass(frozen=True)
class _VersionEntry:
    group_id: str
    kind: int
    offset: int
    length: int
    members_offset: int
    members_length: int


@dataclass(frozen=True)
class _GroupEntry:
    kind: int
    version_id: str


def _write_text(buffer: bytearray, value: str) -> None:
    encoded = value.encode()
    buffer += struct.pack("<I", len(encoded))
    buffer += encoded


def _write_root(
    buffer: bytearray,
    group_id: str,
    root: StudyStructureModule,
    members: Sequence[str],
) -> _VersionEntry:
    """Append one projected version's payload and member list and return its index entry."""
    payload = root.model_dump_json().encode()
    offset = len(buffer)
    buffer += payload
    members_blob = json.dumps(list(members), separators=(",", ":")).encode()
    members_offset = len(buffer)
    buffer += members_blob
    return _VersionEntry(
        group_id=group_id,
        kind=_ROOT,
        offset=offset,
        length=len(payload),
        members_offset=members_offset,
        members_length=len(members_blob),
    )


def _write_unavailable(group_id: str) -> _VersionEntry:
    """Return one version's unavailable index entry, which carries no payload."""
    return _VersionEntry(
        group_id=group_id,
        kind=_UNAVAILABLE,
        offset=0,
        length=0,
        members_offset=0,
        members_length=0,
    )


class StudyFragmentStore:
    """One opened fragment file mapped read-only with its group and version entry indexes.

    Every worker maps the same file, so the page cache holds one copy instead of one Python bytes
    copy per worker. A decoded root payload and its member list are materialized only when a request
    asks for that version.
    """

    def __init__(
        self,
        data: mmap.mmap,
        groups: dict[str, _GroupEntry],
        versions: dict[str, _VersionEntry],
    ) -> None:
        self._data = data
        self._groups = groups
        self._versions = versions

    @classmethod
    def build(
        cls,
        service_for_year: Callable[[int], StudyStructureService],
        modules: Sequence[CatalogueModuleLookup],
        *,
        dataset_key: str,
        academic_year_start: int,
        path: Path,
    ) -> tuple[StudyFragmentBuildReport, ModuleMemberSets]:
        """Project each dated module version at its own year, write its entry and replace the file.

        A version's own year is the newest year it holds at or before the build year, otherwise its
        earliest year. A version that holds no year of the module year universe gets no entry, no
        member list and no vector. Versions are grouped by their year, so each year is projected
        through one service at that year. A version that is its group's only candidate at its year is read with
        its group, and a version whose group has several candidates then is read with an explicit
        selection. Also returns the member courses of every projected version, in version order.
        """
        started_wall = time.perf_counter()
        started_cpu = time.process_time()
        universe = module_year_universe(modules, academic_year_start=academic_year_start)
        by_year: dict[int, list[tuple[CatalogueModuleLookup, CatalogueModuleVersionIdentity]]] = {}
        for module in modules:
            years_by_version = module_version_years(module.versions, academic_years=universe)
            for version in module.versions:
                years = years_by_version[version.source_version_id]
                if not years:
                    continue
                year = module_projection_year(years, academic_year_start=academic_year_start)
                by_year.setdefault(year, []).append((module, version))
        projected_version_ids = {
            version.source_version_id for bucket in by_year.values() for _module, version in bucket
        }
        body = bytearray(MAGIC + struct.pack("<Ii", FORMAT_VERSION, academic_year_start))
        _write_text(body, dataset_key)
        group_entries = _group_entries(
            modules,
            academic_year_start=academic_year_start,
            projected_version_ids=projected_version_ids,
        )
        body += struct.pack("<I", len(group_entries))
        version_entries: dict[str, _VersionEntry] = {}
        members: list[tuple[str, tuple[str, ...]]] = []
        versions = 0
        largest_member_set = 0
        for year, projected in sorted(by_year.items()):
            service = service_for_year(year)
            sole: list[tuple[CatalogueModuleLookup, CatalogueModuleVersionIdentity]] = []
            chosen: list[tuple[CatalogueModuleLookup, CatalogueModuleVersionIdentity]] = []
            for module, version in projected:
                candidates = module_version_candidates(module.versions, academic_year_start=year)
                if len(candidates) == 1:
                    sole.append((module, version))
                else:
                    chosen.append((module, version))
            if sole:
                for start in range(0, len(sole), 1000):
                    batch = sole[start : start + 1000]
                    groups = tuple(dict.fromkeys(module.group_id for module, _version in batch))
                    result = service.read_many(groups, allow_unavailable=True)
                    by_root = {root.module.group_id: root for root in result.roots}
                    absent = set(result.unavailable_root_group_ids)
                    for module, version in batch:
                        group_id = module.group_id
                        if group_id in by_root:
                            root = by_root[group_id]
                            version_entries[version.source_version_id] = _write_root(
                                body, group_id, root, result.member_group_ids[group_id]
                            )
                            members.append(
                                (version.source_version_id, result.member_group_ids[group_id])
                            )
                            versions += 1
                            largest_member_set = max(
                                largest_member_set, len(result.member_group_ids[group_id])
                            )
                        elif group_id in absent:
                            version_entries[version.source_version_id] = _write_unavailable(
                                group_id
                            )
                        else:
                            raise ValueError(
                                f"study structure root {group_id} was neither projected nor "
                                "reported unavailable"
                            )
            for module, version in chosen:
                group_id = module.group_id
                result = service.read_many(
                    (group_id,),
                    allow_unavailable=True,
                    module_versions={group_id: version.source_version_id},
                )
                if result.roots:
                    root = result.roots[0]
                    version_entries[version.source_version_id] = _write_root(
                        body, group_id, root, result.member_group_ids[group_id]
                    )
                    members.append((version.source_version_id, result.member_group_ids[group_id]))
                    versions += 1
                    largest_member_set = max(
                        largest_member_set, len(result.member_group_ids[group_id])
                    )
                elif result.unavailable_root_group_ids:
                    version_entries[version.source_version_id] = _write_unavailable(group_id)
                else:
                    raise ValueError(
                        f"study structure version {version.source_version_id} was neither "
                        "projected nor reported unavailable"
                    )
        index = json.dumps(
            {
                "groups": {
                    group_id: [entry.kind, entry.version_id]
                    for group_id, entry in group_entries.items()
                },
                "versions": {
                    version_id: [
                        entry.group_id,
                        entry.kind,
                        entry.offset,
                        entry.length,
                        entry.members_offset,
                        entry.members_length,
                    ]
                    for version_id, entry in version_entries.items()
                },
            },
            separators=(",", ":"),
        ).encode()
        body += index
        body += struct.pack("<I", len(index))
        path.parent.mkdir(parents=True, exist_ok=True)
        temporary = path.with_name(f"{path.name}.tmp")
        temporary.write_bytes(body)
        os.replace(temporary, path)
        projectable = sum(
            1
            for entry in group_entries.values()
            if entry.kind == _ROOT and version_entries[entry.version_id].kind == _ROOT
        )
        report = StudyFragmentBuildReport(
            path=path.as_posix(),
            roots=len(group_entries),
            projectable=projectable,
            unavailable=sum(
                1
                for entry in group_entries.values()
                if entry.kind == _UNAVAILABLE
                or (entry.kind == _ROOT and version_entries[entry.version_id].kind == _UNAVAILABLE)
            ),
            selection_required=sum(
                1 for entry in group_entries.values() if entry.kind == _SELECTION
            ),
            versions=versions,
            largest_member_set=largest_member_set,
            bytes=len(body),
            build_wall_seconds=time.perf_counter() - started_wall,
            build_core_seconds=time.process_time() - started_cpu,
        )
        return report, ModuleMemberSets.from_members(members)

    @classmethod
    def open(cls, path: Path, *, dataset_key: str, academic_year_start: int) -> StudyFragmentStore:
        """Map one fragment file read-only and refuse another dataset or academic year."""
        with path.open("rb") as handle:
            try:
                data = mmap.mmap(handle.fileno(), 0, access=mmap.ACCESS_READ)
            except ValueError as exc:
                raise ValueError(f"study fragment file {path} is empty") from exc
        try:
            if len(data) < len(MAGIC) + 12 or data[: len(MAGIC)] != MAGIC:
                raise ValueError(f"study fragment file {path} has an invalid header")
            version, year = struct.unpack_from("<Ii", data, len(MAGIC))
            if version != FORMAT_VERSION:
                raise ValueError(f"study fragment file {path} has an unsupported format version")
            offset = len(MAGIC) + 8
            (length,) = struct.unpack_from("<I", data, offset)
            offset += 4
            key = data[offset : offset + length].decode()
            offset += length
            if year != academic_year_start or key != dataset_key:
                raise ValueError(
                    f"study fragment file {path} belongs to another dataset or academic year"
                )
            (root_count,) = struct.unpack_from("<I", data, offset)
            offset += 4
            index_length = struct.unpack_from("<I", data, len(data) - 4)[0]
            index_start = len(data) - 4 - index_length
            raw_index = json.loads(data[index_start : index_start + index_length])
            groups = {
                group_id: _GroupEntry(int(value[0]), str(value[1]))
                for group_id, value in raw_index["groups"].items()
            }
            versions = {
                version_id: _VersionEntry(
                    group_id=str(value[0]),
                    kind=int(value[1]),
                    offset=int(value[2]),
                    length=int(value[3]),
                    members_offset=int(value[4]),
                    members_length=int(value[5]),
                )
                for version_id, value in raw_index["versions"].items()
            }
            if len(groups) != root_count:
                raise ValueError(f"study fragment file {path} has an inconsistent root count")
        except BaseException:
            data.close()
            raise
        return cls(data, groups, versions)

    def read(
        self,
        root_group_ids: Collection[str],
        *,
        allow_unavailable: bool,
        module_versions: Mapping[str, str] | None,
    ) -> StudyStructureBatch | None:
        """Return the fragment batch, or ``None`` when a root or version selection needs the
        service."""
        requested = tuple(dict.fromkeys(root_group_ids))
        selections = dict(module_versions or {})
        if any(group_id not in requested for group_id in selections):
            # A selection for a nested module is authoritative for that module alone, which only the
            # service applies.
            return None
        if any(root not in self._groups for root in requested):
            return None
        for version_id in selections.values():
            entry = self._versions.get(version_id)
            if entry is None:
                return None
        roots: list[StudyStructureModule] = []
        unavailable: list[str] = []
        selection: list[str] = []
        member_group_ids: dict[str, tuple[str, ...]] = {}
        for root in requested:
            selected = selections.get(root)
            if selected is not None:
                entry = self._versions[selected]
                if entry.group_id != root:
                    return None
                if entry.kind != _ROOT:
                    if not allow_unavailable:
                        return None
                    unavailable.append(root)
                    continue
                payload, members = entry, self._members(entry)
            else:
                group_entry = self._groups[root]
                if group_entry.kind == _SELECTION:
                    selection.append(root)
                    continue
                if group_entry.kind == _UNAVAILABLE:
                    if not allow_unavailable:
                        return None
                    unavailable.append(root)
                    continue
                payload = self._versions[group_entry.version_id]
                if payload.kind != _ROOT:
                    if not allow_unavailable:
                        return None
                    unavailable.append(root)
                    continue
                members = self._members(payload)
            roots.append(
                StudyStructureModule.model_validate_json(
                    self._data[payload.offset : payload.offset + payload.length]
                )
            )
            member_group_ids[root] = members
        return StudyStructureBatch(
            roots=tuple(roots),
            unavailable_root_group_ids=tuple(unavailable),
            version_selection_required=tuple(selection),
            member_group_ids=member_group_ids,
        )

    def version_members(self, version_id: str) -> tuple[str, ...]:
        """Return one stored module version's member course group ids.

        An entry that holds no projected root has no member list, so it answers ``()``. A version
        the file does not hold raises ``ValueError``, because the projection and this artifact
        come from one build.
        """
        entry = self._versions.get(version_id)
        if entry is None:
            raise ValueError(f"study fragment file holds no module version {version_id}")
        if entry.kind != _ROOT:
            return ()
        return self._members(entry)

    def _members(self, entry: _VersionEntry) -> tuple[str, ...]:
        """Return one stored version's member course group ids."""
        return tuple(
            json.loads(
                self._data[entry.members_offset : entry.members_offset + entry.members_length]
            )
        )


def _group_entries(
    modules: Sequence[CatalogueModuleLookup],
    *,
    academic_year_start: int,
    projected_version_ids: Collection[str],
) -> dict[str, _GroupEntry]:
    """Return each module group's entry for a read with no explicit version at the build year.

    The policy's one selected version is the group's root when it has a projected version entry. A
    group whose policy selects several versions needs a selection, one that selects none is
    unavailable, and one whose selected version has no projected entry is omitted.
    """
    entries: dict[str, _GroupEntry] = {}
    for module in modules:
        selected = module_version_selection(
            module.versions, academic_year_start=academic_year_start
        )
        if not selected:
            entries[module.group_id] = _GroupEntry(_UNAVAILABLE, "")
        elif len(selected) == 1:
            version_id = selected[0].source_version_id
            if version_id in projected_version_ids:
                entries[module.group_id] = _GroupEntry(_ROOT, version_id)
        else:
            entries[module.group_id] = _GroupEntry(_SELECTION, "")
    return entries
