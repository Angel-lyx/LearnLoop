# 一键把 LearnLoop 暴露成一个公网链接（依赖这台电脑保持开机）
#
# 用法：右键「使用 PowerShell 运行」，或在桌面双击配套的 .cmd
#
# 做的事：
#   1. 8000 端口没在跑就先启动后端（FastAPI 同时托管前端产物）
#   2. 开一条 serveo 隧道，拿一个公网 https 地址
#   3. 地址写进桌面的「当前分享链接.txt」、复制到剪贴板、并用浏览器打开
#
# 注意：地址每次重启都会变（serveo 免费版不支持固定子域名，除非登录绑定 SSH key）。

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root "backend"
$python = Join-Path $backend ".venv\Scripts\python.exe"
$dist = Join-Path $root "frontend\dist\index.html"
$port = 8000
$urlFile = Join-Path ([Environment]::GetFolderPath("Desktop")) "当前分享链接.txt"

function Test-Port {
    param([int]$Port)
    return [bool](Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue)
}

function Wait-Http {
    param([string]$Url, [int]$Seconds)
    $deadline = (Get-Date).AddSeconds($Seconds)
    while ((Get-Date) -lt $deadline) {
        try {
            $r = Invoke-WebRequest -Uri $Url -TimeoutSec 3 -UseBasicParsing
            if ($r.StatusCode -eq 200) { return $true }
        } catch {
        }
        Start-Sleep -Milliseconds 800
    }
    return $false
}

Write-Host "==> check env" -ForegroundColor Cyan
if (-not (Test-Path $python)) {
    Write-Host "找不到后端虚拟环境：$python" -ForegroundColor Red
    Write-Host "请先在 backend 目录执行 python -m venv .venv 并安装 requirements.txt" -ForegroundColor Yellow
    exit 1
}
if (-not (Test-Path $dist)) {
    Write-Host "前端还没打包，先在 frontend 目录执行：pnpm build" -ForegroundColor Red
    exit 1
}

$portUp = Test-Port -Port $port
if (-not $portUp) {
    Write-Host "==> 启动服务（端口 $port）" -ForegroundColor Cyan
    $env:DATA_DIR = Join-Path $backend "data"
    $env:SESSION_COOKIE_SECURE = "false"
    $args = @("-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "$port", "--workers", "1")
    Start-Process -FilePath $python -ArgumentList $args -WorkingDirectory $backend -WindowStyle Hidden
    $ready = Wait-Http -Url "http://127.0.0.1:$port/" -Seconds 40
    if (-not $ready) {
        Write-Host "服务没起来" -ForegroundColor Red
        exit 1
    }
} else {
    Write-Host "==> 服务已在 $port 端口运行" -ForegroundColor DarkGray
}

Write-Host "==> 建立公网隧道" -ForegroundColor Cyan
$log = Join-Path $env:TEMP "learnloop-share.log"
$err = Join-Path $env:TEMP "learnloop-share.err.log"
Remove-Item $log, $err -ErrorAction SilentlyContinue

$ssh = Join-Path $env:SystemRoot "System32\OpenSSH\ssh.exe"
$sshArgs = @(
    "-o", "StrictHostKeyChecking=no",
    "-o", "UserKnownHostsFile=NUL",
    "-o", "ExitOnForwardFailure=yes",
    "-o", "ServerAliveInterval=30",
    "-R", "80:127.0.0.1:$port",
    "serveo.net"
)
# 先关掉上一次留下的隧道，避免越叠越多
$pidFile = Join-Path $env:TEMP "learnloop-share.pid"
if (Test-Path $pidFile) {
    $oldPid = Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($oldPid) { Stop-Process -Id $oldPid -Force -ErrorAction SilentlyContinue }
}

$tunnel = Start-Process -FilePath $ssh -ArgumentList $sshArgs -RedirectStandardOutput $log -RedirectStandardError $err -WindowStyle Hidden -PassThru
Set-Content -Path $pidFile -Value $tunnel.Id

$url = $null
$deadline = (Get-Date).AddSeconds(40)
while ((Get-Date) -lt $deadline -and -not $url) {
    Start-Sleep -Seconds 1
    if (Test-Path $log) {
        $m = Select-String -Path $log -Pattern "https://[a-z0-9\-]+\.serveousercontent\.com" -AllMatches | Select-Object -First 1
        if ($m) { $url = $m.Matches[0].Value }
    }
}

if (-not $url) {
    Write-Host "隧道没拿到地址，错误信息：" -ForegroundColor Red
    if (Test-Path $err) { Get-Content $err -Tail 10 }
    exit 1
}

Write-Host ""
Write-Host "分享链接：" -ForegroundColor Green
Write-Host $url -ForegroundColor Green
Write-Host ""
Write-Host "已写入桌面「当前分享链接.txt」并复制到剪贴板" -ForegroundColor DarkGray

Set-Content -Path $urlFile -Value $url -Encoding UTF8
Set-Clipboard -Value $url
Start-Process $url
