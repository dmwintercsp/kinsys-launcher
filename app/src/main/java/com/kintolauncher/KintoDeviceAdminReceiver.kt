package com.kintolauncher

import android.app.admin.DeviceAdminReceiver

/**
 * Device-admin receiver whose only requested policy is force-lock, so the
 * Lock slice can lock the phone for real. Inert until the user activates
 * Kinto as a device admin in Android settings (the bridge opens that
 * screen on first use).
 */
class KintoDeviceAdminReceiver : DeviceAdminReceiver()
