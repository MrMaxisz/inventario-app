"""Genera las imágenes del instalador de Windows (NSIS) con el logo de CALCO.

Uso (desde la raíz del repo):
    python scripts/generar-imagenes-instalador.py <logo_naranja.png> <logo_blanco.png>

Los logos de entrada son los PNG grandes de la marca (fondo transparente). Salen dos BMP de 24 bits
en src-tauri/icons/, que tauri.conf.json usa en bundle > windows > nsis:
  - instalador-encabezado.bmp (150x57): franja superior de las páginas del instalador.
  - instalador-lateral.bmp (164x314): imagen lateral de las páginas de bienvenida y final.
Solo usa Pillow.
"""
import sys
from pathlib import Path

from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
ICONOS = RAIZ / 'src-tauri' / 'icons'
NAVY = (0x1B, 0x2A, 0x4A)
BLANCO = (255, 255, 255)


def logo_recortado(ruta: str) -> Image.Image:
    im = Image.open(ruta).convert('RGBA')
    return im.crop(im.getbbox())


def pegar(fondo: Image.Image, logo: Image.Image, ancho_max: int, alto_max: int, centro_y: int) -> None:
    escala = min(ancho_max / logo.width, alto_max / logo.height)
    chico = logo.resize((round(logo.width * escala), round(logo.height * escala)), Image.LANCZOS)
    x = (fondo.width - chico.width) // 2
    y = centro_y - chico.height // 2
    fondo.alpha_composite(chico, (x, y))


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    naranja, blanco = logo_recortado(sys.argv[1]), logo_recortado(sys.argv[2])

    encabezado = Image.new('RGBA', (150, 57), BLANCO + (255,))
    pegar(encabezado, naranja, 136, 45, 57 // 2)
    encabezado.convert('RGB').save(ICONOS / 'instalador-encabezado.bmp')

    lateral = Image.new('RGBA', (164, 314), NAVY + (255,))
    pegar(lateral, blanco, 140, 60, 110)
    lateral.convert('RGB').save(ICONOS / 'instalador-lateral.bmp')
    print('Listo:', ICONOS / 'instalador-encabezado.bmp', ICONOS / 'instalador-lateral.bmp')


if __name__ == '__main__':
    main()
