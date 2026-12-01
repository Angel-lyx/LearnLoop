# 一键把 LearnLoop 暴露成一个公网链接（依赖这台电脑保持开机）
#
# 用法：桌面双击「学习圈-生成分享链接」
#
# 做的事：
#   1. 8000 端口没在跑就先启动后端（FastAPI 同时托管前端产物）
#   2. 用 cloudflared 开一条隧道，拿一个 https://xxx.trycloudflare.com 地址
#   3. 地址写进桌面「当前分享链接.txt」、复制到剪贴板、并用浏览器打开
#
# 注意：cloudflared 免费隧道每次启动地址都不同；电脑关机/休眠链接即失效。

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root "backend"
$python = Join-Path $backend ".venv\Scripts\python.exe"
$dist = Join-Path $root "frontend\dist\index.html"
$port = 8000
$toolDir = Join-Path $env:LOCALAPPDATA "LearnLoop"
$cloudflared = Join-Path $toolDir "cloudflared.exe"
$urlFile = Join-Path ([Environment]::GetFolderPath("Desktop")) "当前分享链接.txt"
$mirror = "https://gh-proxy.com/https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe"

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

Write-Host "==> 检查环境" -ForegroundColor Cyan
if (-not (Test-Path $python)) {
    Write-Host "找不到后端虚拟环境：$python" -ForegroundColor Red
    Write-Host "请先在 backend 目录执行 python -m venv .venv 并安装 requirements.txt" -ForegroundColor Yellow
    exit 1
}
if (-not (Test-Path $dist)) {
    Write-Host "前端还没打包，先在 frontend 目录执行：pnpm build" -ForegroundColor Red
    exit 1
}

if (-not (Test-Path $cloudflared)) {
    Write-Host "==> 首次使用，下载隧道客户端（约 55MB）" -ForegroundColor Cyan
    New-Item -ItemType Directory -Force -Path $toolDir | Out-Null
    curl.exe -L --ssl-no-revoke --max-time 300 -o $cloudflared $mirror
    if (-not (Test-Path $cloudflared)) {
        Write-Host "下载失败，请检查网络后重试" -ForegroundColor Red
        exit 1
    }
}

if (-not (Test-Port $port)) {
    Write-Host "==> 启动服务（端口 $port）" -ForegroundColor Cyan
    $env:DATA_DIR = Join-Path $backend "data"
    $env:SESSION_COOKIE_SECURE = "false"
    $srvArgs = @("-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "$port", "--workers", "1")
    Start-Process -FilePath $python -ArgumentList $srvArgs -WorkingDirectory $backend -WindowStyle Hidden
    if (-not (Wait-Http -Url "http://127.0.0.1:$port/" -Seconds 40)) {
        Write-Host "服务没起来" -ForegroundColor Red
        exit 1
    }
} else {
    Write-Host "==> 服务已在 $port 端口运行" -ForegroundColor DarkGray
}

$log = Join-Path $env:TEMP "learnloop-tunnel.log"
$pidFile = Join-Path $env:TEMP "learnloop-tunnel.pid"

# 先看有没有已经可用、还能打开的隧道，有就直接复用，不再重建
function Test-Url {
    param([string]$Url)
    try {
        $r = Invoke-WebRequest -Uri $Url -TimeoutSec 8 -UseBasicParsing
        return ($r.StatusCode -eq 200)
    } catch {
        return $false
    }
}

$url = $null
$reused = $false
if ((Test-Path $pidFile) -and (Test-Path $urlFile)) {
    $alivePid = Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1
    $candidate = (Get-Content $urlFile -ErrorAction SilentlyContinue | Select-Object -First 1)
    if ($alivePid -and $candidate -and (Get-Process -Id $alivePid -ErrorAction SilentlyContinue)) {
        if (Test-Url -Url $candidate) {
            Write-Host "==> 已有一条可用隧道，直接复用" -ForegroundColor DarkGray
            $url = $candidate
            $reused = $true
        }
    }
}

if (-not $url) {
    Write-Host "==> 建立公网隧道（首次可能等 1~2 分钟让域名生效）" -ForegroundColor Cyan
    Get-Process -Name cloudflared -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2
    Remove-Item $log, "$log.out" -ErrorAction SilentlyContinue

    $cfArgs = @("tunnel", "--url", "http://127.0.0.1:$port", "--no-autoupdate")
    $tunnel = Start-Process -FilePath $cloudflared -ArgumentList $cfArgs -RedirectStandardOutput "$log.out" -RedirectStandardError $log -WindowStyle Hidden -PassThru
    Set-Content -Path $pidFile -Value $tunnel.Id

    # 等 cloudflared 打印地址
    $deadline = (Get-Date).AddSeconds(45)
    while ((Get-Date) -lt $deadline -and -not $url) {
        Start-Sleep -Seconds 2
        if (Test-Path $log) {
            $m = Select-String -Path $log -Pattern "https://[a-z0-9\-]+\.trycloudflare\.com" -AllMatches | Select-Object -First 1
            if ($m) { $url = $m.Matches[0].Value }
        }
    }

    if (-not $url) {
        Write-Host "隧道没拿到地址（多半是 Cloudflare 限流了，稍等几分钟再试）" -ForegroundColor Red
        if (Test-Path $log) { Get-Content $log -Tail 5 }
        exit 1
    }

    # 新域名要 1~2 分钟才生效，这里耐心等，不要重建
    Write-Host "地址已分配：$url" -ForegroundColor DarkGray
    Write-Host "正在等待域名生效（最长 150 秒，不要关窗口）..." -ForegroundColor DarkGray
    $ok = $false
    $probe = (Get-Date).AddSeconds(150)
    $tick = 0
    while ((Get-Date) -lt $probe -and -not $ok) {
        Start-Sleep -Seconds 5
        $tick += 5
        if (Test-Url -Url $url) { $ok = $true }
        elseif ($tick % 30 -eq 0) { Write-Host "  已等 $tick 秒，还没生效..." -ForegroundColor DarkGray }
    }

    if (-not $ok) {
        Write-Host "等了 150 秒还是打不开，建议过几分钟再试（Cloudflare 免费隧道正在限流）" -ForegroundColor Red
        exit 1
    }
}

if (-not $reused) {
    Write-Host "==> 隧道已生效" -ForegroundColor Green
}

Write-Host ""
Write-Host "分享链接：" -ForegroundColor Green
Write-Host $url -ForegroundColor Green
Write-Host ""
Write-Host "已写入桌面「当前分享链接.txt」并复制到剪贴板" -ForegroundColor DarkGray
Write-Host "关闭这个窗口不会断开；要停就结束 cloudflared 进程。" -ForegroundColor DarkGray

Set-Content -Path $urlFile -Value $url -Encoding UTF8
Set-Clipboard -Value $url
Start-Process $url
