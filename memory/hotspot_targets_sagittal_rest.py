import json, math
A={'alveolar':(36.9,48.0),'hard-pala':(43.75,46.4),'apex':(37.4,53.0),'blade':(39.7,50.2),'dorsum':(45.0,49.0),'lip':(32.8,52.8),'velum-rai':(49.7,48.2),'velum-low':(49.7,50.5),'pharynx':(50.1,56.1),'larynx':(50.4,73.0),'manner':(41.5,51.5),'airflow':(41.5,51.5),'tongue-sh':(39.7,50.2)}
PLACE={'p-pen':'bil','b-bin':'bil','m-man':'bil','w-wet':'bil','f-fan':'lab','v-van':'lab','th-thin':'den','dh-this':'den','t-ten':'alv','d-din':'alv','s-sip':'alv','z-zip':'alv','n-nun':'alv','l-light':'alv','ch-church':'post','j-judge':'post','sh-ship':'post','zh-vision':'post','r-red':'post','y-yes':'pal','k-cat':'vel','g-get':'vel','ng-sing':'vel','h-hat':'glo'}
PC={'bil':(32.8,52.8),'lab':(34.4,53.6),'den':(36.1,52.6),'alv':(36.9,48.0),'post':(39.5,46.9),'pal':(43.75,46.4),'vel':(49.2,48.3),'glo':(50.4,73.0)}
def target(card,h):
  if h['id']=='primary-constriction': return PC[PLACE[card]]
  for k,v in A.items():
    if h['id'].startswith(k): return v
  return None
