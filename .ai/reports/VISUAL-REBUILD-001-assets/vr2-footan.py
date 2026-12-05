import json,sys,math
log=json.load(open(sys.argv[1])); CONTACT=float(sys.argv[2]) if len(sys.argv)>2 else 0.03
seg='pre'; S={}
prev=None
for e in log:
  if 'mark' in e: seg=e['mark']; prev=None; continue
  d=S.setdefault(seg,{'n':0,'body':0,'contact':{'L':0,'R':0},'slip':{'L':0,'R':0},'slipmax':{'L':0,'R':0},'nocontact':0,'float':[]})
  d['n']+=1
  if prev:
    d['body']+=math.hypot(e['px']-prev['px'],e['pz']-prev['pz'])
    any_c=False
    for f in 'LR':
      a,b=prev[f],e[f]
      if a[2]<CONTACT and b[2]<CONTACT:
        any_c=True
        dd=b[3] if len(b)>3 else math.hypot(b[0]-a[0],b[1]-a[1]);  # 新しい計測: 地面に近い頂点ごとの移動の最小
        d["contact"][f]+=1; d['slip'][f]+=dd; d['slipmax'][f]=max(d['slipmax'][f],dd*60)
    if not any_c and e['grounded']: d['nocontact']+=1
    d['float'].append(min(e['L'][2],e['R'][2]))
  prev=e
print(f"{'segment':8s} {'sec':>5s} {'body m/s':>8s} {'contact% L/R':>13s} {'slip m/s L/R(mean)':>20s} {'slip% of body':>13s} {'max slip L/R':>13s} {'grounded no-contact%':>8s} {'lowest sole y range':>18s}")
for k,d in S.items():
  sec=d['n']/60; bs=d['body']/sec if sec else 0
  cl=d['contact']['L']; cr=d['contact']['R']
  sl=d['slip']['L']/(cl/60) if cl else 0; sr=d['slip']['R']/(cr/60) if cr else 0
  pct=((d['slip']['L']+d['slip']['R'])/((cl+cr)/60))/bs*100 if bs>0.05 and (cl+cr) else float('nan')
  fl=d['float']
  print(f"{k:8s} {sec:5.2f} {bs:8.2f} {100*cl/d['n']:6.0f}/{100*cr/d['n']:<5.0f} {sl:9.2f}/{sr:<9.2f} {pct:13.0f} {d['slipmax']['L']:6.2f}/{d['slipmax']['R']:<6.2f} {100*d['nocontact']/d['n']:8.0f} {min(fl):+.3f}..{max(fl):+.3f}")
