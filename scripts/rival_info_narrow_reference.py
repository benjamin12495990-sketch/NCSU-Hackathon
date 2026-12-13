"""Reference values for the expected information of one measurement when one prediction is far narrower than another.

The test "expected information: a prediction far narrower than another is not stepped over" in src/lib/rival/rival.test.mjs
compares infoGain() in src/lib/rival/design.js with the numbers this prints. They are plain trapezoid sums on a dense grid
(400,001 points across 12 standard deviations either side of every prediction), which shares nothing with the page's method.
Run: python scripts/rival_info_narrow_reference.py   (needs numpy and scipy)
"""
import numpy as np
from scipy.special import logsumexp
from scipy.stats import norm
def ref(mu, v, w, decided=0.95):
    mu=np.array(mu,float); v=np.array(v,float); w=np.array(w,float); sd=np.sqrt(v)
    # dense grid: union of fine grids around every component
    ys=np.unique(np.concatenate([np.linspace(m-12*s, m+12*s, 400001) for m,s in zip(mu,sd)]))
    lp=np.log(w)[:,None]+norm.logpdf(ys[None,:], mu[:,None], sd[:,None])
    lmix=logsumexp(lp,axis=0)
    info=0.0
    for m in range(len(mu)):
        f=np.exp(norm.logpdf(ys,mu[m],sd[m]))*(norm.logpdf(ys,mu[m],sd[m])-lmix)
        info+=w[m]*np.trapezoid(f,ys)
    post=np.exp(lp-lmix[None,:]); top=post.max(axis=0)
    dens=np.exp(lmix)
    pdec=np.trapezoid(dens*(top>=decided),ys)
    return info,pdec
for case in [([0,0],[1,1e-4],[.5,.5]), ([0,0.05],[1,1e-4],[.5,.5]), ([0,0.02,0.05],[1,4e-4,1e-4],[.4,.3,.3]), ([0,3],[1,2.25],[.6,.4]), ([1,1.5,40],[4,0.01,900],[.2,.5,.3])]:
    i,p=ref(*case); print(case, "nats %.6f pDecide %.5f"%(i,p))
