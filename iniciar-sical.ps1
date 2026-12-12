param([ValidateRange(1, 65535)][int]$Puerto = 5000)

$ErrorActionPreference = 'Stop'

$root = $PSScriptRoot
$python = Join-Path $root 'backend\.venv\Scripts\python.exe'
$frontend = Join-Path $root 'frontend'

$listener = Get-NetTCPConnection -LocalPort $Puerto -State Listen -ErrorAction SilentlyContinue |
    Select-Object -First 1
if ($null -ne $listener) {
    throw "El puerto $Puerto ya está ocupado. Detén o reinicia el servicio existente antes de iniciar SICAL."
}

if (-not (Test-Path -LiteralPath $python -PathType Leaf)) {
    throw "No se encontró el entorno virtual existente: $python"
}

if (-not (Test-Path -LiteralPath (Join-Path $frontend 'node_modules'))) {
    throw 'No se encontró frontend\node_modules. Instala las dependencias con npm.cmd ci.'
}

Push-Location $frontend
try {
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) {
        throw "La compilación del frontend terminó con código $LASTEXITCODE."
    }
}
finally {
    Pop-Location
}

$hostAnterior = $env:FLASK_HOST
$puertoAnterior = $env:PORT
try {
    $env:FLASK_HOST = '127.0.0.1'
    $env:PORT = [string]$Puerto
    Push-Location $root
    try {
        & $python (Join-Path $root 'backend\run.py')
        $codigoFlask = $LASTEXITCODE
    }
    finally {
        Pop-Location
    }
}
finally {
    if ($null -eq $hostAnterior) {
        Remove-Item Env:FLASK_HOST -ErrorAction SilentlyContinue
    }
    else {
        $env:FLASK_HOST = $hostAnterior
    }

    if ($null -eq $puertoAnterior) {
        Remove-Item Env:PORT -ErrorAction SilentlyContinue
    }
    else {
        $env:PORT = $puertoAnterior
    }
}

if ($codigoFlask -ne 0) {
    throw "Flask terminó con código $codigoFlask."
}
