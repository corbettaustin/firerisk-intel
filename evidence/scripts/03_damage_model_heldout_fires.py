import pandas as pd,numpy as np,warnings; warnings.filterwarnings('ignore')
from sklearn.ensemble import HistGradientBoostingClassifier as H
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import OneHotEncoder
from sklearn.pipeline import make_pipeline
from sklearn.model_selection import GroupKFold,StratifiedKFold,cross_val_predict
from sklearn.metrics import roc_auc_score,brier_score_loss
d=pd.read_csv('dins.csv',low_memory=False)
d['yr']=pd.to_datetime(d.INCIDENTSTARTDATE,unit='ms').dt.year
d=d[d.STRUCTURECATEGORY.isin(['Single Residence','Multiple Residence'])&(d.yr>=2018)&(d.DAMAGE!='Inaccessible')].copy()
d['y']=d.DAMAGE.str.startswith('Destroyed').astype(int); d['fire']=d.INCIDENTNAME.astype(str)+'_'+d.yr.astype(str)
C=['ROOFCONSTRUCTION','EAVES','VENTSCREEN','EXTERIORSIDING','WINDOWPANE','DECKPORCHELEVATED','DECKPORCHONGRADE','PATIOCOVERCARPORT','FENCEATTACHEDTOSTRUCTURE']
full=d[C].notna().all(axis=1)
X=d[C].fillna('NULL').astype(str); miss=X.isin(['NULL','Unknown']).astype(int)
yb=d.YEARBUILT.where(d.YEARBUILT.between(1800,2026))
def enc(X): return OneHotEncoder(handle_unknown='ignore',sparse_output=False,min_frequency=30).fit_transform(X)
def ev(name,M,m):
    y=d.y[m].values;g=d.fire[m].values
    for nm,cv,gr in [('random 5-fold',StratifiedKFold(5,shuffle=True,random_state=0),None),('held-out fires',GroupKFold(5),g)]:
        p=cross_val_predict(H(max_depth=5,max_iter=150,learning_rate=.08),M[m.values],y,cv=cv,groups=gr,method='predict_proba')[:,1]
        wf=pd.DataFrame(dict(y=y,p=p,g=g)).groupby('g').apply(lambda t: pd.Series(dict(n=len(t),a=roc_auc_score(t.y,t.p) if t.y.nunique()>1 and len(t)>=200 else np.nan))).dropna()
        print(f"{name:42s} {nm:15s} n={m.sum()} AUC={roc_auc_score(y,p):.3f} Brier={brier_score_loss(y,p):.3f} (base {y.mean()*(1-y.mean()):.3f}) | within-fire AUC median={wf.a.median():.3f} over {len(wf)} fires")
al=pd.Series(True,index=d.index)
print('fires',d.fire.nunique(),'base rate',d.y.mean())
ev('only whether fields are blank/unknown',miss.values.astype(float),al)
ev('building features',enc(X),al)
ev('building + year built',np.c_[enc(X),yb.values],al)
cl=(miss.sum(axis=1)==0); print('complete records',cl.sum(),d.y[cl].mean(),'fires',d.fire[cl].nunique())
ev('complete records only, + year built',np.c_[enc(X),yb.values],cl)
ev('location only (lat/lon)',d[['LATITUDE','LONGITUDE']].values,al)
print(pd.crosstab(d.yr,d.EXTERIORSIDING.fillna('NULL'),normalize='index').round(2).to_string())
