# Builds site/data/targets.json, the targets of the Sky tab.
# M, NGC and IC: OpenNGC by Mattia Verga (CC BY-SA 4.0). The others: positions and sizes from the Stellarium catalogue.
# Use: python tools/build-dso.py <folder with NGC.csv, add.csv (OpenNGC addendum) and st-catalog.txt (Stellarium catalog.txt)>
import csv, json, math, os, re, sys
src = sys.argv[1]; here = os.path.dirname(os.path.abspath(__file__))
f = lambda x: float(x) if x not in ('', None) else None
CON = 'And Andromeda|Ant Antlia|Aps Apus|Aql Aquila|Aqr Aquarius|Ara Ara|Ari Aries|Aur Auriga|Boo Boötes|CMa Canis Major|CMi Canis Minor|CVn Canes Venatici|Cae Caelum|Cam Camelopardalis|Cap Capricornus|Car Carina|Cas Cassiopeia|Cen Centaurus|Cep Cepheus|Cet Cetus|Cha Chamaeleon|Cir Circinus|Cnc Cancer|Col Columba|Com Coma Berenices|CrA Corona Australis|CrB Corona Borealis|Crt Crater|Cru Crux|Crv Corvus|Cyg Cygnus|Del Delphinus|Dor Dorado|Dra Draco|Equ Equuleus|Eri Eridanus|For Fornax|Gem Gemini|Gru Grus|Her Hercules|Hor Horologium|Hya Hydra|Hyi Hydrus|Ind Indus|LMi Leo Minor|Lac Lacerta|Leo Leo|Lep Lepus|Lib Libra|Lup Lupus|Lyn Lynx|Lyr Lyra|Men Mensa|Mic Microscopium|Mon Monoceros|Mus Musca|Nor Norma|Oct Octans|Oph Ophiuchus|Ori Orion|Pav Pavo|Peg Pegasus|Per Perseus|Phe Phoenix|Pic Pictor|PsA Piscis Austrinus|Psc Pisces|Pup Puppis|Pyx Pyxis|Ret Reticulum|Scl Sculptor|Sco Scorpius|Sct Scutum|Ser Serpens|Se1 Serpens|Se2 Serpens|Sex Sextans|Sge Sagitta|Sgr Sagittarius|Tau Taurus|Tel Telescopium|TrA Triangulum Australe|Tri Triangulum|Tuc Tucana|UMa Ursa Major|UMi Ursa Minor|Vel Vela|Vir Virgo|Vol Volans|Vul Vulpecula'
con = dict(x.split(' ', 1) for x in CON.split('|'))
# names: English|Polish (Polish may be left out)
NAMES = {}
for l in '''
M1 Crab Nebula|Mgławica Krab
M6 Butterfly Cluster|Gromada Motyl
M7 Ptolemy Cluster|Gromada Ptolemeusza
M8 Lagoon Nebula|Mgławica Laguna
M11 Wild Duck Cluster|Gromada Dzika Kaczka
M13 Hercules Cluster|Gromada Herkulesa
M16 Eagle Nebula|Mgławica Orzeł
M17 Omega Nebula|Mgławica Omega
M20 Trifid Nebula|Mgławica Trójlistna Koniczyna
M22 Sagittarius Cluster|Gromada w Strzelcu
M24 Sagittarius Star Cloud|Obłok Gwiazd w Strzelcu
M27 Dumbbell Nebula|Mgławica Hantle
M31 Andromeda Galaxy|Galaktyka Andromedy
M33 Triangulum Galaxy|Galaktyka Trójkąta
M40 Winnecke 4|Winnecke 4
M42 Orion Nebula|Wielka Mgławica w Orionie
M43 De Mairan's Nebula|Mgławica de Mairana
M44 Beehive Cluster|Żłóbek
M45 Pleiades|Plejady
M51 Whirlpool Galaxy|Galaktyka Wir
M57 Ring Nebula|Mgławica Pierścień
M63 Sunflower Galaxy|Galaktyka Słonecznik
M64 Black Eye Galaxy|Galaktyka Czarne Oko
M65 Leo Triplet|Tryplet Lwa
M66 Leo Triplet|Tryplet Lwa
M74 Phantom Galaxy|Galaktyka Fantom
M76 Little Dumbbell Nebula|Małe Hantle
M77 Cetus A|Cetus A
M81 Bode's Galaxy|Galaktyka Bodego
M82 Cigar Galaxy|Galaktyka Cygaro
M83 Southern Pinwheel|Południowy Wiatraczek
M87 Virgo A|Virgo A
M97 Owl Nebula|Mgławica Sowa
M99 Coma Pinwheel|Wiatraczek w Warkoczu
M101 Pinwheel Galaxy|Galaktyka Wiatraczek
M102 Spindle Galaxy|Galaktyka Wrzeciono
M104 Sombrero Galaxy|Galaktyka Sombrero
NGC40 Bow-Tie Nebula|Mgławica Muszka
NGC55 String of Pearls Galaxy|
NGC104 47 Tucanae|47 Tucanae
NGC246 Skull Nebula|Mgławica Czaszka
NGC253 Sculptor Galaxy|Galaktyka w Rzeźbiarzu
NGC281 Pacman Nebula|Mgławica Pacman
NGC292 Small Magellanic Cloud|Mały Obłok Magellana
NGC300 Sculptor Pinwheel|
NGC457 Owl Cluster|Gromada Sowa
NGC752 |
NGC869 Double Cluster (h)|Gromada Podwójna (h)
NGC884 Double Cluster (χ)|Gromada Podwójna (χ)
NGC891 Silver Sliver Galaxy|
NGC1275 Perseus A|Perseus A
NGC1316 Fornax A|Fornax A
NGC1333 Embryo Nebula|
NGC1360 Robin's Egg Nebula|
NGC1365 Great Barred Spiral|Wielka Galaktyka z Poprzeczką
NGC1435 Merope Nebula|Mgławica Merope
NGC1491 Fossil Footprint Nebula|
NGC1499 California Nebula|Mgławica Kalifornia
NGC1502 Kemble's Cascade|Kaskada Kemble'a
NGC1555 Hind's Nebula|Mgławica Hinda
NGC1977 Running Man Nebula|Mgławica Biegnący Człowiek
NGC2024 Flame Nebula|Mgławica Płomień
NGC2070 Tarantula Nebula|Mgławica Tarantula
NGC2174 Monkey Head Nebula|Mgławica Głowa Małpy
NGC2237 Rosette Nebula|Mgławica Rozeta
NGC2261 Hubble's Variable Nebula|Zmienna Mgławica Hubble'a
NGC2264 Cone Nebula, Christmas Tree|Mgławica Stożek i Choinka
NGC2359 Thor's Helmet|Hełm Thora
NGC2362 Tau Canis Majoris Cluster|
NGC2392 Eskimo Nebula|Mgławica Eskimos
NGC2419 Intergalactic Wanderer|Międzygalaktyczny Wędrowiec
NGC2683 UFO Galaxy|Galaktyka UFO
NGC2736 Pencil Nebula|Mgławica Ołówek
NGC3115 Spindle Galaxy|Galaktyka Wrzeciono
NGC3132 Southern Ring Nebula|Południowy Pierścień
NGC3242 Ghost of Jupiter|Duch Jowisza
NGC3372 Carina Nebula|Mgławica Carina
NGC3532 Wishing Well Cluster|Studnia Życzeń
NGC3628 Hamburger Galaxy|Galaktyka Hamburger
NGC3766 Pearl Cluster|Gromada Perła
NGC4038 Antennae Galaxies|Galaktyki Czułki
NGC4244 Silver Needle Galaxy|Srebrna Igła
NGC4449 Box Galaxy|
NGC4490 Cocoon Galaxy|Galaktyka Kokon
NGC4565 Needle Galaxy|Galaktyka Igła
NGC4631 Whale Galaxy|Galaktyka Wieloryb
NGC4656 Hockey Stick Galaxy|Galaktyka Kij Hokejowy
NGC4755 Jewel Box|Szkatułka Klejnotów
NGC5128 Centaurus A|Centaurus A
NGC5139 Omega Centauri|Omega Centauri
NGC5907 Splinter Galaxy|Galaktyka Drzazga
NGC6188 Dragons of Ara|Smoki w Ołtarzu
NGC6231 Northern Jewel Box|
NGC6302 Butterfly Nebula|Mgławica Motyl
NGC6334 Cat's Paw Nebula|Mgławica Kocia Łapa
NGC6357 War and Peace Nebula|Mgławica Wojna i Pokój
NGC6369 Little Ghost Nebula|Mały Duch
NGC6543 Cat's Eye Nebula|Mgławica Kocie Oko
NGC6633 Tweedledum Cluster|
NGC6726 Corona Australis Nebula|Mgławica w Koronie Południowej
NGC6781 Snowglobe Nebula|
NGC6820 |
NGC6822 Barnard's Galaxy|Galaktyka Barnarda
NGC6826 Blinking Planetary|Mrugająca Mgławica
NGC6888 Crescent Nebula|Mgławica Półksiężyc
NGC6946 Fireworks Galaxy|Galaktyka Fajerwerki
NGC6960 Western Veil Nebula|Mgławica Welon (zachód)
NGC6992 Eastern Veil Nebula|Mgławica Welon (wschód)
NGC7000 North America Nebula|Mgławica Ameryka Północna
NGC7009 Saturn Nebula|Mgławica Saturn
NGC7023 Iris Nebula|Mgławica Irys
NGC7027 Jewel Bug Nebula|
NGC7129 Small Cluster Nebula|
NGC7293 Helix Nebula|Mgławica Ślimak
NGC7331 Deer Lick Galaxy|
NGC7380 Wizard Nebula|Mgławica Czarodziej
NGC7538 Northern Lagoon Nebula|
NGC7635 Bubble Nebula|Mgławica Bąbel
NGC7662 Blue Snowball|Błękitna Śnieżka
NGC7789 Caroline's Rose|Róża Karoliny
NGC7793 Bond's Galaxy|
NGC7822 |
IC342 Hidden Galaxy|Ukryta Galaktyka
IC405 Flaming Star Nebula|Mgławica Płonąca Gwiazda
IC410 Tadpoles Nebula|Mgławica Kijanki
IC418 Spirograph Nebula|Mgławica Spirograf
IC434 Horsehead Region|Okolice Końskiego Łba
IC443 Jellyfish Nebula|Mgławica Meduza
IC1318 Gamma Cygni Nebula|Mgławica Gamma Cygni
IC1396 Elephant's Trunk Nebula|Trąba Słonia
IC1613 |
IC1795 Fishhead Nebula|Mgławica Rybia Głowa
IC1805 Heart Nebula|Mgławica Serce
IC1848 Soul Nebula|Mgławica Dusza
IC2118 Witch Head Nebula|Mgławica Głowa Wiedźmy
IC2177 Seagull Nebula|Mgławica Mewa
IC2220 Toby Jug Nebula|
IC2391 Omicron Velorum Cluster|
IC2574 Coddington's Nebula|Mgławica Coddingtona
IC2602 Southern Pleiades|Południowe Plejady
IC2944 Running Chicken Nebula|Mgławica Biegnący Kurczak
IC4592 Blue Horsehead Nebula|Błękitny Koński Łeb
IC4604 Rho Ophiuchi Nebula|Mgławica Rho Ophiuchi
IC4628 Prawn Nebula|Mgławica Krewetka
IC5070 Pelican Nebula|Mgławica Pelikan
IC5146 Cocoon Nebula|Mgławica Kokon
IC5067 Pelican Nebula|Mgławica Pelikan
'''.strip().split('\n'):
    k, v = l.split(' ', 1); e, p = (v + '|').split('|')[:2]; NAMES[k] = (e.strip(), p.strip())
