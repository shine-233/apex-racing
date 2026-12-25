# Windows PowerShell 5.1 or PowerShell 7. No administrator rights required.
[CmdletBinding()]
param([switch]$NoBrowser, [ValidateRange(1024,65535)][int]$Port = 18932)
$ErrorActionPreference = 'Stop'
$game = Join-Path $PSScriptRoot 'APEX.html'
$directory = Join-Path $PSScriptRoot 'hd'
$manifest = Join-Path $directory 'manifest.json'
if (-not [IO.File]::Exists($game)) { throw '请先完整解压高清包，保持 APEX.html 和启动器位于同一目录。' }
$files = @{ '/' = $game; '/APEX.html' = $game; '/hd/manifest.json' = $manifest }
foreach ($decoder in @('basis_transcoder.js','basis_transcoder.wasm','draco_wasm_wrapper.js','draco_decoder.wasm')) {
    $files["/hd/$decoder"] = Join-Path $directory $decoder
}

$script:assetFiles = @{}
$script:catalogText = $null
$manifestLimit = 256KB
$share = [IO.FileShare]::Read -bor [IO.FileShare]::Delete

function Update-ApexCatalog([IO.FileStream]$Source) {
    # Publish replaces the catalog atomically. A retry should see repaired files
    # without requiring a restart, even when the original catalog was absent.
    $own = $null -eq $Source
    try {
        if ($own) { $Source = [IO.File]::Open($manifest, [IO.FileMode]::Open, [IO.FileAccess]::Read, $share) }
        if ($Source.Length -gt $manifestLimit) { return }
        $reader = [IO.StreamReader]::new($Source, [Text.Encoding]::UTF8, $true, 4096, $true)
        try { $text = $reader.ReadToEnd() } finally { $reader.Dispose() }
        if ([string]::Equals($script:catalogText, $text, [StringComparison]::Ordinal)) { return }
        $catalog = $text | ConvertFrom-Json
        if ($catalog.version -ne 1 -or $catalog.assets -isnot [PSCustomObject]) { return }
        $next = @{}
        foreach ($entry in $catalog.assets.PSObject.Properties) {
            foreach ($name in @($entry.Value.file, $entry.Value.variant.file, $entry.Value.geometry.file)) {
                if ($name -is [string] -and $name -cmatch '^[a-zA-Z0-9_-]{1,64}(\.[a-f0-9]{16})?\.glb$') {
                    $next["/hd/$name"] = Join-Path $directory $name
                }
            }
        }
        $script:assetFiles = $next
        $script:catalogText = $text
    } catch { Write-Verbose $_.Exception.Message } finally {
        if ($own -and $Source) { $Source.Dispose() }
        elseif ($Source) { $Source.Position = 0 }
    }
}

function Start-ApexResponse($Connection, [string]$Request) {
    $lines = $Request.Split([char]10)
    if ($lines[0].TrimEnd() -cnotmatch '^(GET|HEAD) (/[^ ?]*)(?:\?[^ ]*)? HTTP/1\.[01]$') { return }
    $method = $Matches[1]
    $route = $Matches[2]
    if (-not ($lines -match ('^Host:\s*127\.0\.0\.1:' + $Port + '\s*$'))) { return }
    $status = '404 Not Found'
    $length = 0
    $mime = 'text/plain'
    $cache = 'no-store'
    $file = $files[$route]
    if (-not $file) { $file = $script:assetFiles[$route] }
    if ([IO.File]::Exists($file)) {
        # Permit the publisher to replace a file while this client reads it.
        $Connection.File = [IO.FileStream]::new($file, [IO.FileMode]::Open, [IO.FileAccess]::Read, $share, 65536, $true)
        $length = $Connection.File.Length
        if ($file -eq $manifest) {
            if ($length -gt $manifestLimit) { $Connection.File.Dispose(); $Connection.File = $null; $length = 0 }
            else { Update-ApexCatalog $Connection.File }
        }
    }
    if ($Connection.File) {
        $status = '200 OK'
        $cache = 'no-cache'
        if ($route.EndsWith('.glb')) {
            $mime = 'model/gltf-binary'
            if ($route -cmatch '\.[a-f0-9]{16}\.glb$') { $cache = 'public, max-age=31536000, immutable' }
        } elseif ($route.EndsWith('.json')) {
            $mime = 'application/json'
        } elseif ($route.EndsWith('.wasm')) {
            $mime = 'application/wasm'
        } elseif ($route.EndsWith('.js')) {
            $mime = 'text/javascript; charset=utf-8'
        } else { $mime = 'text/html; charset=utf-8' }
    }
    $headers = @("HTTP/1.1 $status", "Content-Type: $mime", "Content-Length: $length", "Cache-Control: $cache",
        'X-Content-Type-Options: nosniff', 'Cross-Origin-Resource-Policy: same-origin', 'Connection: close', '', '')
    $data = [Text.Encoding]::ASCII.GetBytes(($headers -join "`r`n"))
    $Connection.Stream.Write($data, 0, $data.Length)
    if ($method -ceq 'GET' -and $Connection.File) {
        $Connection.Copy = $Connection.File.CopyToAsync($Connection.Stream, 65536)
        $Connection.Expires = [datetime]::UtcNow.AddSeconds(60)
    }
}

