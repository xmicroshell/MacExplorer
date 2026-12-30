#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "${REPO_ROOT}"

echo "=================================================================="
echo "  MacExplorer — Linux -> macOS Universal (.dmg & .app.zip) Builder"
echo "=================================================================="

if [[ "$(uname -s)" != "Linux" ]]; then
  echo "[!] This cross-compilation script is designed for Linux hosts (e.g. ubuntu-24.04)."
  exit 1
fi

CROSS_CACHE_DIR="${CROSS_CACHE_DIR:-${HOME}/.cache/macexplorer-macos-cross}"
SDK_VERSION="14.5"
SDK_ARCHIVE="MacOSX${SDK_VERSION}.sdk.tar.xz"
SDK_URL="https://github.com/joseluisq/macosx-sdks/releases/download/${SDK_VERSION}/${SDK_ARCHIVE}"
SDK_SHA256="6e146275d19f027faa2e8354da5e0267513abf013b8f16ad65a231653a2b1c5d"
SDK_DIR="${CROSS_CACHE_DIR}/MacOSX${SDK_VERSION}.sdk"

RCODESIGN_VERSION="0.29.0"
RCODESIGN_URL="https://github.com/indygreg/apple-platform-rs/releases/download/apple-codesign%2F${RCODESIGN_VERSION}/apple-codesign-${RCODESIGN_VERSION}-x86_64-unknown-linux-musl.tar.gz"
RCODESIGN_SHA256="dbe85cedd8ee4217b64e9a0e4c2aef92ab8bcaaa41f20bde99781ff02e600002"
RCODESIGN_BIN="${CROSS_CACHE_DIR}/bin/rcodesign"
DMG_BIN="${CROSS_CACHE_DIR}/bin/dmg"

mkdir -p "${CROSS_CACHE_DIR}/bin"

# 1. Locate required LLVM & system tools
find_llvm_tool() {
  local base="$1"
  if command -v "${base}" >/dev/null 2>&1; then
    command -v "${base}"
    return 0
  fi
  for ver in 20 19 18 17 16 15; do
    if command -v "${base}-${ver}" >/dev/null 2>&1; then
      command -v "${base}-${ver}"
      return 0
    fi
  done
  return 1
}

CLANG_BIN="$(find_llvm_tool clang)"
CLANGXX_BIN="$(find_llvm_tool clang++)"
LLVM_AR_BIN="$(find_llvm_tool llvm-ar)"
LLVM_LIPO_BIN="$(find_llvm_tool llvm-lipo)"
RUST_LLD_DIR="$(dirname "$(find "$(rustc --print sysroot)" -name rust-lld | head -n 1)")"

for req in "${CLANG_BIN}" "${LLVM_AR_BIN}" "${LLVM_LIPO_BIN}" genisoimage zip cmake python3; do
  if ! command -v "${req}" >/dev/null 2>&1 && [[ ! -x "${req}" ]]; then
    echo "[!] Missing required tool: ${req}"
    exit 1
  fi
done

echo "[1/7] Preparing macOS ${SDK_VERSION} SDK, rcodesign & libdmg-hfsplus in ${CROSS_CACHE_DIR}..."
if [[ ! -d "${SDK_DIR}/System/Library/Frameworks" ]]; then
  TMP_SDK="$(mktemp -d)"
  curl -fSL --retry 3 -o "${TMP_SDK}/${SDK_ARCHIVE}" "${SDK_URL}"
  echo "${SDK_SHA256}  ${TMP_SDK}/${SDK_ARCHIVE}" | sha256sum -c -
  tar -xf "${TMP_SDK}/${SDK_ARCHIVE}" -C "${CROSS_CACHE_DIR}"
  rm -rf "${TMP_SDK}"
fi

if [[ ! -x "${RCODESIGN_BIN}" ]]; then
  TMP_RC="$(mktemp -d)"
  curl -fSL --retry 3 -o "${TMP_RC}/rcodesign.tar.gz" "${RCODESIGN_URL}"
  echo "${RCODESIGN_SHA256}  ${TMP_RC}/rcodesign.tar.gz" | sha256sum -c -
  tar -xzf "${TMP_RC}/rcodesign.tar.gz" --strip-components=1 -C "${TMP_RC}"
  cp "${TMP_RC}/rcodesign" "${RCODESIGN_BIN}"
  chmod +x "${RCODESIGN_BIN}"
  rm -rf "${TMP_RC}"
fi

if [[ ! -x "${DMG_BIN}" ]]; then
  TMP_DMG="$(mktemp -d)"
  git clone --depth 1 https://github.com/fanquake/libdmg-hfsplus.git "${TMP_DMG}/libdmg-hfsplus"
  cmake -S "${TMP_DMG}/libdmg-hfsplus" -B "${TMP_DMG}/build" -DCMAKE_BUILD_TYPE=Release
  cmake --build "${TMP_DMG}/build" -j"$(nproc)"
  cp "${TMP_DMG}/build/dmg/dmg" "${DMG_BIN}"
  chmod +x "${DMG_BIN}"
  rm -rf "${TMP_DMG}"
