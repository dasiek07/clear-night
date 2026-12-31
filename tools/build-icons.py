# Draws the app icons: a D made of a stem and a crescent Moon, with a star inside. Needs Google Chrome.
# python tools/build-icons.py <an empty folder for temporary files>
import os, subprocess, sys
TMP = os.path.abspath(sys.argv[1]); ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); CHROME = r'C:\Program Files\Google\Chrome\Application\chrome.exe'
D = 'M14 8a3 3 0 0 1 3-3h4C42 5 54 16.500 54 32S42 59 21 59h-4a3 3 0 0 1-3-3zM20 9.500v45C33 51 40.500 43 40.500 32S33 13 20 9.500z'
STAR = 'M30.200 24Q31.100 31.100 38.200 32Q31.100 32.900 30.200 40Q29.300 32.900 22.200 32Q29.300 31.100 30.200 24Z'
DEFS = '<defs><linearGradient id="m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#8fb8ff"/></linearGradient><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#04060d"/><stop offset=".6" stop-color="#101d47"/><stop offset="1" stop-color="#3a3f8f"/></linearGradient></defs>'
DOTS = ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#fff" opacity="{o}"/>' for x, y, r, o in [(80, 17, 1, .9), (89, 38, .7, .6), (13, 22, .8, .7), (9, 58, .7, .5), (78, 84, .8, .6), (22, 88, .7, .5), (90, 66, .8, .7), (46, 8, .7, .6)])
def draw(name, size, rx, k):
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" style="position:fixed;inset:0;width:{size}px;height:{size}px">{DEFS}<rect width="100" height="100" rx="{rx}" fill="url(#bg)"/>{DOTS}<g transform="translate({50 - 34 * k} {50 - 32 * k}) scale({k})"><path d="{D}" fill="url(#m)" fill-rule="evenodd"/><path d="{STAR}" fill="#ffc933"/></g></svg>'
    page = os.path.join(TMP, 'icon.html'); open(page, 'w').write('<!doctype html><body style="margin:0;overflow:hidden">' + svg)
    subprocess.run([CHROME, '--headless=new', '--user-data-dir=' + os.path.join(TMP, 'profile'), '--hide-scrollbars', '--force-device-scale-factor=1', '--default-background-color=00000000', f'--window-size={size},{size}', '--screenshot=' + os.path.join(ROOT, name), 'file:///' + page.replace('\\', '/')], check=True, capture_output=True)
draw('icon-1024.png', 1024, 22, 1.22); draw('site/logo-512.png', 512, 22, 1.22); draw('site/logo-192.png', 192, 22, 1.22); draw('site/logo-maskable.png', 512, 0, .98)
