import pandas as pd,numpy as np,warnings; warnings.filterwarnings('ignore')
from sklearn.ensemble import HistGradientBoostingClassifier as H
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import OneHotEncoder
from sklearn.metrics import roc_auc_score,brier_score_loss
d=pd.read_csv('dins.csv',low_memory=False); d['yr']=pd.to_datetime(d.INCIDENTSTARTDATE,unit='ms').dt.year
d=d[(d.STRUCTURECATEGORY=='Single Residence')&(d.yr>=2019)&(d.DAMAGE!='Inaccessible')].copy(); d['y']=d.DAMAGE.str.startswith('Destroyed').astype(int)
C=['ROOFCONSTRUCTION','EAVES','VENTSCREEN','EXTERIORSIDING','WINDOWPANE','DECKPORCHELEVATED','FENCEATTACHEDTOSTRUCTURE']
X=d[C].replace({'Stucco/Brick/Cement':'Stucco Brick Cement'}).fillna('NULL').astype(str); bad=X.isin(['NULL','Unknown']).any(axis=1); yb=d.YEARBUILT.where(d.YEARBUILT.between(1800,2026))
la=d.INCIDENTNAME.isin(['Eaton','Palisades'])&(d.yr==2025); tr=(d.yr<=2024)
for nm,ok in [('all records',pd.Series(True,index=d.index)),('complete records',~bad)]:
    a,b=tr&ok,la&ok; e=OneHotEncoder(handle_unknown='ignore',sparse_output=False,min_frequency=30).fit(X[a]); med=yb[a].median()
    f=lambda m:np.c_[e.transform(X[m]),(yb[m].fillna(med)-1970)/30]
    for mn,M in [('logistic',LogisticRegression(max_iter=2000,C=.3)),('boosted trees',H(max_depth=4,max_iter=150,learning_rate=.06))]:
        p=M.fit(f(a),d.y[a]).predict_proba(f(b))[:,1]; y=d.y[b]
        print(nm,mn,'train',a.sum(),round(d.y[a].mean(),3),'test',b.sum(),'actual',round(y.mean(),3),'predicted',round(p.mean(),3),'AUC',round(roc_auc_score(y,p),3),'Brier',round(brier_score_loss(y,p),3),'| by fire',{n:(int((d.INCIDENTNAME[b]==n).sum()),round(roc_auc_score(y[d.INCIDENTNAME[b]==n],p[(d.INCIDENTNAME[b]==n).values]),3)) for n in ['Eaton','Palisades']})
print('destroyed with any unknown',bad[la&(d.y==1)].mean(),'survived with any unknown',bad[la&(d.y==0)].mean())
