package com.kintolauncher

import android.app.ActivityOptions
import android.os.Build
import android.app.Notification
import android.app.PendingIntent
import android.content.Context
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject

/**
 * Notification listener with two jobs:
 *  1. Its declaration is what lets MediaSessionManager hand the bridge
 *     the device's active media sessions.
 *  2. It reconciles a live, in-memory index of notifications
 *     that the bridge serves to the web layer, where the on-device AI
 *     classifies them into the Aura brief / shield digest.
 * Nothing leaves the phone. Inert until the user grants notification
 * access to Kinto in Android settings.
 */
class KintoNotificationListener : NotificationListenerService() {

    override fun onListenerConnected() {
        super.onListenerConnected()
        clearSnapshot()
        service = this
        reconcile()
    }

    // Run on the listener thread, never the synchronous JS bridge. Re-reading
    // Android fills holes after process restarts, bursts and missed callbacks.
    private fun reconcile() {
        val active = runCatching { activeNotifications }.getOrNull() ?: return
        val keys = active.mapTo(HashSet()) { it.key }
        synchronized(recent) {
            recent.keys.retainAll(keys)
            intents.keys.retainAll(keys)
            actions.keys.retainAll(keys)
        }
        active.sortedBy { it.postTime }.forEach { capture(it, true) }
        connected = true
        changed()
    }

    override fun onListenerDisconnected() {
        clearSnapshot()
        super.onListenerDisconnected()
    }

    override fun onDestroy() {
        clearSnapshot()
        super.onDestroy()
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return
        capture(sbn, false)
        changed()
    }

    private fun capture(sbn: StatusBarNotification, refreshing: Boolean) {
        val notification = sbn.notification ?: return
        val selfTest = sbn.packageName == packageName
        if (selfTest && (refreshing || !ShieldTest.matches(this,sbn))) return
        val old = synchronized(recent) { recent[sbn.key] }
        if (refreshing && old?.optLong("postedAt") == sbn.postTime) return
        val extras = notification.extras
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
        val text = sequenceOf(Notification.EXTRA_BIG_TEXT, Notification.EXTRA_TEXT)
            .mapNotNull { extras.getCharSequence(it)?.toString()?.trim()?.takeIf(String::isNotEmpty) }
            .firstOrNull() ?: extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)
                ?.lastOrNull()?.toString()?.trim().orEmpty()
        val ignore = Notification.FLAG_ONGOING_EVENT or Notification.FLAG_GROUP_SUMMARY
        if (notification.flags and ignore != 0 || (title.isEmpty() && text.isEmpty())) {
            forget(sbn.key)
            return
        }

        val appLabel = try {
            val pm = applicationContext.packageManager
            pm.getApplicationLabel(pm.getApplicationInfo(sbn.packageName, 0)).toString()
        } catch (e: Exception) {
            sbn.packageName
        }

