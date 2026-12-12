"""Reference values for the rival-models tool's tests, computed with SciPy and NumPy (an independent implementation).

    python scripts/rival_reference_values.py        # writes src/lib/rival/fixtures/reference.json

The JavaScript in src/lib/rival/ has no dependencies, so its statistics are written out by hand. This script computes the same
quantities another way; src/lib/rival/rival.test.mjs requires the two to agree. Needs numpy and scipy only. Nothing here reads
the project's data: every input is defined in this file.
"""
import itertools
import json
import math
import os

import numpy as np
import scipy
from scipy import integrate, optimize, special, stats

out = {"made_with": {"scipy": scipy.__version__, "numpy": np.__version__}}

# ---- probability functions ----
zs = [-8.5, -6.0, -3.2, -1.0, -0.1, 0.0, 0.4, 1.96, 2.5, 4.0, 7.0]
out["normCdf"] = [[z, float(stats.norm.cdf(z))] for z in zs]
ps = [1e-12, 1e-6, 0.001, 0.025, 0.2, 0.5, 0.8, 0.95, 0.975, 0.999999]
out["normInv"] = [[p, float(stats.norm.ppf(p))] for p in ps]
out["erf"] = [[x, float(special.erf(x))] for x in [-3.0, -1.2, -0.3, 0.0, 0.05, 0.9, 2.4, 2.6, 4.5]]
out["chi2Sf"] = [[x, df, float(stats.chi2.sf(x, df))] for x, df in [(0.5, 1), (3.84, 1), (12.0, 4), (30.0, 10), (5.0, 12), (150.0, 100), (60.0, 3)]]
out["fSf"] = [[f, a, b, float(stats.f.sf(f, a, b))] for f, a, b in [(0.3, 2, 5), (1.0, 1, 1), (4.2, 3, 12), (9.0, 2, 4), (25.0, 5, 30), (2.0, 10, 3)]]
out["tCdf"] = [[t, df, float(stats.t.cdf(t, df))] for t, df in [(-2.5, 3), (0.0, 5), (1.0, 1), (2.228, 10), (4.0, 2), (1.7, 40)]]
out["tInv"] = [[p, df, float(stats.t.ppf(p, df))] for p, df in [(0.95, 1), (0.95, 2), (0.975, 4), (0.95, 12), (0.9, 30), (0.995, 7)]]


# ---- runs test: P(number of runs <= r) by enumerating every arrangement ----
def runs_of(seq):
    return 1 + sum(1 for a, b in zip(seq, seq[1:]) if a != b)


def runs_cdf(n1, n2, r):
    n = n1 + n2
    hit = total = 0
    for pos in itertools.combinations(range(n), n1):
        seq = [0] * n
        for i in pos:
            seq[i] = 1
        total += 1
        hit += runs_of(seq) <= r
    return hit / total


out["runs"] = [[n1, n2, r, runs_cdf(n1, n2, r)] for n1, n2, r in [(4, 4, 2), (4, 4, 4), (7, 7, 3), (7, 7, 6), (5, 9, 4), (3, 11, 5), (8, 6, 7), (6, 6, 12)]]


# ---- expected information of one measurement: mutual information between the model index and the outcome ----
def info_one(mus, vs, ws, decided=0.95):
    mus, vs, ws = map(np.asarray, (mus, vs, ws))

    def mix(y):
        return float(np.sum(ws * stats.norm.pdf(y, mus, np.sqrt(vs))))

    info = dec = 0.0
    for m in range(len(mus)):
        sd = math.sqrt(vs[m])
        pts = sorted(set([mus[m]] + [float(v) for v in mus]))

        def f(y, m=m, sd=sd):
            p = stats.norm.pdf(y, mus[m], sd)
            return p * (stats.norm.logpdf(y, mus[m], sd) - math.log(mix(y))) if p > 0 else 0.0

        def g(y, m=m, sd=sd):
            post = ws * stats.norm.pdf(y, mus, np.sqrt(vs))
            return stats.norm.pdf(y, mus[m], sd) if post.max() / post.sum() >= decided else 0.0

        lo, hi = mus[m] - 10 * sd, mus[m] + 10 * sd
        info += ws[m] * integrate.quad(f, lo, hi, points=[p for p in pts if lo < p < hi], limit=400)[0]
        # the indicator jumps, so integrate it on a fine grid instead
        ys = np.linspace(lo, hi, 400001)
        dec += ws[m] * integrate.trapezoid([g(y) for y in ys[::40]], ys[::40])
    return info, dec


