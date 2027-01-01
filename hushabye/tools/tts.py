import json,subprocess,sys,os,re,time
from concurrent.futures import ThreadPoolExecutor
from lines import V,L
def go(k):
  v,p,t=L[k];o=f'raw/{k}.mp3'
  if os.path.exists(o):return k+' have'
  for a in range(6):
    b=json.dumps({'text':t,'reference_id':V[v],'format':'mp3','mp3_bitrate':128,'normalize':True,'temperature':.7,'top_p':.8})
    r=subprocess.run(['curl','-s','-m','90','-o',f'tmp/{k}.part','-w','%{http_code}','https://api.fish.audio/v1/tts','-H','content-type: application/json','-H','model: s2.1-pro-free','-d',b],capture_output=True,text=True).stdout
    if r=='200': os.replace(f'tmp/{k}.part',o);return k+' ok'
    e=open(f'tmp/{k}.part','rb').read(160) if os.path.exists(f'tmp/{k}.part') else b'';time.sleep(3+4*a)
  return f'{k} FAIL {r} {e}'
with ThreadPoolExecutor(4) as x:
  for r in x.map(go,sys.argv[1:] or L): 
    if 'ok' not in r and 'have' not in r: print(r)
