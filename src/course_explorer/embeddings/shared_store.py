"""Read-only float64 centroid, module version vector and descriptive-chunk stores shared by serving
workers.

The store is one set of files per serving artifact build: a raw float64 centroid matrix with its
identity list, a raw float64 module version vector matrix with the module version id of every row,
and a mapped descriptive chunk store with each chunk's carrier facts and float64 vector. The chunk
metadata carries one sorted language dictionary, and each record holds its dictionary index. Every
worker maps the same files read-only, so the page cache holds one copy. A store with no centroid
or module version row opens an empty read-only matrix of the fixed embedding dimension. A store
missing either metadata file raises ``ValueError``. A store is keyed by the serving database and
academic year and lives in its embedding configuration's directory, so a mismatched key raises
``ValueError`` rather than serving a stale hit.
"""

from __future__ import annotations

import json
import mmap
import struct
import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path

import numpy

from course_explorer.constants import COURSE_EMBEDDING_DIMENSION
from course_explorer.embeddings.centroids import CourseCentroid
from course_explorer.embeddings.module_vectors import ModuleVectors
from course_explorer.embeddings.read import TeachingEmbeddingChunk
from course_explorer.enums import (
    DESCRIPTIVE_TEACHING_TEXT_FIELDS,
    TeachingTextField,
    TeachingTextOrigin,
)

# File name of one embedding directory's little-endian float64 centroid matrix.
CENTROIDS_FILE = "centroids.f64"
# File name of one embedding directory's centroid metadata, which names the dataset, the academic
# year and the source identity of every row.
CENTROIDS_META_FILE = "centroids.json"
# File names of one embedding directory's little-endian float64 module version vector matrix and its
# metadata, which names the dataset, the academic year and the module version of every row.
MODULE_VECTORS_FILE = "module-vectors.f64"
MODULE_VECTORS_META_FILE = "module-vectors.json"
# File name of one embedding directory's descriptive chunk file.
CHUNKS_FILE = "chunks.f64.bin"

# Magic bytes opening the descriptive chunk file header.
CHUNK_MAGIC = b"CSTCHNK2"
_CHUNK_HEADER = 8 + 4 + 4 + 4
# One packed descriptive record, whose byte layout both the writer and the two readers share.
CHUNK_RECORD_DTYPE = numpy.dtype(
    [
        ("chunk_id", "S16"),
        ("field", "u1"),
        ("language", "<u4"),
        ("origin", "u1"),
        ("chunk_index", "<i4"),
        ("character_count", "<u4"),
    ]
)
_CHUNK_RECORD = CHUNK_RECORD_DTYPE.itemsize

_BUILD_GUIDANCE = "run `scripts/admin.py serving-artifacts` to build the serving artifacts"


def _empty_centroid_matrix() -> numpy.ndarray:
    """Return the read-only fixed-dimension matrix of a store with no centroid row."""
    matrix = numpy.empty((0, COURSE_EMBEDDING_DIMENSION), dtype="<f8")
    matrix.flags.writeable = False
    return matrix


def _write_matrix_pair(
    root: Path,
    matrix_file: str,
    meta_file: str,
    matrix: numpy.ndarray,
    rows: list[dict[str, str]],
    *,
    dataset_key: str,
    academic_year_start: int,
) -> None:
    """Write one raw float64 matrix and the metadata that keys and names its rows."""
    (root / matrix_file).write_bytes(numpy.ascontiguousarray(matrix, dtype="<f8").tobytes())
    (root / meta_file).write_text(
        json.dumps(
            {
                "dataset_key": dataset_key,
                "academic_year_start": academic_year_start,
                "dimension": COURSE_EMBEDDING_DIMENSION,
                "rows": rows,
            },
            separators=(",", ":"),
        )
        + "\n",
        encoding="utf-8",
    )


