#!/usr/bin/env python3
"""Verify field corpus integrity and replay grading with the Python standard library."""

import argparse
from collections import Counter, defaultdict
from hashlib import sha256
from itertools import combinations
import json
import math
from pathlib import Path
import re
import struct
import sys


def require(condition, message):
    if not condition:
        raise ValueError(message)


def reject_constant(token):
    raise ValueError(f"invalid JSON number {token}")


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"), parse_constant=reject_constant)


def finite(value):
    return type(value) is int or (type(value) is float and math.isfinite(value))


def integer(value):
    return finite(value) and value == int(value)


def text(value):
    return isinstance(value, str) and bool(value.strip())


def correction(row):
    dx, dy = row.get("dx"), row.get("dy")
    return integer(dx) and integer(dy) and ((dx == 0) != (dy == 0))


def indexed(rows):
    require(isinstance(rows, list), "expected an array of records")
    result = {}
    for row in rows:
        require(isinstance(row, dict) and text(row.get("id")), "record without an ID")
        identifier = row["id"]
        require(identifier not in result, f"duplicate ID {identifier}")
        result[identifier] = row
    return result


def rectangle(row, name, width, height, clip_x=0):
    box = tuple(row[name][edge] for edge in ("left", "top", "right", "bottom"))
    require(all(map(finite, box)), f"nonfinite {name} box")
    left, top, right, bottom = box
    require(-clip_x <= left < right <= width + clip_x and 0 <= top < bottom <= height,
            f"{name} box is outside viewport")
    return box


def halo(box, scale):
    left, top, right, bottom = box
    pad = 3 * scale
    return left - pad, top - pad, right + pad, bottom + pad


def check_png(path, digest, width, height):
    data = path.read_bytes()
    require(sha256(data).hexdigest() == digest, f"SHA-256 mismatch for {path}")
    require(len(data) >= 33 and data[:16] == b"\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR",
            f"invalid PNG header for {path}")
    require(struct.unpack_from(">II", data, 16) == (width, height),
            f"PNG dimensions mismatch for {path}")


def check_case(case, corpus):
    identifier = case["id"]
    require(re.fullmatch(r"[A-Za-z0-9_-]+", identifier), "unsafe ID")
    width, height, scale = case["width"], case["height"], case["scale"]
    require(all(integer(size) and size > 0 for size in (width, height)),
            "PNG dimensions must be positive integers")
    require(integer(scale) and scale in (1, 2), "scale must be 1 or 2")
    require(width % scale == 0 and height % scale == 0, "PNG dimensions are not divisible by scale")
    moves = case["moves"]
    require(isinstance(moves, list), "moves must be an array")
    require((case["cleanHash"] != case["hash"]) == bool(moves),
            "image hashes disagree with whether the case has moves")
    check_png(corpus / "clean" / f"{identifier}.png", case["cleanHash"], width, height)
    check_png(corpus / "screens" / f"{identifier}.png", case["hash"], width, height)
    boxes = []
    for move in moves:
        require(isinstance(move, dict) and correction(move),
                "a move must have one nonzero integer correction")
        before = rectangle(move, "before", width, height, clip_x=0.5 * scale)
        moved = rectangle(move, "moved", width, height)
        offsets = (move["dx"], move["dy"]) * 2
        require(all(math.isclose(original, current + offset, rel_tol=0, abs_tol=0.001 * scale)
                    for original, current, offset in zip(before, moved, offsets)),
                "signed move correction fails to restore the before box")
        hit = rectangle(move, "hit", width, height)
        require(moved[0] <= hit[0] and moved[1] <= hit[1] and hit[2] <= moved[2] and hit[3] <= moved[3],
                "localization region outside translated element")
        require(move["changed"] >= 10 * scale * scale, "insufficient visible signal")
        boxes.append(halo(hit, scale))
    for first, second in combinations(boxes, 2):
        require(first[2] < second[0] or second[2] < first[0]
                or first[3] < second[1] or second[3] < first[1],
                "moved boxes overlap after adding their localization halos")
    return width, height, boxes


def valid_answer(answer, width, height):
    if not text(answer.get("evidence")) or not text(answer.get("feedback")):
        return False
    fixes = answer.get("fixes")
    return isinstance(fixes, list) and all(
        isinstance(fix, dict) and text(fix.get("label")) and correction(fix)
        and finite(fix.get("x")) and 0 <= fix["x"] < width
        and finite(fix.get("y")) and 0 <= fix["y"] < height
        for fix in fixes
    )


