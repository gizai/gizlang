# SPDX-FileCopyrightText: 2026 Giz Inc.
# SPDX-License-Identifier: Apache-2.0

# Install Gizlang on Windows: irm https://gizstack.com/install.ps1 | iex
# The same steps as https://gizstack.com/install: download the official
# installer from its content address, check its SHA-256 against that address
# and run it. The installer verifies the release signature and every file hash.
# Environment: @VARIABLES@_INSTALL (default %USERPROFILE%\@HOME@), @VARIABLES@_VERSION,
#   GIZ_PROFILE (@PROFILES_PIPE@, default @DEFAULT_PROFILE@), GIZ_WITH (comma-separated components),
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
	$Root = if ($env:@VARIABLES@_INSTALL) { $env:@VARIABLES@_INSTALL } elseif ($env:GIZLANG_INSTALL) { $env:GIZLANG_INSTALL } else { Join-Path $env:USERPROFILE '@HOME@' }
	if (-not [IO.Path]::IsPathRooted($Root)) { Fail "GIZ_INSTALL must be an absolute path: $Root" }
	$Work = Join-Path ([IO.Path]::GetTempPath()) ([Guid]::NewGuid())
	New-Item -ItemType Directory -Path $Work | Out-Null
	try {
		$Installer = Join-Path $Work '@COMMAND@-installer.exe'
		Write-Host "Downloading the Gizlang $Version installer for $Target (profile: $InstallProfile)"
		$Req = [Net.HttpWebRequest]::Create("$Site/objects/sha256/$Digest")
		$Req.AutomaticDecompression = [Net.DecompressionMethods]::GZip -bor [Net.DecompressionMethods]::Deflate
		if ($Token -ne '') { $Req.Headers.Add('Authorization', "Bearer $Token") }
		$Resp = $Req.GetResponse()
		try {
			$In = $Resp.GetResponseStream()
			$Out = [IO.File]::Create($Installer)
			try { $In.CopyTo($Out) } finally { $Out.Dispose(); $In.Dispose() }
		} finally { $Resp.Dispose() }
		$Actual = (Get-FileHash -Algorithm SHA256 $Installer).Hash.ToLower()
		if ($Actual -ne $Digest) { Fail "the installer SHA-256 is $Actual, not $Digest; nothing was installed" }
		& $Installer --root $Root
		if ($LASTEXITCODE -ne 0) { Fail 'the installer failed; the previous version, if any, stays active' }
	} finally { Remove-Item -Recurse -Force $Work }
	$Bin = Join-Path $Root 'bin'
	if (-not $env:NO_MODIFY_PATH) {
		$UserPath = [Environment]::GetEnvironmentVariable('Path', 'User')
		if (($UserPath -split ';') -notcontains $Bin) { [Environment]::SetEnvironmentVariable('Path', "$Bin;$UserPath", 'User'); Write-Host "Added $Bin to your user PATH. Open a new terminal." }
	}
	$env:Path = "$Bin;$env:Path"
	$GizExe = Join-Path $Bin 'giz.exe'
	# Pin verification and component setup to the newly installed version so a package.json in the current directory never hijacks install.
	$PrevVersion = $env:@VARIABLES@_VERSION
	$env:@VARIABLES@_VERSION = $Version
	try {
		& $GizExe --version
		if ($LASTEXITCODE -ne 0) { Fail "installed giz.exe failed verification (exit $LASTEXITCODE)" }
		# Remove legacy duplicate gizlang.exe from older installs so bin/ contains only giz.exe.
		$LegacyExe = Join-Path $Bin 'gizlang.exe'
		if (Test-Path $LegacyExe) { Remove-Item -Force $LegacyExe -ErrorAction SilentlyContinue }
		Set-Content -Path (Join-Path $Root '.giz-install') -Value "gizlang $Version" -ErrorAction SilentlyContinue
		if ($InstallProfile -ne 'minimal' -or $env:GIZ_WITH) {
			$CompArgs = @('component', 'add')
			if ($InstallProfile -ne 'minimal') { $CompArgs += @('--profile', $InstallProfile) }
			if ($env:GIZ_WITH) { $CompArgs += ($env:GIZ_WITH -split ',') }
			# Explicit GIZ_PROFILE / GIZ_WITH is explicit consent; piped irm | iex may be non-interactive.
			$CompArgs += '--yes'
			& $GizExe @CompArgs
			if ($LASTEXITCODE -ne 0) { Fail "component installation failed for profile=$InstallProfile" }
		}
	} finally {
		if ($null -eq $PrevVersion) { Remove-Item 'Env:@VARIABLES@_VERSION' -ErrorAction SilentlyContinue }
		else { $env:@VARIABLES@_VERSION = $PrevVersion }
	}
	Write-Host ''
	if (-not $env:NO_NEXT) {
		Write-Host 'Next:  giz init hello; cd hello; giz run main.giz'
		Write-Host '   or: giz serve qwen3.5-0.8b'
	}
	Write-Host "Docs:  $Site/docs/quickstart"
}
