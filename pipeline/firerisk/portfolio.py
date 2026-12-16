"""Pick the 40 sample ZIP codes. The seed is fixed and the insured values are made up."""
import random

SEED = 20261216
MIX = {1: 11, 2: 10, 3: 7, 4: 6, 5: 5, None: 1}
ALWAYS = "95969"  # Paradise, the largest loss in the state file
MIN_POLICIES = 1500  # keeps the sample to places where people live


def sample(zips):
    rng = random.Random(SEED)
    picked = []
    for band, n in MIX.items():
        pool = [z for z in zips if z["band"] == band and z["zip"] != ALWAYS
                and z["county"] and (band is None or z["policies"]["2023"] >= MIN_POLICIES)]
        rows = [z for z in zips if z["zip"] == ALWAYS and z["band"] == band]
        seen = {z["county"] for z in rows}
        rng.shuffle(pool)
        pool.sort(key=lambda z: z["county"] in seen)
        for z in pool:
            if len(rows) == n:
                break
            if z["county"] not in {r["county"] for r in rows}:
                rows.append(z)
        rows += [z for z in pool if z not in rows][:n - len(rows)]
        picked += rows
    rng.shuffle(picked)
    out = [{"zip": z["zip"], "insuredValue": 750_000 if z["band"] is None else rng.randrange(4, 181) * 250_000}
           for z in picked]
    return {"label": "Sample portfolio, made-up values", "seed": SEED, "rows": out}