def grade(case, geometry, answers):
    width, height, boxes = geometry
    score = dict(id=case["id"], valid=False, exact=False, near=False,
                 located=0, correct=0, extras=0, missed=len(boxes),
                 wrongDirection=0, wrongAmount=0)
    if len(answers) != 1 or not valid_answer(answers[0], width, height):
        return score

    fixes = answers[0]["fixes"]
    score["valid"] = True
    max_error = 0
    for move, (left, top, right, bottom) in zip(case["moves"], boxes):
        errors = []
        for fix in fixes:
            if left <= fix["x"] <= right and top <= fix["y"] <= bottom:
                if fix["dx"] * move["dx"] > 0 or fix["dy"] * move["dy"] > 0:
                    errors.append(abs(fix["dx"] - move["dx"]) + abs(fix["dy"] - move["dy"]))
                else:
                    errors.append(math.inf)
        if not errors:
            continue
        error = min(errors)
        max_error = max(max_error, error)
        score["located"] += 1
        score["missed"] -= 1
        if error == 0:
            score["correct"] += 1
        elif error == math.inf:
            score["wrongDirection"] += 1
        else:
            score["wrongAmount"] += 1
    score["extras"] = len(fixes) - score["located"]
    complete = score["extras"] == 0 and score["missed"] == 0
    score["exact"] = complete and max_error == 0
    score["near"] = complete and max_error <= 2
    return score


def answer_rows(path, ids):
    try:
        rows = read_json(path)
    except (OSError, ValueError):
        return {}
    if not isinstance(rows, list):
        return {}
    grouped = defaultdict(list)
    for row in rows:
        if not isinstance(row, dict) or not text(row.get("id")) or row["id"] not in ids:
            return {}
        grouped[row["id"]].append(row)
    return grouped


def check_run(run, cases, geometry, totals):
    request = read_json(run / "request.json")
    ids = request["ids"]
    require(isinstance(ids, list) and ids and all(isinstance(identifier, str) and identifier in cases
                                                  for identifier in ids),
            "request contains no pages or unknown IDs")
    require(len(set(ids)) == len(ids), "request repeats an ID")
    require(text(request.get("arm")) and text(request.get("phase")) and integer(request.get("packet")),
            "invalid request metadata")
    require(request["hashes"] == {identifier: cases[identifier]["hash"] for identifier in ids},
            "request hashes disagree with corpus")

    recorded = indexed(read_json(run / "scores.json"))
    require(set(recorded) == set(ids), "score IDs disagree with request")
    answers = answer_rows(run / "answers.json", recorded)
    for identifier in ids:
        case = cases[identifier]
        replayed = grade(case, geometry[identifier], answers.get(identifier, []))
        for key, value in replayed.items():
            actual = recorded[identifier].get(key)
            same_type = integer(actual) if type(value) is int else type(actual) is type(value)
            require(same_type and actual == value,
                    f"{identifier} {key}: recorded {actual!r}, independently graded {value!r}")
        counts = totals[bool(case["moves"])]
        counts["pages"] += 1
        for key in ("valid", "exact", "near"):
            counts[key] += replayed[key]


def verify(base):
    corpus = base / "corpus"
    cases = indexed(read_json(corpus / "manifest.json"))
    require(cases, "corpus manifest is empty")
    geometry = {}
    for identifier, case in cases.items():
        try:
            geometry[identifier] = check_case(case, corpus)
        except (KeyError, OSError, TypeError, ValueError) as error:
            raise ValueError(f"corpus case {identifier}: {error}") from error

    totals = defaultdict(Counter)
    runs_path = base / "runs"
    runs = sorted(path for path in runs_path.iterdir() if path.is_dir()) if runs_path.exists() else []
    for run in runs:
        try:
            check_run(run, cases, geometry, totals)
        except (KeyError, OSError, TypeError, ValueError) as error:
            raise ValueError(f"run {run.name}: {error}") from error

    changed = sum(bool(case["moves"]) for case in cases.values())
    print(f"Verified {len(cases)} corpus cases ({len(cases) - changed} clean, {changed} changed)"
          f" and {len(runs)} runs.")
    for label, counts in (("Clean", totals[False]), ("Changed", totals[True])):
        print(f"{label} submissions: {counts['pages']} pages, {counts['valid']} valid, "
              f"{counts['exact']} exact, {counts['near']} within 2 PNG px.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base", type=Path, help="directory containing corpus/ and runs/")
    args = parser.parse_args()
    try:
        verify(args.base)
    except (KeyError, OSError, TypeError, ValueError) as error:
        print(f"Verification failed: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
