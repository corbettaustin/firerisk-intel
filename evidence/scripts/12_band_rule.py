"""Check the 1-5 band rule before the build. Bands are fixed shares of scored ZIPs, set without looking at losses."""
import pandas as pd,numpy as np,json,glob
d=pd.read_csv('cdi.csv',low_memory=False,dtype={'ZIP Code':str}); d.columns=[c.strip() for c in d.columns]
L=['Cat CovA Fire Losses','Cat CovC Fire Losses','Cat CovA Smoke Losses','Cat CovC Smoke Losses']
a=d[d['Policy Type'].isin(['HO','DO','DT'])&(d.Source=='All Companies')].copy()
a['tiv']=(a['Avg Cov A'].fillna(0)+a['Avg Cov C'].fillna(0))*a['Earned Exp']; a['loss']=a[L].sum(axis=1)
r=pd.read_csv('zt.txt',sep='|',dtype=str,encoding='utf-8-sig'); r=r[r.GEOID_TRACT_20.str.startswith('06')&r.GEOID_ZCTA5_20.notna()]
t=pd.concat([pd.DataFrame([x['attributes'] for x in json.load(open(p,encoding='utf8'))['features']]) for p in glob.glob('nri_tr_*.json')])
m=r.merge(t,left_on='GEOID_TRACT_20',right_on='TRACTFIPS'); w=m.AREALAND_PART.astype(float)/m.AREALAND_TRACT_20.astype(float).replace(0,np.nan)
m['e']=m.WFIR_EALB.fillna(0)*w; m['b']=m.BUILDVALUE*w; n=m.groupby('GEOID_ZCTA5_20')[['e','b']].sum(); n=n[n.b>0]; n['rate']=n.e/n.b
z=a.groupby('ZIP Code')[['tiv','loss','Earned Exp']].sum(); s=n.join(z[z.tiv>0],how='inner')
print('ZIPs in state file with insured value:',(z.tiv>0).sum(),'| scored:',len(s),"| can't score:",(z.tiv>0).sum()-len(s),'| zero FEMA rate:',(s.rate==0).sum())
print("insured value that can't be scored:",round(1-s.tiv.sum()/z.tiv.sum(),4))
cut=[0,.25,.50,.75,.90,1]; s['pct']=s.rate.rank(pct=True,method='average'); s['band']=pd.cut(s.pct,cut,labels=[1,2,3,4,5],include_lowest=True).astype(int)
print('rate cutoffs per $1,000:',[round(1000*s.rate[s.band==k].max(),4) for k in range(1,5)])
def tab(y,drop=()):
    g=a[a['Calendar Year'].isin(y)&~a['ZIP Code'].isin(drop)].groupby('ZIP Code')[['tiv','loss']].sum().join(s[['band']],how='inner'); q=g.groupby('band')[['tiv','loss']].sum(); return (1000*q.loss/q.tiv).round(3).tolist(),(q.loss/q.loss.sum()).round(3).tolist()
for nm,y in [('2018-23',range(18,24)),('2019-23',range(19,24)),('2021-23',range(21,24))]: print(nm,'loss per $1,000 and share of loss by band 1-5',*tab(y))
print('2018-23 without Paradise',*tab(range(18,24),['95969']))
top=z.loss.nlargest(10).index; bad=[]
for k in top:
    v=tab(range(18,24),[k])[0]; bad+= [] if all(x<=y for x,y in zip(v,v[1:])) else [(k,v)]
print('order breaks when one of the ten largest-loss ZIPs is dropped:',bad)
def wq(g,q):
    g=g.sort_values('tr'); c=g.b.cumsum()/g.b.sum(); return g.tr.values[min(np.searchsorted(c.values,q),len(g)-1)]
m=m[m.b>0].copy(); m['tr']=m.e/m.b; G=m[m.GEOID_ZCTA5_20.isin(s.index)].groupby('GEOID_ZCTA5_20'); lo=G.apply(lambda g:wq(g,.1),include_groups=False); hi=G.apply(lambda g:wq(g,.9),include_groups=False)
edge=np.sort(s.rate.values); b=lambda v:pd.cut(np.searchsorted(edge,v,side='right')/len(edge),cut,labels=[1,2,3,4,5],include_lowest=True).astype(int)
s['lo'],s['hi']=b(lo.reindex(s.index)),b(hi.reindex(s.index)); s['lo']=s[['lo','band']].min(axis=1); s['hi']=s[['hi','band']].max(axis=1)
print('band spread inside a ZIP (hi-lo):',(s.hi-s.lo).value_counts().sort_index().to_dict())
print(s.loc[['95969','90272','91001','94110'] ,['rate','pct','band','lo','hi']].round(5).to_string())