KIND = {'G': 'g', 'GPair': 'g', 'GTrpl': 'g', 'GGroup': 'x', 'GCl': 'c', 'OCl': 'o', '*Ass': 'a', '**': 'a', '*': 'a', 'Other': 'a', 'PN': 'p', 'HII': 'n', 'Neb': 'n', 'EmN': 'n', 'RfN': 'n', 'Cl+N': 'n', 'SNR': 's', 'DrkN': 'd'}
rows = [r for p in ('NGC.csv', 'add.csv') for r in csv.DictReader(open(os.path.join(src, p), encoding='utf8'), delimiter=';')]
hms = lambda s: sum(float(x) / 60 ** i for i, x in enumerate(s.split(':'))) * 15
def dms(s): v = sum(abs(float(x)) / 60 ** i for i, x in enumerate(s.split(':'))); return -v if s.strip().startswith('-') else v
def fame(kind, v, size, named, base):  # how rewarding the object is, only used for the order of the list
    b = base + (.22 if named else 0); b += max(0, min(.3, (10 - v) * .05)) if v is not None else (.1 if size and size >= 30 else 0); return round(min(1.5, b), 2)
out = []; seen = []
def add(gr, id, en, pl, kind, ra, dec, c, v, size, base): out.append([gr, id, en, pl if pl != en else '', kind, round(ra, 3), round(dec, 3), c, None if v is None else round(v, 1), None if not size else round(size, 1 if size < 10 else 0), fame(kind, v, size, bool(en), base)])
def plain(n): m = re.match(r'(NGC|IC)0*(\d+)$', n); return (m[1], m[2]) if m else None
by = {r['Name']: r for r in rows}
FIX = {'IC0434': dict(MajAx='60'), 'NGC2237': dict(MajAx='80'), 'IC1318': dict(Type='HII', MajAx='180', **{'V-Mag': ''}), 'IC1396': dict(MajAx='170'), 'IC2944': dict(MajAx='75'), 'NGC6357': dict(MajAx='35'), 'IC1848': dict(MajAx='60')} # sizes of the whole nebula
for k, v in FIX.items(): by[k].update(v)
for m in range(1, 111):
    r = by['NGC5866'] if m == 102 else next(r for r in rows if r['M'] and int(r['M']) == m and r['Type'] != 'Dup'); n = NAMES.get(f'M{m}', ('', '')); v = f(r['V-Mag']) or f(r['B-Mag'])
    add('m', f'M{m}', *n, KIND.get(r['Type'], 'a'), hms(r['RA']), dms(r['Dec']), con[r['Const']], v, f(r['MajAx']), .75); seen.append(r['Name'])
