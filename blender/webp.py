# Convert baked PNG maps to WebP for the game: models/<name>_{base,normal}.webp at 2048, _orm at 1024.
import sys, os
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
for name in sys.argv[3:]:
    for k, size, q in (('base', 2048, 86), ('normal', 2048, 90), ('orm', 1024, 88)):
        im = Image.open(os.path.join(src, f'{name}_{k}.png')).convert('RGB')
        if im.size[0] != size:
            im = im.resize((size, size), Image.LANCZOS)
        im.save(os.path.join(dst, f'{name}_{k}.webp'), 'WEBP', quality=q, method=6)
