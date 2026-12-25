import concurrent.futures, functools, pathlib, urllib.request, json, hashlib, time, sys
m=json.load(urllib.request.urlopen('https://pypi.org/pypi/bpy/4.5.3/json', timeout=20))
k=next(x for x in m['urls'] if x['filename'].endswith('win_amd64.whl'))
url=k['url']; n=k['size']; size=4194304
print(k['filename'], flush=True)
folder=pathlib.Path(__file__).resolve().parent/'.wheel'; folder.mkdir(parents=True,exist_ok=True)
def part(i):
    start=i*size; end=min(n-1,start+size-1)
    file=folder/str(i)
    if file.exists() and file.stat().st_size==end-start+1: return file
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url,headers={'Range':f'bytes={start}-{end}'}),timeout=33) as f:
                if f.status!=206: raise ValueError(f.status)
                data=f.read();assert len(data)==end-start+1
                file.write_bytes(data)
            print(i,flush=True)
            return file
        except Exception as e:
            print('Retry',i,e,flush=True);time.sleep(1)
    raise RuntimeError(i)
with concurrent.futures.ThreadPoolExecutor(10) as pool:
    files=list(pool.map(part,range((n+size-1)//size)))
with (folder/k['filename']).open('wb') as f:
    sh=hashlib.sha256()
    for p in files:
        data=p.read_bytes(); sh.update(data); f.write(data)
if sh.hexdigest()!=k['digests']['sha256']: raise RuntimeError('PyPI wheel checksum mismatch')
