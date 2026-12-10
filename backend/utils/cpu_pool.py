"""Runs CPU-bound prosody work in a separate process so the event loop (and /health) stays responsive."""
import asyncio
import multiprocessing
from concurrent.futures import ProcessPoolExecutor
from concurrent.futures.process import BrokenProcessPool

_pool: ProcessPoolExecutor | None = None


def _get() -> ProcessPoolExecutor:
    global _pool
    if _pool is None:
        _pool = ProcessPoolExecutor(max_workers=1, mp_context=multiprocessing.get_context("spawn"))
    return _pool


async def run_cpu(fn, *args):
    global _pool
    try:
        return await asyncio.get_running_loop().run_in_executor(_get(), fn, *args)
    except BrokenProcessPool:
        _pool = None
        return await asyncio.get_running_loop().run_in_executor(_get(), fn, *args)


def _noop() -> int:
    import routers.shadowing  # noqa: F401
    import utils.prosody_proto  # noqa: F401
    return 1


async def warm() -> None:
    await run_cpu(_noop)


def stop(pool: ProcessPoolExecutor | None) -> None:
    if pool is None:
        return
    for p in list((pool._processes or {}).values()):
        p.terminate()
    pool.shutdown(wait=False, cancel_futures=True)


def shutdown() -> None:
    global _pool
    stop(_pool)
    _pool = None




