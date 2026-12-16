import json,sys,pandas as pd,numpy as np
W=sys.argv[1]+'/v1_evidence/'
def rows(o):
    if isinstance(o,list): return o
    return max((rows(v) for v in o.values() if isinstance(v,(list,dict))),key=len,default=[])
pf=pd.DataFrame(rows(json.load(open(W+'underwriting_premium-factors.json',encoding='utf8')))); cc=pd.DataFrame(rows(json.load(open(W+'wildfire_california-counties.json',encoding='utf8'))))
print(pf.columns.tolist(),len(pf)); print(cc.columns.tolist(),len(cc))
d=pd.read_csv('cdi.csv',low_memory=False); d.columns=[c.strip() for c in d.columns]
a=d[d['Policy Type'].isin(['HO','DO','DT'])&(d.Source=='All Companies')].copy()
L=['Cat CovA Fire Losses','Cat CovC Fire Losses','Cat CovA Smoke Losses','Cat CovC Smoke Losses']
a['tiv']=(a['Avg Cov A'].fillna(0)+a['Avg Cov C'].fillna(0))*a['Earned Exp']; a['loss']=a[L].sum(axis=1); a['County']=a.County.str.strip()
g=a.groupby('County')[['tiv','loss']].sum(); g['lc']=1000*g.loss/g.tiv
f=pd.DataFrame([x['attributes'] for x in json.load(open('nri_ca.json',encoding='utf8'))['features']]).set_index('COUNTY'); g['fema']=f.WFIR_EALB/f.BUILDVALUE
for nm,df in [('pf',pf),('cc',cc)]:
    c=[k for k in df if 'county' in k.lower() or k=='name'][0]; x=df.copy(); x['k']=x[c].astype(str).str.replace(' County','').str.strip(); x=x.set_index('k').join(g,how='inner')
    print(nm,'matched',len(x)); 
    for k in x.select_dtypes('number').columns.difference(['tiv','loss','lc']): print('  ',k,'Spearman vs insured loss cost',round(x[k].corr(x.lc,method='spearman'),2))
