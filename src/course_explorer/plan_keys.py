"""The sorted five-byte plan-link keys of one catalogue's id namespace.

The browser's plan encoder hashes only the ids the open profile uses and checks that hash against
this set. Shipping the keys lets the browser skip hashing every catalogue id and building a
catalogue-sized lookup set when the profile menu opens. The decoder still reads the catalogue to
turn a key back into its exact id.

The hash is the format's big-endian 64-bit FNV-1a. The key is its first five bytes. A build refuses
two different ids that share a key, because a five-byte key cannot separate them.
"""

from collections.abc import Iterable

from course_explorer.search.lookup_commands import CatalogueReport

PLAN_KEY_BYTES = 5
_OFFSET = 0xCBF29CE484222325
_PRIME = 0x100000001B3
_MASK = 0xFFFFFFFFFFFFFFFF


def fnv1a_64(value: str) -> int:
    """Return the format's 64-bit FNV-1a hash of one identity's UTF-8 bytes."""
    result = _OFFSET
    for byte in value.encode("utf-8"):
        result ^= byte
        result = (result * _PRIME) & _MASK
    return result


def plan_key(value: str) -> bytes:
    """Return one identity's five-byte plan-link key."""
    return fnv1a_64(value).to_bytes(8, "big")[:PLAN_KEY_BYTES]


def _catalogue_ids(report: CatalogueReport) -> Iterable[str]:
    """Yield every id in the catalogue's plan-link namespace."""
    for course in report.courses:
        yield course.group_id
    for module in report.modules:
        yield module.group_id
        for candidate in module.candidates:
            yield candidate.source_version_id


def build_plan_keys(report: CatalogueReport) -> bytes:
    """Return the sorted unique five-byte keys of one catalogue, refusing a collision."""
    owners: dict[bytes, str] = {}
    for identifier in set(_catalogue_ids(report)):
        key = plan_key(identifier)
        held = owners.get(key)
        if held is not None and held != identifier:
            raise ValueError(
                f"plan-link key collision between {held!r} and {identifier!r}; "
                "the five-byte key cannot separate them"
            )
        owners[key] = identifier
    return b"".join(sorted(owners))