def _open_matrix_pair(
    root: Path,
    matrix_file: str,
    meta_file: str,
    label: str,
    *,
    dataset_key: str,
    academic_year_start: int,
) -> tuple[numpy.ndarray, list[dict[str, str]]]:
    """Validate one matrix pair against the build key and map it read-only with its row records."""
    meta_path = root / meta_file
    if not meta_path.is_file():
        raise ValueError(f"shared serving store is missing at {root}; {_BUILD_GUIDANCE}")
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    if meta["dataset_key"] != dataset_key or meta["academic_year_start"] != academic_year_start:
        raise ValueError(
            f"shared serving store {root} belongs to another dataset or academic year; "
            f"{_BUILD_GUIDANCE}"
        )
    if int(meta["dimension"]) != COURSE_EMBEDDING_DIMENSION:
        raise ValueError(
            f"shared serving store {root} has an unexpected dimension; {_BUILD_GUIDANCE}"
        )
    rows = meta["rows"]
    matrix_path = root / matrix_file
    if matrix_path.stat().st_size != len(rows) * COURSE_EMBEDDING_DIMENSION * 8:
        raise ValueError(
            f"shared {label} store {root} has an inconsistent length; {_BUILD_GUIDANCE}"
        )
    matrix = (
        numpy.memmap(
            matrix_path, dtype="<f8", mode="r", shape=(len(rows), COURSE_EMBEDDING_DIMENSION)
        )
        if rows
        else _empty_centroid_matrix()
    )
    return matrix, rows


