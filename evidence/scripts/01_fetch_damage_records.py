import json,sys,urllib.request,urllib.parse,csv,time
B="https://services1.arcgis.com/jUJYIo9tSA7EHvfZ/ArcGIS/rest/services/POSTFIRE_MASTER_DATA_SHARE/FeatureServer/0/query"
F="OBJECTID,DAMAGE,STRUCTURETYPE,STRUCTURECATEGORY,COUNTY,ZIPCODE,INCIDENTNAME,INCIDENTNUM,INCIDENTSTARTDATE,DEFENSIVEACTIONS,ROOFCONSTRUCTION,EAVES,VENTSCREEN,EXTERIORSIDING,WINDOWPANE,DECKPORCHONGRADE,DECKPORCHELEVATED,PATIOCOVERCARPORT,FENCEATTACHEDTOSTRUCTURE,PROPANETANKDISTANCE,UTILITYMISCSTRUCTUREDISTANCE,ASSESSEDIMPROVEDVALUE,YEARBUILT,LATITUDE,LONGITUDE".split(',')
last=-1;n=0
with open(sys.argv[1],'w',newline='',encoding='utf8') as fh:
    w=csv.DictWriter(fh,F); w.writeheader()
    while True:
        q=urllib.parse.urlencode(dict(where=f"OBJECTID>{last}",outFields=','.join(F),returnGeometry='false',orderByFields='OBJECTID',resultRecordCount=2000,f='json'))
        for a in range(4):
            try:
                j=json.load(urllib.request.urlopen(B+'?'+q,timeout=90)); assert 'features' in j,j; break
            except Exception as e:
                if a==3: raise
                time.sleep(3)
        r=[x['attributes'] for x in j['features']]
        if not r: break
        w.writerows(r); n+=len(r); last=max(x['OBJECTID'] for x in r)
print(n)
