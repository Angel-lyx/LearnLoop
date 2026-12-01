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

Write-Host "==> 建立公网隧道" -ForegroundColor Cyan
$log = Join-Path $env:TEMP "learnloop-tunnel.log"
Remove-Item $log -ErrorAction SilentlyContinue

# 关掉上一次留下的隧道
$pidFile = Join-Path $env:TEMP "learnloop-tunnel.pid"
if (Test-Path $pidFile) {
    $oldPid = Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($oldPid) { Stop-Process -Id $oldPid -Force -ErrorAction SilentlyContinue }
}

# Cloudflare 免费隧道偶发 429（同一出口 IP 限流），失败就重试几次
$cfArgs = @("tunnel", "--url", "http://127.0.0.1:$port", "--no-autoupdate")
$url = $null
for ($attempt = 1; $attempt -le 6 -and -not $url; $attempt++) {
    Remove-Item $log, "$log.out" -ErrorAction SilentlyContinue
    if ($attempt -gt 1) {
        Write-Host "==> 第 $attempt 次重试隧道" -ForegroundColor DarkYellow
    }
    $tunnel = Start-Process -FilePath $cloudflared -ArgumentList $cfArgs -RedirectStandardOutput "$log.out" -RedirectStandardError $log -WindowStyle Hidden -PassThru
    Set-Content -Path $pidFile -Value $tunnel.Id

    $deadline = (Get-Date).AddSeconds(30)
    while ((Get-Date) -lt $deadline -and -not $url) {
        Start-Sleep -Seconds 2
        if (Test-Path $log) {
            $m = Select-String -Path $log -Pattern "https://[a-z0-9\-]+\.trycloudflare\.com" -AllMatches | Select-Object -First 1
            if ($m) { $url = $m.Matches[0].Value }
        }
    }
    if ($url) {
        # 地址出来了还要真的能打开，否则下一轮重试
        $reachable = $false
        $probe = (Get-Date).AddSeconds(25)
        while ((Get-Date) -lt $probe -and -not $reachable) {
            try {
                $r = Invoke-WebRequest -Uri $url -TimeoutSec 8 -UseBasicParsing
                $reachable = ($r.StatusCode -eq 200)
            } catch {
                $reachable = $false
            }
            if (-not $reachable) { Start-Sleep -Seconds 3 }
        }
        if (-not $reachable) {
            Write-Host "==> 隧道地址打不开，重试" -ForegroundColor DarkYellow
            Stop-Process -Id $tunnel.Id -Force -ErrorAction SilentlyContinue
            $url = $null
            Start-Sleep -Seconds 6
        }
    }
    if (-not $url) {
        Stop-Process -Id $tunnel.Id -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 6
    }
}

if (-not $url) {
    Write-Host "隧道没拿到地址，日志末尾：" -ForegroundColor Red
    if (Test-Path $log) { Get-Content $log -Tail 8 }
    exit 1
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
