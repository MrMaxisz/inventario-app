"""Genera los íconos de la app (PWA y base para Windows) con la ola de CALCO.

Uso (desde la raíz del repo):  python scripts/generar-iconos.py
Después, para la app de Windows:  npx tauri icon public/icono-512.png

Solo usa Pillow: dibuja la ola a partir del trazado del SVG de la marca.
"""
import re
from pathlib import Path

from PIL import Image, ImageDraw

RAIZ = Path(__file__).resolve().parent.parent
PUBLICO = RAIZ / 'public'

# Misma ola que src/ui/Logo.tsx (coordenadas del SVG original de la marca).
OLA = (
    'M62.865,211.891 C75.303,176.324 99.337,143.579 120.842,153.270 C145.033,164.172 154.052,203.755 177.604,226.586 '
    'C161.470,215.251 140.919,202.250 125.962,198.409 C104.836,192.985 84.436,196.903 62.865,211.891Z '
    'M249.296,171.893 C236.857,207.461 212.823,240.206 191.318,230.514 C167.127,219.613 158.108,180.030 134.556,157.199 '
    'C150.690,168.534 171.241,181.535 186.199,185.375 C207.324,190.800 227.724,186.881 249.296,171.893Z'
)
NAVY = (0x1B, 0x2A, 0x4A)
NARANJA = (0xE2, 0x75, 0x00)
ROJO = (0xF8, 0x2B, 0x08)
DEGRADADO_Y = (151.614, 232.545)  # del linearGradient del SVG
CENTRO = (156.08, 191.9)
ANCHO_OLA = 186.43


def figuras(trazado: str) -> list[list[tuple[float, float]]]:
    """Convierte un trazado con solo M, C y Z en polígonos (curvas muestreadas)."""
    resultado, actual, punto = [], [], (0.0, 0.0)
    for cmd, args in re.findall(r'([MCZ])([^MCZ]*)', trazado):
        n = [float(x) for x in re.findall(r'-?\d+\.?\d*', args)]
        if cmd == 'M':
            punto = (n[0], n[1])
            actual = [punto]
        elif cmd == 'C':
            for i in range(0, len(n), 6):
                p1, p2, p3 = (n[i], n[i + 1]), (n[i + 2], n[i + 3]), (n[i + 4], n[i + 5])
                for k in range(1, 41):
                    t = k / 40
                    a, b, c, d = (1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3
                    actual.append((a * punto[0] + b * p1[0] + c * p2[0] + d * p3[0],
                                   a * punto[1] + b * p1[1] + c * p2[1] + d * p3[1]))
                punto = p3
        else:
            resultado.append(actual)
    return resultado


def icono(lado: int, ancho_ola: float, redondeo: float) -> Image.Image:
    """Fondo azul marino (con esquinas redondeadas si redondeo > 0) y la ola centrada."""
    s = 4  # supermuestreo para bordes suaves
    L = lado * s
    fondo = Image.new('RGBA', (L, L), (0, 0, 0, 0))
    ImageDraw.Draw(fondo).rounded_rectangle((0, 0, L - 1, L - 1), radius=int(L * redondeo), fill=NAVY + (255,))

    escala = ancho_ola * L / ANCHO_OLA
    mover = (L / 2 - CENTRO[0] * escala, L / 2 - CENTRO[1] * escala)
    mascara = Image.new('L', (L, L), 0)
    dibujo = ImageDraw.Draw(mascara)
    for f in figuras(OLA):
        dibujo.polygon([(x * escala + mover[0], y * escala + mover[1]) for x, y in f], fill=255)

    degradado = Image.new('RGBA', (L, L))
    y0, y1 = (v * escala + mover[1] for v in DEGRADADO_Y)
    for y in range(L):
        t = min(max((y - y0) / (y1 - y0), 0), 1)
        color = tuple(round(NARANJA[i] + (ROJO[i] - NARANJA[i]) * t) for i in range(3))
        degradado.paste(color + (255,), (0, y, L, y + 1))
    fondo.paste(degradado, (0, 0), mascara)
    return fondo.resize((lado, lado), Image.LANCZOS)


if __name__ == '__main__':
    icono(192, 0.72, 0.1875).save(PUBLICO / 'icono-192.png')
    icono(512, 0.72, 0.1875).save(PUBLICO / 'icono-512.png')
    # Maskable: fondo completo y la ola dentro de la zona segura (círculo del 80 %).
    icono(512, 0.58, 0).save(PUBLICO / 'icono-maskable-512.png')
    # iPhone redondea las esquinas por su cuenta.
    icono(180, 0.66, 0).convert('RGB').save(PUBLICO / 'apple-touch-icon.png')
    print('Íconos generados en public/')