fi

echo "[2/7] Ensuring Rust Apple Darwin targets are installed..."
rustup target add aarch64-apple-darwin x86_64-apple-darwin

# Read app metadata from src-tauri/tauri.conf.json
APP_VERSION="$(python3 -c 'import json; print(json.load(open("src-tauri/tauri.conf.json"))["version"])')"
PRODUCT_NAME="$(python3 -c 'import json; print(json.load(open("src-tauri/tauri.conf.json"))["productName"])')"
BUNDLE_ID="$(python3 -c 'import json; print(json.load(open("src-tauri/tauri.conf.json"))["identifier"])')"
MIN_MACOS="$(python3 -c 'import json; print(json.load(open("src-tauri/tauri.conf.json")).get("bundle", {}).get("macOS", {}).get("minimumSystemVersion", "11.0"))')"

export SDKROOT="${SDK_DIR}"
export MACOSX_DEPLOYMENT_TARGET="${MIN_MACOS}"
export PATH="${RUST_LLD_DIR}:${PATH}"

COMMON_DARWIN_LINK_FLAGS="-C link-arg=-syslibroot -C link-arg=${SDKROOT} -L native=${SDKROOT}/usr/lib -L framework=${SDKROOT}/System/Library/Frameworks -l framework=WebKit -l framework=AppKit -l framework=Foundation -l framework=CoreFoundation -l framework=QuickLookUI -l framework=Quartz -l framework=CoreGraphics -l framework=CoreServices -l framework=Carbon -l framework=Security -l framework=IOKit"

# Target-scoped C/ObjC toolchain env (leaves Linux host build.rs / proc-macros untouched)
export CC_aarch64_apple_darwin="${CLANG_BIN}"
export CXX_aarch64_apple_darwin="${CLANGXX_BIN}"
export AR_aarch64_apple_darwin="${LLVM_AR_BIN}"
export CFLAGS_aarch64_apple_darwin="--target=arm64-apple-macos${MIN_MACOS} -isysroot ${SDKROOT}"
export CXXFLAGS_aarch64_apple_darwin="--target=arm64-apple-macos${MIN_MACOS} -isysroot ${SDKROOT}"
export CARGO_TARGET_AARCH64_APPLE_DARWIN_LINKER="rust-lld"
export CARGO_TARGET_AARCH64_APPLE_DARWIN_RUSTFLAGS="${COMMON_DARWIN_LINK_FLAGS}"

export CC_x86_64_apple_darwin="${CLANG_BIN}"
export CXX_x86_64_apple_darwin="${CLANGXX_BIN}"
export AR_x86_64_apple_darwin="${LLVM_AR_BIN}"
export CFLAGS_x86_64_apple_darwin="--target=x86_64-apple-macos${MIN_MACOS} -isysroot ${SDKROOT}"
export CXXFLAGS_x86_64_apple_darwin="--target=x86_64-apple-macos${MIN_MACOS} -isysroot ${SDKROOT}"
export CARGO_TARGET_X86_64_APPLE_DARWIN_LINKER="rust-lld"
export CARGO_TARGET_X86_64_APPLE_DARWIN_RUSTFLAGS="${COMMON_DARWIN_LINK_FLAGS}"

echo "[3/7] Cross-compiling Tauri v2 release binary for Apple Silicon (aarch64-apple-darwin)..."
npx tauri build --target aarch64-apple-darwin --no-bundle

echo "[4/7] Cross-compiling Tauri v2 release binary for Intel Mac (x86_64-apple-darwin)..."
npx tauri build --target x86_64-apple-darwin --no-bundle --config '{"build":{"beforeBuildCommand":""}}'

ARM64_BIN="src-tauri/target/aarch64-apple-darwin/release/macexplorer"
X64_BIN="src-tauri/target/x86_64-apple-darwin/release/macexplorer"
test -f "${ARM64_BIN}"
test -f "${X64_BIN}"

echo "[5/7] Merging Universal Mach-O binary & assembling ${PRODUCT_NAME}.app bundle..."
OUT_ROOT="src-tauri/target/universal-apple-darwin/release/bundle/macos"
APP_BUNDLE="${OUT_ROOT}/${PRODUCT_NAME}.app"
rm -rf "${APP_BUNDLE}"
mkdir -p "${APP_BUNDLE}/Contents/MacOS" "${APP_BUNDLE}/Contents/Resources"

"${LLVM_LIPO_BIN}" -create -output "${APP_BUNDLE}/Contents/MacOS/macexplorer" "${ARM64_BIN}" "${X64_BIN}"
chmod 755 "${APP_BUNDLE}/Contents/MacOS/macexplorer"

ARCHS="$("${LLVM_LIPO_BIN}" -archs "${APP_BUNDLE}/Contents/MacOS/macexplorer")"
echo "  -> Universal Mach-O architectures: ${ARCHS}"
if [[ "${ARCHS}" != *"x86_64"* || "${ARCHS}" != *"arm64"* ]]; then
  echo "[!] Expected both x86_64 and arm64 slices in Universal binary, got: ${ARCHS}"
  exit 1
