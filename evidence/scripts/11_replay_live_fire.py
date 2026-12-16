"""Replay FEDS 2018-2021 as if live. Rules are in REPLAY_PROTOCOL.md."""
import numpy as np,pandas as pd,geopandas as gpd,warnings; warnings.filterwarnings('ignore')
H=pd.Timedelta(hours=1)
f=gpd.read_file('feds.geojson').to_crs(3310); f['t']=pd.to_datetime(f.t)+1.5*H; f['geometry']=f.geometry.simplify(30).buffer(0); f['ha']=f.farea*100
f=f.sort_values(['fireid','t']).reset_index(drop=True); f['sid']=f.index
# FEDS reuses some fire IDs in later years. A gap of more than 20 days starts a new fire.
f['fireid']=f.fireid+'_'+((f.t-f.groupby('fireid').t.shift())>pd.Timedelta(days=20)).groupby(f.fireid).cumsum().astype(str); g=f.groupby('fireid')
f['inc']=(f.ha-g.ha.shift().fillna(0)).clip(lower=0); f['prev']=g.t.shift()
p1=f.inc.where(f.prev.isna()|((f.t-f.prev)<=12*H),f.inc); two=p1+g.inc.shift().where((f.t-f.prev)<=12*H).fillna(0); f['two']=two
d=pd.read_csv('dins.csv',low_memory=False); d['start']=pd.to_datetime(d.INCIDENTSTARTDATE,unit='ms').dt.normalize()
d=d[d.DAMAGE.str.startswith('Destroyed')&d.STRUCTURECATEGORY.isin(['Single Residence','Multiple Residence'])&d.start.dt.year.between(2018,2021)].reset_index(drop=True); d['hid']=d.index
h=gpd.GeoDataFrame(d[['hid','start','INCIDENTNAME']],geometry=gpd.points_from_xy(d.LONGITUDE,d.LATITUDE),crs=4326).to_crs(3310)
z=gpd.read_file('zip://zcta/z.zip'); c=[q for q in z if q.startswith('ZCTA5')][0]; z=z[z[c].str[:2].isin(['90','91','92','93','94','95','96'])][[c,'geometry']].rename(columns={c:'zip'}).to_crs(3310).reset_index(drop=True); z['geometry']=z.buffer(0)
h=gpd.sjoin_nearest(h,z,how='left',max_distance=2000).drop(columns='index_right').drop_duplicates('hid')
j=gpd.sjoin(h,f[['sid','fireid','t','prev','geometry']],predicate='dwithin',distance=500); j=j[(j.t>=j.start-12*H)&(j.t<=j.start+pd.Timedelta(days=90))]
b=j.sort_values('t').drop_duplicates('hid').copy(); b['open']=b.prev.where(b.prev.notna(),b.t-12*H).clip(lower=b.t-12*H)
print('Homes destroyed 2018-2021:',len(h),'| matched to a satellite perimeter:',len(b),f'({len(b)/len(h):.0%}) | fires:',b.fireid.nunique(),'of',f.fireid.nunique(),'in the archive')
first=b.prev.isna()|(b.t==b.fireid.map(g.t.min())); print(f"Homes already inside the fire's FIRST satellite record: {first.mean():.0%}")
pairs={k:gpd.sjoin(f[['sid','fireid','t','geometry']],z,predicate='dwithin',distance=k)[['sid','fireid','t','zip']] for k in (4000,10000)}
lasthome=b.groupby('fireid').t.max()
# FEDS can merge neighbouring fires. Peak growth is taken up to the last pass that covered a destroyed home.
w=f[f.t<=f.fireid.map(lasthome).fillna(pd.Timestamp.max)]; peak=w.loc[w.groupby('fireid').inc.idxmax()].set_index('fireid').t; homes=b.groupby('fireid').size()
def run(name,flag,dist,delay,show=False):
    fl=f[flag]; ff=fl.groupby('fireid').t.min(); dest=homes.index
    lead=(peak.reindex(dest)-(ff.reindex(dest)+delay*H))/H; ok=(lead>=6).mean(); fa=(~ff.index.isin(dest)).mean()
    q=pairs[dist]; q=q[q.sid.isin(fl.sid)]; za=q.groupby('zip').apply(lambda t:np.sort(t.t.values)); x=b.copy()
    def hit(zp,lo,hi):
        a=za.get(zp); 
        if a is None: return False
        v=a+np.timedelta64(int(delay*60),'m'); return bool(((v<=np.datetime64(hi))&(v>=np.datetime64(lo))).any())
    x['warn']=[hit(zp,o-pd.Timedelta(days=14),o) for zp,o in zip(x.zip,x.open)]; x['poss']=[hit(zp,o-pd.Timedelta(days=14),t) for zp,o,t in zip(x.zip,x.open,x.t)]
    fz=q.drop_duplicates(['fireid','zip']); hz=set(zip(b.fireid,b.zip)); zfa=np.mean([(a,c) not in hz for a,c in zip(fz.fireid,fz.zip)])
    print(f'{name:34s} {dist//1000:>2}km {delay}h | fires flagged 6h+ before peak {ok:4.0%}, ever {ff.reindex(dest).notna().mean():4.0%} | flagged fires with no homes lost {fa:4.0%} ({len(ff)}) | homes warned {x.warn.mean():4.0%}, possibly {x.poss.mean():4.0%} | ZIP flags with no loss {zfa:4.0%} ({len(fz)})')
    if show:
        big=b.fireid.value_counts().index[:15]; nm=b.groupby('fireid').INCIDENTNAME.agg(lambda s:s.mode()[0]); r=x.groupby('fireid').agg(homes=('hid','size'),warned=('warn','mean'),possible=('poss','mean'))
        o=pd.DataFrame({'name':nm,'first_record':f.groupby('fireid').t.min(),'first_flag':ff,'peak':peak,'homes':r.homes,'warned':r.warned.round(2),'possible':r.possible.round(2),'in_first_record':first.groupby(b.fireid).mean().round(2)}).loc[big]; print(o.to_string(index=False))
        nc=x[x.INCIDENTNAME!='Camp']; print(f'Without the Camp Fire: homes warned {nc.warn.mean():.0%}, possibly {nc.poss.mean():.0%} (of {len(nc)})'); m=r; print(f'Average across {len(m)} fires, each counted once: warned {m.warned.mean():.0%}, possibly {m.possible.mean():.0%}')
    return x
P=lambda s:(f.inc>=1435*s)|(f.two>=2870*s)
print('\nPRIMARY RULE'); run('fast growth',P(1),4000,7,True); run('fast growth',P(1),4000,4)
print('\nSENSITIVITY (not used for the verdict)')
for n,s in [('half threshold',P(.5)),('quarter threshold',P(.25)),('any tracked fire',f.inc>=0)]:
    for k in (4000,10000): run(n,s,k,7)
run('fast growth',P(1),10000,7); run('any tracked fire',f.inc>=0,10000,4)
f.drop(columns='geometry').to_pickle('feds_steps.pkl'); b.drop(columns='geometry').to_pickle('homes_steps.pkl')
