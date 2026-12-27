# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""Prueft die Dialogdateien:  .venv/bin/python pipeline/check_dialog.py"""
import re, sys
from pathlib import Path
D = Path(__file__).resolve().parent.parent / 'game' / 'dialog'; bad = 0
NEED = ['passant.vorbei', 'passant.im_weg', 'passant.erschreckt', 'passant.umgefahren', 'passant.schlag', 'passant.ko', 'passant.sieg', 'fahrer.blockiert', 'fahrer.unfall', 'fahrer.klau', 'antwort.freundlich', 'antwort.normal', 'kompliment', 'wut.1', 'wut.2', 'wut.3', 'passant.hallo', 'abschied', 'antwort.frech', 'antwort.grob', 'schluss']
for f in sorted(D.glob('*.txt')):
    S, cur, seen = {}, None, set()
    for n, z in enumerate(f.read_text('utf-8').splitlines(), 1):
        z = z.strip(); err = None
        if not z or z.startswith('#'): continue
        if m := re.fullmatch(r'\[(.+)\]', z):
            cur = m[1]; S.setdefault(cur, 0); err = None if cur in NEED else 'unbekannter Abschnitt'
        elif cur is None: err = 'Text vor dem ersten Abschnitt'
        else:
            S[cur] += 1; P = [p.strip() for p in z.split('=>')]
            if (len(P) == 2) != cur.startswith('antwort.') or not all(P): err = 'hier gehoert genau ein => hin' if cur.startswith('antwort.') else '=> ist nur in [antwort.…] erlaubt'
            elif max(map(len, P)) > 90: err = f'{max(map(len, P))} Zeichen, hoechstens 90'
            elif z in seen: err = 'doppelt'
            elif set(re.findall(r'\{.*?\}', z)) - {'{ort}', '{strasse}'}: err = 'unbekannter Platzhalter'
            seen.add(z)
        if err: bad += 1; print(f'!! {f.name}:{n} {err}: {z}')
    for k in NEED:
        if not S.get(k): bad += 1; print(f'!! {f.name}: [{k}] ist leer oder fehlt')
    print(f'{f.name}: {sum(S.values())} Zeilen')
print('Fehler:', bad); sys.exit(bool(bad))
