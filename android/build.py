"""Windows: python -I android/build.py [--verify-only]. Uses the installed SDK 34 and JDK 17."""
import argparse
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import time
import zipfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
WORK = ROOT / 'work' / 'xuanji-apk'
TITLE = '江湖轮回录·玄机卷'
HTML = ROOT / (TITLE + '.html')
APK = ROOT / (TITLE + '.apk')
PACKAGE = 'cn.dreamgamebuild.jianghu.xuanji'
MAIN = PACKAGE + '.GameActivity'

# Only this child process and its signing tools see the password. No password in
# command arguments, files, logs, or the parent environment. The random bytes
# are encrypted with Windows DPAPI (CurrentUser) in an owner-only directory.
SIGN = r'''
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$dir = $env:JH_SIGN_DIR
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User
if (![IO.Directory]::Exists($dir)) {
    $acl = [Security.AccessControl.DirectorySecurity]::new()
    $acl.SetAccessRuleProtection($true, $false)
    $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new(
        $sid,'FullControl','ContainerInherit,ObjectInherit','None','Allow'))
    [void][IO.Directory]::CreateDirectory($dir, $acl)
}
$acl = [IO.Directory]::GetAccessControl($dir)
if (([IO.File]::GetAttributes($dir) -band [IO.FileAttributes]::ReparsePoint) -or
    !$acl.AreAccessRulesProtected) { throw 'Expected a private signing directory' }
foreach ($rule in $acl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])) {
    if ($rule.IdentityReference -ne $sid) { throw 'Unexpected signing directory ACL' }
}
$store = [IO.Path]::Combine($dir,'test.p12')
$vault = [IO.Path]::Combine($dir,'test.dpapi')
$fresh = ![IO.File]::Exists($store)
if ($fresh) {
    if ([IO.File]::Exists($vault) -or [IO.File]::Exists('previous.apk')) {
        throw 'Restore the original test signing identity before rebuilding'
    }
    $random = [byte[]]::new(32)
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($random)
    $encrypted = [Security.Cryptography.ProtectedData]::Protect($random,$null,'CurrentUser')
    [IO.File]::WriteAllBytes($vault, $encrypted)
} else {
    $random = [Security.Cryptography.ProtectedData]::Unprotect(
        [IO.File]::ReadAllBytes($vault),$null,'CurrentUser')
}
$env:JH_LOCAL_PASS = [Convert]::ToBase64String($random)
if ($fresh) {
    & $env:JH_KEYTOOL -genkeypair -keystore $store -storetype PKCS12 -alias xuanji `
        -storepass:env JH_LOCAL_PASS -keypass:env JH_LOCAL_PASS -keyalg RSA -keysize 3072 `
        -validity 10950 -dname 'CN=Jianghu Xuanji Local Test' -noprompt
    if ($LASTEXITCODE -ne 0) { throw 'Cannot create test signing identity' }
}
& $env:JH_JAVA -jar $env:JH_SIGNER sign --ks $store --ks-key-alias xuanji `
    --ks-pass env:JH_LOCAL_PASS --key-pass env:JH_LOCAL_PASS --v2-signing-enabled true `
    --v3-signing-enabled true --v4-signing-enabled false --out signed.apk aligned.apk
if ($LASTEXITCODE -ne 0) { throw 'APK signing failed' }
'''


def require(ok, reason):
    if not ok:
        raise SystemExit(reason)


def verify_orientation(tree):
    # In aapt2 xmltree, the next E: starts another element, including child elements.
    orientations = []
    for node in re.split(r'(?m)^[ \t]*E: ', tree):
        if not node.startswith('activity '):
            continue
        attrs = dict(re.findall(
            r'(?m)^[ \t]*A: http://schemas\.android\.com/apk/res/android:'
            r'(name|screenOrientation)\(0x[0-9a-fA-F]+\)=(\S+)', node))
        if attrs.get('name') in ('".GameActivity"', f'"{MAIN}"'):
            orientations.append(attrs.get('screenOrientation', ''))
    require(len(orientations) == 1 and re.fullmatch(r'6|0x0*6', orientations[0]),
            'Expected GameActivity android:screenOrientation=sensorLandscape (6)')


def tools():
    jdk = os.environ.get('JAVA_HOME')
    binary = shutil.which('keytool.exe')
    require(jdk or binary, 'Set JAVA_HOME to JDK 17.')
    java = Path(jdk) / 'bin' if jdk else Path(binary).resolve().parent
    for base in (os.getenv('ANDROID_SDK_ROOT'), os.getenv('ANDROID_HOME'),
                 'C:/Android/Sdk', Path(os.environ['LOCALAPPDATA']) / 'Android/Sdk'):
        if not base:
            continue
        build = Path(base) / 'build-tools/34.0.0'
        jar = Path(base) / 'platforms/android-34/android.jar'
        if (build / 'lib/apksigner.jar').is_file() and jar.is_file():
            return java, build, jar
    raise SystemExit('Android SDK platform 34 and Build Tools 34.0.0 required.')


