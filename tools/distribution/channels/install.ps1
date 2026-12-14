# SPDX-FileCopyrightText: 2026 Giz Inc.
# SPDX-License-Identifier: Apache-2.0

# Install Gizlang on Windows: irm https://gizstack.com/install.ps1 | iex
# The same steps as https://gizstack.com/install: download the official
# installer from its content address, check its SHA-256 against that address
# and run it. The installer verifies the release signature and every file hash.
# Environment: @VARIABLES@_INSTALL (default %USERPROFILE%\@HOME@), @VARIABLES@_VERSION,
#   GIZ_PROFILE (@PROFILES_PIPE@, default @DEFAULT_PROFILE@), GIZ_WITH (comma-separated components),
#   GIZ_OPEN=desk (install Desk, add a Start menu shortcut and open it),
#   GIZ_YES=1, GIZ_ACCESS_TOKEN, NO_MODIFY_PATH, NO_NEXT.
& {
	$ErrorActionPreference = 'Stop'
	[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
	$Site = 'https://gizstack.com'
	# Published Windows installers: target, version, installer SHA-256.
	$Releases = @'
@RELEASES@
'@ -split "`n" | Where-Object { $_.Trim() -ne '' }
	# throw, not exit: under irm | iex, exit would close the terminal.
	function Fail($Message) { throw "@COMMAND@-install: $Message" }
	# Keep the shortcut on the stable launcher across upgrades. The link holds only
	# this local action and the executable path, never the installer's environment.
	function New-GizDeskShortcut {
		param($GizExe, $Programs)
		if (-not $Programs) { Fail 'Your Start menu folder is unavailable.' }
		$Path = Join-Path $Programs 'Giz Desk.lnk'
		$Shell = New-Object -ComObject WScript.Shell
		$Link = $Shell.CreateShortcut($Path)
		$Description = 'Open Giz Desk on this computer'
		if ((Test-Path -LiteralPath $Path) -and $Link.Description -ne $Description) {
			Fail "An unrelated shortcut already exists at $Path"
		}
		# Windows Script Host only reads back 1023 argument characters. Use the
		# stable bin directory as the working directory, even if its name has spaces.
		$Launch = {
			$ErrorActionPreference='Stop'
			try {
				$Port=8080
				if ($env:GIZDESK_PORT) { $Port=[int]$env:GIZDESK_PORT }
				if ($Port -lt 1 -or $Port -gt 65535) { throw 'Invalid GIZDESK_PORT.' }
				$Url='http://127.0.0.1:'+$Port
				$env:LISTEN='127.0.0.1'
				$env:PORT=$env:TLS_DOMAINS=$null
				$Desk=$null
				$End=[datetime]::UtcNow.AddSeconds(60)
				do {
					$Health=try { Invoke-RestMethod ($Url+'/healthz') -TimeoutSec 2 -MaximumRedirection 0 } catch {}
					if ($Health.app -eq 'gizdesk' -and $Health.ok) { Start-Process $Url; return }
					if ($Health -or ($Desk -and $Desk.HasExited)) { break }
					if (!$Desk) { $Desk=Start-Process '.\giz.exe' 'desk' -WindowStyle Minimized -PassThru }
					Start-Sleep -Milliseconds 350
				} while ([DateTime]::UtcNow -lt $End)
				throw 'Desk did not start. Check the minimized window and GIZDESK_PORT.'
			} catch {
				(New-Object -ComObject WScript.Shell).Popup($_.Exception.Message,30,'Giz Desk',16)
				exit 1
			}
		}
		$Link.TargetPath = Join-Path ([Environment]::SystemDirectory) 'WindowsPowerShell\v1.0\powershell.exe'
		$Link.WorkingDirectory = Split-Path -Parent $GizExe
		$Link.Description = $Description
		$Link.IconLocation = "$GizExe,0"
		$Link.WindowStyle = 7
		$Command = $Launch.ToString().Trim() -replace '(?m)^\s+', ''
		$Arguments = "-NoProfile -Command `"$Command`""
		if ($Arguments.Length -gt 1023) { Fail 'The Desk shortcut command is too long.' }
		$Link.Arguments = $Arguments
		$Link.Save()
		return $Path
	}
	$OpenDesk = $env:GIZ_OPEN -eq 'desk'
	if ($OpenDesk) { Remove-Item Env:GIZ_OPEN }
	$Arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'aarch64' } else { 'x86_64' }
	$Target = "$Arch-pc-windows-gnu"
	$Wanted = if ($env:@VARIABLES@_VERSION) { $env:@VARIABLES@_VERSION.Trim() } else { '' }
	if ($Wanted -eq 'latest') {
		$Wanted = ''
		Remove-Item 'Env:@VARIABLES@_VERSION' -ErrorAction SilentlyContinue
	}
	$InstallProfile = if ($env:GIZ_PROFILE) { $env:GIZ_PROFILE.Trim() } else { '@DEFAULT_PROFILE@' }
	$ValidProfiles = @('minimal', 'ai', 'dev', 'full')
	if ($ValidProfiles -notcontains $InstallProfile) {
		Fail "unknown GIZ_PROFILE: $InstallProfile (expected: @PROFILES_CSV@)"
	}
	$Row = $Releases | ForEach-Object { , ($_ -split ' ') } | Where-Object { $_[0] -eq $Target -and ($Wanted -eq '' -or $_[1] -eq $Wanted) } | Select-Object -First 1
	if (-not $Row) { Fail "no Gizlang release for $Target $Wanted. Supported platforms: $Site/download" }
	$Version = $Row[1]; $Digest = $Row[2]
	$ACCESS=''
	$Token = if ($env:GIZ_ACCESS_TOKEN) { $env:GIZ_ACCESS_TOKEN.Trim() } else { $ACCESS }
	if ($Token -eq '') {
		$TokenFile = Join-Path $env:USERPROFILE '.config\gizstack\access-token'
		if (Test-Path $TokenFile) { $Token = (Get-Content -Raw $TokenFile -ErrorAction SilentlyContinue).Trim() }
	}
	if ($Token -ne '' -and $Token -notmatch '^[0-9a-z_]+$') { $Token = '' }
	$Root = if ($env:@VARIABLES@_INSTALL) { $env:@VARIABLES@_INSTALL } else { Join-Path $env:USERPROFILE '@HOME@' }
	if (-not [IO.Path]::IsPathRooted($Root)) { Fail "GIZ_INSTALL must be an absolute path: $Root" }
	$Work = Join-Path ([IO.Path]::GetTempPath()) ([Guid]::NewGuid())
	New-Item -ItemType Directory -Path $Work | Out-Null
	$IsTty = -not [Console]::IsOutputRedirected
	try {
		$Installer = Join-Path $Work '@COMMAND@-installer.exe'
		$Req = [Net.HttpWebRequest]::Create("$Site/objects/sha256/$Digest")
		$Req.AutomaticDecompression = [Net.DecompressionMethods]::GZip -bor [Net.DecompressionMethods]::Deflate
		if ($Token -ne '') { $Req.Headers.Add('Authorization', "Bearer $Token") }
		$Resp = $Req.GetResponse()
		try {
			$Total = $Resp.ContentLength
			$In = $Resp.GetResponseStream()
			$Out = [IO.File]::Create($Installer)
			$Buf = New-Object byte[] 65536
			[long]$Done = 0
			$LastDraw = [Environment]::TickCount
			try {
				while (($Read = $In.Read($Buf, 0, $Buf.Length)) -gt 0) {
					$Out.Write($Buf, 0, $Read)
					$Done += $Read
					if ($IsTty -and ($Total -le 0 -or ([Environment]::TickCount - $LastDraw) -ge 80 -or $Done -eq $Total)) {
						$LastDraw = [Environment]::TickCount
						$DoneMb = [Math]::Round($Done / 1MB, 1)
						if ($Total -gt 0) {
							$Pct = [Math]::Min(100, [int](($Done * 100) / $Total))
							$TotalMb = [Math]::Round($Total / 1MB, 1)
							$Filled = [int]($Pct / 5)
							$Bar = ('=' * $Filled) + (' ' * (20 - $Filled))
							[Console]::Write("`r  Downloading Gizlang $Version ($Target)  [$Bar] $Pct%  $DoneMb / $TotalMb MB   ")
						} else {
							[Console]::Write("`r  Downloading Gizlang $Version ($Target)  $DoneMb MB   ")
						}
					}
				}
				if ($IsTty) {
					$W = 110
					try { if ([Console]::WindowWidth -gt 1) { $W = [Math]::Max(110, [Console]::WindowWidth - 1) } } catch {}
					[Console]::Write("`r" + (' ' * $W) + "`r")
				}
			} finally { $Out.Dispose(); $In.Dispose() }
		} finally { $Resp.Dispose() }
		$Sha = [Security.Cryptography.SHA256]::Create()
		$Stream = [IO.File]::OpenRead($Installer)
		try {
			$Actual = [BitConverter]::ToString($Sha.ComputeHash($Stream)).Replace('-', '').ToLowerInvariant()
		} finally { $Stream.Dispose(); $Sha.Dispose() }
		if ($Actual -ne $Digest) { Fail "the installer SHA-256 is $Actual, not $Digest; nothing was installed" }
		# Self-heal any stale or mismatched bin\giz.exe inside an owned Gizlang root before running the verified installer.
		$ExistingBin = Join-Path $Root 'bin\giz.exe'
		$IsOwnedRoot = ($Root -eq (Join-Path $env:USERPROFILE '.giz')) -or
			(Test-Path (Join-Path $Root 'active-toolchain')) -or
			(Test-Path (Join-Path $Root '.giz-install')) -or
			(Test-Path (Join-Path $Root 'versions'))
		if ((Test-Path $ExistingBin) -and $IsOwnedRoot) {
			Remove-Item -Force "$ExistingBin.old" -ErrorAction SilentlyContinue
			Remove-Item -Force $ExistingBin -ErrorAction SilentlyContinue
			if (Test-Path $ExistingBin) {
				Move-Item -Force $ExistingBin "$ExistingBin.old" -ErrorAction SilentlyContinue
			}
		}
		$PrevEAP = $ErrorActionPreference
		$ErrorActionPreference = 'Continue'
		try {
			& $Installer --root $Root
			$InstallCode = $LASTEXITCODE
		} finally {
			$ErrorActionPreference = $PrevEAP
		}
		if ($InstallCode -ne 0) {
			Fail 'the installer failed; the previous version, if any, stays active'
		}
	} finally { Remove-Item -Recurse -Force $Work -ErrorAction SilentlyContinue }
	$Bin = Join-Path $Root 'bin'
	$PathAdded = $false
	if (-not $env:NO_MODIFY_PATH) {
		$UserPath = [Environment]::GetEnvironmentVariable('Path', 'User')
		$Entries = if ([string]::IsNullOrEmpty($UserPath)) { @() } else { $UserPath -split ';' }
		if ($Entries -notcontains $Bin) {
			$NewPath = if ([string]::IsNullOrEmpty($UserPath)) { $Bin } else { "$Bin;$UserPath" }
			[Environment]::SetEnvironmentVariable('Path', $NewPath, 'User')
			$PathAdded = $true
		}
	}
	$env:Path = "$Bin;$env:Path"
	$GizExe = Join-Path $Bin 'giz.exe'
	# Pin verification and component setup to the newly installed version so a package.json in the current directory never hijacks install.
	$PrevVersion = $env:@VARIABLES@_VERSION
	$env:@VARIABLES@_VERSION = $Version
	try {
		$PrevEAP = $ErrorActionPreference
		$ErrorActionPreference = 'Continue'
		try {
			& $GizExe --version | Out-Null
			$VerCode = $LASTEXITCODE
		} finally {
			$ErrorActionPreference = $PrevEAP
		}
		if ($VerCode -ne 0) { Fail "installed giz.exe failed verification (exit $VerCode)" }
		# Remove legacy duplicate gizlang.exe from older installs so bin/ contains only giz.exe.
		$LegacyExe = Join-Path $Bin 'gizlang.exe'
		if (Test-Path $LegacyExe) { Remove-Item -Force $LegacyExe -ErrorAction SilentlyContinue }
		Set-Content -Path (Join-Path $Root '.giz-install') -Value "gizlang $Version" -ErrorAction SilentlyContinue
		if ($InstallProfile -ne 'minimal' -or $env:GIZ_WITH -or $OpenDesk) {
			$CompArgs = @('component', 'add')
			if ($InstallProfile -ne 'minimal') { $CompArgs += @('--profile', $InstallProfile) }
			if ($env:GIZ_WITH) { $CompArgs += ($env:GIZ_WITH -split ',') }
			if ($OpenDesk -and $CompArgs -notcontains 'desk') { $CompArgs += 'desk' }
			# Explicit GIZ_PROFILE / GIZ_WITH is explicit consent; piped irm | iex may be non-interactive.
			$CompArgs += '--yes'
			$PrevEAP = $ErrorActionPreference
			$ErrorActionPreference = 'Continue'
			try {
				& $GizExe @CompArgs
				$CompCode = $LASTEXITCODE
			} finally {
				$ErrorActionPreference = $PrevEAP
			}
			if ($CompCode -ne 0) { Fail "component installation failed for profile=$InstallProfile" }
		}
		if ($OpenDesk) {
			& $GizExe desk --version
			if ($LASTEXITCODE -ne 0) { Fail 'Desk could not start. Check your installation.' }
			$DeskLink = New-GizDeskShortcut $GizExe ([Environment]::GetFolderPath('Programs'))
		}
	} finally {
		if ($null -eq $PrevVersion) { Remove-Item 'Env:@VARIABLES@_VERSION' -ErrorAction SilentlyContinue }
		else { $env:@VARIABLES@_VERSION = $PrevVersion }
	}
	if ($IsTty -and -not $env:NO_COLOR) {
		Write-Host ([char]0x2713) -ForegroundColor Green -NoNewline
		Write-Host " Gizlang $Version installed ($GizExe)"
	} else {
		Write-Host "OK Gizlang $Version installed ($GizExe)"
	}
	if ($PathAdded) { Write-Host "  Added $Bin to user PATH (open a new terminal to use it outside this session)." }
	if ($OpenDesk) {
		Write-Host 'Open Giz Desk again from the Windows Start menu. Keep the minimized Desk window open while you work.'
		Start-Process $DeskLink
	} elseif (-not $env:NO_NEXT) {
		Write-Host ''
		Write-Host '  Next:  giz init hello; cd hello; giz run main.giz'
		Write-Host '     or: giz serve qwen3.5-0.8b'
		Write-Host "  Docs:  $Site/docs/quickstart"
	}
}