SKIP = {'NGC1317', 'NGC1432', 'NGC1980', 'NGC1981', 'NGC1909', 'NGC2238', 'NGC2239', 'NGC2244', 'NGC2246', 'NGC4039', 'NGC6995', 'NGC4568', 'IC0349', 'IC4703', 'NGC3928', 'IC5067', 'IC0341', 'IC0353', 'IC0354', 'IC0360', 'IC1831'}
def pick(r):
    t = r['Type']; v = f(r['V-Mag']); b = f(r['B-Mag']); v = v if v is not None else b - .8 if b is not None else None; s = f(r['MajAx']) or 0; g = plain(r['Name']); n = NAMES.get(''.join(g)) if g else None; cn = bool(n and n[0]) or bool(r['Common names'])
    if n: return True
    if t in ('G', 'GPair', 'GTrpl', 'GGroup'): return (v is not None and v <= 11 and s >= 3) or (cn and (v or 99) <= 13)
    if t == 'GCl': return (v or 99) <= 9.5 or cn
    if t == 'OCl': return (v or 99) <= 6.5 or cn
    if t == 'PN': return (v or 99) <= 11 or cn or s >= 2.5
    return t in KIND and KIND[t] in 'ns' and (s >= 10 or cn)
for r in rows:
    g = plain(r['Name'])
    if not g or r['M'] or r['Name'] in seen or r['Name'] in SKIP or r['Type'] in ('Dup', 'NonEx', 'Nova') or not pick(r): continue
    en, pl = NAMES.get(''.join(g)) or (r['Common names'].split(',')[0].strip(), ''); en = re.sub(r'^the ', '', en); en = en[:1].upper() + en[1:]
    add(g[0].lower()[0], f'{g[0]} {g[1]}', en, pl, KIND.get(r['Type'], 'n'), hms(r['RA']), dms(r['Dec']), con[r['Const']], f(r['V-Mag']), f(r['MajAx']), .5)
