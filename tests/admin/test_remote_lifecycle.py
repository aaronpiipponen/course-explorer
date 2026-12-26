"""Real-subprocess, real-PostgreSQL contracts for the remote translation/inference lifecycle.

The three slow proofs drive the real shared lifecycle core, a real detached server child, real worker
helper subprocesses and the real dataset return/rotation owners over real disposable PostgreSQL. Only
the external machine boundary (SSH/WSL, Compose service control, the keepalive, the native Windows
boot, the model endpoint and the clock/boot observations) is substituted. Every SQL/persistence owner,
worker checkout/schema checker, selector, job and publisher run as-is. The reservation round trip
uses a scripted worker transport and no worker, database or subprocess.
"""

from __future__ import annotations

import os
import subprocess
import sys
import time
import uuid
from pathlib import Path, PurePosixPath
from types import SimpleNamespace

import pytest
from sqlalchemy import Engine, select

from course_explorer import administration
from course_explorer.administration import administrative_json, utc_now
from course_explorer.config import (
    load_administrative_dataset_settings,
    load_database_settings,
    load_embedding_runtime_settings,
    load_raw_database_settings,
    load_worker_connection_settings,
)
from course_explorer.datasets import (
    DatabaseSnapshot,
    read_dataset_verification,
    resolve_dataset_role,
)
from course_explorer.db.models import CourseVersion, DerivedCourseText
from course_explorer.db.session import create_database_engine, create_session_factory, session_scope
from course_explorer.enums import TeachingTextField
from course_explorer.serving_build import build_serving_artifacts
from course_explorer_admin import machine_locks, mechanics, remote_stages
from course_explorer_admin.datasets import copy_to_working, initialize_selected_dataset
from course_explorer_admin.inference.controller import InferenceControllerWorkerState
from course_explorer_admin.lifecycle import (
    LifecycleContext,
    LifecycleSession,
    LifecycleState,
    TranslationOptions,
    TranslationProgress,
    read_lifecycle_state,
    write_lifecycle_state,
)
from course_explorer_admin.remote import WorkerDatasetSession
from course_explorer_admin.snapshots import dump_database, restore_database
from course_explorer_admin.translation.controller import (
    TranslationControllerStatus,
    TranslationControllerWorkerState,
)
from course_explorer_admin.transport import (
    KERNEL_BOOT_ID_PATH,
    WorkerCommandError,
    WorkerConnectionLost,
    build_worker_transport,
)
from course_explorer_web.dataset import resolve_serving_dataset
from tests.admin._remote_support import (
    LocalWorkerTransport,
    add_fault,
    fake_state_path,
    read_fake,
    release_model_response,
    seed_fake,
    set_monotonic_seconds,
    set_status_delay,
)
from tests.admin.test_dataset_database import (
    selected_artifact_state,
    selected_row_content,
)
from tests.config._support import (
    ADMIN_DATASET_KEYS,
    EMBEDDING_KEYS,
    INFERENCE_ALL_KEYS,
    INFERENCE_CONTROLLER_KEYS,
    LOCAL_LIFECYCLE_KEYS,
    TRANSLATION_CONTROLLER_KEYS,
    TRANSLATION_KEYS,
)
from tests.datasets._support import sample_verification
from tests.inference._job_support import seed_embeddings
from tests.inference._scheduling_support import seed_courses

_REPO = Path(__file__).resolve().parents[2]

SESSION_ID = "0123456789abcdef0123456789abcdef"
SECOND_ID = "fedcba9876543210fedcba9876543210"
SOURCE_DATABASE = "course_explorer_test"
WORKLOAD = [
    ("remote-t1", "REM.T1", True),
    ("remote-t2", "REM.T2", True),
    ("remote-c1", "REM.C1", False),
    ("remote-c2", "REM.C2", False),
] + [(f"remote-s{index:02d}", f"REM.S{index:02d}", False) for index in range(1, 51)]


def _compose_exec(*argv: str, stdin_path: Path | None = None):
    return mechanics.SubprocessRunner().run(
        (*mechanics.compose_prefix(interpreter=True), "exec", "-T", "db", *argv),
        cwd=_REPO,
        stdin_path=stdin_path,
        timeout=600,
    )


def _drop_database(name: str) -> None:
    user = load_raw_database_settings().postgres_user
    _compose_exec("dropdb", "--if-exists", "--username", user, name)


