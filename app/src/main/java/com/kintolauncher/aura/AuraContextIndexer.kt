package com.kintolauncher.aura

import android.Manifest
import android.content.ClipboardManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.provider.CalendarContract
import android.provider.Settings
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlin.math.max

/**
 * Central contextual relevance indexer for AURA (100% REAL phone data — zero seeded mock items).
 * Pipeline order:
 *   1. Always runs Tier 1 On-Device AI first (Gemini Nano via OnDeviceAuraEngine.nanoClassifier,
 *      with fast offline fallback).
 *   2. Only if on-device confidence < threshold AND Cloud Fallback is enabled with a configured
 *      backend URL, refines asynchronously via Tier 2 Cloud Gemini.
 *   3. Ranks live signals by priorityScore + recency decay + source urgency.
 */
object AuraContextIndexer {

    private const val PREFS = "kinto_aura_ai_prefs"
    private const val KEY_CLOUD_ENABLED = "cloud_fallback_enabled"
    private const val KEY_CLOUD_URL = "cloud_base_url"
    private const val KEY_PRO_SHIELD = "pro_deep_shield"
    private const val KEY_AUTO_CANCEL = "auto_cancel_shielded"

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val _snapshot = MutableStateFlow(AuraIndexSnapshot())
    val snapshot: StateFlow<AuraIndexSnapshot> = _snapshot.asStateFlow()

    private val priorityBuffer = mutableListOf<AuraIndexedItem>()
    private val silencedBuffer = mutableListOf<AuraIndexedItem>()
    private var lastClipboardHash: Int = 0

    fun init(context: Context) {
        val appCtx = context.applicationContext
        val sp = appCtx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val loadedConfig = AuraAiConfig(
            onDeviceFirst = true,
            cloudFallbackEnabled = sp.getBoolean(KEY_CLOUD_ENABLED, true),
            cloudBaseUrl = sp.getString(KEY_CLOUD_URL, "") ?: "",
            proDeepShieldEnabled = sp.getBoolean(KEY_PRO_SHIELD, false),
            autoCancelShieldedNotifs = sp.getBoolean(KEY_AUTO_CANCEL, false)
        )
        val aiCore = OnDeviceAuraEngine.isAiCoreInstalled(appCtx)
        val notifOk = isNotificationListenerEnabled(appCtx)
        val calOk = hasCalendarPermission(appCtx)

        _snapshot.value = _snapshot.value.copy(
            aiConfig = loadedConfig,
            aiCoreAvailable = aiCore,
            notificationAccessGranted = notifOk,
            calendarAccessGranted = calOk
        )
        val engineLabel = if (aiCore) "Gemini Nano (AICore) detected" else "On-Device AI ready"
        publishState(
            if (notifOk) "$engineLabel · Live notifications connected"
            else "$engineLabel · Grant Notification Access for live feed"
        )
    }

    fun refreshPermissionsAndSensors(context: Context) {
        val appCtx = context.applicationContext
        val notifOk = isNotificationListenerEnabled(appCtx)
        val calOk = hasCalendarPermission(appCtx)
        _snapshot.value = _snapshot.value.copy(
            aiCoreAvailable = OnDeviceAuraEngine.isAiCoreInstalled(appCtx),
            notificationAccessGranted = notifOk,
            calendarAccessGranted = calOk
        )
        if (calOk) {
            refreshUpcomingCalendar(appCtx)
        }
        inspectClipboard(appCtx)
    }

