"""
Chess Puzzles app - puzzle file builder
=======================================

What it does
  1. Downloads the free Lichess puzzle database (about 250 MB, once).
  2. Picks up to 10,000 of the best puzzles for each category
     (about 2,000 per level, Level 1-5), plus a "mixed" set for the Play button.
  3. Writes small JSON files into a folder called "puzzles" for the app.

How to run (Windows)
  pip install zstandard
  python build_puzzles.py

Puzzle format in every output file:  [id, fen, moves, rating]
  As in Lichess: show the position AFTER playing the first move in "moves"
  (that is the opponent's move); the player must find the moves after it.
"""

import csv
import heapq
import io
import json
import os
import random
import re
import sys
import time
import urllib.request
from collections import Counter

# ----------------------------------------------------------------- settings
URL = "https://database.lichess.org/lichess_db_puzzle.csv.zst"
ZST_FILE = "lichess_db_puzzle.csv.zst"
CSV_FILE = "lichess_db_puzzle.csv"   # already-extracted file: used directly if present
OUT_DIR = "puzzles"

PER_CATEGORY = 10000
LEVELS = [  # (name, lowest rating, highest rating)
    ("Level 1", 0, 999),
    ("Level 2", 1000, 1399),
    ("Level 3", 1400, 1799),
    ("Level 4", 1800, 2199),
    ("Level 5", 2200, 99999),
]
PER_LEVEL = PER_CATEGORY // len(LEVELS)   # 2,000
SPARE_PER_LEVEL = 4000                    # extra kept to fill levels that run short
MIXED_PER_LEVEL = 5000                    # Play button: 25,000 mixed puzzles

# Quality filter (Lichess popularity runs from -100 to 100)
MIN_POPULARITY = 80
MIN_PLAYS = 50
MAX_RATING_DEVIATION = 100

