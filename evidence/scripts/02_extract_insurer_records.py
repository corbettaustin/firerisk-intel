import zipfile,io
import xml.etree.ElementTree as ET
import pandas as pd
z=zipfile.ZipFile('cdi_loss.xlsx'); ns='{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
d=ET.fromstring(z.read('xl/pivotCache/pivotCacheDefinition1.xml'))
names=[];shared=[]
for f in d.find(ns+'cacheFields'):
    names.append(f.get('name').strip()); s=f.find(ns+'sharedItems')
    shared.append([c.get('v') for c in s] if s is not None else [])
rows=[]
for ev,e in ET.iterparse(io.BytesIO(z.read('xl/pivotCache/pivotCacheRecords1.xml'))):
    if e.tag==ns+'r':
        rows.append([shared[i][int(c.get('v'))] if c.tag==ns+'x' else c.get('v') for i,c in enumerate(e)]); e.clear()
df=pd.DataFrame(rows,columns=names); df.to_csv('cdi.csv',index=False); print(df.shape); print(df.head(3).T)
