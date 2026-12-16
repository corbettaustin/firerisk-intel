"""Download CAL FIRE perimeters since 1991 as WGS84 GeoJSON."""
import json,urllib.request,urllib.parse
P="https://services1.arcgis.com/jUJYIo9tSA7EHvfZ/arcgis/rest/services/California_Historic_Fire_Perimeters/FeatureServer/0/query"
F=[];last=-1
while True:
    q=urllib.parse.urlencode(dict(where=f"YEAR_>=1991 AND OBJECTID>{last}",outFields="OBJECTID,YEAR_,FIRE_NAME,GIS_ACRES,ALARM_DATE,CONT_DATE",outSR=4326,geometryPrecision=5,maxAllowableOffset=0.0002,orderByFields="OBJECTID",resultRecordCount=400,f="geojson"))
    r=json.load(urllib.request.urlopen(P+"?"+q,timeout=180)).get('features',[])
    if not r: break
    F+=r; last=max(x['properties']['OBJECTID'] for x in r)
F=[x for x in F if x.get('geometry')]
json.dump(dict(type='FeatureCollection',features=F),open('perims.geojson','w')); print(len(F))
