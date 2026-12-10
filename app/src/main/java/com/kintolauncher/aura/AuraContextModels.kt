package com.kintolauncher.aura

import android.app.PendingIntent

enum class AuraSignalSource(val apiKey: String, val label: String) {
    NOTIFICATION("notification", "Notification"),
    SMS("sms", "Message"),
    CALENDAR("calendar", "Calendar"),
    CLIPBOARD("clipboard", "Clipboard"),
    TEST_LAB("sms", "Test Lab")
}

enum class AuraClassification(val apiKey: String, val label: String) {
    SHIELDED("SHIELDED", "Shielded"),
    URGENT_REPLY("URGENT_REPLY", "Urgent Reply"),
    UPCOMING_EVENT("UPCOMING_EVENT", "Upcoming Event"),
    DELIVERY("DELIVERY", "Delivery"),
    CLIPBOARD_ACTION("CLIPBOARD_ACTION", "Clipboard Action")
}

enum class AuraShieldCategory(val apiKey: String, val label: String) {
    POLITICAL("Political", "Political"),
    PROMO("Promo", "Promo"),
    COLD_OUTREACH("Cold Outreach", "Cold Outreach"),
    NONE("None", "None")
}

enum class AuraEngineSource(val badge: String) {
    ON_DEVICE_NANO("ON-DEVICE NANO"),
    ON_DEVICE_LOCAL("ON-DEVICE AI"),
    CLOUD_GEMINI("CLOUD FALLBACK")
}

data class AuraRawSignal(
    val id: String,
    val source: AuraSignalSource,
    val sender: String,
    val title: String,
    val text: String,
    val packageName: String? = null,
    val notificationKey: String? = null,
    val timestampMs: Long = System.currentTimeMillis(),
    val pendingIntent: PendingIntent? = null,
    val forceCloudEscalation: Boolean = false
)

data class AuraClassificationResult(
    val classification: AuraClassification,
    val shieldCategory: AuraShieldCategory,
    val priorityScore: Int,
    val actionLabel: String,
    val headline: String,
    val summary: String,
    val emoji: String,
    val suggestedAppKey: String,
    val sender: String,
    val timeLabel: String,
    val reason: String,
    val confidence: Float,
    val engineUsed: AuraEngineSource,
    val latencyMs: Long
)

data class AuraIndexedItem(
    val id: String,
    val classification: AuraClassification,
    val shieldCategory: AuraShieldCategory,
    val priorityScore: Int,
    val relevanceScore: Float,
    val actionLabel: String,
    val headline: String,
    val summary: String,
    val emoji: String,
    val packageName: String?,
    val notificationKey: String?,
    val sender: String,
    val timeLabel: String,
    val reason: String,
    val confidence: Float,
    val engineUsed: AuraEngineSource,
    val latencyMs: Long,
    val timestampMs: Long,
    val pendingIntent: PendingIntent?
)

data class AuraAiConfig(
    val onDeviceFirst: Boolean = true,
    val cloudFallbackEnabled: Boolean = true,
    val cloudBaseUrl: String = "",
    val proDeepShieldEnabled: Boolean = false,
    val autoCancelShieldedNotifs: Boolean = false,
    val escalationConfidenceThreshold: Float = 0.78f
)

data class AuraIndexSnapshot(
    val priorityItems: List<AuraIndexedItem> = emptyList(),
    val silencedItems: List<AuraIndexedItem> = emptyList(),
    val aiConfig: AuraAiConfig = AuraAiConfig(),
    val aiCoreAvailable: Boolean = false,
    val notificationAccessGranted: Boolean = false,
    val calendarAccessGranted: Boolean = false,
    val lastStatusLine: String = "On-Device AI ready · Waiting for live signals"
)
