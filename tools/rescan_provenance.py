"""Re-probe the rows of a provenance JSON that were rate-limited (429/timeouts), slowly. Read-only."""
import asyncio
import json
import sys

import httpx

sys.path.insert(0, "/app/tools")
from audit_provenance import audio_fmt, id3_tags, classify  # noqa: E402


async def main(path, base, delay=0.6):
    rows = json.load(open(path))
    todo = [r for r in rows if r["class"] != "Vuoto" and str(r.get("status")) not in ("200", "206", "403", "404")]
    print("da riscansionare", len(todo))
    async with httpx.AsyncClient(timeout=25, follow_redirects=True) as c:
        for r in todo:
            u = r["url"] if r["url"].startswith("http") else base + r["url"]
            for attempt in range(4):
                try:
                    resp = await c.get(u, headers={"Range": "bytes=0-16383"})
                except Exception as e:  # noqa: BLE001
                    r["status"] = type(e).__name__
                    await asyncio.sleep(2)
                    continue
                if resp.status_code == 429:
                    await asyncio.sleep(5 * (attempt + 1))
                    continue
                size = int((resp.headers.get("content-range") or "/0").split("/")[-1] or 0) or len(resp.content)
                r["status"], r["bytes"] = resp.status_code, size
                r["meta"] = {**audio_fmt(resp.content, size), **id3_tags(resp.content)} if resp.status_code in (200, 206) else {}
                r["class"], r["why"] = classify(r["url"], r["meta"])
                break
            await asyncio.sleep(delay)
    json.dump(rows, open(path, "w"), ensure_ascii=False, indent=1)
    print("fatto")


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1], sys.argv[2]))
