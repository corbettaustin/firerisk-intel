"""Do de-duplicated MODIS detections rank LATER insured losses by ZIP?
Features and windows were fixed before looking at results.
Run in the source-file folder: python 08_... <folder with raw modis csv files>"""
import sys,glob,os,json,numpy as np,pandas as pd,geopandas as gpd
raw=sys.argv[1]; rng=np.random.default_rng(0)
fs=[f for f in glob.glob(os.path.join(raw,'modis_*_United_States.csv')) if '(1)' not in f]
m=pd.concat([pd.read_csv(f) for f in fs]); m=m[(m.type==0)&m.latitude.between(32.3,42.2)&m.longitude.between(-124.7,-113.9)].drop_duplicates(['latitude','longitude','acq_date','acq_time','satellite'])
m['yr']=m.acq_date.str[:4].astype(int)
z=gpd.read_file('zip://zcta/z.zip'); c=[k for k in z if k.startswith('ZCTA5')][0]; z=z[z[c].str[:2].isin(['90','91','92','93','94','95','96'])][[c,'geometry']].rename(columns={c:'zip'}).to_crs(3310).reset_index(drop=True)
p=gpd.GeoDataFrame(m[['yr','frp']].reset_index(drop=True),geometry=gpd.points_from_xy(m.longitude,m.latitude),crs=4326).to_crs(3310)
b=z.copy(); b['geometry']=z.buffer(10000)
ins=gpd.sjoin(p,z,predicate='within')[['zip','yr','frp']]; near=gpd.sjoin(p,b,predicate='within')[['zip','yr','frp']]
A=z.set_index('zip').area/1e6; B=b.set_index('zip').area/1e6
print('CA-box detections',len(p),'inside a ZIP',len(ins),'ZIPs',len(z))
def feat(y0,y1):
    q=lambda t:t[t.yr.between(y0,y1)].groupby('zip')
    return pd.DataFrame({'detections per km2 in ZIP':q(ins).size().reindex(A.index).fillna(0)/A,'fire power per km2 in ZIP':q(ins).frp.sum().reindex(A.index).fillna(0)/A,'detections per km2 within 10 km':q(near).size().reindex(B.index).fillna(0)/B})
d=pd.read_csv('cdi.csv',low_memory=False,dtype={'ZIP Code':str}); d.columns=[x.strip() for x in d.columns]
L=['Cat CovA Fire Losses','Cat CovC Fire Losses','Cat CovA Smoke Losses','Cat CovC Smoke Losses']; P=d['Policy Type'].isin(['HO','DO','DT'])
a=d[P&(d.Source=='All Companies')].copy(); a['tiv']=(a['Avg Cov A'].fillna(0)+a['Avg Cov C'].fillna(0))*a['Earned Exp']; a['loss']=a[L].sum(axis=1)
f=d[P&(d.Source=='Fire Risk Scores')]; cn=['Count N','Count L','Count M','Count H','Count E']
def ins_score(y): x=f[f['Calendar Year']==y].groupby('ZIP Code')[cn].sum(); return (x*np.arange(5)).sum(axis=1)/x.sum(axis=1)
r=pd.read_csv('zt.txt',sep='|',dtype=str,encoding='utf-8-sig'); r=r[r.GEOID_TRACT_20.str.startswith('06')&r.GEOID_ZCTA5_20.notna()]
t=pd.concat([pd.DataFrame([x['attributes'] for x in json.load(open(q,encoding='utf8'))['features']]) for q in glob.glob('nri_tr_*.json')])
j=r.merge(t,left_on='GEOID_TRACT_20',right_on='TRACTFIPS'); w=j.AREALAND_PART.astype(float)/j.AREALAND_TRACT_20.astype(float).replace(0,np.nan)
j['e']=j.WFIR_EALB*w; j['b']=j.BUILDVALUE*w; n=j.groupby('GEOID_ZCTA5_20')[['e','b']].sum(); fema=n.e/n.b
def gini(p,l,e):
    o=np.argsort(p,kind='stable'); ce=np.r_[0,np.cumsum(e[o])]/e.sum(); cl=np.r_[0,np.cumsum(l[o])]/l.sum(); return 1-2*np.trapezoid(cl,ce)
for (y0,y1),ty,sy in [((2014,2018),range(19,24),18),((2014,2020),range(21,24),20)]:
    x=a[a['Calendar Year'].isin(ty)].groupby('ZIP Code')[['tiv','loss']].sum(); x=x[x.tiv>0].join(feat(y0,y1),how='inner'); x['FEMA loss rate']=fema; x['insurer avg fire score']=ins_score(sy); x=x.dropna()
    s=[k for k in x if k not in('tiv','loss')]; R=x[s].rank(pct=True)
    for k in s[:3]: x['FEMA + '+k]=(R['FEMA loss rate']+R[k])/2
    s=[k for k in x if k not in('tiv','loss')]; V={k:x[k].values+rng.uniform(0,1e-12,len(x)) for k in s}; l,e=x.loss.values,x.tiv.values
    I=[rng.integers(0,len(x),len(x)) for _ in range(1000)]; base=np.array([gini(V['FEMA loss rate'][i],l[i],e[i]) for i in I])
    print(f'\nDetections {y0}-{y1} -> insured losses 20{ty[0]}-20{ty[-1]}: {len(x)} ZIPs')
    for k in s:
        bs=np.array([gini(V[k][i],l[i],e[i]) for i in I]); df=bs-base
        print(f'  {k:46s} Gini={gini(V[k],l,e):.2f} [{np.percentile(bs,5):.2f},{np.percentile(bs,95):.2f}]  vs FEMA {gini(V[k],l,e)-gini(V["FEMA loss rate"],l,e):+.2f} [{np.percentile(df,5):+.2f},{np.percentile(df,95):+.2f}]')
