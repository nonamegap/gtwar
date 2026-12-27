# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""Schreibt eine Kachel: tile.json (Kopf) + tile.bin (Zahlen, 4-Byte-ausgerichtet)."""
import json
import numpy as np

T = {'float32': 'f4', 'uint32': 'u4', 'uint16': 'u2', 'uint8': 'u1', 'int8': 'i1'}

class Pack:
    def __init__(self): self.parts, self.blob, self.meta = {}, bytearray(), {}
    def add(self, name, arr):
        arr = np.ascontiguousarray(arr)
        self.parts[name] = [len(self.blob), int(arr.size), T[arr.dtype.name]]
        self.blob += arr.tobytes(); self.blob += b'\0' * (-len(self.blob) % 4)
    def write(self, folder, stem='tile'):
        folder.mkdir(parents=True, exist_ok=True)
        (folder / f'{stem}.bin').write_bytes(self.blob)
        (folder / f'{stem}.json').write_text(json.dumps({**self.meta, 'parts': self.parts}, ensure_ascii=False, separators=(',', ':')))
        return len(self.blob)
