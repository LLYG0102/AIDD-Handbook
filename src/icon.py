"""Package the vector app icon, using PNG members for Retina and standard sizes."""
from pathlib import Path
import struct
from cairosvg import svg2png
base = Path(__file__).resolve().parent
def pack(name,data):
    return struct.pack('>4sI',name.encode(),len(data)+8)+data
icons={'icp4':16,'icp5':32,'icp6':64,'ic07':128,'ic08':256,'ic09':512,'ic10':1024,'ic11':32,'ic12':64,'ic13':256,'ic14':512}
png={n:svg2png(url=str(base / 'AIDDHandbook.svg'),output_width=n,output_height=n) for n in set(icons.values())}
(base / 'AIDDHandbook.icns').write_bytes(pack('icns',b''.join(pack(k,png[n]) for k,n in icons.items())))