info_cases = [
    ([0.0, 0.0], [1.0, 1.0], [0.5, 0.5]),
    ([0.0, 1.0], [1.0, 1.0], [0.5, 0.5]),
    ([0.0, 3.0], [1.0, 1.0], [0.5, 0.5]),
    ([0.0, 12.0], [1.0, 1.0], [0.5, 0.5]),
    ([0.0, 2.0], [1.0, 4.0], [0.8, 0.2]),
    ([0.0, 0.0], [1.0, 9.0], [0.3, 0.7]),
    ([10.0, 10.5, 12.0], [0.25, 0.5, 0.3], [0.5, 0.3, 0.2]),
    ([1.0, 1.2, 0.7, 3.0], [0.04, 0.04, 0.09, 1.0], [0.4, 0.3, 0.2, 0.1]),
]
out["infoOne"] = []
for mus, vs, ws in info_cases:
    i, d = info_one(mus, vs, ws)
    out["infoOne"].append({"mus": mus, "vs": vs, "ws": ws, "nats": i, "pDecide": d})

# ---- joint information of two measurements with correlated uncertainty, by a large Monte Carlo run ----
rng = np.random.default_rng(20261212)


def info_joint(mus, covs, ws, n=1_000_000):
    total = 0.0
    for m, (mu, cov) in enumerate(zip(mus, covs)):
        y = rng.multivariate_normal(mu, cov, size=n)
        logp = np.stack([np.log(w) + stats.multivariate_normal.logpdf(y, mean=a, cov=c) for w, a, c in zip(ws, mus, covs)])
        own = logp[m] - math.log(ws[m])
        total += ws[m] * float(np.mean(own - special.logsumexp(logp, axis=0)))
    return total


# Two straight-line explanations with different fitted lines; covariance of predictions at (x1, x2) = G C G' + noise.
def line_case(theta_a, cov_a, theta_b, cov_b, xs, sigma2, ws):
    G = np.array([[1.0, x] for x in xs])
    mus = [G @ np.array(theta_a), G @ np.array(theta_b)]
    covs = [G @ np.array(cov_a) @ G.T + sigma2 * np.eye(len(xs)), G @ np.array(cov_b) @ G.T + sigma2 * np.eye(len(xs))]
    return {"theta": [theta_a, theta_b], "cov": [cov_a, cov_b], "xs": xs, "sigma2": sigma2, "ws": ws, "nats": info_joint(mus, covs, ws)}


out["infoJoint"] = [
    line_case([0.0, 1.0], [[0.04, -0.01], [-0.01, 0.01]], [0.5, 0.8], [[0.05, -0.012], [-0.012, 0.008]], [2.0, 6.0], 0.25, [0.6, 0.4]),
    line_case([1.0, 0.5], [[0.02, 0.0], [0.0, 0.004]], [1.0, 0.9], [[0.02, 0.0], [0.0, 0.004]], [1.0, 1.0], 0.5, [0.5, 0.5]),
    line_case([0.0, 1.0], [[0.01, 0.0], [0.0, 0.01]], [0.2, 1.0], [[0.01, 0.0], [0.0, 0.01]], [0.0, 5.0, 9.0], 1.0, [0.7, 0.3]),
]

