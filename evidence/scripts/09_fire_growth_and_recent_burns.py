"""Tests of three research-backed ideas. Features, windows, and combinations fixed before seeing results.
 A. Event level: does peak daily growth (MODIS first-detection dates inside CAL FIRE perimeters) track homes destroyed better than final size?
 B. ZIP level: do fast-fire history, recent burns, or insured-home density improve the FEMA ranking of LATER insured losses?
Run in the source-file folder: python 09_... <folder with raw modis csv files>"""
import sys,glob,os,json,numpy as np,pandas as pd,geopandas as gpd,warnings; warnings.filterwarnings('ignore')
raw=sys.argv[1]; rng=np.random.default_rng(0)
fs=[f for f in glob.glob(os.path.join(raw,'modis_*_United_States.csv')) if '(1)' not in f]
m=pd.concat([pd.read_csv(f) for f in fs]); m=m[(m.type==0)&m.latitude.between(32.3,42.2)&m.longitude.between(-124.7,-113.9)]
m['date']=pd.to_datetime(m.acq_date); m=m.reset_index(drop=True)
g=gpd.GeoDataFrame(m[['date']],geometry=gpd.points_from_xy(m.longitude,m.latitude),crs=4326).to_crs(3310); g['yr']=g.date.dt.year
pf=gpd.read_file('perims.geojson').to_crs(3310); pf['geometry']=pf.geometry.buffer(0); pf=pf[~pf.is_empty]; assert abs((pf.area/4046.86).sum()/pf.GIS_ACRES.sum()-1)<.03,'perimeter areas do not match published acres'; pf['YEAR_']=pf.YEAR_.astype(int)
big=pf[(pf.YEAR_.between(2014,2024))&(pf.GIS_ACRES>=1000)].drop_duplicates(['YEAR_','FIRE_NAME','GIS_ACRES']).reset_index(drop=True); big['fid']=big.index; big['ha']=big.GIS_ACRES*0.4047
b=big[['fid','YEAR_','geometry']].copy(); b['geometry']=b.buffer(1000)
j=gpd.sjoin(g,b,predicate='within'); j=j[j.yr==j.YEAR_]
j['cx']=(j.geometry.x//1000).astype(int); j['cy']=(j.geometry.y//1000).astype(int)
first=j.groupby(['fid','cx','cy']).date.min().reset_index(); day=first.groupby(['fid','date']).size(); tot=first.groupby('fid').size()
big['cells']=big.fid.map(tot); big['growth']=big.fid.map(day.groupby('fid').max())/big.cells*big.ha
d=pd.read_csv('dins.csv',low_memory=False); d['yr']=pd.to_datetime(d.INCIDENTSTARTDATE,unit='ms').dt.year
d=d[d.DAMAGE.str.startswith('Destroyed')&d.STRUCTURECATEGORY.isin(['Single Residence','Multiple Residence'])]
h=gpd.GeoDataFrame(d[['yr']].reset_index(drop=True),geometry=gpd.points_from_xy(d.LONGITUDE,d.LATITUDE),crs=4326).to_crs(3310)
h2=gpd.sjoin(h,big[['fid','YEAR_','geometry']].assign(geometry=big.buffer(150)),predicate='within'); h2=h2[h2.yr==h2.YEAR_].drop_duplicates(['geometry'])
big['homes']=big.fid.map(h2.groupby('fid').size()).fillna(0); e=big[big.cells>=5]
print('A. Fires of 1,000+ acres, 2014-2024, with enough detections:',len(e),'| homes destroyed in them:',int(e.homes.sum()),'| no growth estimate:',int((big.cells.fillna(0)<5).sum()),'fires holding',int(big[big.cells.fillna(0)<5].homes.sum()),'homes')
fast=e.growth>2870; print('  fast fires (>2,870 ha in a day):',int(fast.sum()),f'= {fast.mean():.0%} of fires, {e.homes[fast].sum()/e.homes.sum():.0%} of homes, {e.ha[fast].sum()/e.ha.sum():.0%} of area')
n=int(fast.sum()); top=e.nlargest(n,'ha'); print(f'  same number of LARGEST fires: {top.homes.sum()/e.homes.sum():.0%} of homes')
k=max(1,round(len(e)*.1)); print(f'  top 10% by growth: {e.nlargest(k,"growth").homes.sum()/e.homes.sum():.0%} of homes; top 10% by size: {e.nlargest(k,"ha").homes.sum()/e.homes.sum():.0%}')
print('  Spearman with homes destroyed: growth',round(e.growth.corr(e.homes,method='spearman'),2),'size',round(e.ha.corr(e.homes,method='spearman'),2),'| growth vs size',round(e.growth.corr(e.ha,method='spearman'),2))
nc=e[~((e.YEAR_==2018)&e.FIRE_NAME.str.upper().str.startswith('CAMP'))]; k=round(len(nc)*.1); print(f'  without Camp: top 10% by growth {nc.nlargest(k,"growth").homes.sum()/nc.homes.sum():.0%}, by size {nc.nlargest(k,"ha").homes.sum()/nc.homes.sum():.0%}')
print(e.nlargest(10,'homes')[['FIRE_NAME','YEAR_','ha','growth','homes']].round(0).to_string(index=False))
# B
z=gpd.read_file('zip://zcta/z.zip'); c=[q for q in z if q.startswith('ZCTA5')][0]; z=z[z[c].str[:2].isin(['90','91','92','93','94','95','96'])][[c,'geometry']].rename(columns={c:'zip'}).to_crs(3310).reset_index(drop=True); z['geometry']=z.make_valid()
area=z.set_index('zip').area; zb=z.copy(); zb['geometry']=z.buffer(10000)
def burned(y0,y1):
    q=pf[pf.YEAR_.between(y0,y1)][['geometry']]; o=gpd.overlay(z,q,how='intersection',keep_geom_type=True).dissolve('zip'); return (o.area/area).reindex(area.index).fillna(0).clip(0,1)
def grow(y0,y1):
    q=e[e.YEAR_.between(y0,y1)][['growth','geometry']]; o=gpd.sjoin(zb,q,predicate='intersects'); return o.groupby('zip').growth.max().reindex(area.index).fillna(0),o[o.growth>2870].groupby('zip').size().reindex(area.index).fillna(0)
D=pd.read_csv('cdi.csv',low_memory=False,dtype={'ZIP Code':str}); D.columns=[x.strip() for x in D.columns]
L=['Cat CovA Fire Losses','Cat CovC Fire Losses','Cat CovA Smoke Losses','Cat CovC Smoke Losses']
a=D[D['Policy Type'].isin(['HO','DO','DT'])&(D.Source=='All Companies')].copy(); a['tiv']=(a['Avg Cov A'].fillna(0)+a['Avg Cov C'].fillna(0))*a['Earned Exp']; a['loss']=a[L].sum(axis=1)
r=pd.read_csv('zt.txt',sep='|',dtype=str,encoding='utf-8-sig'); r=r[r.GEOID_TRACT_20.str.startswith('06')&r.GEOID_ZCTA5_20.notna()]
t=pd.concat([pd.DataFrame([x['attributes'] for x in json.load(open(q,encoding='utf8'))['features']]) for q in glob.glob('nri_tr_*.json')])
J=r.merge(t,left_on='GEOID_TRACT_20',right_on='TRACTFIPS'); w=J.AREALAND_PART.astype(float)/J.AREALAND_TRACT_20.astype(float).replace(0,np.nan)
J['e']=J.WFIR_EALB*w; J['b']=J.BUILDVALUE*w; q=J.groupby('GEOID_ZCTA5_20')[['e','b']].sum(); fema=q.e/q.b
def gini(p,l,x):
    o=np.argsort(p,kind='stable'); return 1-2*np.trapezoid(np.r_[0,np.cumsum(l[o])]/l.sum(),np.r_[0,np.cumsum(x[o])]/x.sum())
for (y0,y1),ty in [((2014,2018),range(19,24)),((2014,2020),range(21,24))]:
    x=a[a['Calendar Year'].isin(ty)].groupby('ZIP Code')[['tiv','loss']].sum(); x=x[x.tiv>0]; x=x[x.index.isin(area.index)]
    x['FEMA loss rate']=fema; gm,gc=grow(y0,y1); br=burned(y1-9,y1); x=x.dropna()
    pre=a[a['Calendar Year']==(18 if y1==2018 else 20)].groupby('ZIP Code')['Earned Exp'].sum(); dens=(pre/(area/1e6)).reindex(x.index).fillna(0)
    R=lambda s:s.rank(pct=True); f0=R(x['FEMA loss rate'])
    x['fastest nearby fire, past years']=gm.reindex(x.index); x['FEMA + fastest nearby fire']=(f0+R(gm.reindex(x.index)))/2
    x['FEMA + count of fast fires nearby']=(f0+R(gc.reindex(x.index)))/2
    x['FEMA x share NOT burned in 10 years']=x['FEMA loss rate']*(1-br.reindex(x.index))
    x['FEMA + insured-home density']=(f0+R(dens))/2
    s=[u for u in x if u not in('tiv','loss')]; V={u:x[u].values*(1+rng.uniform(0,1e-9,len(x)))+rng.uniform(0,1e-15,len(x)) for u in s}; l,ex=x.loss.values,x.tiv.values
    I=[rng.integers(0,len(x),len(x)) for _ in range(1000)]; B0=np.array([gini(V[s[0]][i],l[i],ex[i]) for i in I])
    print(f'\nB. History {y0}-{y1} -> insured losses 20{ty[0]}-20{ty[-1]}: {len(x)} ZIPs; ZIPs with over 10% burned in prior 10 years: {(br.reindex(x.index)>.1).sum()}, holding {l[(br.reindex(x.index)>.1).values].sum()/l.sum():.0%} of later losses')
    for u in s:
        bs=np.array([gini(V[u][i],l[i],ex[i]) for i in I]); df=bs-B0; print(f'  {u:38s} Gini={gini(V[u],l,ex):.2f}  vs FEMA {gini(V[u],l,ex)-gini(V[s[0]],l,ex):+.3f} [{np.percentile(df,5):+.3f},{np.percentile(df,95):+.3f}]')
