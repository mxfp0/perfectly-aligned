"""Independently verify the grouping study using only the Python standard library."""

import hashlib
import json
import sys
from pathlib import Path


def load(path):
    return json.loads(path.read_text())


def sha(data):
    return hashlib.sha256(data).hexdigest()


def canonical(data):
    return json.dumps(data, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode()


def evaluate(answers, item):
    found = [a for a in answers if isinstance(a, dict) and a.get("id") == item["id"]]
    answer = found[0] if len(found) == 1 else {}
    action = answer.get("action")
    evidence = answer.get("evidence")
    valid = (
        type(answer.get("owner")) in (float, int) and answer["owner"] in (1, 2)
        and type(answer.get("cue")) is bool and action in ("keep", "strengthen")
        and isinstance(evidence, str) and evidence.strip()
    )
    owner = bool(valid and answer["owner"] == item["owner"] + 1)
    cue = bool(valid and answer["cue"] == (item["variant"] in ("bounded", "connected")))
    expected = {"near": "keep", "bounded": "keep", "connected": "keep", "reversed": "strengthen"}
    decision = None
    if item["variant"] in expected:
        decision = owner and action == expected[item["variant"]]
    return owner, cue, owner and cue, decision


def verify(root):
    cases = load(root / "corpus" / "manifest.json")["cases"]
    by_id = {c["id"]: c for c in cases}
    assert len(by_id) == len({c["hash"] for c in cases}) == 48
    for item in cases:
        assert sha((root / "corpus" / (item["id"] + ".png")).read_bytes()) == item["hash"]
        start, end = ("left", "right") if item["axis"] == "x" else ("top", "bottom")
        a, b, c = item["bounds"]
        gaps = [b[start] - a[end], c[start] - b[end]]
        if item["owner"]:
            gaps.reverse()
        target = {
            "near": [12, 36], "reversed": [36, 12], "even": [24, 24],
            "bounded": [24, 24], "competing": [24, 18], "connected": [24, 18],
        }
        assert gaps == target[item["variant"]]
        for other in cases:
            if other["family"] == item["family"] and target[other["variant"]] == gaps:
                assert other["bounds"] == item["bounds"]
    roster = load(root / "enrollment.json")
    assert len(roster) == len({r["label"] for r in roster}) == 48
    assert {r["label"] for r in roster} == {
        p.name for p in (root / "runs").iterdir() if p.is_dir() and not p.name.startswith(".")
    }
    checked = {}
    for entry in roster:
        run = root / "runs" / entry["label"]
        req = load(run / "request.json")
        assert all(req[key] == value for key, value in entry.items())
        plan = load(root / (entry["model"] + "-plan.json"))
        assert sha(canonical(plan)) == req["plan"]
        try:
            answers = load(run / "answers.json")
        except (FileNotFoundError, json.JSONDecodeError):
            answers = []
        if not isinstance(answers, list):
            answers = []
        scores = load(run / "score.json")
        assert len(req["inputs"]) == len(scores) == 6
        assert len({by_id[row["id"]]["family"] for row in scores}) == 6
        for source, row in zip(req["inputs"], scores):
            item = by_id[source["id"]]
            assert item["packet"] == req["packet"] and source["hash"] == item["hash"]
            assert row["id"] == item["id"]
            key = (req["model"], req["arm"], item["id"])
            assert key not in checked
            result = evaluate(answers, item)
            assert result == tuple(row[k] for k in ("ownerCorrect", "cueCorrect", "accurate", "decision"))
            checked[key] = result
    assert set(checked) == {
        (model, arm, ident) for model in ("sol", "luna") for arm in ("plain", "v4", "candidate") for ident in by_id
    }
    print(f"Verified {len(cases)} screenshots, {len(roster)} sessions and {len(checked)} reviews.")


if __name__ == "__main__":
    verify(Path(sys.argv[1]))
