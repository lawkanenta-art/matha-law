import re,json,subprocess
from lines import L
from concurrent.futures import ThreadPoolExecutor
d=lambda k:float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f'www/v/{k}.mp3']))
N={'mae':'Mae','finch':'Finch','toby':'Toby','hush':'Hushabye','pa':'Announcer'}
with ThreadPoolExecutor(4) as x: D=list(x.map(d,L))
o={k:[N[v],f,re.sub(r'\s+',' ',re.sub(r'\[.*?\]','',t)).strip(),round(q,2)] for (k,(v,f,t)),q in zip(L.items(),D)}
json.dump(o,open('src/lines.json','w'),ensure_ascii=False,indent=0);print({k:v[3] for k,v in o.items()})
