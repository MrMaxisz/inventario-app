"""Genera la imagen de relleno «COMPROBANTE FICTICIO» para la demo (900 x 1200)."""
# Uso (Windows, con Pillow): python scripts/generar-comprobante-demo.py supabase/seed/comprobante-demo.jpg
import sys
from PIL import Image, ImageDraw, ImageFont

salida = sys.argv[1]
F = 'C:/Windows/Fonts/'
def fuente(nombre, tam): return ImageFont.truetype(F + nombre, tam)

FONDO, BORDE, TINTA, TENUE, LINEA = '#fbfaf6', '#c9c8bb', '#1c2631', '#5f6b78', '#cfcdc2'
BARRA_CANT, BARRA_DESC = '#9aa1aa', '#b8bdc4'

im = Image.new('RGB', (900, 1200), FONDO)
d = ImageDraw.Draw(im)
d.rectangle([40, 40, 859, 1159], outline=BORDE, width=3)

x0, x1 = 80, 820
d.text((x0, 92), 'COMPROBANTE FICTICIO', font=fuente('arialbd.ttf', 54), fill=TINTA)
d.text((x0, 168), 'Datos de demostración · sin valor fiscal', font=fuente('arial.ttf', 28), fill=TENUE)
d.line([x0, 231, x1, 231], fill=LINEA, width=2)

etiqueta, valor = fuente('arial.ttf', 25), fuente('arial.ttf', 25)
for i, (k, v) in enumerate([('Proveedor', 'Proveedor de ejemplo'),
                            ('Documento', 'CCF / Factura / Ticket'),
                            ('Fecha', '—')]):
    y = 272 + i * 50
    d.text((x0, y), k, font=etiqueta, fill=TENUE)
    d.text((330, y), v, font=valor, fill=TINTA)

d.text((x0, 452), 'Cant.', font=etiqueta, fill=TENUE)
d.text((162, 452), 'Descripción', font=etiqueta, fill=TENUE)
anchos = [300, 353, 406, 459, 512, 565, 338, 391, 444, 497]
for i, ancho in enumerate(anchos):
    y = 508 + i * 52
    d.rectangle([x0, y, x0 + 60, y + 14], fill=BARRA_CANT)
    d.rectangle([190, y, 190 + ancho, y + 14], fill=BARRA_DESC)

# Total en su propia fila, alineado a la derecha; la nota va aparte, abajo.
d.line([x0, 1030, x1, 1030], fill=LINEA, width=2)
total = fuente('arialbd.ttf', 34)
texto = 'TOTAL  $ —'
ancho_total = d.textlength(texto, font=total)
d.text((x1 - ancho_total, 1050), texto, font=total, fill=TINTA)
d.text((x0, 1106), 'Imagen de relleno para la demo del inventario.', font=fuente('arial.ttf', 22), fill=TENUE)

im.save(salida, 'JPEG', quality=82, optimize=True, progressive=True)
print('ok', im.size)