# ---- evidence: likelihood, BIC and AICc of least-squares fits; lack-of-fit F test ----
x = np.array([0.5, 1.0, 1.5, 2.0, 2.0, 3.0, 4.0, 4.0, 5.0, 6.5, 8.0, 8.0])
y = np.array([1.9, 2.8, 4.1, 5.2, 4.7, 7.4, 9.1, 9.9, 11.6, 14.8, 18.9, 17.6])
n = len(x)
ev = {"x": x.tolist(), "y": y.tolist(), "models": []}
for name, cols in [("line", [np.ones(n), x]), ("quadratic", [np.ones(n), x, x * x]), ("proportional", [x])]:
    A = np.column_stack(cols)
    beta, *_ = np.linalg.lstsq(A, y, rcond=None)
    rss = float(np.sum((y - A @ beta) ** 2))
    p = A.shape[1]
    k = p + 1  # the noise level is a fitted quantity too
    ll = -0.5 * n * (math.log(2 * math.pi * rss / n) + 1)
    ev["models"].append({"name": name, "beta": beta.tolist(), "rss": rss, "logLik": ll, "bic": -2 * ll + k * math.log(n),
                         "aicc": -2 * ll + 2 * k + 2 * k * (k + 1) / (n - k - 1), "p": p})
bics = np.array([m["bic"] for m in ev["models"]])
w = np.exp(-0.5 * (bics - bics.min()))
for m, s in zip(ev["models"], w / w.sum()):
    m["share"] = float(s)
# pure error from the repeated x values, and the lack-of-fit F test for each model
groups = {}
for xi, yi in zip(x, y):
    groups.setdefault(float(xi), []).append(float(yi))
ss_pe = sum(sum((v - np.mean(g)) ** 2 for v in g) for g in groups.values())
df_pe = sum(len(g) - 1 for g in groups.values())
ev["pureError"] = {"ss": float(ss_pe), "df": df_pe, "groups": len(groups)}
for m in ev["models"]:
    df_lof = len(groups) - m["p"]
    F = ((m["rss"] - ss_pe) / df_lof) / (ss_pe / df_pe)
    m["pLackOfFit"] = float(stats.f.sf(F, df_lof, df_pe))
# the same fits with a known noise level sigma for every point
sig = np.full(n, 0.6)
ev["known"] = []
for name, cols in [("line", [np.ones(n), x]), ("quadratic", [np.ones(n), x, x * x]), ("proportional", [x])]:
    A = np.column_stack(cols)
    beta, *_ = np.linalg.lstsq(A / sig[:, None], y / sig, rcond=None)
    chi2 = float(np.sum(((y - A @ beta) / sig) ** 2))
    p = A.shape[1]
    ll = float(np.sum(stats.norm.logpdf(y, A @ beta, sig)))
    ev["known"].append({"name": name, "chi2": chi2, "logLik": ll, "bic": -2 * ll + p * math.log(n), "pMisfit": float(stats.chi2.sf(chi2, n - p))})
out["evidence"] = ev


# ---- weighted nonlinear least squares, against scipy.optimize.curve_fit ----
def sat(c, qm, K):
    return qm * K * c / (1 + K * c)


c = np.array([0.2, 0.5, 1.0, 2.0, 3.5, 5.0, 7.5, 10.0, 15.0])
q = np.array([1.52, 3.21, 5.08, 6.95, 8.31, 8.72, 9.55, 9.69, 10.12])
sd = np.array([0.1, 0.1, 0.15, 0.2, 0.25, 0.25, 0.3, 0.3, 0.3])
popt, pcov = optimize.curve_fit(sat, c, q, p0=[10, 1], sigma=sd, absolute_sigma=True)
popt_u, pcov_u = optimize.curve_fit(sat, c, q, p0=[10, 1])
out["weightedFit"] = {"c": c.tolist(), "q": q.tolist(), "sd": sd.tolist(), "theta": popt.tolist(), "cov": pcov.tolist(),
                      "chi2": float(np.sum(((q - sat(c, *popt)) / sd) ** 2)),
                      "thetaUnweighted": popt_u.tolist(), "covUnweighted": pcov_u.tolist()}

path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "lib", "rival", "fixtures", "reference.json")
with open(path, "w") as fh:
    json.dump(out, fh, indent=1)
    fh.write("\n")
print("wrote", os.path.normpath(path))
