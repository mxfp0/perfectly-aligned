"""Audit panel decisions and reconstruct CLI output without changing the saved evidence."""

import csv
import hashlib
import json
import subprocess
import sys
import tempfile
from pathlib import Path


def read(path):
    return json.loads(path.read_bytes())


def captures(rect, boxes):
    if not rect:
        return False
    return all(
        rect["left"] <= (box["left"] + box["right"]) / 2 < rect["right"]
        and rect["top"] <= (box["top"] + box["bottom"]) / 2 < rect["bottom"]
        for box in boxes
    )


def coverage(regions, boxes):
    ids = set()
    for box in boxes:
        matches = [
            r["id"] for r in regions
            if r["left"] >= box["left"] - 2 and r["top"] >= box["top"] - 2
            and r["right"] <= box["right"] + 2 and r["bottom"] <= box["bottom"] + 2
            and r["right"] - r["left"] > 2 and r["bottom"] - r["top"] > 2
        ]
        if len(matches) != 1:
            return False
        ids.add(matches[0])
    return len(ids) == 3


def replay(cli, image, report, saved, dest):
    flags = []
    if area := report.get("focus"):
        flags += ["--focus", ",".join(str(area[k]) for k in ("left", "top", "right", "bottom"))]
    for group in report["groups"]:
        if group["source"] == "specified":
            flags += ["--group", ",".join(map(str, group["members"]))]
    selection = report.get("selection", {})
    if selection.get("kind") == "regions":
        flags += ["--pair", ",".join(str(selection[key]["id"]) for key in ("a", "b"))]
    # Check plausible CLI renders. A match verifies bytes, not the original invocation.
    modes = [["ids"], ["boxes"], ["spacing"], ["guides"], ["grid"]]
    modes += [["grid", "--grid", str(size)] for size in (32, 16, 8, 24, 20)]
    modes += [["spacing", "--grid", "0"]]
    if "groupContext" in report:
        modes = [["groups"]] + (modes if "--group" in flags else [])
    if selection.get("kind") == "guide":
        point = selection["point"]
        flags += ["--snap", f'{round(point["x"])},{round(point["y"])}']
        modes = [["guides"], ["boxes"]]
    original = saved.with_suffix(".png").read_bytes() == image.read_bytes()
    for mode in modes:
        cmd = ["node", str(cli), str(image), "--mode", *mode, *flags, "--out", str(dest)]
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL)
        if saved.with_suffix(".json").read_bytes() != dest.with_suffix(".json").read_bytes():
            continue
        if original:
            return "original-image"
        if saved.with_suffix(".png").read_bytes() == dest.with_suffix(".png").read_bytes():
            return " ".join(mode)
    return "unmatched"


def judge_panel(answers, case):
    found = [a for a in answers if isinstance(a, dict) and a.get("id") == case["id"]] if isinstance(answers, list) else []
    answer = found[0] if len(found) == 1 else {}
    owner_val = answer.get("owner")
    cue_val = answer.get("cue")
    action = answer.get("action")
    evidence = answer.get("evidence")
    valid = (
        type(owner_val) in (int, float)
        and owner_val in (1, 2)
        and type(cue_val) is bool
        and action in ("keep", "strengthen")
        and isinstance(evidence, str)
        and bool(evidence.strip())
    )
    owner = bool(valid and owner_val == case["owner"] + 1)
    cue = bool(valid and cue_val == (case["family"] in ("report", "calendar")))
    return valid, owner, cue, owner and cue


def audit(root, reviews, output):
    cases = {item["id"]: item for item in read(root / "corpus" / "manifest.json")["cases"]}
    with reviews.open(newline="") as file:
        records = list(csv.DictReader(file))
    assert len(records) == 80
    assert {(r["model"], r["arm"], r["id"]) for r in records} == {
        (m, arm, ident) for m in ("sol", "luna") for arm in ("grouping", "focus") for ident in cases
    }
    rows = []
    with tempfile.TemporaryDirectory() as work:
        for record in records:
            label, ident = record["label"], record["id"]
            run = root / "runs" / label
            case = cases[ident]
            image = root / "corpus" / (ident + ".png")
            assert hashlib.sha256(image.read_bytes()).hexdigest() == case["hash"]
            try:
                raw_answers = read(run / "answers.json")
            except (FileNotFoundError, json.JSONDecodeError):
                raw_answers = None
            valid, owner, cue, both = judge_panel(raw_answers, case)
            assert record["valid"] == str(valid).lower()
            assert record["both"] == str(both).lower()
            assert record["correctOwner"] == str(owner).lower()
            assert record["correctCue"] == str(cue).lower()
            saved = run / "out" / ident
            report = read(saved.with_suffix(".json"))
            assert [report["width"], report["height"]] == [800 * case["scale"], 540 * case["scale"]]
            assert record["covered"] == str(coverage(report["regions"], case["bounds"])).lower()
            localized = "focus" in report
            assert record["localized"] == str(localized).lower()
            package = root / "package" if record["arm"] == "focus" else root.parent / "arms/candidate"
            script = package / "perfectly-aligned/scripts/measure.cjs"
            mode = replay(script, image, report, saved, Path(work) / "output")
            rows.append(dict(label=label, id=ident, mode=mode, localized=localized,
                             all_centers=captures(report.get("focus"), case["bounds"])))
    with output.open("x", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=rows[0].keys())
        writer.writeheader()
        writer.writerows(rows)
    print("Independently checked", len(rows), "answers and region assignments.")
    print("Exact report pairs", sum(r["mode"] not in ("original-image","unmatched") for r in rows))
    print("Exact JSON with original input image", sum(r["mode"] == "original-image" for r in rows))
    print("Unresolved", sum(r["mode"] == "unmatched" for r in rows))


if __name__ == "__main__":
    audit(*(Path(p).resolve() for p in sys.argv[1:]))