def build(tmp, verify_only):
    jdk, sdk, platform = tools()
    java = jdk / 'java.exe'
    aapt = sdk / 'aapt2.exe'
    signer = sdk / 'lib/apksigner.jar'

    def run(*args, capture=False, env=None):
        p = subprocess.run(args, cwd=tmp, env=env, check=True,
                           stdout=subprocess.PIPE if capture else None)
        if capture:
            return p.stdout.decode('utf-8', errors='replace')

    def identity(path):
        report = run(java, '-Duser.language=en', '-jar', signer, 'verify',
                     '--verbose', '--print-certs', path, capture=True)
        for scheme in (2, 3):
            require(re.search(rf'Verified using v{scheme} scheme .*: true', report),
                    f'v{scheme} signature missing')
        cert = re.findall(r'Signer #\d+ certificate SHA-256 digest: ([0-9a-fA-F]{64})', report)
        require(len(cert) == 1, 'Expected exactly one APK signer')
        info = run(aapt, 'dump', 'badging', path, capture=True)
        version = re.search(r"versionCode='(\d+)'", info)
        require(version and f"package: name='{PACKAGE}'" in info, 'Unexpected APK identity')
        return cert[0], int(version[1]), info

    source = HTML.read_bytes()
    require(source and '</html>' in source.decode('utf-8').lower(), 'Incomplete HTML')
    previous = None
    if APK.exists():
        shutil.copyfile(APK, tmp / 'previous.apk')  # ASCII names for SDK tools on Windows.
        previous = identity('previous.apk')
    if verify_only:
        require(previous, 'Build the APK first.')
        result = tmp / 'previous.apk'
        cert, code, info = previous
    else:
        code = max(int(time.time()) - 1704067200, previous[1] + 1 if previous else 1)
        run(aapt, 'compile', '--dir', HERE / 'res', '-o', 'resources.zip')
        run(aapt, 'link', '-o', 'raw.apk', '-I', platform, '--manifest', HERE / 'AndroidManifest.xml',
            '--version-code', str(code), '--version-name', f'1.0.{code}', 'resources.zip')
        classes = tmp / 'classes'
        classes.mkdir()
        run(jdk / 'javac.exe', '--release', '8', '-encoding', 'UTF-8', '-proc:none',
            '-classpath', platform, '-d', classes, *sorted((HERE / 'src').rglob('*.java')))
        run(java, '-cp', sdk / 'lib/d8.jar', 'com.android.tools.r8.D8', '--min-api', '26',
            '--lib', platform, '--output', tmp, *sorted(classes.rglob('*.class')))
        with zipfile.ZipFile(tmp / 'raw.apk', 'a', zipfile.ZIP_DEFLATED) as z:
            z.write(tmp / 'classes.dex', 'classes.dex')
            z.writestr('assets/index.html', source)
        run(sdk / 'zipalign.exe', '4', 'raw.apk', 'aligned.apk')
        private = Path(os.environ['LOCALAPPDATA']).resolve() / 'JianghuXuanjiTestSigning'
        require(not private.resolve().is_relative_to(ROOT), 'Signing directory must be outside project')
        ps = Path(os.environ['SystemRoot']) / 'System32/WindowsPowerShell/v1.0/powershell.exe'
        run(ps, '-NoProfile', '-NonInteractive', '-Command', SIGN,
            env=dict(os.environ, JH_SIGN_DIR=str(private), JH_JAVA=str(java),
                     JH_KEYTOOL=str(jdk / 'keytool.exe'), JH_SIGNER=str(signer)))
        result = tmp / 'signed.apk'
        cert, signed_code, info = identity(result)
        require(code == signed_code, 'Wrong version code')
        require(not previous or previous[0] == cert, 'Signing certificate changed; old APK preserved')

    run(sdk / 'zipalign.exe', '-c', '4', result)
    resources = run(aapt, 'dump', 'resources', result, capture=True)
    require(all(k in resources for k in ('string/app_name', 'style/GameTheme', 'drawable/seal')),
            'Missing resources')
    require(all(k in info for k in (f"launchable-activity: name='{MAIN}'", f"application-label:'{TITLE}'",
                                     "sdkVersion:'26'", "targetSdkVersion:'34'")), 'Invalid manifest')
    permissions = [line.strip() for line in info.splitlines() if 'uses-permission' in line]
    require(permissions == ["uses-permission: name='android.permission.INTERNET'"]
            and 'application-debuggable' not in info, 'Expected only INTERNET and no debug flag')
    verify_orientation(run(aapt, 'dump', 'xmltree', '--file', 'AndroidManifest.xml', result, capture=True))
    with zipfile.ZipFile(result) as z:
        require(not z.testzip() and len(set(z.namelist())) == len(z.namelist()), 'Invalid ZIP')
        require(z.getinfo('resources.arsc').compress_type == zipfile.ZIP_STORED, 'Compressed resource table')
        require(MAIN.replace('.', '/').encode() in z.read('classes.dex'), 'Activity missing from DEX')
        require(z.read('assets/index.html') == source == HTML.read_bytes(),
                'HTML changed or differs from the embedded game. Rebuild.')
    if not verify_only:
        require((tmp / 'previous.apk').read_bytes() == APK.read_bytes() if previous else not APK.exists(),
                'Another build replaced the output. Rebuild.')
        result.replace(APK)
    print(f'{PACKAGE} versionCode={code} Android 26-34 (min-target)')
    print('OK: APK v2+v3, zipalign, resources, launcher, sensorLandscape (6), DEX, INTERNET only, exact HTML')
    if previous and not verify_only:
        print(f'OK: same certificate, upgraded from versionCode={previous[1]}')
    print(f'HTML {len(source)} bytes SHA256 {hashlib.sha256(source).hexdigest()}')
    print(f'APK  {APK.stat().st_size} bytes SHA256 {hashlib.sha256(APK.read_bytes()).hexdigest()}')
    print(APK)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--verify-only', action='store_true')
    args = parser.parse_args()
    WORK.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=WORK) as folder:
        build(Path(folder), args.verify_only)
