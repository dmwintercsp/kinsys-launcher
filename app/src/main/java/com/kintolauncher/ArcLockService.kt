package com.kintolauncher

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.view.accessibility.AccessibilityEvent

/** Only the explicit Lock action uses this service. No events or window access. */
class ArcLockService : AccessibilityService() {
    public override fun onServiceConnected() {
        super.onServiceConnected()
        connected = this
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) = Unit
    override fun onInterrupt() = Unit

    override fun onUnbind(intent: Intent?): Boolean {
        if (connected === this) connected = null
        return super.onUnbind(intent)
    }

    override fun onDestroy() {
        if (connected === this) connected = null
        super.onDestroy()
    }

    companion object {
        @Volatile private var connected: ArcLockService? = null
        val available get() = connected != null

        // Never fall back to DevicePolicyManager, which forces credential entry.
        fun lock(): Boolean = try {
            connected?.performGlobalAction(GLOBAL_ACTION_LOCK_SCREEN) == true
        } catch (e: RuntimeException) {
            false
        }
    }
}
