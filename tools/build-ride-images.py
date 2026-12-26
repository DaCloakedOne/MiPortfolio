"""Makes the web-sized project images used by the ride (index.html).
Run from the repository root after adding or changing project images:
    pip install pillow && python3 tools/build-ride-images.py
Output: assets/ride/img/<slug>.webp (billboard thumbnail) and <slug>-1.webp, -2.webp ... (carousel)."""
from PIL import Image, ImageOps
from concurrent.futures import ProcessPoolExecutor
A = 'assets/img/'; P = A + 'portfolio/'; OUT = 'assets/ride/img/'
SETS = {
 'miflight':   (P+'MiFlight Folio.jpg',      [A+f'MiFlightFolio/{i}.jpg' for i in (1,2,3,4,5)]),
 'mipeaks':    (P+'MiPeaks Calendar.jpg',    [A+f'MiPeaks Calendar/{i}.jpg' for i in (1,2,3,4,5)]),
 'globetrotter':(P+'Globtrotter.jpg',        [A+'QR designer task/'+f for f in ('1.jpg','2.png','4.png','3.jpg','5.jpg')]),
 'cockpit':    (P+'Mirevenue Cockpit.jpg',   [A+f'MiCockpit/{i}.jpg' for i in (6,1,2,3,4,5)]),
 'outlier':    (P+'Outlier FInder.jpg',      [A+'Outlier Finder/'+f for f in ('1.jpg','2.jpg','3.jpg','4.png','5.jpg')]),
 'fuji':       (P+'Mt Fuji.jpg',             [A+f'Mt Fuji/{i}.jpg' for i in (1,2,3,4,5)]),
 'gib-ux':     (P+'UX research.jpg',         [P+'UX research.jpg']),
 'ptp':        (P+'PTP.jpg',                 [P+'PTP.jpg', A+'PTP/1.jpg']),
 'gib-pack':   (A+'GIB pack/4.jpg',          [A+f'GIB pack/{i}.jpg' for i in (3,4,2,1,5)]),
 'bakra':      (P+'bakra eid gift.jpg',      [A+'bakra/'+f for f in ('6.jpg','1.PNG','2.jpg','3.PNG','4.PNG','5.jpg')]),
 'pasta':      (P+'Packaging design.jpg',    [A+f'Yo Pasta/{i}.jpg' for i in (1,2,3,4)]),
 'qurtuba':    (P+'Qurtuba logo.jpg',        [A+f'Qurtuba logo/{i}.jpg' for i in (3,1,2,4,5,6)]),
 'qockpit':    (A+'Cockpit logo/6.PNG',      [A+'Cockpit logo/'+f for f in ('7.PNG','6.PNG','5.JPG','4.JPG','3.JPG','2.JPG','1.JPG')]),
 'rebrand':    (A+'iconography/1.JPG',       [A+f'iconography/{i}.JPG' for i in (1,2,3,4,5,6)]),
 'sins':       (A+'photography 1/8.JPG',     [A+'photography 1/'+f for f in ('8.JPG','1.jpg','2.jpg','3.jpg','4.JPG','5.JPG','6.jpg','7.jpg')]),
}
def load(f):
    im = ImageOps.exif_transpose(Image.open(f))
    if im.mode in ('RGBA','LA','P'):
        im = im.convert('RGBA'); bg = Image.new('RGBA', im.size, 'white'); im = Image.alpha_composite(bg, im)
    return im.convert('RGB')
def job(a):
    kind, src, out = a
    im = load(src)
    if kind == 'thumb':
        im = ImageOps.fit(im, (900, 900), Image.LANCZOS, centering=(.5, .45))
    else:
        im.thumbnail((1600, 1100), Image.LANCZOS)
    im.save(OUT + out, quality=82, method=6)
if __name__ == '__main__':
    jobs = []
    for s, (t, imgs) in SETS.items():
        jobs.append(('thumb', t, s + '.webp'))
        jobs += [('slide', f, f'{s}-{i}.webp') for i, f in enumerate(imgs, 1)]
    with ProcessPoolExecutor() as ex: list(ex.map(job, jobs))
    print(len(jobs), 'images')
