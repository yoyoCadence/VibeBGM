"""Measure composition events before expressive timing and octave doubling."""
import csv
from pathlib import Path


def measure(path):
    with path.open(encoding="utf-8") as stream:
        rows = list(csv.DictReader(stream))
    assert len(rows) == 32
    events = []
    for bar, row in enumerate(rows, 1):
        assert int(row["bar"]) == bar
        last = -1
        for token in row["lead_step16_midi"].split():
            step, pitch = map(int, token.split(":"))
            assert last < step < 16 and 0 <= pitch <= 127
            events.append((bar, step, pitch))
            last = step
    intervals = [abs(a[2] - b[2]) for a, b in zip(events, events[1:])]
    top = max(e[2] for e in events)
    same = [i + 1 for i in range(8)
            if rows[i]["lead_step16_midi"] == rows[i + 16]["lead_step16_midi"]]
    print(path.stem, len(events), "notes | steps <= 2 semitones incl. repeats",
          sum(i <= 2 for i in intervals), "/", len(intervals),
          "| max leap", max(intervals), "| peak", top, "in bar",
          next(e[0] for e in events if e[2] == top), "| same after 16 bars", same)


if __name__ == "__main__":
    for name in ("undertow.csv", "roja.csv"):
        measure(Path(__file__).with_name(name))