# ---------------------------------------------------------------- categories
# (group, name shown in app, file name, "theme" or "opening", [Lichess keys])
CATEGORIES = [
    ("Checkmates", "Mate in 1", "mate-in-1", "theme", ["mateIn1"]),
    ("Checkmates", "Mate in 2", "mate-in-2", "theme", ["mateIn2"]),
    ("Checkmates", "Mate in 3", "mate-in-3", "theme", ["mateIn3"]),
    ("Checkmates", "Mate in 4", "mate-in-4", "theme", ["mateIn4"]),
    ("Checkmates", "Mate in 5+", "mate-in-5", "theme", ["mateIn5"]),

    ("Motifs", "Fork", "fork", "theme", ["fork"]),
    ("Motifs", "Pin", "pin", "theme", ["pin"]),
    ("Motifs", "Skewer", "skewer", "theme", ["skewer"]),
    ("Motifs", "Discovered attack", "discovered-attack", "theme", ["discoveredAttack"]),
    ("Motifs", "Double check", "double-check", "theme", ["doubleCheck"]),
    ("Motifs", "Hanging piece", "hanging-piece", "theme", ["hangingPiece"]),
    ("Motifs", "Trapped piece", "trapped-piece", "theme", ["trappedPiece"]),
    ("Motifs", "Sacrifice", "sacrifice", "theme", ["sacrifice"]),
    ("Motifs", "Capture the defender", "capture-the-defender", "theme", ["capturingDefender"]),
    ("Motifs", "Exposed king", "exposed-king", "theme", ["exposedKing"]),
    ("Motifs", "Kingside attack", "kingside-attack", "theme", ["kingsideAttack"]),
    ("Motifs", "Queenside attack", "queenside-attack", "theme", ["queensideAttack"]),
    ("Motifs", "Attacking f2 / f7", "attacking-f2-f7", "theme", ["attackingF2F7"]),
    ("Motifs", "Advanced pawn", "advanced-pawn", "theme", ["advancedPawn"]),

    ("Advanced", "Attraction", "attraction", "theme", ["attraction"]),
    ("Advanced", "Deflection", "deflection", "theme", ["deflection"]),
    ("Advanced", "Clearance", "clearance", "theme", ["clearance"]),
    ("Advanced", "Interference", "interference", "theme", ["interference"]),
    ("Advanced", "Intermezzo", "intermezzo", "theme", ["intermezzo"]),
    ("Advanced", "Discovered check", "discovered-check", "theme", ["discoveredCheck"]),
    ("Advanced", "X-ray attack", "x-ray-attack", "theme", ["xRayAttack"]),
    ("Advanced", "Quiet move", "quiet-move", "theme", ["quietMove"]),
    ("Advanced", "Defensive move", "defensive-move", "theme", ["defensiveMove"]),
    ("Advanced", "Zugzwang", "zugzwang", "theme", ["zugzwang"]),
    ("Advanced", "Collinear move", "collinear-move", "theme", ["collinearMove", "collinear"]),

    ("Mate patterns", "Back-rank mate", "back-rank-mate", "theme", ["backRankMate"]),
    ("Mate patterns", "Smothered mate", "smothered-mate", "theme", ["smotheredMate"]),
    ("Mate patterns", "Anastasia’s mate", "anastasia-mate", "theme", ["anastasiaMate"]),
    ("Mate patterns", "Arabian mate", "arabian-mate", "theme", ["arabianMate"]),
    ("Mate patterns", "Boden’s mate", "boden-mate", "theme", ["bodenMate"]),
    ("Mate patterns", "Hook mate", "hook-mate", "theme", ["hookMate"]),
    ("Mate patterns", "Corner mate", "corner-mate", "theme", ["cornerMate"]),
    ("Mate patterns", "Double bishop mate", "double-bishop-mate", "theme", ["doubleBishopMate"]),
    ("Mate patterns", "Dovetail mate", "dovetail-mate", "theme", ["dovetailMate"]),
    ("Mate patterns", "Epaulette mate", "epaulette-mate", "theme", ["epauletteMate"]),
    ("Mate patterns", "Opera mate", "opera-mate", "theme", ["operaMate"]),
    ("Mate patterns", "Morphy’s mate", "morphy-mate", "theme", ["morphysMate", "morphyMate"]),
    ("Mate patterns", "Pillsbury’s mate", "pillsbury-mate", "theme", ["pillsburysMate", "pillsburyMate"]),
    ("Mate patterns", "Swallow’s tail mate", "swallows-tail-mate", "theme", ["swallowstailMate", "swallowsTailMate"]),
    ("Mate patterns", "Triangle mate", "triangle-mate", "theme", ["triangleMate"]),
    ("Mate patterns", "Kill box mate", "kill-box-mate", "theme", ["killBoxMate"]),
    ("Mate patterns", "Balestra mate", "balestra-mate", "theme", ["balestraMate"]),
    ("Mate patterns", "Blind swine mate", "blind-swine-mate", "theme", ["blindSwineMate"]),
    ("Mate patterns", "Vuković mate", "vukovic-mate", "theme", ["vukovicMate"]),

    ("Game phase", "Opening", "opening", "theme", ["opening"]),
    ("Game phase", "Middlegame", "middlegame", "theme", ["middlegame"]),
    ("Game phase", "Endgame", "endgame", "theme", ["endgame"]),
    ("Game phase", "Pawn endgame", "pawn-endgame", "theme", ["pawnEndgame"]),
    ("Game phase", "Rook endgame", "rook-endgame", "theme", ["rookEndgame"]),
    ("Game phase", "Knight endgame", "knight-endgame", "theme", ["knightEndgame"]),
    ("Game phase", "Bishop endgame", "bishop-endgame", "theme", ["bishopEndgame"]),
    ("Game phase", "Queen endgame", "queen-endgame", "theme", ["queenEndgame"]),
    ("Game phase", "Queen and rook", "queen-and-rook", "theme", ["queenRookEndgame"]),

    ("Special moves", "Promotion", "promotion", "theme", ["promotion"]),
    ("Special moves", "Underpromotion", "underpromotion", "theme", ["underPromotion"]),
    ("Special moves", "Castling", "castling", "theme", ["castling"]),
    ("Special moves", "En passant", "en-passant", "theme", ["enPassant"]),

    ("Openings", "Sicilian Defense", "sicilian-defense", "opening", ["Sicilian_Defense"]),
    ("Openings", "French Defense", "french-defense", "opening", ["French_Defense"]),
    ("Openings", "Caro-Kann Defense", "caro-kann-defense", "opening", ["Caro-Kann_Defense"]),
    ("Openings", "Italian Game", "italian-game", "opening", ["Italian_Game"]),
    ("Openings", "Ruy Lopez", "ruy-lopez", "opening", ["Ruy_Lopez"]),
    ("Openings", "Scotch Game", "scotch-game", "opening", ["Scotch_Game"]),
    ("Openings", "Queen’s Gambit Declined", "queens-gambit-declined", "opening", ["Queens_Gambit_Declined"]),
    ("Openings", "Queen’s Pawn Game", "queens-pawn-game", "opening", ["Queens_Pawn_Game"]),
    ("Openings", "English Opening", "english-opening", "opening", ["English_Opening"]),
    ("Openings", "Scandinavian Defense", "scandinavian-defense", "opening", ["Scandinavian_Defense"]),
    ("Openings", "Indian Defense", "indian-defense", "opening", ["Indian_Defense"]),
    ("Openings", "Philidor Defense", "philidor-defense", "opening", ["Philidor_Defense"]),
]


