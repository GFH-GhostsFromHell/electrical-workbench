#!/usr/bin/env python3
"""Reproducible opaque 1024px app icon; no external fonts or image packages."""
from pathlib import Path
import math, struct, zlib
N=1024
out=Path(__file__).resolve().parents[1]/"ios-client/ElectricalWorkbench/Assets.xcassets/AppIcon.appiconset/AppIcon.png"
bolt=[(553,172),(310,558),(472,558),(425,852),(715,442),(548,442)]
def inside(x,y,poly):
    value=False
    for (a,b),(c,d) in zip(poly,poly[1:]+poly[:1]):
        if (b>y)!=(d>y) and x < (c-a)*(y-b)/(d-b)+a: value=not value
    return value
rows=[]
for y in range(N):
    row=bytearray([0])
    for x in range(N):
        dist=math.hypot(x-512,y-512)
        k=max(0,1-dist/730)
        color=(int(13+17*k),int(28+27*k),int(47+33*k))
        if abs(dist-358)<5: color=(36,94,113)
        if inside(x,y,bolt): color=(92,229,239)
        row.extend(color)
    rows.append(row)
def chunk(kind,data):
    return struct.pack(">I",len(data))+kind+data+struct.pack(">I",zlib.crc32(kind+data)&0xffffffff)
out.parent.mkdir(parents=True,exist_ok=True)
out.write_bytes(b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",N,N,8,2,0,0,0))+chunk(b"IDAT",zlib.compress(b"".join(rows),9))+chunk(b"IEND",b""))
print("Generated",out.name,N,"x",N,"opaque RGB")