# the others: catalogue column in Stellarium (counted from 0), number, shown as, kind, names, constellation
COL = dict(C=19, B=20, Sh2=21, vdB=22, LDN=24, Cr=26, Mel=27, PGC=28, UGC=29, PK=33, PNG=34, SNR=35, ACO=36, HCG=37, ESO=38, St=42)
OTH = '''Sh2 101 n Cyg Tulip Nebula|Mgławica Tulipan
Sh2 106 n Cyg Celestial Snow Angel|Śnieżny Anioł
Sh2 112 n Cyg |
Sh2 114 n Cyg Flying Dragon Nebula|Mgławica Latający Smok
Sh2 115 n Cyg |
Sh2 126 n Lac Great Lacerta Nebula|Wielka Mgławica w Jaszczurce
Sh2 129 n Cep Flying Bat Nebula|Mgławica Latający Nietoperz
Sh2 132 n Cep Lion Nebula|Mgławica Lew
Sh2 136 n Cep Ghost Nebula|Mgławica Duch
Sh2 140 n Cep |
Sh2 155 n Cep Cave Nebula|Mgławica Jaskinia
Sh2 157 n Cas Lobster Claw Nebula|Mgławica Szczypce Homara
Sh2 170 n Cas Little Rosette Nebula|Mała Rozeta
Sh2 174 p Cep Valentine Rose Nebula|Walentynkowa Róża
Sh2 188 p Cas Shrimp Nebula|
Sh2 216 p Per |
Sh2 232 n Aur |
Sh2 235 n Aur |
Sh2 240 s Tau Spaghetti Nebula|Mgławica Spaghetti
Sh2 261 n Ori Lower's Nebula|Mgławica Lowera
Sh2 264 n Ori Lambda Orionis Ring|Pierścień Lambda Orionis
Sh2 274 p Gem Medusa Nebula|Mgławica Meduza (Abell 21)
Sh2 276 n Ori Barnard's Loop|Pętla Barnarda
Sh2 284 n Mon |
Sh2 308 n CMa Dolphin Nebula|Mgławica Delfin
Sh2 82 n Sge Little Cocoon Nebula|Mały Kokon
B 33 d Ori Horsehead Nebula|Mgławica Koński Łeb
B 22 d Tau Taurus Dark Cloud|Ciemny Obłok Byka
B 59 d Oph Pipe Nebula|Mgławica Fajka
B 68 d Oph |
B 72 d Oph Snake Nebula|Mgławica Wąż
B 86 d Sgr Ink Spot Nebula|Mgławica Kleks
B 92 d Sgr |
B 142 d Aql Barnard's E|E Barnarda
B 150 d Cep Seahorse Nebula|Mgławica Konik Morski
B 207 d Tau Vulture Head Nebula|
B 228 d Lup Dark Wolf Nebula|Mgławica Ciemny Wilk
vdB 14 n Cam |
vdB 141 n Cep Ghost Nebula|Mgławica Duch
vdB 152 n Cep Wolf's Cave Nebula|Mgławica Wilcza Jama
LDN 1235 d Cep Dark Shark Nebula|Mgławica Rekin
LDN 1251 d Cep Rotten Fish Nebula|
LDN 1622 d Ori Boogeyman Nebula|Mgławica Boogeyman
LDN 673 d Aql |
LDN 43 d Oph Cosmic Bat Nebula|Kosmiczny Nietoperz
Mel 20 o Per Alpha Persei Cluster|Gromada Alfa Persei
Mel 25 o Tau Hyades|Hiady
Mel 111 o Com Coma Star Cluster|Gromada Warkocz Bereniki
Cr 69 o Ori Lambda Orionis Cluster|Gromada Lambda Orionis
Cr 70 o Ori Orion's Belt|Pas Oriona
Cr 399 a Vul Coathanger|Wieszak
St 2 o Cas Muscleman Cluster|Gromada Siłacz
C 99 d Cru Coalsack Nebula|Worek Węgla
ESO 56-115 g Dor Large Magellanic Cloud|Wielki Obłok Magellana
ESO 97-13 g Cir Circinus Galaxy|Galaktyka w Cyrklu
ESO 351-30 g Scl Sculptor Dwarf|Karzeł w Rzeźbiarzu
ESO 356-4 g For Fornax Dwarf|Karzeł w Piecu
UGC 5470 g Leo Leo I Dwarf|Karzeł Leo I
UGC 4305 g UMa Holmberg II|
UGC 10214 g Dra Tadpole Galaxy|Galaktyka Kijanka
UGC 3697 g Cam Integral Sign Galaxy|Galaktyka Całka
PGC 143 g Cet WLM Galaxy|
PGC 9892 g Cas Maffei 1|
PGC 2248 g Scl Cartwheel Galaxy|Galaktyka Koło Wozu
ACO 426 x Per Perseus Cluster|Gromada w Perseuszu
ACO 1656 x Com Coma Cluster|Gromada w Warkoczu
ACO 2151 x Her Hercules Galaxy Cluster|Gromada galaktyk w Herkulesie
ACO 1367 x Leo Leo Cluster|Gromada we Lwie
SNR 263.9-03.3 s Vel Vela Supernova Remnant|Pozostałość w Żaglu
SNR 111.7-02.1 s Cas Cassiopeia A|Kasjopeja A
SNR 116.9+00.2 s Cas Medulla Nebula|
PK 164+31.1 p Lyn Headphone Nebula|Mgławica Słuchawki
PK 010+18.2 p Oph Minkowski's Butterfly|Motyl Minkowskiego
PNG 104.2-29.6 p Peg Jones 1|
PNG 219.1+31.2 p Cnc Abell 31|
PNG 238.0+34.8 p Hya Abell 33|
PNG 047.0+42.4 p Her Abell 39|
PNG 136.3+05.5 p Cas |'''.split('\n')
st = [l.rstrip('\n').split('\t') for l in open(os.path.join(src, 'st-catalog.txt'), encoding='utf8') if not l.startswith('#')]
SHOW = {'Sh2': 'Sh2-{}', 'ACO': 'Abell {}', 'C': 'Caldwell {}', 'PK': 'PK {}', 'PNG': 'PN G{}', 'SNR': 'SNR G{}'}; miss = []
for l in OTH:
    cat, num, kind, c, names = l.split(' ', 4); en, pl = names.split('|'); hit = [r for r in st if len(r) > COL[cat] and r[COL[cat]].strip().replace('ESO', '').strip() == num]
    if not hit: miss.append(cat + ' ' + num); continue
    r = max(hit, key=lambda r: float(r[7] or 0)); v = 99 if kind == 'd' or cat == 'vdB' else float(r[4]); size = float(r[7]) # there this column is the darkness of the cloud or the star inside
    add('o', SHOW.get(cat, cat + ' {}').format(num), en, pl, kind, float(r[1]), float(r[2]), con[c], v if v < 90 else None, size, .55)
