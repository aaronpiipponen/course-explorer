"""Memoize one file's loaded value by the identity of its regular-file entry."""

from __future__ import annotations

import os
import stat
from collections.abc import Callable
from pathlib import Path


class FileMemo[ValueT]:
    """Remember one loaded value while the file's regular-file identity matches the remembered one.

    The remembered pair is read once and replaced as a whole, so concurrent readers need no lock.
    A missing entry, a failed ``lstat`` call and an entry that is not a regular file call the loader
    without remembering its result.
    """

    def __init__(self, path: Path, load: Callable[[], ValueT]) -> None:
        self._path = path
        self._load = load
        self._remembered: tuple[tuple[int, int, int, int], ValueT] | None = None

    def read(self) -> ValueT:
        """Return the remembered value while the file's identity matches the remembered identity.

        Otherwise the loader supplies the value. The file's entry is examined before the load. A
        loader exception propagates and replaces nothing.
        """
        identity = self._identity()
        remembered = self._remembered
        if identity is not None and remembered is not None and remembered[0] == identity:
            return remembered[1]
        value = self._load()
        if identity is not None:
            self._remembered = (identity, value)
        return value

    def _identity(self) -> tuple[int, int, int, int] | None:
        try:
            entry = os.lstat(self._path)
        except OSError:
            return None
        if not stat.S_ISREG(entry.st_mode):
            return None
        return (entry.st_ino, entry.st_size, entry.st_mtime_ns, entry.st_ctime_ns)