def norm(tag):
    """Lower-case and drop everything but letters/digits, so small spelling
    differences in Lichess tags (case, _ or -) still match."""
    return re.sub(r"[^a-z0-9]", "", tag.lower())


def level_of(rating):
    for i, (_, lo, hi) in enumerate(LEVELS):
        if lo <= rating <= hi:
            return i
    return len(LEVELS) - 1


def mb(n_bytes):
    return f"{n_bytes / 1_000_000:.1f} MB"


# ------------------------------------------------------------------ download
def remote_size():
    req = urllib.request.Request(URL, method="HEAD", headers={"User-Agent": "chess-puzzles-builder"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        return int(resp.headers.get("Content-Length") or 0)


def download():
    """Download the file completely. If the connection drops, continue from
    where it stopped. A half-downloaded file from an earlier run is continued too."""
    part = ZST_FILE + ".part"
    total = remote_size()
    if not total:
        sys.exit("Could not get the file size from Lichess. Check your internet and try again.")

    if os.path.exists(ZST_FILE):
        have = os.path.getsize(ZST_FILE)
        if have == total:
            print(f"Found the complete {ZST_FILE} ({mb(total)}), skipping download.")
            return
        print(f"Found an incomplete {ZST_FILE} ({mb(have)} of {mb(total)}), continuing the download.")
        os.replace(ZST_FILE, part)

    print(f"Downloading the Lichess puzzle database ({mb(total)})...")
    for attempt in range(1, 21):
        have = os.path.getsize(part) if os.path.exists(part) else 0
        if have >= total:
            break
        headers = {"User-Agent": "chess-puzzles-builder"}
        if have:
            headers["Range"] = f"bytes={have}-"
        try:
            req = urllib.request.Request(URL, headers=headers)
            with urllib.request.urlopen(req, timeout=60) as resp:
                if have and resp.status != 206:   # server ignored "continue": start again
                    have = 0
                with open(part, "ab" if have else "wb") as f:
                    while True:
                        chunk = resp.read(1 << 20)
                        if not chunk:
                            break
                        f.write(chunk)
                        have += len(chunk)
                        print(f"\r  {mb(have)} / {mb(total)}  ({have * 100 // total}%)   ", end="")
        except Exception as e:
            print(f"\n  Connection problem ({e}). Retrying in 5 seconds... (try {attempt} of 20)")
            time.sleep(5)

    have = os.path.getsize(part) if os.path.exists(part) else 0
    if have != total:
        sys.exit(f"\nDownload is still incomplete ({mb(have)} of {mb(total)}). "
                 "Run the script again; it will continue from here.")
    os.replace(part, ZST_FILE)
    print("\n  Download complete.")


def find_csv():
    """The extracted puzzle file, or None. Some unzip tools make a FOLDER named
    lichess_db_puzzle.csv with the real file inside it; look in there too."""
    if os.path.isfile(CSV_FILE):
        return CSV_FILE
    if os.path.isdir(CSV_FILE):
        for root, _, files in os.walk(CSV_FILE):
            for name in files:
                path = os.path.join(root, name)
                if name.lower().startswith("lichess_db_puzzle") and os.path.getsize(path) > 100_000_000:
                    return path
    return None


def read_rows():
    csv_path = find_csv()
    if csv_path:
        with open(csv_path, encoding="utf-8", newline="") as text:
            for row in csv.reader(text):
                if len(row) < 8 or row[0] == "PuzzleId":
                    continue
                yield row
        return
    import zstandard
    with open(ZST_FILE, "rb") as fh:
        stream = zstandard.ZstdDecompressor().stream_reader(fh)
        text = io.TextIOWrapper(stream, encoding="utf-8", newline="")
        for row in csv.reader(text):
            if len(row) < 8 or row[0] == "PuzzleId":
                continue
            yield row


# --------------------------------------------------------------------- main
def main():
    start = time.time()
    csv_path = find_csv()
    if csv_path:
        print(f"Found {csv_path} ({mb(os.path.getsize(csv_path))}), using it. No download needed.")
    elif os.path.isdir(CSV_FILE):
        sys.exit(f"'{CSV_FILE}' is a folder and no puzzle file over 100 MB was found inside it.")
    else:
        try:
            import zstandard  # noqa: F401
        except ImportError:
            sys.exit("Missing package. Run:  pip install zstandard   and then run this script again.")
        download()

    theme_map, opening_map = {}, {}
    for idx, (_, _, _, source, keys) in enumerate(CATEGORIES):
        target = theme_map if source == "theme" else opening_map
        for k in keys:
            target.setdefault(norm(k), []).append(idx)

    n_cat = len(CATEGORIES)
    buckets = [[[] for _ in LEVELS] for _ in range(n_cat)]
    found = [0] * n_cat
    tag_counts = Counter()

    # Pass 1: find the best puzzles for every category and level
    print("Pass 1 of 2: choosing puzzles (takes a few minutes)...")
    total = 0
    for row in read_rows():
        total += 1
        if total % 500_000 == 0:
            print(f"  {total:,} puzzles read")
        try:
            rating, rd, pop, plays = int(row[3]), int(row[4]), int(row[5]), int(row[6])
        except ValueError:
            continue
        themes = row[7].split()
        openings = row[9].split() if len(row) > 9 else []
        tag_counts.update(themes)
        tag_counts.update(openings)
        if pop < MIN_POPULARITY or plays < MIN_PLAYS or rd > MAX_RATING_DEVIATION:
            continue
        cats = set()
        for t in themes:
            cats.update(theme_map.get(norm(t), ()))
        for o in openings:
            cats.update(opening_map.get(norm(o), ()))
        if not cats:
            continue
        lvl = level_of(rating)
        item = (pop, plays, row[0], rating)
        for c in cats:
            found[c] += 1
            heap = buckets[c][lvl]
            if len(heap) < SPARE_PER_LEVEL:
                heapq.heappush(heap, item)
            elif item > heap[0]:
                heapq.heapreplace(heap, item)
    print(f"  {total:,} puzzles read in total.")
    if total < 5_000_000:
        print("  WARNING: fewer puzzles than expected (Lichess has about 6 million).")
        print("  The puzzle file may be incomplete or damaged.")

    # Pick: up to 2,000 per level, then fill up to 10,000 from spare puzzles
    chosen = []          # per category: list of (id, rating)
    for c in range(n_cat):
        pick, spare = [], []
        for heap in buckets[c]:
            best = sorted(heap, reverse=True)
            pick += best[:PER_LEVEL]
            spare += best[PER_LEVEL:]
        if len(pick) < PER_CATEGORY:
            spare.sort(reverse=True)
            pick += spare[: PER_CATEGORY - len(pick)]
        pick.sort(key=lambda p: p[3])  # easiest first
        chosen.append([(p[2], p[3]) for p in pick])
    buckets = None

    # Mixed set for the Play button
    random.seed(7)
    union = {}
    for lst in chosen:
        for pid, rating in lst:
            union[pid] = rating
    by_level = [[] for _ in LEVELS]
    for pid, rating in union.items():
        by_level[level_of(rating)].append(pid)
    mixed_ids = []
    for ids in by_level:
        ids.sort()
        mixed_ids += random.sample(ids, min(MIXED_PER_LEVEL, len(ids)))

    # Pass 2: read the full data for the chosen puzzles
    print(f"Pass 2 of 2: collecting {len(union):,} different puzzles...")
    data = {}
    for row in read_rows():
        if row[0] in union:
            data[row[0]] = [row[0], row[1], row[2], int(row[3])]

    # Write the files
    os.makedirs(OUT_DIR, exist_ok=True)
    total_bytes = 0

    def write(name, obj):
        nonlocal total_bytes
        path = os.path.join(OUT_DIR, name)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
        total_bytes += os.path.getsize(path)

    index = {"groups": [], "levels": [{"name": n, "min": lo, "max": hi} for n, lo, hi in LEVELS]}
    groups = {}
    report = []
    for c, (group, name, slug, _, _) in enumerate(CATEGORIES):
        puzzles = [data[pid] for pid, _ in chosen[c] if pid in data]
        if puzzles:  # categories with no puzzles are left out of the app
            write(f"{slug}.json", {"name": name, "puzzles": puzzles})
        if group not in groups:
            groups[group] = {"name": group, "categories": []}
            index["groups"].append(groups[group])
        if puzzles:
            groups[group]["categories"].append({"name": name, "file": f"{slug}.json"})
        report.append((group, name, found[c], len(puzzles)))

    mixed = [data[pid] for pid in mixed_ids if pid in data]
    mixed.sort(key=lambda p: p[3])
    write("mixed.json", {"name": "Mixed", "puzzles": mixed})
    index["groups"] = [g for g in index["groups"] if g["categories"]]
    write("index.json", index)

    with open("lichess_tags.txt", "w", encoding="utf-8") as f:
        for tag, n in tag_counts.most_common():
            f.write(f"{tag}\t{n}\n")

    # Report
    print()
    print(f"{'Category':34} {'good found':>11} {'in app':>8}")
    print("-" * 56)
    missing = []
    last_group = None
    for group, name, n_found, n_used in report:
        if group != last_group:
            print(f"[{group}]")
            last_group = group
        flag = "   <-- NONE FOUND" if n_used == 0 else ""
        print(f"  {name:32} {n_found:>11,} {n_used:>8,}{flag}")
        if n_used == 0:
            missing.append(name)
    print("-" * 56)
    print(f"Different puzzles in the app: {len(data):,}")
    print(f"Mixed (Play button) puzzles:  {len(mixed):,}")
    print(f"Size of the '{OUT_DIR}' folder: {mb(total_bytes)} (smaller inside the app, it gets compressed)")
    if missing:
        print()
        print("These categories found no puzzles and were left out of the app:")
        print("  " + ", ".join(missing))
    print(f"\nFinished in {int(time.time() - start) // 60} min. Output folder: {os.path.abspath(OUT_DIR)}")


if __name__ == "__main__":
    main()