@pytest.fixture()
def sql_source(
    database: tuple[Engine, object], tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> str:
    """Seed the fixture, dump it, and restore one owning ``course_s7d_<hex>_test`` copy."""
    _engine, factory = database
    with monkeypatch.context() as context:
        context.setenv("POSTGRES_DB", SOURCE_DATABASE)
        seed_courses(factory, WORKLOAD)
        seed_embeddings(factory, load_embedding_runtime_settings())
        source = load_raw_database_settings().model_copy(update={"postgres_db": SOURCE_DATABASE})
        scratch = tmp_path / "source.dump"
        digest = dump_database(
            runner=mechanics.SubprocessRunner(),
            root=_REPO,
            settings=source,
            destination=scratch,
            include_embeddings=True,
        )
        verification = read_dataset_verification(source)
        name = f"course_s7d_{uuid.uuid4().hex}_test"
        restore_database(
            runner=mechanics.SubprocessRunner(),
            root=_REPO,
            settings=source,
            dump=scratch,
            database_name=name,
            expected_sha256=digest,
            include_embeddings=True,
            expected_verification=verification,
        )
    try:
        yield name
    finally:
        _drop_database(name)
        scratch.unlink(missing_ok=True)


def configure(monkeypatch: pytest.MonkeyPatch, tmp_path: Path, *, initial_database: str) -> None:
    """Point every canonical loader at one temporary repository with real PostgreSQL settings."""
    for key, value in {
        **TRANSLATION_CONTROLLER_KEYS,
        **INFERENCE_CONTROLLER_KEYS,
        **ADMIN_DATASET_KEYS,
        **LOCAL_LIFECYCLE_KEYS,
        **TRANSLATION_KEYS,
        **INFERENCE_ALL_KEYS,
        **EMBEDDING_KEYS,
    }.items():
        monkeypatch.setenv(key, value)
    monkeypatch.setenv("ADMIN_STATE_ROOT", "data/admin")
    monkeypatch.setenv("ADMIN_SHARED_ROOT", str(tmp_path / "shared"))
    monkeypatch.setenv("INGESTION_CONTROLLER_STATE_ROOT", "state/ingestion")
    monkeypatch.setenv("EMBEDDING_CONTROLLER_STATE_ROOT", "state/embedding")
    monkeypatch.setenv("TRANSLATION_CONTROLLER_STATE_ROOT", "state/translation")
    monkeypatch.setenv("INFERENCE_CONTROLLER_STATE_ROOT", "state/inference")
    monkeypatch.setenv("WORKER_PROJECT_ROOT", str(_REPO))
    monkeypatch.setenv("TEST_WORKER_DATA_ROOT", str(tmp_path / "worker-data"))
    monkeypatch.setenv("ADMIN_DATASET_DATABASE_PREFIX", "course_s7d_test")
    monkeypatch.setenv("ADMIN_WORKER_DATABASE_PREFIX", "course_s7d_worker_test")
    monkeypatch.setenv("ADMIN_DATABASE_OPERATION_TIMEOUT_SECONDS", "600")
    monkeypatch.setenv("INFERENCE_SELECTION_POOL_K", "50")
    monkeypatch.setenv("INFERENCE_SELECTION_FINAL_K", "50")
    monkeypatch.setenv("WORKER_HEALTH_INTERVAL_SECONDS", "0.02")
    monkeypatch.setenv("WORKER_STOP_TIMEOUT_SECONDS", "20")
    monkeypatch.setenv("ADMIN_POLL_INTERVAL_SECONDS", "0.02")
    monkeypatch.setenv("ADMIN_STOP_TIMEOUT_SECONDS", "20")
    monkeypatch.setenv("ADMIN_STARTUP_ATTEMPTS", "400")
    monkeypatch.setenv("POSTGRES_DB", initial_database)
    from tests.support.repository import scratch_repository

    root = scratch_repository(tmp_path)
    monkeypatch.setattr(administration, "repository_root", lambda: root)
    enrollment = RemoteLifecycleRunner(root=tmp_path, running={"db"})
    receipt = initialize_selected_dataset(runner=enrollment)
    copy_to_working(receipt.dataset_id, runner=enrollment)
    enrollment.close()


class RemoteLifecycleRunner:
    """Local process double: real subprocess for git/PostgreSQL, canned service-control only."""

    def __init__(self, *, root: Path, running: set[str] | None = None) -> None:
        self.root = root
        self.running = set(running or ())
        self.calls: list[tuple[str, ...]] = []
        self.launches: list[tuple[str, ...]] = []
        self.children: list[subprocess.Popen[bytes]] = []
        self._real = mechanics.SubprocessRunner()

    def run(self, argv, *, cwd=None, env=None, stdin_path=None, stdout_path=None, timeout=None):
        command = tuple(argv)
        self.calls.append(command)
        if command[:3] == ("sudo", "docker", "compose"):
            if "exec" not in command and any(
                part in command for part in ("ps", "up", "stop", "rm")
            ):
                return self._compose(command)
        return self._real.run(
            command,
            cwd=_REPO,
            env=env,
            stdin_path=stdin_path,
            stdout_path=stdout_path,
            timeout=timeout,
        )

    def _compose(self, command: tuple[str, ...]) -> subprocess.CompletedProcess[bytes]:
        if "ps" in command and "--services" in command:
            output = ("\n".join(sorted(self.running)) + "\n").encode()
            return subprocess.CompletedProcess(list(command), 0, stdout=output, stderr=b"")
        if "up" in command and "--wait" in command:
            services = command[command.index("never") + 1 :]
            self.running.update(services)
            return subprocess.CompletedProcess(list(command), 0, stdout=b"", stderr=b"")
        if "stop" in command or "rm" in command:
            self.running.discard(command[-1])
            return subprocess.CompletedProcess(list(command), 0, stdout=b"", stderr=b"")
        return subprocess.CompletedProcess(list(command), 0, stdout=b"", stderr=b"")

    def popen(
        self,
        argv,
        *,
        cwd=None,
        env=None,
        stdin_path=None,
        stdout_path,
        stderr_path,
        start_new_session=False,
        inherit_environment=True,
    ) -> subprocess.Popen[bytes]:
        command = tuple(argv)
        self.launches.append(command)
        rewritten = (
            sys.executable,
            "-m",
            os.environ.get("TEST_WORKER_BOOTSTRAP_MODULE", "tests.admin._real_worker_support"),
            str(self.root),
            "server",
            command[3],
            "server",
            command[4],
        )
        launch_env = dict(env or {})
        launch_env["PYTHONPATH"] = str(_REPO)
        child = self._real.popen(
            rewritten,
            cwd=cwd,
            env=launch_env,
            stdin_path=stdin_path,
            stdout_path=stdout_path,
            stderr_path=stderr_path,
            start_new_session=start_new_session,
            inherit_environment=inherit_environment,
        )
        self.children.append(child)
        return child

    def close(self) -> None:
        """Reap this runner's server children and every recorded test worker child."""
        for child in self.children:
            if child.poll() is None:
                child.kill()
            child.wait()
        self.children.clear()
        from tests.admin._remote_support import reap_record

        for record in read_fake(fake_state_path(self.root)).get("worker_children", []):
            reap_record(record)


def _wait_for(predicate, *, timeout: float = 60.0) -> None:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if predicate():
            return
        time.sleep(0.02)
    raise AssertionError("remote lifecycle state did not reach the expected observation")


def _state_root(root: Path, stage: str) -> Path:
    return root / "state" / stage / "current"


def _worker_session_dir(root: Path, session_id: str) -> Path:
    return root / "worker-data" / "data" / "admin" / "sessions" / session_id


def _worker_state(stage: str, root: Path, session_id: str):
    payload = (_worker_session_dir(root, session_id) / "state.json").read_text(encoding="utf-8")
    if stage == "translation":
        return TranslationControllerWorkerState.model_validate_json(payload)
    return InferenceControllerWorkerState.model_validate_json(payload)


def _receipt_path(root: Path, session_id: str) -> Path:
    return root / "data" / "admin" / "datasets" / session_id / "receipt.json"


def _scenario(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    name: str,
    *,
    initial_database: str,
    stop_timeout: str = "3",
    interval: str = "0.02",
):
    root = tmp_path / name
    root.mkdir()
    configure(monkeypatch, root, initial_database=initial_database)
    monkeypatch.setenv("WORKER_STOP_TIMEOUT_SECONDS", stop_timeout)
    monkeypatch.setenv("WORKER_HEALTH_INTERVAL_SECONDS", interval)
    fake = fake_state_path(root)
    seed_fake(fake)
    transport = LocalWorkerTransport(fake)
    runner = RemoteLifecycleRunner(root=root, running={"db"})
    monkeypatch.setattr(remote_stages, "_transport", lambda _runner, _connection: transport)
    return root, fake, runner


def _clear_faults(fake: Path) -> None:
    state = read_fake(fake)
    state["faults"] = []
    from tests.admin._remote_support import write_fake

    write_fake(fake, state)


def _cleanup_scenario(root: Path, *session_ids: str) -> None:
    """Drop only this scenario's two derived databases and its owned temporary data root."""
    import shutil

    errors: list[Exception] = []
    for session_id in session_ids:
        for prefix in ("course_s7d_test", "course_s7d_worker_test"):
            try:
                _drop_database(f"{prefix}_{session_id}")
            except Exception as exc:
                errors.append(exc)
    if root.exists():
        try:
            shutil.rmtree(root)
        except Exception as exc:
            errors.append(exc)
    if errors:
        raise ExceptionGroup("scenario cleanup failed", errors)


@pytest.mark.integration
@pytest.mark.slow
def test_remote_due_checkpoint_reboots_and_continues_same_session(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, sql_source: str
) -> None:
    """A due checkpoint reboots once and resumes the same session. A pending pause issues none."""
    root, fake, runner = _scenario(
        tmp_path, monkeypatch, "reboot", initial_database=sql_source, stop_timeout="20"
    )
    monkeypatch.setenv("WORKER_GPU_REBOOT_ENABLED", "true")
    monkeypatch.setenv("WORKER_GPU_REBOOT_INTERVAL_MINUTES", "1")
    try:
        started = remote_stages.run_translation_lifecycle_command(
            "start", runner=runner, session_id_factory=lambda: SESSION_ID, sleep=time.sleep
        )
        assert started.lifecycle in {"starting", "running"}
        _wait_for(
            lambda: len(read_fake(fake)["detached"]) >= 1 and len(read_fake(fake)["uploads"]) >= 3
        )
        _wait_for(lambda: _worker_state("translation", root, SESSION_ID).lifecycle == "running")
        # The worker is held at its first gated response. Advance the external clock past one minute
        # so the real completed-unit checkpoint publishes a due paused state, then release it.
        set_monotonic_seconds(fake, 61.0)
        release_model_response(fake)
        _wait_for(lambda: read_fake(fake)["reboot_requests"] == 1, timeout=60)
        assert read_fake(fake)["windows_boot"] == "222"
        _wait_for(
            lambda: len(read_fake(fake)["detached"]) >= 2 and len(read_fake(fake)["uploads"]) >= 6,
            timeout=60,
        )
        assert read_lifecycle_state(_state_root(root, "translation")).session_id == SESSION_ID
    finally:
        runner.close()
        _cleanup_scenario(root, SESSION_ID)

    # Pending-pause case: an external status-response delivery delay lets the foreground pause land
    # before the due status is delivered, so the real reboot admission issues zero requests.
    pause_root, pause_fake, pause_runner = _scenario(
        tmp_path, monkeypatch, "reboot-pause", initial_database=sql_source, stop_timeout="20"
    )
    monkeypatch.setenv("WORKER_GPU_REBOOT_ENABLED", "true")
    monkeypatch.setenv("WORKER_GPU_REBOOT_INTERVAL_MINUTES", "1")
    try:
        started = remote_stages.run_inference_lifecycle_command(
            "start", runner=pause_runner, session_id_factory=lambda: SECOND_ID, sleep=time.sleep
        )
        assert started.lifecycle in {"starting", "running"}
        _wait_for(lambda: len(read_fake(pause_fake)["detached"]) >= 1)
        set_monotonic_seconds(pause_fake, 61.0)
        set_status_delay(pause_fake, 1.0)
        release_model_response(pause_fake)
        paused = remote_stages.run_inference_lifecycle_command(
            "pause", runner=pause_runner, sleep=time.sleep
        )
        assert paused.lifecycle == "paused"
        assert read_fake(pause_fake)["reboot_requests"] == 0
    finally:
        pause_runner.close()
        _cleanup_scenario(pause_root, SECOND_ID)

    # A lost launcher acknowledgment after the real launch effect is reconciled read-only from
    # status. The detached launch is never repeated.
    lost_root = tmp_path / "lost-launch"
    lost_root.mkdir()
    configure(monkeypatch, lost_root, initial_database=sql_source)
    lost_fake = fake_state_path(lost_root)
    seed_fake(lost_fake)
    lost_transport = LocalWorkerTransport(lost_fake)
    lost_runner = RemoteLifecycleRunner(root=lost_root, running={"db"})
    monkeypatch.setattr(remote_stages, "_transport", lambda _r, _c: lost_transport)
    add_fault(
        lost_fake,
        method="start_detached",
        fault_type="availability",
        rc=None,
        remaining=1,
        position="after",
    )
    try:
        started = remote_stages.run_inference_lifecycle_command(
            "start", runner=lost_runner, session_id_factory=lambda: SESSION_ID, sleep=time.sleep
        )
        assert started.lifecycle in {"starting", "running"}
        _wait_for(lambda: len(read_fake(lost_fake)["detached"]) >= 1)
        assert len(read_fake(lost_fake)["detached"]) == 1
        assert read_fake(lost_fake)["reboot_requests"] == 0
    finally:
        lost_runner.close()
        _cleanup_scenario(lost_root, SESSION_ID)


@pytest.mark.integration
@pytest.mark.slow
def test_remote_mirror_failure_is_safe_and_stop_recovers(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, sql_source: str
) -> None:
    """Persistent availability exhausts a short bound safely. Failures stay loud. Stop recovers."""
    # Non-255 availability exhaustion: the safe stage/class/status diagnostics are retained and no
    # second launch is attempted.
    root, fake, runner = _scenario(
        tmp_path, monkeypatch, "exhaust-availability", initial_database=sql_source
    )
    try:
        started = remote_stages.run_translation_lifecycle_command(
            "start", runner=runner, session_id_factory=lambda: SESSION_ID, sleep=time.sleep
        )
        assert started.lifecycle in {"starting", "running"}
        _wait_for(lambda: len(read_fake(fake)["detached"]) >= 1)
        add_fault(
            fake, method="run", token=" status ", fault_type="availability", rc=1, remaining=-1
        )
        state_root = _state_root(root, "translation")
        _wait_for(lambda: read_lifecycle_state(state_root).lifecycle == "failed", timeout=40)
        failed = read_lifecycle_state(state_root)
        assert failed is not None and failed.failure is not None
        assert failed.failure.step == "status"
        assert failed.failure.error_type == "WorkerConnectionLost"
        assert failed.failure.returncode == 1
        assert failed.worker is not None and failed.worker.worker_prepared
        assert failed.worker.keepalive_pid is not None
        assert len(read_fake(fake)["detached"]) == 1

        # Clear the fault. An ordinary stop verifies, returns, cleans and clears every diagnostic.
        _clear_faults(fake)
        release_model_response(fake)
        stopped = remote_stages.run_translation_lifecycle_command(
            "stop", runner=runner, sleep=time.sleep
        )
        assert stopped.lifecycle == "idle"
        assert _worker_state("translation", root, SESSION_ID).lifecycle == "cleaned"
        final = read_lifecycle_state(state_root)
        assert final is not None and final.failure is None and final.stop_failure is None
        assert _receipt_path(root, SESSION_ID).is_file()
    finally:
        runner.close()
        _cleanup_scenario(root, SESSION_ID)

    # Timeout exhaustion has the same safe shape with a null available status.
    root, fake, runner = _scenario(
        tmp_path, monkeypatch, "exhaust-timeout", initial_database=sql_source
    )
    try:
        remote_stages.run_translation_lifecycle_command(
            "start", runner=runner, session_id_factory=lambda: SESSION_ID, sleep=time.sleep
        )
        _wait_for(lambda: len(read_fake(fake)["detached"]) >= 1)
        add_fault(fake, method="run", token=" status ", fault_type="timeout", rc=None, remaining=-1)
        state_root = _state_root(root, "translation")
        _wait_for(lambda: read_lifecycle_state(state_root).lifecycle == "failed", timeout=40)
        failed = read_lifecycle_state(state_root)
        assert failed is not None and failed.failure is not None
        assert failed.failure.step == "status"
        assert failed.failure.error_type == "WorkerConnectionLost"
        assert failed.failure.returncode is None
    finally:
        runner.close()
        _cleanup_scenario(root, SESSION_ID)

    # A completed helper that exits 255 fails immediately as a command error, not an availability
    # retry, and never launches work.
    root, fake, runner = _scenario(
        tmp_path, monkeypatch, "command-failure", initial_database=sql_source
    )
    try:
        remote_stages.run_translation_lifecycle_command(
            "start", runner=runner, session_id_factory=lambda: SESSION_ID, sleep=time.sleep
        )
        _wait_for(lambda: len(read_fake(fake)["detached"]) >= 1)
        add_fault(fake, method="run", token=" status ", fault_type="command", rc=255, remaining=-1)
        state_root = _state_root(root, "translation")
        _wait_for(lambda: read_lifecycle_state(state_root).lifecycle == "failed", timeout=40)
        failed = read_lifecycle_state(state_root)
        assert failed is not None and failed.failure is not None
        assert failed.failure.step == "status"
        assert failed.failure.error_type == "WorkerCommandError"
        assert failed.failure.returncode == 255
        assert read_fake(fake)["fault_consumed"] == 1
        assert len(read_fake(fake)["detached"]) == 1
    finally:
        runner.close()
        _cleanup_scenario(root, SESSION_ID)

    # An unproved launch (the launcher response is lost before any effect) fails as a `launch`
    # step after the acknowledgment budget expires, and the detached launch is never repeated.
    root, fake, runner = _scenario(
        tmp_path, monkeypatch, "unproved-launch", initial_database=sql_source
    )
    try:
        add_fault(
            fake,
            method="start_detached",
            fault_type="availability",
            rc=None,
            remaining=-1,
        )
        remote_stages.run_translation_lifecycle_command(
            "start", runner=runner, session_id_factory=lambda: SESSION_ID, sleep=time.sleep
        )
        state_root = _state_root(root, "translation")
        _wait_for(lambda: read_lifecycle_state(state_root).lifecycle == "failed", timeout=40)
        failed = read_lifecycle_state(state_root)
        assert failed is not None and failed.failure is not None
        assert failed.failure.step == "launch"
        assert failed.failure.error_type == "WorkerConnectionLost"
        assert read_fake(fake)["detached"] == []
    finally:
        runner.close()
        _cleanup_scenario(root, SESSION_ID)

    # A lost fresh-prepare acknowledgment is one-shot: the prepare effect may already have run, so
    # the server fails loudly at bring_up without replaying it, never records worker_prepared and
    # never launches the worker.
    root, fake, runner = _scenario(
        tmp_path, monkeypatch, "ambiguous-fresh-prepare", initial_database=sql_source
    )
    try:
        add_fault(
            fake,
            method="run",
            token=" prepare ",
            position="after",
            fault_type="availability",
            rc=1,
            remaining=1,
        )
        remote_stages.run_translation_lifecycle_command(
            "start", runner=runner, session_id_factory=lambda: SESSION_ID, sleep=time.sleep
        )
        state_root = _state_root(root, "translation")
        _wait_for(lambda: read_lifecycle_state(state_root).lifecycle == "failed", timeout=40)
        failed = read_lifecycle_state(state_root)
        assert failed is not None and failed.failure is not None
        assert failed.failure.step == "bring_up"
        assert failed.failure.error_type == "WorkerAvailabilityError"
        assert failed.failure.returncode == 1
        assert failed.worker is not None and failed.worker.worker_prepared is False
        observed = read_fake(fake)
        assert observed["fault_consumed"] == 1
        assert observed["detached"] == []
        prepare_calls = [
            call
            for call in observed["calls"]
            if any(part.endswith("controller_worker") for part in call) and call[-2] == "prepare"
        ]
        assert len(prepare_calls) == 1
    finally:
        runner.close()
        _cleanup_scenario(root, SESSION_ID)

    # A pending stop during a retry cancels admission, publishes the real intent without starting a run
    # attempt, and afterwards the ordinary stop recovers once the external fault is cleared.
    root, fake, runner = _scenario(
        tmp_path, monkeypatch, "pending-control", initial_database=sql_source, stop_timeout="1.5"
    )
    try:
        remote_stages.run_translation_lifecycle_command(
            "start", runner=runner, session_id_factory=lambda: SESSION_ID, sleep=time.sleep
        )
        _wait_for(lambda: len(read_fake(fake)["detached"]) >= 1)
        add_fault(
            fake, method="run", token=" status ", fault_type="availability", rc=1, remaining=-1
        )
        _wait_for(lambda: read_fake(fake)["fault_consumed"] >= 1)
        release_model_response(fake)
        with pytest.raises(WorkerConnectionLost):
            remote_stages.run_translation_lifecycle_command("stop", runner=runner, sleep=time.sleep)
        state_root = _state_root(root, "translation")
        stopped = read_lifecycle_state(state_root)
        assert stopped is not None and stopped.lifecycle == "stopped"
        assert stopped.stop_failure is not None
        assert stopped.stop_failure.step == "worker_finalize"
        assert stopped.stop_failure.error_type == "WorkerConnectionLost"
        assert len(read_fake(fake)["detached"]) == 1

        _clear_faults(fake)
        recovered = remote_stages.run_translation_lifecycle_command(
            "stop", runner=runner, sleep=time.sleep
        )
        assert recovered.lifecycle == "idle"
        final = read_lifecycle_state(state_root)
        assert final is not None and final.stop_failure is None
    finally:
        runner.close()
        _cleanup_scenario(root, SESSION_ID)


@pytest.mark.integration
@pytest.mark.slow
def test_failed_return_is_recorded_and_rerun_stop_recovers(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, sql_source: str
) -> None:
    """An exhausted availability loss before server retention is recorded safely and a re-run stop
    reuses the completed export, verifies once, cleans and clears the record. The verified return
    publishes only Working while Selected rows, artifacts and identity are identical. A genuine
    helper error is loud. No worker deletion or receipt fabrication happens on the failed stop."""
    monkeypatch.setenv("COURSE_EXPLORER_WEB_GENERATION", "serving-generation-2")
    root, fake, runner = _scenario(
        tmp_path, monkeypatch, "failed-return", initial_database=sql_source, stop_timeout="3"
    )
    selected_engine: Engine | None = None
    working_engine: Engine | None = None
    try:
        selected_settings = load_database_settings(role="selected")
        state_root = administration.repository_root() / selected_settings.admin_state_root
        selected_pointer = (state_root / "selected-dataset.json").read_bytes()
        selected = resolve_dataset_role(state_root, "selected")
        source = resolve_dataset_role(state_root, "working")
        assert source.kind == "copied"
        source_engine = create_database_engine(load_database_settings(role="working"))
        try:
            with session_scope(create_session_factory(source_engine)) as source_rows:
                assert source_rows.scalars(select(DerivedCourseText)).all() == []
        finally:
            source_engine.dispose()
        selected_engine = create_database_engine(selected_settings)
        selected_content = selected_row_content(selected_engine)
        for table in (
            "courses",
            "course_versions",
            "official_course_texts",
            "course_embedding_chunks",
        ):
            assert selected_content[table]
        selected_engine.dispose()
        selected_engine = None
        build_serving_artifacts(selected_settings, embedding=None)
        artifact_state = selected_artifact_state(state_root, selected_settings.postgres_db)
        serving_before = resolve_serving_dataset()

        remote_stages.run_translation_lifecycle_command(
            "start", runner=runner, session_id_factory=lambda: SESSION_ID, sleep=time.sleep
        )
        _wait_for(lambda: len(read_fake(fake)["detached"]) >= 1)
        release_model_response(fake)

        def translation_completed() -> bool:
            state_path = _worker_session_dir(root, SESSION_ID) / "state.json"
            if not state_path.is_file():
                return False
            return _worker_state("translation", root, SESSION_ID).completed_count > 0

        _wait_for(translation_completed)
        add_fault(fake, method="download", fault_type="availability", rc=3, remaining=-1)
        with pytest.raises(WorkerConnectionLost):
            remote_stages.run_translation_lifecycle_command("stop", runner=runner, sleep=time.sleep)
        state_root = _state_root(root, "translation")
        failed = read_lifecycle_state(state_root)
        assert failed is not None and failed.stop_failure is not None
        assert failed.stop_failure.step == "return"
        assert failed.stop_failure.error_type == "WorkerConnectionLost"
        assert failed.stop_failure.returncode == 3
        assert failed.failure is None
        assert _worker_state("translation", root, SESSION_ID).lifecycle != "cleaned"
        assert not _receipt_path(root, SESSION_ID).exists()

        # Public status exposes the same content-free record, and the worker evidence is retained.
        status = remote_stages.run_translation_lifecycle_command(
            "status", runner=runner, sleep=time.sleep
        )
        assert status.stop_failure == failed.stop_failure

        # Clear the fault: the re-run ordinary stop verifies once, cleans and clears the record.
        _clear_faults(fake)
        stopped = remote_stages.run_translation_lifecycle_command(
            "stop", runner=runner, sleep=time.sleep
        )
        assert stopped.lifecycle == "idle"
        assert _receipt_path(root, SESSION_ID).is_file()
        assert _worker_state("translation", root, SESSION_ID).lifecycle == "cleaned"

        # The return advanced only Working, while Selected rows, artifacts, pointer and identity
        # were identical.
        selected_state_root = administration.repository_root() / selected_settings.admin_state_root
        working = resolve_dataset_role(selected_state_root, "working")
        assert working.dataset_id == SESSION_ID
        assert working.kind == "returned"
        assert working.predecessor_id == source.dataset_id
        assert (
            resolve_dataset_role(selected_state_root, "selected").dataset_id == selected.dataset_id
        )
        assert (selected_state_root / "selected-dataset.json").read_bytes() == selected_pointer
        selected_engine = create_database_engine(selected_settings)
        assert selected_row_content(selected_engine) == selected_content
        selected_engine.dispose()
        selected_engine = None
        assert (
            selected_artifact_state(selected_state_root, selected_settings.postgres_db)
            == artifact_state
        )
        assert resolve_serving_dataset() == serving_before

        # The returned Working database carries the shared synthetic translation output.
        working_settings = load_database_settings(role="working")
        assert working_settings.postgres_db == working.database_name
        working_engine = create_database_engine(working_settings)
        with session_scope(create_session_factory(working_engine)) as returned:
            derived = returned.scalars(
                select(DerivedCourseText)
                .join(CourseVersion, CourseVersion.id == DerivedCourseText.course_version_id)
                .where(
                    DerivedCourseText.field == TeachingTextField.CONTENT,
                    DerivedCourseText.language == "en",
                )
            ).all()
            assert derived
            assert {row.text for row in derived} == {"Name"}
        working_engine.dispose()
        working_engine = None

        final = read_lifecycle_state(state_root)
        assert final is not None and final.stop_failure is None
    finally:
        if working_engine is not None:
            working_engine.dispose()
        if selected_engine is not None:
            selected_engine.dispose()
        runner.close()
        _cleanup_scenario(root, SESSION_ID)

    # A genuine completed helper error is terminal, not an availability retry.
    root, fake, runner = _scenario(
        tmp_path, monkeypatch, "return-helper-error", initial_database=sql_source, stop_timeout="3"
    )
    try:
        remote_stages.run_translation_lifecycle_command(
            "start", runner=runner, session_id_factory=lambda: SESSION_ID, sleep=time.sleep
        )
        _wait_for(lambda: len(read_fake(fake)["detached"]) >= 1)
        release_model_response(fake)
        add_fault(fake, method="run", token=" export ", fault_type="command", rc=255, remaining=-1)
        with pytest.raises(WorkerCommandError):
            remote_stages.run_translation_lifecycle_command("stop", runner=runner, sleep=time.sleep)
        state_root = _state_root(root, "translation")
        failed = read_lifecycle_state(state_root)
        assert failed is not None and failed.stop_failure is not None
        assert failed.stop_failure.step == "return"
        assert failed.stop_failure.error_type == "WorkerCommandError"
        assert failed.stop_failure.returncode == 255
        assert read_fake(fake)["fault_consumed"] == 1
        assert not _receipt_path(root, SESSION_ID).exists()
    finally:
        runner.close()
        _cleanup_scenario(root, SESSION_ID)


class _ScriptedTransport:
    """One scripted worker transport that answers one helper run at a time and records each argv."""

    shares_worker_filesystem = False
    owns_worker_database_service = True

    def __init__(self, payloads: list[bytes]) -> None:
        self._payloads = payloads
        self.calls: list[tuple[str, ...]] = []

    def run(self, argv, **_kwargs) -> bytes:
        self.calls.append(tuple(argv))
        return self._payloads.pop(0) if self._payloads else b""


def test_remote_reservation_round_trip_refuses_a_foreign_owner_and_releases_its_checkout(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The worker read refuses a foreign owner, releases the checkout and never acquires."""
    stage = remote_stages.RemoteStage(
        name="translation",
        worker_module="course_explorer_admin.translation_controller",
        status_type=TranslationControllerStatus,
        load_connection=lambda: SimpleNamespace(
            worker_project_root=Path("/srv/worker"),
            host_kind="wsl",
            stop_timeout_seconds=30.0,
        ),
        startup_attempts=1,
        load_session=lambda session_id: (_ for _ in ()).throw(AssertionError("no session read")),
        make_policy=lambda session_id: None,
        configuration_sha256=lambda: "identity",
    )
    active: dict[str, _ScriptedTransport] = {}
    monkeypatch.setattr(
        remote_stages, "_transport", lambda _runner, _connection: active["transport"]
    )
    monkeypatch.setattr(
        remote_stages, "load_instance_settings", lambda: SimpleNamespace(instance_key="example")
    )
    reserved: list[tuple[str, str, tuple[str, ...]]] = []
    released: list[tuple[str, str, tuple[str, ...]]] = []

    def reserve(name: str, session_id: str, names: tuple[str, ...]) -> bool:
        reserved.append((name, session_id, names))
        return True

    monkeypatch.setattr(remote_stages, "reserve_local_stage", reserve)
    monkeypatch.setattr(
        remote_stages,
        "unreserve_local_stage",
        lambda name, session_id, names: released.append((name, session_id, names)),
    )

    clean = _ScriptedTransport([b"", b""])
    active["transport"] = clean
    stage.reserve(SESSION_ID, runner=None)  # type: ignore[arg-type]
    assert [call[-5:] for call in clean.calls] == [
        ("read", "worker", "example", "translation", SESSION_ID),
        ("acquire", "worker", "example", "translation", SESSION_ID),
    ]
    assert reserved == [("translation", SESSION_ID, ("checkout",))]

    foreign = machine_locks.Reservation(
        instance_key="humak", operation="embedding", session_id="f" * 32
    )
    refusal = _ScriptedTransport([administrative_json(foreign).encode("utf-8")])
    active["transport"] = refusal
    released.clear()
    with pytest.raises(RuntimeError):
        stage.reserve(SESSION_ID, runner=None)  # type: ignore[arg-type]
    assert all(call[-5] != "acquire" for call in refusal.calls)
    assert released == [("translation", SESSION_ID, ("checkout",))]

    # Unreserve sends the worker release before it releases the local checkout reservation.
    release = _ScriptedTransport([b""])
    active["transport"] = release
    released.clear()
    stage.unreserve(SESSION_ID, runner=None)  # type: ignore[arg-type]
    assert release.calls[0][-5:] == (
        "release",
        "worker",
        "example",
        "translation",
        SESSION_ID,
    )
    assert released == [("translation", SESSION_ID, ("checkout",))]


class _SameMachineRunner:
    """Record one same-machine stage's Compose bridge and worker-consult argv."""

    def __init__(self, *, db_running: bool = True) -> None:
        self.calls: list[tuple[str, ...]] = []
        self.services: set[str] = set()
        self.db_running = db_running

    def run(self, argv, *, cwd=None, env=None, stdin_path=None, stdout_path=None, timeout=None):
        command = tuple(argv)
        self.calls.append(command)
        stdout = self._exec(command[-1]) if "exec" in command else self._bridge(command)
        return subprocess.CompletedProcess(
            list(command),
            0,
            stdout=stdout,
            stderr=b"\nCOURSE_EXPLORER_TRANSPORT_RESULT command 0\n",
        )

    def _bridge(self, command: tuple[str, ...]) -> bytes:
        if "ps" in command and "--services" in command:
            return ("\n".join(sorted(self.services)) + "\n").encode()
        if "up" in command and "--wait" in command:
            self.services.update(command[command.index("never") + 1 :])
        return b""

    def _exec(self, script: str) -> bytes:
        if "ps --services --status running" in script:
            services = self.services | ({"db"} if self.db_running else set())
            return ("\n".join(sorted(services)) + "\n").encode()
        if f"cat {KERNEL_BOOT_ID_PATH}" in script:
            return b"11111111-1111-4111-8111-111111111111\n"
        if "controller_worker prepare" in script:
            return (
                TranslationControllerStatus(
                    session_id=SESSION_ID,
                    lifecycle="prepared",
                    course_limit=None,
                    active_seconds=0.0,
                )
                .model_dump_json()
                .encode()
            )
        return b""


def test_same_machine_transport_reuses_the_mounted_session_and_owns_no_database_service(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    """A same-machine transport reuses the mounted session, copies beside it and owns no database.

    The worker service starts through the bridge before the first exec, and reserve runs the
    machine-lock read and acquire through that same exec seam. The transport reports the shared
    filesystem and no owned database service, so a missing instance database refuses. A same-file
    upload runs no command, a separate destination is one local copy, the download copy matches, and
    the boot read is the container's exec of the host kernel boot identity. A reserve outside the
    administration container refuses before any Compose command.
    """
    repository = administration.repository_root()
    monkeypatch.setenv("WORKER_HOST_KIND", "same-machine")
    monkeypatch.delenv("WORKER_SSH_TARGET")
    monkeypatch.delenv("WORKER_WSL_DISTRIBUTION")
    monkeypatch.setenv("WORKER_PROJECT_ROOT", str(repository))
    monkeypatch.setattr(
        remote_stages, "load_instance_settings", lambda: SimpleNamespace(instance_key="example")
    )
    monkeypatch.setattr(remote_stages, "reserve_local_stage", lambda *args: True)
    monkeypatch.setattr(remote_stages, "unreserve_local_stage", lambda *args: None)
    connection = load_worker_connection_settings()
    stage = remote_stages.RemoteStage(
        name="translation",
        worker_module="course_explorer_admin.translation.controller_worker",
        status_type=TranslationControllerStatus,
        load_connection=load_worker_connection_settings,
        startup_attempts=1,
        load_session=lambda session_id: (_ for _ in ()).throw(AssertionError("no session read")),
        make_policy=lambda session_id: None,
        configuration_sha256=lambda: "identity",
    )
    runner = _SameMachineRunner()
    transport = build_worker_transport(runner, connection)
    monkeypatch.setattr(remote_stages, "_transport", lambda _runner, _connection: transport)

    stage.reserve(SESSION_ID, runner=runner)

    first_exec = next(index for index, call in enumerate(runner.calls) if "exec" in call)
    bridge_up = next(
        index
        for index, call in enumerate(runner.calls)
        if "exec" not in call and "up" in call and "worker" in call
    )
    assert bridge_up < first_exec
    assert transport.shares_worker_filesystem is True
    assert transport.owns_worker_database_service is False

    directory = remote_stages.worker_dataset_session_directory(SESSION_ID)
    directory.mkdir(parents=True)
    source = directory / "session.json"
    source.write_bytes(b"session")
    before = len(runner.calls)

    # The server path and the container path of a mounted session file are one file.
    transport.upload(source, PurePosixPath(str(source)), reuse_matching=True)
    assert len(runner.calls) == before
    assert source.read_bytes() == b"session"

    # Another destination is one local copy, and a repeated upload of the same file reuses it.
    second = directory / "policy.json"
    transport.upload(source, PurePosixPath(str(second)))
    assert second.read_bytes() == b"session"
    transport.upload(source, PurePosixPath(str(second)), reuse_matching=True)
    assert second.read_bytes() == b"session"
    assert len(runner.calls) == before

    destination = tmp_path / "downloaded.json"
    transport.download(PurePosixPath(str(second)), destination)
    assert destination.read_bytes() == b"session"
    assert destination.stat().st_mode & 0o777 == 0o600

    assert transport.read_host_boot_id(timeout=1.0) == "11111111-1111-4111-8111-111111111111"

    # A same-machine stage uses the instance's own db service, so a bring-up whose read reports
    # none refuses through the stage's own entry.
    lifecycle_session = LifecycleSession(
        session_id=SESSION_ID,
        stage="translation",
        revision="a" * 40,
        identity_sha256="a" * 64,
        options=TranslationOptions(kind="translation"),
        created_at=utc_now(),
    )
    lifecycle_root = tmp_path / "translation-lifecycle"
    lifecycle_root.mkdir()
    write_lifecycle_state(
        lifecycle_root,
        LifecycleState(
            session_id=SESSION_ID,
            lifecycle="starting",
            requested_action="run",
            progress=TranslationProgress(kind="translation"),
            work_complete=False,
            active_seconds=0.0,
        ),
    )
    worker_session = WorkerDatasetSession(
        session_id=SESSION_ID,
        database_name=load_administrative_dataset_settings().database_name(SESSION_ID, worker=True),
        stage="translation",
        source_dataset_id="0" * 32,
        input_snapshot=DatabaseSnapshot(
            session_id=SESSION_ID,
            database_name="course_explorer",
            dump_sha256="c" * 64,
            verification=sample_verification(),
        ),
    )
    (directory / "session.json").write_text(administrative_json(worker_session), encoding="utf-8")
    (directory / "policy.json").write_text("{}", encoding="utf-8")
    no_db = _SameMachineRunner(db_running=False)
    monkeypatch.setattr(
        remote_stages,
        "_transport",
        lambda _runner, _connection: build_worker_transport(no_db, connection),
    )
    with pytest.raises(ValueError):
        stage.run(LifecycleContext(root=lifecycle_root, session=lifecycle_session, runner=no_db))

    # A host-run same-machine reserve refuses before any Compose command.
    monkeypatch.setenv("WORKER_PROJECT_ROOT", "/app")
    host_run = _SameMachineRunner()
    with pytest.raises(ValueError):
        stage.reserve(SESSION_ID, runner=host_run)
    assert host_run.calls == []
