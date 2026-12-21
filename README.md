# Kinto Launcher updates

Use **Check for updates** in the launcher to download and install your signed Android update.

The `kinsys-updates` branch serves two independent feeds.

- [Kinto Preview](https://github.com/dmwintercsp/kinsys-launcher/tree/kinsys-updates/preview) for `com.kintolauncher.kinsys.preview`
- [Legacy KinSys Arc](https://github.com/dmwintercsp/kinsys-launcher/tree/kinsys-updates/builds) for `com.kintolauncher.kinsys.arc`

Each feed describes a signed APK split into numbered parts. The updater joins the parts in order and checks the size, SHA-256, package, version and signing certificate before installation. Individual parts cannot be installed on their own.
