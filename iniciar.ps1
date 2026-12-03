# Arranca el sistema completo en http://localhost:8000
# Uso: ./iniciar.ps1          (la primera vez instala dependencias y compila la interfaz)

$ErrorActionPreference = 'Stop'
$raiz = $PSScriptRoot

$venv = Join-Path $raiz 'backend\.venv'
$python = Join-Path $venv 'Scripts\python.exe'
if (-not (Test-Path $python)) {
    Write-Host 'Creando entorno de Python...'
    python -m venv $venv
    & $python -m pip install -q -r (Join-Path $raiz 'backend\requirements.txt')
}

$frontend = Join-Path $raiz 'frontend'
if (-not (Test-Path (Join-Path $frontend 'node_modules'))) {
    Write-Host 'Instalando dependencias de la interfaz...'
    Push-Location $frontend; npm install; Pop-Location
}
if (-not (Test-Path (Join-Path $frontend 'dist\index.html'))) {
    Write-Host 'Compilando la interfaz...'
    Push-Location $frontend; npm run build; Pop-Location
}

Write-Host ''
Write-Host 'Listo: abre http://localhost:8000  (Ctrl+C para detener)'
Push-Location (Join-Path $raiz 'backend')
try { & $python -m uvicorn app.main:app --port 8000 } finally { Pop-Location }
