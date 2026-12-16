import pandas as pd,numpy as np,json,glob
rng=np.random.default_rng(0)
d=pd.read_csv('cdi.csv',low_memory=False,dtype={'ZIP Code':str})
d.columns=[c.strip() for c in d.columns]
L=['Cat CovA Fire Losses','Cat CovC Fire Losses','Cat CovA Smoke Losses','Cat CovC Smoke Losses']
P=d['Policy Type'].isin(['HO','DO','DT'])
a=d[P&(d.Source=='All Companies')].copy(); f=d[P&(d.Source=='Fire Risk Scores')].copy()
a['tiv']=(a['Avg Cov A'].fillna(0)+a['Avg Cov C'].fillna(0))*a['Earned Exp']; a['loss']=a[L].sum(axis=1)
g=lambda y:a[a['Calendar Year'].isin(y)].groupby('ZIP Code')[['tiv','loss','Earned Prem','Earned Exp']].sum()
tr,te=g([18,19,20]),g([21,22,23])
cn=['Count N','Count L','Count M','Count H','Count E']
def score(y):
    x=f[f['Calendar Year'].isin(y)].groupby('ZIP Code')[cn].sum(); return (x*np.arange(5)).sum(axis=1)/x.sum(axis=1), x[['Count H','Count E']].sum(axis=1)/x.sum(axis=1)
s18,h18=score([18]); s20,h20=score([20])
r=pd.read_csv('zt.txt',sep='|',dtype=str,encoding='utf-8-sig'); r=r[r.GEOID_TRACT_20.str.startswith('06')&r.GEOID_ZCTA5_20.notna()]
t=pd.concat([pd.DataFrame([x['attributes'] for x in json.load(open(p,encoding='utf8'))['features']]) for p in glob.glob('nri_tr_*.json')])
m=r.merge(t,left_on='GEOID_TRACT_20',right_on='TRACTFIPS'); w=m.AREALAND_PART.astype(float)/m.AREALAND_TRACT_20.astype(float).replace(0,np.nan)
m['e']=m.WFIR_EALB*w; m['b']=m.BUILDVALUE*w; n=m.groupby('GEOID_ZCTA5_20')[['e','b']].sum(); fema=n.e/n.b
print('tracts matched',m.TRACTFIPS.nunique(),'of',t.TRACTFIPS.nunique())
def gini(p,l,e):
    o=np.argsort(p); ce=np.r_[0,np.cumsum(e[o])]/e.sum(); cl=np.r_[0,np.cumsum(l[o])]/l.sum(); return 1-2*np.trapezoid(cl,ce)
def cap(p,l,e,q=.1):
    o=np.argsort(-p); c=np.cumsum(e[o])/e.sum(); return l[o][c<=q].sum()/l.sum()
def run(nm,te,preds):
    x=te[(te.tiv>0)].copy()
    for k,v in preds.items(): x[k]=v.reindex(x.index)
    x=x.dropna(); l,e=x.loss.values,x.tiv.values
    print(f'\n{nm}: {len(x)} ZIPs, loss ${l.sum()/1e6:,.0f}M, top ZIP {l.max()/l.sum():.0%}, top 10 {np.sort(l)[-10:].sum()/l.sum():.0%}, cost per $1000 = {1000*l.sum()/e.sum():.3f}')
    for k in preds:
        p=x[k].values+rng.uniform(0,1e-12,len(x)); b=[]
        for _ in range(500):
            i=rng.integers(0,len(x),len(x)); b.append(gini(p[i],l[i],e[i]))
        print(f'  {k:34s} Gini={gini(p,l,e):.2f} [{np.percentile(b,5):.2f},{np.percentile(b,95):.2f}]  losses in riskiest 10% of insured value={cap(p,l,e):.0%}')
tr['lc']=tr.loss/tr.tiv; tr['pr']=tr['Earned Prem']/tr.tiv
print('2018 and 2020 score corr',s18.corr(s20),'FEMA vs score20',fema.corr(s20,method='spearman'))
run('TEST 2021-2023',te,{'insurer avg fire score 2020':s20,'insurer share high/extreme 2020':h20,'FEMA loss rate (Dec 2025)':fema,'past cat losses 2018-2020':tr.lc,'premium rate 2018-2020':tr.pr})
t2=g([19,20,21,22,23]); run('TEST 2019-2023',t2,{'insurer avg fire score 2018':s18,'insurer share high/extreme 2018':h18,'FEMA loss rate (Dec 2025)':fema})
al=g([18,19,20,21,22,23]); al['s']=s20; al=al.dropna()
al['band']=pd.cut(al.s,[-.01,.5,1,1.5,2,2.5,4]); q=al.groupby('band',observed=True).agg(z=('tiv','size'),tiv=('tiv','sum'),loss=('loss','sum'),prem=('Earned Prem','sum'))
q['loss_per_1000']=1000*q.loss/q.tiv; q['prem_per_1000']=1000*q.prem/q.tiv; q['cat_loss_ratio']=q.loss/q.prem; print(q.round(3).to_string())
ex=al.drop('95969'); q=ex.groupby('band',observed=True)[['tiv','loss']].sum(); print('without Paradise',(1000*q.loss/q.tiv).round(3).to_dict())
fp=d[d['Policy Type']=='FP']; print('FP by source/year',fp.groupby(['Source','Calendar Year'])[['Earned Prem','Earned Exp']].sum().round(0))
mod=n.join(a.groupby('ZIP Code')[['tiv','loss']].sum()/6,how='inner'); print('FEMA building EAL in matched ZIPs $M',mod.e.sum()/1e6,'observed avg annual insured cat fire+smoke A+C $M',mod.loss.sum()/1e6)
