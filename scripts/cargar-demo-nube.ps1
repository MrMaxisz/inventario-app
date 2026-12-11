<#
  Carga los datos FICTICIOS de la demo en el proyecto de Supabase en la nube.
  Lo corres tú, en tu terminal. Las claves se leen con tu sesión de Supabase CLI
  y nunca se muestran en pantalla ni se guardan en archivos.

  Requisitos: `npx supabase login` y `npx supabase link --project-ref <ref>`
  ya hechos, y las migraciones aplicadas (`npx supabase db push`).

    .\scripts\cargar-demo-nube.ps1              # primera vez: usuarios, datos, fotos y secretos de GitHub
    .\scripts\cargar-demo-nube.ps1 -Recargar    # después de un ensayo: vuelve a los datos iniciales

  -Recargar borra proyectos, movimientos, requisiciones, compras y bitácora
  (supabase/seed/00_vaciar_demo.sql) y los vuelve a cargar. Conserva los usuarios
  y su contraseña. Se niega a borrar si hay algún proyecto que no sea DEMO-….
#>
param([switch]$Recargar)

$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

function Paso($texto) { Write-Host "`n▶ $texto" -ForegroundColor Cyan }
function Fallo($texto) { Write-Host "✗ $texto" -ForegroundColor Red; exit 1 }

# --- Proyecto vinculado --------------------------------------------------------
$archivoRef = 'supabase/.temp/project-ref'
if (-not (Test-Path $archivoRef)) { Fallo 'Falta vincular el proyecto: npx supabase link --project-ref <ref>' }
$ref = (Get-Content $archivoRef -Raw).Trim()
$url = "https://$ref.supabase.co"
Write-Host "Proyecto: $url"

# --- Claves (sin mostrarlas) ----------------------------------------------------
Paso 'Leyendo las claves del proyecto con tu sesión de Supabase CLI'
$json = npx supabase projects api-keys --project-ref $ref --reveal -o json 2>$null
if ($LASTEXITCODE -ne 0 -or -not $json) { Fallo 'No se pudieron leer las claves. ¿Hiciste npx supabase login?' }
$claves = $json | ConvertFrom-Json
$servicio = ($claves | Where-Object { $_.name -eq 'service_role' } | Select-Object -First 1).api_key
$publica = ($claves | Where-Object { $_.name -eq 'anon' } | Select-Object -First 1).api_key
if (-not $servicio) { $servicio = ($claves | Where-Object { $_.type -eq 'secret' } | Select-Object -First 1).api_key }
if (-not $publica) { $publica = ($claves | Where-Object { $_.type -eq 'publishable' } | Select-Object -First 1).api_key }
if (-not $servicio -or -not $publica) { Fallo 'No se encontraron la clave de servicio y la pública del proyecto.' }
Write-Host '✓ Claves leídas (no se muestran)'

function Consulta($archivo) {
  $salida = npx supabase db query --linked -f $archivo 2>&1
  if ($LASTEXITCODE -ne 0 -or ($salida -match '"_tag":\s*"Error"')) {
    $salida | Select-Object -Last 15 | Write-Host
    Fallo "Falló $archivo"
  }
}

try {
  $env:SUPABASE_URL = $url
  $env:SUPABASE_SERVICE_ROLE_KEY = $servicio

  if ($Recargar) {
    Paso 'Borrando los datos de demo (los usuarios se conservan)'
    Consulta 'supabase/seed/00_vaciar_demo.sql'
    Write-Host '✓ Datos de demo borrados'
  } else {
    Paso 'Creando los 7 usuarios ficticios de la demo'
    $segura = Read-Host 'Contraseña de demo (mínimo 12 caracteres; no se muestra)' -AsSecureString
    $env:DEMO_PASSWORD = [System.Net.NetworkCredential]::new('', $segura).Password
    node scripts/crear-usuarios-demo.mjs
    if ($LASTEXITCODE -ne 0) { Fallo 'No se pudieron crear los usuarios.' }
    Remove-Item Env:DEMO_PASSWORD
  }

  Paso 'Cargando los datos ficticios (02_datos_demo.sql)'
  Consulta 'supabase/seed/02_datos_demo.sql'
  Consulta 'supabase/seed/03_demo_complemento.sql'
  Write-Host '✓ Datos cargados'

  Paso 'Subiendo las fotos de relleno de los comprobantes y los PDF del expediente'
  node scripts/subir-fotos-demo.mjs
  if ($LASTEXITCODE -ne 0) { Fallo 'No se pudieron subir las fotos.' }

  if (-not $Recargar -and (Get-Command gh -ErrorAction SilentlyContinue)) {
    Paso 'Guardando SUPABASE_URL y SUPABASE_ANON_KEY en los secretos de GitHub (Anti-pausa)'
    gh secret set SUPABASE_URL --body $url
    gh secret set SUPABASE_ANON_KEY --body $publica
    if ($LASTEXITCODE -ne 0) { Write-Host '  No se pudieron guardar; agrégalos a mano (docs/08-despliegue.md, sección 5).' -ForegroundColor Yellow }
  }
}
finally {
  Remove-Item Env:SUPABASE_URL, Env:SUPABASE_SERVICE_ROLE_KEY, Env:DEMO_PASSWORD -ErrorAction SilentlyContinue
}

if (-not $Recargar) {
  $r = Read-Host "`n¿Copiar la clave pública (anon) al portapapeles para pegarla en Cloudflare? (s/n)"
  if ($r -match '^[sS]') { Set-Clipboard -Value $publica; Write-Host '✓ Copiada. Pégala en VITE_SUPABASE_ANON_KEY.' }
}

Write-Host "`n✓ Listo. Valores iniciales: REQ-0007 será la próxima requisición y la compra urgente #3." -ForegroundColor Green