fi

cp "src-tauri/icons/icon.icns" "${APP_BUNDLE}/Contents/Resources/icon.icns"
printf 'APPL????' > "${APP_BUNDLE}/Contents/PkgInfo"

cat > "${APP_BUNDLE}/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>English</string>
  <key>CFBundleDisplayName</key>
  <string>${PRODUCT_NAME}</string>
  <key>CFBundleExecutable</key>
  <string>macexplorer</string>
  <key>CFBundleIconFile</key>
  <string>icon.icns</string>
  <key>CFBundleIdentifier</key>
  <string>${BUNDLE_ID}</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>${PRODUCT_NAME}</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>${APP_VERSION}</string>
  <key>CFBundleVersion</key>
  <string>${APP_VERSION}</string>
  <key>CSResourcesFileMapped</key>
  <true/>
  <key>LSApplicationCategoryType</key>
  <string>public.app-category.utilities</string>
  <key>LSMinimumSystemVersion</key>
  <string>${MIN_MACOS}</string>
  <key>LSRequiresCarbon</key>
  <true/>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSSupportsAutomaticGraphicsSwitching</key>
  <true/>
  <key>NSDesktopFolderUsageDescription</key>
  <string>${PRODUCT_NAME} needs access to browse and manage files on your Desktop.</string>
  <key>NSDocumentsFolderUsageDescription</key>
  <string>${PRODUCT_NAME} needs access to browse and manage files in your Documents folder.</string>
  <key>NSDownloadsFolderUsageDescription</key>
  <string>${PRODUCT_NAME} needs access to browse and manage files in your Downloads folder.</string>
  <key>NSRemovableVolumesUsageDescription</key>
  <string>${PRODUCT_NAME} needs access to browse and manage external drives and volumes.</string>
  <key>CFBundleDocumentTypes</key>
  <array>
    <dict>
      <key>CFBundleTypeName</key>
      <string>Folder</string>
      <key>CFBundleTypeRole</key>
      <string>Viewer</string>
      <key>LSHandlerRank</key>
      <string>Alternate</string>
      <key>CFBundleTypeOSTypes</key>
      <array>
        <string>fold</string>
        <string>disk</string>
      </array>
      <key>LSItemContentTypes</key>
      <array>
        <string>public.folder</string>
        <string>public.directory</string>
        <string>public.volume</string>
      </array>
    </dict>
    <dict>
      <key>CFBundleTypeName</key>
      <string>All Items (Reveal in File Viewer)</string>
      <key>CFBundleTypeRole</key>
      <string>Viewer</string>
      <key>LSHandlerRank</key>
      <string>None</string>
      <key>CFBundleTypeOSTypes</key>
      <array>
        <string>****</string>
      </array>
      <key>LSItemContentTypes</key>
      <array>
        <string>public.item</string>
        <string>public.data</string>
        <string>public.content</string>
      </array>
    </dict>
  </array>
</dict>
</plist>
EOF

echo "[6/7] Applying deep ad-hoc Apple code signature via rcodesign..."
"${RCODESIGN_BIN}" sign "${APP_BUNDLE}"
test -f "${APP_BUNDLE}/Contents/_CodeSignature/CodeResources"

echo "[7/7] Packaging macOS Universal .app.zip & compressed UDIF .dmg..."
RELEASE_DIR="${RELEASE_OUT_DIR:-${REPO_ROOT}/release-assets}"
mkdir -p "${RELEASE_DIR}"
RELEASE_DIR="$(cd "${RELEASE_DIR}" && pwd)"

ZIP_OUT="${RELEASE_DIR}/${PRODUCT_NAME}_${APP_VERSION}_macos_universal.app.zip"
DMG_OUT="${RELEASE_DIR}/${PRODUCT_NAME}_${APP_VERSION}_macos_universal.dmg"
rm -f "${ZIP_OUT}" "${DMG_OUT}"

(
  cd "${OUT_ROOT}"
  zip -ry -9 -q "${ZIP_OUT}" "${PRODUCT_NAME}.app"
)

TMP_DMG_WORK="$(mktemp -d)"
mkdir -p "${TMP_DMG_WORK}/stage"
cp -a "${APP_BUNDLE}" "${TMP_DMG_WORK}/stage/${PRODUCT_NAME}.app"
ln -s /Applications "${TMP_DMG_WORK}/stage/Applications"

genisoimage -quiet -D -V "${PRODUCT_NAME}" -no-pad -r -apple \
  -o "${TMP_DMG_WORK}/uncompressed.iso" "${TMP_DMG_WORK}/stage"
"${DMG_BIN}" "${TMP_DMG_WORK}/uncompressed.iso" "${DMG_OUT}" >/dev/null
"${RCODESIGN_BIN}" sign "${DMG_OUT}" >/dev/null 2>&1 || true
rm -rf "${TMP_DMG_WORK}"

echo ""
echo "Success! Built macOS Universal release artifacts on Linux:"
ls -lh "${ZIP_OUT}" "${DMG_OUT}"
