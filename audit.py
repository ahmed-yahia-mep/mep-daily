# -*- coding: utf-8 -*-
import json,sys,re,collections
def load(path):
    return json.load(open(path,encoding='utf-8'))['items']
JUNK=re.compile(r'(أي قيمة|أي عمق|أي مسافة|بدون تصنيف|مفيش|لا توجد|صفر|دايماً|دايمًا|مش مهم|غير معرّف|غير فعّال|بيجمّد|مستحيل|بدون ميل|بدون تحكم)')
def audit(items, verbose=False):
    tot=len(items); longest=0; junk=0; strict=0; twice=0
    per=collections.Counter(); perhit=collections.Counter()
    junkids=[]; longids=[]; twiceids=[]
    for it in items:
        o=it['o']; a=it['a']; L=[len(x) for x in o]
        per[it['topic']]+=1
        if L[a]==max(L) and L.count(max(L))==1:
            longest+=1; perhit[it['topic']]+=1; longids.append(it['id'])
        if any(JUNK.search(x) for x in o):
            junk+=1; junkids.append(it['id'])
        others=[L[k] for k in range(len(o)) if k!=a]
        if others and L[a]>max(others): strict+=1
        if others and L[a]>=2*(sum(others)/len(others)): twice+=1; twiceids.append(it['id'])
    print('items',tot,'pick-longest %.1f%%'%(100*longest/tot),'strict-longest',strict,'2x-mean',twice,'junk',junk)
    for t,c in per.most_common():
        print('  %-18s %3d/%3d = %5.1f%%'%(t,perhit[t],c,100*perhit[t]/c))
    if verbose:
        print('JUNK:',junkids)
    return {'longids':longids,'junkids':junkids,'twiceids':twiceids}
if __name__=='__main__':
    audit(load(sys.argv[1]), verbose=True)
