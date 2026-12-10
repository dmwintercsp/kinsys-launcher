package com.kintolauncher

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import org.json.JSONObject
import rikka.shizuku.Shizuku

/**
 * REAL Shizuku integration (KinSys 1.4.0).
 *
 * Before 1.4.0 the launcher faked this: a config flag the user flipped
 * in a setup sheet, and a "Not Connected" badge that was pure fiction.
 * Michael's correction (2026-12-07): the badge must tell the truth —
 * Shizuku genuinely detected (not installed / installed but not
 * running / running but not authorized / ready), and the privileged
 * silent toggles stay RESTRICTED until it is really connected, exactly
 * like Sensu. When ready, toggles run through Shizuku's shell-level
 * process execution (`svc`, `cmd`, `settings`).
 */
object KintoShizuku {

    const val PACKAGE = "moe.shizuku.privileged.api"
    private const val REQUEST_CODE = 4101

    /** Set by the shell host (MainActivity / overlay service) to push a
     *  JS notification into the web layer when the state changes. */
    @Volatile
    var pushJs: ((String) -> Unit)? = null

    @Volatile
    private var listenersRegistered = false

    private fun notifyChanged() {
        pushJs?.invoke("window.__kintoShizukuChanged && window.__kintoShizukuChanged()")
    }

    /** Registers binder/permission listeners once. Safe to call often. */
    fun attach() {
        if (listenersRegistered) return
        listenersRegistered = true
        try {
            Shizuku.addBinderReceivedListenerSticky { notifyChanged() }
            Shizuku.addBinderDeadListener { notifyChanged() }
            Shizuku.addRequestPermissionResultListener { _, _ -> notifyChanged() }
        } catch (t: Throwable) {
            // Shizuku provider unavailable — status reads as not ready.
        }
    }

    fun isInstalled(context: Context): Boolean {
        return try {
            context.packageManager.getPackageInfo(PACKAGE, 0)
            true
        } catch (e: PackageManager.NameNotFoundException) {
            false
        } catch (t: Throwable) {
            false
        }
    }

    fun binderAlive(): Boolean {
        return try {
            Shizuku.pingBinder()
        } catch (t: Throwable) {
            false
        }
    }

    fun permissionGranted(): Boolean {
        return try {
            binderAlive() &&
                Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED
        } catch (t: Throwable) {
            false
        }
    }

    fun isReady(): Boolean = permissionGranted()

    /** JSON: { installed, binderAlive, permissionGranted, ready } */
    fun statusJson(context: Context): String {
        val result = JSONObject()
        val alive = binderAlive()
        val granted = alive && permissionGranted()
        result.put("installed", isInstalled(context))
        result.put("binderAlive", alive)
        result.put("permissionGranted", granted)
        result.put("ready", granted)
        return result.toString()
    }

    fun requestPermission() {
        try {
            if (binderAlive() && !permissionGranted()) {
                Shizuku.requestPermission(REQUEST_CODE)
            }
        } catch (t: Throwable) {
            // Nothing to request against — the sheet shows the true state.
        }
    }

    /**
     * Opens the Shizuku app so the user can start its service; when it
     * is not installed, opens its Play Store listing instead. True when
     * something was opened.
     */
    fun openApp(context: Context): Boolean {
        if (isInstalled(context)) {
            val intent = context.packageManager.getLaunchIntentForPackage(PACKAGE)
            if (intent != null) {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                return try {
                    context.startActivity(intent)
                    true
                } catch (t: Throwable) {
                    false
                }
            }
        }
        return try {
            val market = Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=$PACKAGE"))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(market)
            true
        } catch (t: Throwable) {
            try {
                val web = Intent(
                    Intent.ACTION_VIEW,
                    Uri.parse("https://play.google.com/store/apps/details?id=$PACKAGE")
                ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(web)
                true
            } catch (t2: Throwable) {
                false
            }
        }
    }

    /**
     * Sets a privileged toggle silently through Shizuku. actionId uses
     * the web layer's ids; `on` is the target state. Returns false when
     * Shizuku is not ready or the command fails — never pretends.
     */
    fun setToggle(actionId: String, on: Boolean): Boolean {
        if (!isReady()) return false
        val command = when (actionId) {
            "shizuku-wifi" -> arrayOf("svc", "wifi", if (on) "enable" else "disable")
            "shizuku-bluetooth" -> arrayOf("svc", "bluetooth", if (on) "enable" else "disable")
            "shizuku-mobile-data" -> arrayOf("svc", "data", if (on) "enable" else "disable")
            "shizuku-dark-theme" -> arrayOf("cmd", "uimode", "night", if (on) "yes" else "no")
            "shizuku-battery-saver" ->
                arrayOf("settings", "put", "global", "low_power", if (on) "1" else "0")
            else -> return false
        }
        return runShell(command)
    }

    /**
     * Shizuku's process execution is a hidden API; it is reached by
     * reflection (the route most Shizuku clients use). Any failure —
     * including the method being unavailable — is an honest false.
     */
    private fun runShell(command: Array<String>): Boolean {
        return try {
            val method = Shizuku::class.java.getDeclaredMethod(
                "newProcess",
                Array<String>::class.java,
                Array<String>::class.java,
                String::class.java
            )
            method.isAccessible = true
            val process = method.invoke(null, command, null, null) as? Process ?: return false
            process.waitFor() == 0
        } catch (t: Throwable) {
            false
        }
    }
}
