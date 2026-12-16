import pandas as pd,numpy as np,json,urllib.request,urllib.parse,sys
B='https://imagery.geoplatform.gov/iipp/rest/services/Fire_Aviation/USFS_EDW_RMRS_WRC_%s/ImageServer/getSamples'
def samp(s,pts):
    out=[]
    for i in range(0,len(pts),100):
        q=urllib.parse.urlencode(dict(geometry=json.dumps(dict(points=pts[i:i+100],spatialReference=dict(wkid=4326))),geometryType='esriGeometryMultipoint',returnFirstValueOnly='true',f='json')).encode()
        j=json.load(urllib.request.urlopen(B%s,q,timeout=90)); v={x['locationId']:x['value'] for x in j['samples']}
        out+=[pd.to_numeric(v.get(k),errors='coerce') for k in range(len(pts[i:i+100]))]
    return np.array(out,float)
d=pd.read_csv('dins.csv',low_memory=False); d['yr']=pd.to_datetime(d.INCIDENTSTARTDATE,unit='ms').dt.year
d=d[d.STRUCTURECATEGORY.isin(['Single Residence','Multiple Residence'])&d.DAMAGE.str.startswith('Destroyed')]
for nm,s in [('2018-2020',d[d.yr.between(2018,2020)]),('2021-2022',d[d.yr.between(2021,2022)]),('2023-2025',d[d.yr>=2023])]:
    s=s.sample(min(1000,len(s)),random_state=0); p=s[['LONGITUDE','LATITUDE']].values.tolist()
    for lay in ['BurnProbability','RiskToPotentialStructures','ExposureType']:
        v=samp(lay,p); print(nm,lay,'n',len(v),'nan',np.isnan(v).sum(),'quantiles',np.nanpercentile(v,[10,25,50,75,90]),'share<=1',np.nanmean(v<=1).round(3),'share 0',np.nanmean(v==0).round(3))
