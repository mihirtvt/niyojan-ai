# Downloads the CC0 Poly Haven assets the renders use (1k textures, 2k sky, one tree) into ./assets.
import json, os, sys, urllib.request
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'assets')
UA = {'User-Agent': 'asset-fetch'}
def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120).read()
def save(url, name):
    path = os.path.join(D, name)
    if not os.path.exists(path):
        open(path, 'wb').write(get(url))
    return path
TEX = ['asphalt_02', 'concrete_pavement', 'leafy_grass', 'wood_floor_deck', 'laminate_floor_02', 'terrazzo_tiles', 'grey_plaster', 'anti_skid_tiles']
for t in TEX:
    f = json.loads(get(f'https://api.polyhaven.com/files/{t}'))
    for m, key in [('Diffuse', 'diff'), ('Rough', 'rough'), ('nor_gl', 'nor')]:
        save(f[m]['1k']['jpg']['url'], f'{t}_{key}.jpg')
h = json.loads(get('https://api.polyhaven.com/files/kloofendal_48d_partly_cloudy_puresky'))
save(h['hdri']['2k']['hdr']['url'], 'sky_day.hdr')
m = json.loads(get('https://api.polyhaven.com/files/jacaranda_tree'))['gltf']['1k']['gltf']
save(m['url'], 'jacaranda_tree.gltf')
for rel, info in m['include'].items():
    os.makedirs(os.path.join(D, os.path.dirname(rel)), exist_ok=True)
    save(info['url'], rel)
print('ok', len(os.listdir(D)))