function Close-ApexConnection($Connection) {
    $Connection.Client.Close()
    if ($Connection.File) { $Connection.File.Dispose() }
}

# Prefer the same browser origin between sessions. Fall back to a nearby port
# only for a normal double-click. Explicit -Port requests remain deterministic.
$listener = $null
$lastPort = if ($PSBoundParameters.ContainsKey('Port')) { $Port } else { $Port + 9 }
while ($Port -le $lastPort) {
    $candidate = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, $Port)
    try {
        $candidate.ExclusiveAddressUse = $true
        $candidate.Start(32)
        $listener = $candidate
        break
    } catch {
        $candidate.Stop()
        if ($Port -eq $lastPort) { throw "无法打开本机端口 $Port。请先关闭上次打开的启动器，或使用 -Port 指定其他端口。" }
        $Port++
    }
}
$clients = [Collections.ArrayList]::new()
try {
    Update-ApexCatalog
    $address = "http://127.0.0.1:$Port/"
    Write-Host "APEX 高清版   $address"
    if ($Port -ne 18932) { Write-Host '当前端口使用独立的浏览器存档。若要使用原存档，请关闭之前的启动器后重新启动。' }
    if ($script:assetFiles.Count -eq 0) { Write-Host '没有可用的高清清单，仍可使用内置模型。请完整解压游戏。' }
    Write-Host '游戏期间请保留此窗口。按 Ctrl+C 或关闭窗口停止本机服务。'
    if (-not $NoBrowser) {
        try { Start-Process -FilePath $address } catch { Write-Host "请在浏览器中打开 $address" }
    }
    while ($true) {
        while ($clients.Count -lt 32 -and $listener.Pending()) {
            $client = $listener.AcceptTcpClient()
            $client.SendTimeout = 1500
            $client.NoDelay = $true
            [void]$clients.Add(@{
                Client = $client; Stream = $client.GetStream(); File = $null; Copy = $null
                Buffer = [byte[]]::new(16384); Offset = 0; Expires = [datetime]::UtcNow.AddSeconds(5)
            })
        }
        # Speculative sockets can remain idle. Read only the bytes available
        # now, and let the framework stream multiple large files in parallel.
        for ($index = $clients.Count - 1; $index -ge 0; $index--) {
            $connection = $clients[$index]
            $done = $true
            try {
                if ($connection.Expires -le [datetime]::UtcNow) { continue }
                if ($connection.Copy) {
                    if ($connection.Copy.IsCompleted) { $connection.Copy.GetAwaiter().GetResult() | Out-Null }
                    else { $done = $false }
                    continue
                }
                $available = $connection.Client.Available
                if ($available -eq 0) { $done = $false; continue }
                $remaining = $connection.Buffer.Length - $connection.Offset
                $count = $connection.Stream.Read($connection.Buffer, $connection.Offset, [Math]::Min($available, $remaining))
                if ($count -eq 0) { continue }
                $connection.Offset += $count
                $request = [Text.Encoding]::ASCII.GetString($connection.Buffer, 0, $connection.Offset)
                $end = $request.IndexOf("`r`n`r`n")
                if ($end -lt 0) { $done = $connection.Offset -ge $connection.Buffer.Length; continue }
                Start-ApexResponse $connection $request.Substring(0, $end)
                $done = $null -eq $connection.Copy
            } catch { Write-Verbose $_.Exception.Message } finally {
                if ($done) {
                    Close-ApexConnection $connection
                    $clients.RemoveAt($index)
                }
            }
        }
        if ($clients.Count) { Start-Sleep -Milliseconds 8 } else { Start-Sleep -Milliseconds 35 }
    }
} finally {
    $listener.Stop()
    foreach ($connection in $clients) { Close-ApexConnection $connection }
}
