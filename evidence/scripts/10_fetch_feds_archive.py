"""Download the FEDS large-fire perimeter archive for California, 2018-2021, in 5-day windows.
Page size halves when the server fails on a large response."""
import json,urllib.request,urllib.parse,time,datetime as dt
from concurrent.futures import ThreadPoolExecutor
A="https://openveda.cloud/api/features/collections/public.eis_fire_lf_perimeter_archive/items"
def get(a,b):
    out=[];o=0;lim=200
    while True:
        q=urllib.parse.urlencode(dict(bbox="-124.6,32.4,-114.1,42.1",datetime=f"{a}T00:00:00Z/{b}T23:59:59Z",limit=lim,offset=o,sortby="ogc_fid",f="geojson"))
        try: d=json.load(urllib.request.urlopen(A+"?"+q,timeout=300))
        except Exception as e:
            lim=max(1,lim//2); time.sleep(1); get.err=get.err+1
            if get.err>400: raise
            continue
        r=d.get('features',[]); out+=r; o+=len(r)
        if not r or o>=d['numberMatched']: break
    assert len(out)==d['numberMatched'],(a,len(out),d['numberMatched'])
    return out
get.err=0
w=[];s=dt.date(2018,1,1)
while s<=dt.date(2021,12,31):
    e=min(s+dt.timedelta(days=4),dt.date(s.year,12,31)); w.append((s,e)); s=e+dt.timedelta(days=1)
with ThreadPoolExecutor(4) as ex: R=list(ex.map(lambda t:get(*t),w))
F={x['properties']['ogc_fid']:x for r in R for x in r}
json.dump(dict(type='FeatureCollection',features=list(F.values())),open('feds.geojson','w')); print('total',len(F),'server retries',get.err)