@dataclass(frozen=True)
class SharedServingStore:
    """One mapped centroid matrix, module version vector matrix and descriptive chunk store."""

    centroids: numpy.ndarray
    chunks: mmap.mmap
    chunk_index: dict[tuple[str, str, str], tuple[int, int]]
    centroid_identities: tuple[tuple[str, str, str], ...]
    centroid_group_positions: dict[str, int]
    module_vectors: numpy.ndarray
    module_version_ids: numpy.ndarray
    chunk_records_offset: int
    chunk_vectors_offset: int
    chunk_vectors: numpy.ndarray
    chunk_languages: tuple[str, ...]

    @classmethod
    def build(
        cls,
        root: Path,
        *,
        dataset_key: str,
        academic_year_start: int,
        centroids: Sequence[CourseCentroid],
        module_vectors: ModuleVectors,
        chunks: Sequence[TeachingEmbeddingChunk],
    ) -> SharedServingStore:
        """Write the centroid, module vector and descriptive chunk stores of one artifact build."""
        root.mkdir(parents=True, exist_ok=True)
        matrix = numpy.empty((len(centroids), COURSE_EMBEDDING_DIMENSION), dtype="<f8")
        rows = []
        for position, row in enumerate(centroids):
            matrix[position] = numpy.asarray(row.centroid, dtype="<f8")
            rows.append(
                {
                    "group_id": row.group_id,
                    "source_version_id": row.source_version_id,
                    "source_hash": row.representative_source_hash,
                }
            )
        _write_matrix_pair(
            root,
            CENTROIDS_FILE,
            CENTROIDS_META_FILE,
            matrix,
            rows,
            dataset_key=dataset_key,
            academic_year_start=academic_year_start,
        )
        _write_matrix_pair(
            root,
            MODULE_VECTORS_FILE,
            MODULE_VECTORS_META_FILE,
            module_vectors.matrix,
            [{"source_version_id": version_id} for version_id in module_vectors.version_ids],
            dataset_key=dataset_key,
            academic_year_start=academic_year_start,
        )
        store_chunks = [
            chunk for chunk in chunks if chunk.field in DESCRIPTIVE_TEACHING_TEXT_FIELDS
        ]
        languages = tuple(sorted({chunk.language for chunk in store_chunks}))
        language_index = {code: index for index, code in enumerate(languages)}
        grouped: dict[tuple[str, str, str], list[TeachingEmbeddingChunk]] = {}
        for chunk in store_chunks:
            triple = (chunk.group_id, chunk.source_version_id, chunk.representative_source_hash)
            grouped.setdefault(triple, []).append(chunk)
        index: list[list[object]] = []
        records = numpy.zeros(len(store_chunks), dtype=CHUNK_RECORD_DTYPE)
        vectors = bytearray()
        total = 0
        for triple in sorted(grouped):
            grouped_chunks = grouped[triple]
            start = total
            for chunk in grouped_chunks:
                records[total]["chunk_id"] = chunk.chunk_id.bytes
                records[total]["field"] = 1 if chunk.field is TeachingTextField.OUTCOMES else 0
                records[total]["language"] = language_index[chunk.language]
                records[total]["origin"] = (
                    1 if chunk.text_origin is TeachingTextOrigin.DERIVED else 0
                )
                records[total]["chunk_index"] = chunk.chunk_index
                records[total]["character_count"] = chunk.character_count
                vectors += numpy.asarray(chunk.embedding, dtype="<f8").tobytes()
                total += 1
            index.append([*triple, start, len(grouped_chunks)])
        index_bytes = json.dumps(
            {"languages": list(languages), "index": index}, separators=(",", ":")
        ).encode()
        chunk_path = root / CHUNKS_FILE
        with chunk_path.open("wb") as out:
            out.write(
                CHUNK_MAGIC
                + struct.pack("<III", COURSE_EMBEDDING_DIMENSION, total, len(index_bytes))
            )
            out.write(index_bytes)
            out.write(records.tobytes())
            out.write(vectors)
        return cls.open(root, dataset_key=dataset_key, academic_year_start=academic_year_start)

    @classmethod
    def open(cls, root: Path, *, dataset_key: str, academic_year_start: int) -> SharedServingStore:
        """Map the centroid and module vector matrices and the descriptive chunk file of one build.

        The metadata of each matrix in the directory supplies the dataset key, academic year and
        row identities. The key, the dimension, the counts and the byte lengths are validated once
        at open. A matrix with no row opens an empty read-only matrix of
        ``COURSE_EMBEDDING_DIMENSION`` columns instead of mapping the zero-byte file. The chunk file
        carries its own index in its header.
        """
        centroids, rows = _open_matrix_pair(
            root,
            CENTROIDS_FILE,
            CENTROIDS_META_FILE,
            "centroid",
            dataset_key=dataset_key,
            academic_year_start=academic_year_start,
        )
        module_vectors, module_rows = _open_matrix_pair(
            root,
            MODULE_VECTORS_FILE,
            MODULE_VECTORS_META_FILE,
            "module vector",
            dataset_key=dataset_key,
            academic_year_start=academic_year_start,
        )
        handle = (root / CHUNKS_FILE).open("rb")
        chunks = mmap.mmap(handle.fileno(), 0, access=mmap.ACCESS_READ)
        handle.close()
        if chunks[: len(CHUNK_MAGIC)] != CHUNK_MAGIC:
            raise ValueError(f"shared chunk store {root} has an invalid header; {_BUILD_GUIDANCE}")
        dimension, total, index_length = struct.unpack_from("<III", chunks, len(CHUNK_MAGIC))
        if dimension != COURSE_EMBEDDING_DIMENSION:
            raise ValueError(f"shared chunk store {root} has an unexpected dimension")
        index_start = _CHUNK_HEADER
        metadata = json.loads(chunks[index_start : index_start + index_length])
        chunk_languages = tuple(metadata["languages"])
        index = {
            (entry[0], entry[1], entry[2]): (int(entry[3]), int(entry[4]))
            for entry in metadata["index"]
        }
        records_offset = index_start + index_length
        vectors_offset = records_offset + total * _CHUNK_RECORD
        if vectors_offset + total * COURSE_EMBEDDING_DIMENSION * 8 != len(chunks):
            raise ValueError(f"shared chunk store {root} has an inconsistent length")
        vectors = numpy.ndarray(
            shape=(total, COURSE_EMBEDDING_DIMENSION),
            dtype="<f8",
            buffer=chunks,
            offset=vectors_offset,
        )
        return cls(
            centroids=centroids,
            chunks=chunks,
            chunk_index=index,
            centroid_identities=tuple(
                (row["group_id"], row["source_version_id"], row["source_hash"]) for row in rows
            ),
            centroid_group_positions={
                row["group_id"]: position for position, row in enumerate(rows)
            },
            module_vectors=module_vectors,
            module_version_ids=numpy.asarray(
                [row["source_version_id"] for row in module_rows], dtype=numpy.str_
            ),
            chunk_records_offset=records_offset,
            chunk_vectors_offset=vectors_offset,
            chunk_vectors=vectors,
            chunk_languages=chunk_languages,
        )

    def centroid_rows(self, positions: Sequence[int]) -> numpy.ndarray:
        """Return the requested mapped centroid rows as one float64 matrix."""
        return self.centroids[numpy.asarray(positions, dtype=numpy.intp)]

    def centroid_rows_for_groups(self, group_ids: Sequence[str]) -> numpy.ndarray:
        """Return the centroid row of each requested group that has one, in the given order."""
        positions = [
            self.centroid_group_positions[group_id]
            for group_id in group_ids
            if group_id in self.centroid_group_positions
        ]
        return self.centroid_rows(positions)

    def chunk_span(self, triple: tuple[str, str, str]) -> tuple[int, int] | None:
        """Return one representative's first chunk offset and count, or ``None``."""
        return self.chunk_index.get(triple)

    def _chunk_records(self) -> numpy.ndarray:
        """Return the packed chunk-record view of the mapped file."""
        count = (self.chunk_vectors_offset - self.chunk_records_offset) // _CHUNK_RECORD
        return numpy.ndarray(
            shape=(count,),
            dtype=CHUNK_RECORD_DTYPE,
            buffer=self.chunks,
            offset=self.chunk_records_offset,
        )

    def descriptive_rows(self, indices: numpy.ndarray) -> tuple[numpy.ndarray, ...]:
        """Return the requested descriptive chunk vectors and their native marshalling fields."""
        records = self._chunk_records()[numpy.asarray(indices, dtype=numpy.intp)]
        fields = records["field"].astype(numpy.int32)
        characters = records["character_count"].astype(numpy.int64)
        derived = records["origin"].astype(numpy.uint8)
        return (self.chunk_vectors[indices], fields, characters, derived)

    def chunks_for(self, represented: Sequence[object]) -> tuple[TeachingEmbeddingChunk, ...]:
        """Return every stored descriptive chunk of the requested representative triples."""
        requested = sorted(
            {
                (
                    record.summary.group_id,
                    record.source_version_id,
                    record.source_hash,
                )
                for record in represented
            }
        )
        records = self._chunk_records()
        chunks: list[TeachingEmbeddingChunk] = []
        for triple in requested:
            entry = self.chunk_index.get(triple)
            if entry is None:
                continue
            start, count = entry
            for offset in range(start, start + count):
                record = records[offset]
                chunk_id = uuid.UUID(bytes=record.tobytes()[:16])
                field = int(record["field"])
                language_index = int(record["language"])
                origin = int(record["origin"])
                chunk_index = int(record["chunk_index"])
                characters = int(record["character_count"])
                chunks.append(
                    TeachingEmbeddingChunk(
                        chunk_id=chunk_id,
                        group_id=triple[0],
                        field=(TeachingTextField.OUTCOMES if field else TeachingTextField.CONTENT),
                        language=self.chunk_languages[language_index],
                        chunk_index=chunk_index,
                        text_origin=(
                            TeachingTextOrigin.DERIVED if origin else TeachingTextOrigin.OFFICIAL
                        ),
                        character_count=characters,
                        embedding=numpy.frombuffer(
                            self.chunks,
                            dtype="<f8",
                            count=COURSE_EMBEDDING_DIMENSION,
                            offset=self.chunk_vectors_offset
                            + offset * COURSE_EMBEDDING_DIMENSION * 8,
                        ),
                        source_version_id=triple[1],
                        representative_source_hash=triple[2],
                    )
                )
        return tuple(chunks)