    fun updateAiConfig(context: Context, updated: AuraAiConfig) {
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_CLOUD_ENABLED, updated.cloudFallbackEnabled)
            .putString(KEY_CLOUD_URL, updated.cloudBaseUrl.trim())
            .putBoolean(KEY_PRO_SHIELD, updated.proDeepShieldEnabled)
            .putBoolean(KEY_AUTO_CANCEL, updated.autoCancelShieldedNotifs)
            .apply()
        _snapshot.value = _snapshot.value.copy(aiConfig = updated)
        publishState(
            "Saved AURA AI config · On-Device first" +
                if (updated.cloudFallbackEnabled && updated.cloudBaseUrl.isNotBlank()) " → Cloud fallback" else " only"
        )
    }

    fun isNotificationListenerEnabled(context: Context): Boolean {
        val enabled = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners") ?: return false
        val flat = ComponentName(context, AuraNotificationListener::class.java).flattenToString()
        return enabled.contains(flat) || enabled.contains(context.packageName)
    }

    fun openNotificationAccessSettings(context: Context) {
        val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        runCatching { context.startActivity(intent) }
    }

    fun hasCalendarPermission(context: Context): Boolean =
        ContextCompat.checkSelfPermission(context, Manifest.permission.READ_CALENDAR) == PackageManager.PERMISSION_GRANTED

    /**
     * Core Hybrid Pipeline (Real Signals Only):
     * 1. Runs Tier 1 On-Device AI (Gemini Nano first, local offline classifier fallback).
     * 2. If confidence < threshold AND Cloud Fallback is enabled, refines with Tier 2 Cloud Gemini.
     */
    fun ingestSignal(
        signal: AuraRawSignal,
        onShieldedNotification: ((String) -> Unit)? = null
    ) {
        val cfg = _snapshot.value.aiConfig

        scope.launch {
            // Step 1: On-Device AI FIRST (Gemini Nano -> Local)
            val onDeviceResult = OnDeviceAuraEngine.classifyOnDeviceFirst(signal, cfg.proDeepShieldEnabled)
            val indexedLocal = toIndexedItem(signal, onDeviceResult)
            upsertIndexedItem(indexedLocal)

            if (onDeviceResult.classification == AuraClassification.SHIELDED &&
                cfg.autoCancelShieldedNotifs &&
                signal.notificationKey != null
            ) {
                onShieldedNotification?.invoke(signal.notificationKey)
            }

            val needsCloud = cfg.cloudFallbackEnabled &&
                cfg.cloudBaseUrl.isNotBlank() &&
                (signal.forceCloudEscalation || onDeviceResult.confidence < cfg.escalationConfidenceThreshold)

            if (!needsCloud) {
                publishState(
                    "${onDeviceResult.engineUsed.badge} (${(onDeviceResult.confidence * 100).toInt()}%, ${onDeviceResult.latencyMs}ms): ${onDeviceResult.actionLabel}"
                )
                return@launch
            }

            publishState(
                "${onDeviceResult.engineUsed.badge} uncertain (${(onDeviceResult.confidence * 100).toInt()}%) → Escalating to Cloud AI..."
            )

            // Step 2: Tier 2 Cloud Gemini Fallback
            val cloudResult = CloudAuraClient.classifyWithCloud(
                baseUrl = cfg.cloudBaseUrl,
                signal = signal,
                proDeepShieldEnabled = cfg.proDeepShieldEnabled
            )
            if (cloudResult != null) {
                val refined = toIndexedItem(signal, cloudResult)
                upsertIndexedItem(refined)
                if (cloudResult.classification == AuraClassification.SHIELDED &&
                    cfg.autoCancelShieldedNotifs &&
                    signal.notificationKey != null
                ) {
                    onShieldedNotification?.invoke(signal.notificationKey)
                }
                publishState(
                    "${cloudResult.engineUsed.badge} (${cloudResult.latencyMs}ms): ${cloudResult.actionLabel}"
                )
            } else {
                publishState(
                    "Cloud unreachable → Kept ${onDeviceResult.engineUsed.badge}: ${onDeviceResult.actionLabel}"
                )
            }
        }
    }

    fun removeByNotificationKey(key: String) {
        synchronized(this) {
            priorityBuffer.removeAll { it.notificationKey == key }
        }
        publishState(_snapshot.value.lastStatusLine)
    }

    fun dismissPriorityItem(id: String) {
        synchronized(this) {
            priorityBuffer.removeAll { it.id == id }
        }
        publishState("Dismissed item from AURA index")
    }

    fun clearSilencedDigest() {
        synchronized(this) {
            silencedBuffer.clear()
        }
        publishState("Cleared shielded spam digest")
    }

    private fun refreshUpcomingCalendar(context: Context) {
        scope.launch(Dispatchers.IO) {
            val now = System.currentTimeMillis()
            val windowEnd = now + 3 * 60 * 60 * 1000L
            val uri = CalendarContract.Instances.CONTENT_URI.buildUpon()
                .appendPath(now.toString())
                .appendPath(windowEnd.toString())
                .build()
            val projection = arrayOf(
                CalendarContract.Instances.EVENT_ID,
                CalendarContract.Instances.TITLE,
                CalendarContract.Instances.BEGIN
            )
            runCatching {
                context.contentResolver.query(uri, projection, null, null, "${CalendarContract.Instances.BEGIN} ASC")?.use { cursor ->
                    var count = 0
                    while (cursor.moveToNext() && count < 3) {
                        val eventId = cursor.getLong(0)
                        val title = cursor.getString(1)?.trim().orEmpty().ifBlank { "Upcoming Event" }
                        val beginMs = cursor.getLong(2)
                        val minsAway = max(1L, (beginMs - now) / 60_000L)
                        ingestSignal(
                            AuraRawSignal(
                                id = "cal-$eventId",
                                source = AuraSignalSource.CALENDAR,
                                sender = "Calendar",
                                title = title,
                                text = "$title starts in $minsAway min",
                                timestampMs = now
                            )
                        )
                        count++
                    }
                }
            }
        }
    }

    private fun inspectClipboard(context: Context) {
        runCatching {
            val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return
            val text = cm.primaryClip?.getItemAt(0)?.coerceToText(context)?.toString()?.trim().orEmpty()
            if (text.length < 4 || text.length > 400) return
            val hash = text.hashCode()
            if (hash == lastClipboardHash) return
            lastClipboardHash = hash
            ingestSignal(
                AuraRawSignal(
                    id = "clip-$hash",
                    source = AuraSignalSource.CLIPBOARD,
                    sender = "Clipboard",
                    title = "Clipboard",
                    text = text
                )
            )
        }
    }

    private fun toIndexedItem(signal: AuraRawSignal, result: AuraClassificationResult): AuraIndexedItem {
        val relevance = computeContextualRelevance(result.priorityScore, signal.timestampMs, result.classification)
        return AuraIndexedItem(
            id = signal.id,
            classification = result.classification,
            shieldCategory = result.shieldCategory,
            priorityScore = result.priorityScore,
            relevanceScore = relevance,
            actionLabel = result.actionLabel,
            headline = result.headline,
            summary = result.summary,
            emoji = result.emoji,
            packageName = signal.packageName,
            notificationKey = signal.notificationKey,
            sender = result.sender,
            timeLabel = result.timeLabel,
            reason = result.reason,
            confidence = result.confidence,
            engineUsed = result.engineUsed,
            latencyMs = result.latencyMs,
            timestampMs = signal.timestampMs,
            pendingIntent = signal.pendingIntent
        )
    }

    private fun computeContextualRelevance(
        priorityScore: Int,
        timestampMs: Long,
        classification: AuraClassification
    ): Float {
        val ageMinutes = ((System.currentTimeMillis() - timestampMs).coerceAtLeast(0L)) / 60_000f
        val recencyBoost = when {
            ageMinutes <= 10f -> 14f
            ageMinutes <= 30f -> 8f
            ageMinutes <= 120f -> 0f
            else -> -(ageMinutes - 120f) * 0.15f
        }
        val classBoost = when (classification) {
            AuraClassification.UPCOMING_EVENT -> 8f
            AuraClassification.URGENT_REPLY -> 6f
            AuraClassification.DELIVERY -> 2f
            AuraClassification.CLIPBOARD_ACTION -> 1f
            AuraClassification.SHIELDED -> -50f
        }
        return priorityScore + recencyBoost + classBoost
    }

    private fun upsertIndexedItem(item: AuraIndexedItem) {
        synchronized(this) {
            priorityBuffer.removeAll { it.id == item.id }
            silencedBuffer.removeAll { it.id == item.id }
            if (item.classification == AuraClassification.SHIELDED) {
                silencedBuffer.add(0, item)
                if (silencedBuffer.size > 30) silencedBuffer.subList(30, silencedBuffer.size).clear()
            } else {
                priorityBuffer.add(0, item)
                val ranked = priorityBuffer
                    .map {
                        it.copy(
                            relevanceScore = computeContextualRelevance(
                                it.priorityScore,
                                it.timestampMs,
                                it.classification
                            )
                        )
                    }
                    .sortedByDescending { it.relevanceScore }
                    .take(8)
                priorityBuffer.clear()
                priorityBuffer.addAll(ranked)
            }
        }
    }

    private fun publishState(statusLine: String) {
        val (pList, sList) = synchronized(this) {
            priorityBuffer.toList() to silencedBuffer.toList()
        }
        _snapshot.value = _snapshot.value.copy(
            priorityItems = pList,
            silencedItems = sList,
            lastStatusLine = statusLine
        )
    }
}
