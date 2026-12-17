# Kinto · Arc test downloads

Kinto reads the public [build manifest](arc.json) from this branch. Use **Kinto Settings → Software update** in version 1.8.0 and later.

For the initial installation of 1.8.0, join its numbered parts in binary order. Do not open individual parts as apps.

```sh
cat builds/1.8.0/KinSys-Arc-1.8.0.apk.??? > KinSys-Arc-1.8.0.apk
sha256sum KinSys-Arc-1.8.0.apk
apksigner verify --print-certs KinSys-Arc-1.8.0.apk
```

The SHA-256 of the joined 1.8.0 file is `710213eab2bc52270160b2391044198f2bd92b4d5d2945fe8cf6623e915ee29b`. Test signing certificate SHA-256 is `b9aeb68c31d7e24ff244a25b332d9b98d6f60730993b937d2229a8078b78d1c8`.

[Source and publishing instructions](https://github.com/dmwintercsp/kinsys-launcher/tree/kinsys-webview)