for k, *n in (('HCG092', "Stephan's Quintet", 'Kwintet Stephana'), ('HCG079', "Seyfert's Sextet", 'Sekstet Seyferta')): r = by[k]; add('o', 'HCG ' + k[-2:], *n, 'x', hms(r['RA']), dms(r['Dec']), con[r['Const']], None, f(r['MajAx']), .55)
if __name__ == '__main__':
    sep = lambda a, b: math.degrees(math.acos(min(1, math.sin(math.radians(a[6])) * math.sin(math.radians(b[6])) + math.cos(math.radians(a[6])) * math.cos(math.radians(b[6])) * math.cos(math.radians(a[5] - b[5])))))
    json.dump(out, open(os.path.join(here, '..', 'site', 'data', 'targets.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    print({g: sum(x[0] == g for x in out) for g in 'mnio'}, 'not found:', miss)
    bad = 0; col = {'n': 16, 'i': 17, 'm': 18}; ix = {k: {r[c].strip(): r for r in st if len(r) > c} for k, c in col.items()}
    for x in out:
        if x[0] in col:
            r = ix[x[0]].get(re.sub(r'\D', '', x[1])); 
            if r: d = sep(x, [0] * 5 + [float(r[1]), float(r[2])]); (d > .25) and print('  position differs', x[1], x[2], round(d, 2), 'deg, size', x[9])
    for a in range(len(out)):
        for b in range(a):
            if out[a][0] != out[b][0] and sep(out[a], out[b]) < .03 and out[a][4] == out[b][4]: print('  same place', out[b][1], out[b][2], '/', out[a][1], out[a][2])
    print([x for x in out if x[0] == 'o' and (not x[9])]); print([x[:10] for x in out if x[1] in ('M31', 'M42', 'M45', 'M24', 'M40', 'M73', 'NGC 7000', 'IC 1805', 'IC 434', 'NGC 2237', 'Sh2-101', 'B 33', 'M102', 'IC 1396', 'NGC 7822')])
