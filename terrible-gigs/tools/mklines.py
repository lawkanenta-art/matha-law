import re,json,subprocess
from lines import L
from concurrent.futures import ThreadPoolExecutor
d=lambda k:float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f'www/v/{k}.mp3']))
N={'mae':'Dot','finch':'Client','toby':'Nigel','hush':'Monster','pa':'GigGhoul'}
with ThreadPoolExecutor(4) as x: D=list(x.map(d,L))
W={'a':('Mr Crumb','Gerald'),'b':('Mr Dullard','Kevin'),'c':('','Brenda')};nm=lambda k,v:W[k[0]][v=='hush'] if k[0] in W and v in('finch','hush') else N[v]
o={k:[nm(k,v),f,re.sub(r'\s+',' ',re.sub(r'\[.*?\]','',t)).strip(),round(q,2)] for (k,(v,f,t)),q in zip(L.items(),D)}
json.dump(o,open('src/lines.json','w'),ensure_ascii=False,indent=0);print(len(o),round(sum(v[3] for v in o.values())))