        val contentIntent = notification.contentIntent
        val capabilities = AlertCapabilities(sbn.packageName,notification)
        val entry = JSONObject()
        capabilities.describe(entry)
        entry.put("conversation",notification.shortcutId!=null || extras.containsKey(Notification.EXTRA_MESSAGES))
        entry.put("id", sbn.key)
        entry.put("revision", ++revision)
        entry.put("packageName", sbn.packageName)
        entry.put("appLabel", appLabel)
        entry.put("title", title)
        entry.put("text", text.take(1500))
        entry.put("postedAt", sbn.postTime)
        entry.put("firstSeen", old?.optLong("firstSeen") ?: sbn.postTime)
        entry.put("category", notification.category)
        entry.put("canOpen", contentIntent?.isActivity == true)
        entry.put("clearable", sbn.isClearable)
        if (selfTest) {
            ShieldTest.receive(this,entry)
            return
        }
        // Sender exceptions are scoped to the app and conversation title.
        // Never persist raw titles, message text, notification keys or codes.
        val email = notification.category==Notification.CATEGORY_EMAIL || sbn.packageName=="com.google.android.gm"
        if (title.isNotBlank() && title != appLabel && (email || notification.category==Notification.CATEGORY_MESSAGE)) {
            val chatId = notification.shortcutId?.takeUnless { email }
            val identity = sbn.packageName + "|" + (chatId ?: title.trim().lowercase())
            val digest = java.security.MessageDigest.getInstance("SHA-256").digest(identity.toByteArray())
            entry.put("senderKey", java.math.BigInteger(1, digest).toString(16).padStart(64, '0'))
        }
        synchronized(recent) {
            recent[sbn.key] = entry
            actions[sbn.key] = capabilities
            dismissals.remove(sbn.key)
            if (contentIntent == null) intents.remove(sbn.key) else intents[sbn.key] = contentIntent
        }
        if (!refreshing && sbn.isClearable && connected) dismissPromotion(sbn.key,entry.getLong("revision"))
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification?, ranking: RankingMap?, reason:Int) {
        val key = sbn?.key ?: return
        if (sbn.packageName == packageName) {
            ShieldTest.removed(this,sbn,reason)
            return
        }
        val attempt = dismissals[key]
        if (attempt != null && attempt.first.optLong("postedAt") == sbn.postTime) {
            dismissals.remove(key)
            if (reason == REASON_LISTENER_CANCEL) NativeShield.record(this,attempt.first,attempt.second)
            // A swipe, replacement or withdrawal by the source app is not a Shield dismissal.
            changed()
        }
        if (synchronized(recent) { recent[key]?.optLong("postedAt") } != sbn.postTime) return
        onNotificationRemoved(sbn)
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification?) {
        val key = sbn?.key ?: return
        forget(key)
        changed()
    }

    companion object {
        @Volatile var connected = false
            private set

        private val actions = mutableMapOf<String,AlertCapabilities>()
        private val dismissals = mutableMapOf<String,Pair<JSONObject,String>>()
        fun reply(id:String, rev:Long, context:Context, text:String):Boolean {
            val cap = synchronized(recent) { if (!current(id,rev)) return false else actions[id] }
            return cap?.sendReply(context,text)==true
        }

        private var service: KintoNotificationListener? = null
        private fun forget(key: String) {
            synchronized(recent) {
                recent.remove(key)
                intents.remove(key)
                actions.remove(key)
                dismissals.remove(key)
            }
        }

        private fun clearSnapshot() {
            connected = false
            service = null
            synchronized(recent) {
                intents.clear()
                actions.clear()
                dismissals.clear()
                recent.clear()
            }
            changed()
        }

        private val reconcileTask = Runnable { service?.reconcile() }
        fun refresh() {
            handler.post { if (!handler.hasCallbacks(reconcileTask)) handler.postDelayed(reconcileTask, 80) }
        }

        private fun dismissPromotion(id: String, rev: Long) {
            handler.post {
                val listener = service ?: return@post
                val entry = synchronized(recent) { recent[id] } ?: return@post
                if (!current(id, rev) || !entry.optBoolean("clearable")) return@post
                val raw = RoutineMemory.read(listener)
                if (!raw.contains("dismissPromosSince")) return@post
                val settings = runCatching { JSONObject(raw) }.getOrNull() ?: return@post
                val reason = NativeShield.reason(entry,settings,System.currentTimeMillis()) ?: return@post
                if (dismissals.containsKey(id)) return@post
                val attempt = entry to reason
                dismissals[id] = attempt
                fun failed(cause: String) {
                    if (dismissals[id] !== attempt) return
                    dismissals.remove(id)
                    NativeShield.record(listener,entry,reason,cause)
                    changed()
                }
                if (!cancelLive(entry)) failed("request")
                else handler.postDelayed({ failed("timeout") },8000L)
            }
        }

        // Shared by automatic filtering and the isolated self-test. Never cancel a replacement.
        internal fun cancelLive(entry: JSONObject): Boolean {
            val listener = service ?: return false
            val id = entry.getString("id")
            return runCatching {
                val live = listener.getActiveNotifications(arrayOf(id))?.singleOrNull() ?: return false
                if (live.key != id || live.postTime != entry.optLong("postedAt") || !live.isClearable ||
                    live.packageName != entry.optString("packageName")) return false
                if (live.packageName == listener.packageName && !ShieldTest.matches(listener,live)) return false
                listener.cancelNotification(id)
                true
            }.getOrDefault(false)
        }

        // A pulse carries no content. Coalesce bursts and let each live surface
        // fetch the same revision-checked snapshot through the existing bridge.
        private val observers = java.util.WeakHashMap<KintoNativeBridge, Boolean>()
        private val handler by lazy { android.os.Handler(android.os.Looper.getMainLooper()) }
        private val pulse = Runnable {
            synchronized(observers) { observers.keys.toList() }.forEach { it.notificationsChanged() }
        }
        fun observe(bridge: KintoNativeBridge) {
            synchronized(observers) { observers[bridge] = true }
        }
        private fun changed() {
            if (!handler.hasCallbacks(pulse)) handler.postDelayed(pulse, 120)
        }

        fun current(id: String, rev: Long): Boolean = synchronized(recent) {
            connected && recent[id]?.let { it.optLong("revision") == rev && !it.optBoolean("hidden") } == true
        }

        private var revision = 0L

        // Only a still-active revision may receive a model result. Never persist messages.
        fun updateBrief(id: String, rev: Long, value: String) {
            synchronized(recent) {
                val entry = recent[id]?.takeIf { it.optLong("revision") == rev } ?: return
                if (value == "hide") entry.put("hidden", true)
                else if (value.length < 12000) runCatching { entry.put("analysis", JSONObject(value)) }
                changed()
            }
        }

        private val recent = LinkedHashMap<String, JSONObject>()
        private val intents = LinkedHashMap<String, PendingIntent>()

        fun recentAsJson(): String {
            val array = JSONArray()
            synchronized(recent) {
                for (entry in recent.values.sortedByDescending { it.optLong("postedAt") }) array.put(entry)
            }
            return array.toString()
        }

        // API 36 MODE_BACKGROUND_ACTIVITY_START_ALLOW_IF_VISIBLE = 4.
        // Keep compileSdk 35. Never grant ALLOW_ALWAYS to another app.
        fun senderMode(sdk: Int): Int = if (sdk >= 36) 4 else ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED

        @Suppress("WrongConstant")
        fun launchOptions(): ActivityOptions {
            val options = ActivityOptions.makeBasic()
            if (Build.VERSION.SDK_INT >= 34) {
                options.pendingIntentBackgroundActivityStartMode = senderMode(Build.VERSION.SDK_INT)
            }
            return options
        }

        // True means Android accepted the request. It cannot confirm the destination.
        fun openIntent(id: String, context: Context, rev: Long? = null): Boolean =
            openLink(id,context,rev,null)

        fun openLink(id:String, context:Context, rev:Long?, index:Int?):Boolean {
            val intent = synchronized(recent) {
                if (rev != null && !current(id, rev)) return false
                if (index==null) intents[id]?.takeIf { it.isActivity } else actions[id]?.link(index)
            } ?: return false
            return try {
                // Only a user release/tap invokes this method. Android 14+ requires
                // sender opt-in to use the visible launcher's start privileges.
                if (Build.VERSION.SDK_INT >= 34) {
                    intent.send(context, 0, null, null, null, null, launchOptions().toBundle())
                } else intent.send(context, 0, null)
                true
            } catch (e: PendingIntent.CanceledException) {
                synchronized(recent) { if (intents[id] == intent) intents.remove(id) }
                false
            } catch (e: Exception) {
                false
            }
        }
    }
}
