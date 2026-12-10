package com.kintolauncher.aura

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

/**
 * Tier 2 (Fallback) Cloud AI client.
 * Invoked ONLY when On-Device AI (Gemini Nano / local classifier) returns low confidence.
 * Talks to your deployed Kinto backend (/api/kinto/parse-incoming) so GEMINI_API_KEY stays
 * strictly on the server and is never compiled into the Android APK.
 */
object CloudAuraClient {

    suspend fun classifyWithCloud(
        baseUrl: String,
        signal: AuraRawSignal,
        proDeepShieldEnabled: Boolean
    ): AuraClassificationResult? = withContext(Dispatchers.IO) {
        val trimmedBase = baseUrl.trim().trimEnd('/')
        if (trimmedBase.isBlank() || (!trimmedBase.startsWith("https://") && !trimmedBase.startsWith("http://"))) {
            return@withContext null
        }

        val startMs = System.currentTimeMillis()
        var conn: HttpURLConnection? = null
        try {
            val endpoint = URL("$trimmedBase/api/kinto/parse-incoming")
            conn = (endpoint.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 5000
                readTimeout = 7000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
            }

            val payload = JSONObject().apply {
                put("text", listOf(signal.title, signal.text).filter { it.isNotBlank() }.joinToString(" — ").take(1800))
                put("source", signal.source.apiKey)
                put("sender", signal.sender.take(80))
                put("shieldTier", if (proDeepShieldEnabled) "pro" else "free")
            }

            OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                writer.write(payload.toString())
                writer.flush()
            }

            if (conn.responseCode !in 200..299) {
                return@withContext null
            }

            val rawBody = BufferedReader(InputStreamReader(conn.inputStream, Charsets.UTF_8)).use { it.readText() }
            val root = JSONObject(rawBody)
            val parsed = root.optJSONObject("parsed") ?: return@withContext null

            val cls = parseClassification(parsed.optString("classification"))
            val shieldCat = parseShieldCategory(parsed.optString("shieldCategory"))
            val elapsedMs = (System.currentTimeMillis() - startMs).coerceAtLeast(1L)

            AuraClassificationResult(
                classification = cls,
                shieldCategory = shieldCat,
                priorityScore = parsed.optInt("priorityScore", 75).coerceIn(1, 100),
                actionLabel = parsed.optString("actionLabel", "Open Signal").take(32),
                headline = parsed.optString("headline", signal.sender).take(64),
                summary = parsed.optString("summary", signal.text).take(110),
                emoji = parsed.optString("emoji", "✨").ifBlank { "✨" },
                suggestedAppKey = parsed.optString("appId", "messages"),
                sender = parsed.optString("sender", signal.sender).ifBlank { signal.sender },
                timeLabel = parsed.optString("timeLabel", "Just now"),
                reason = parsed.optString("reason", "Classified via Cloud Gemini fallback."),
                confidence = 0.96f,
                engineUsed = AuraEngineSource.CLOUD_GEMINI,
                latencyMs = elapsedMs
            )
        } catch (_: Exception) {
            null
        } finally {
            conn?.disconnect()
        }
    }

    private fun parseClassification(raw: String): AuraClassification = when (raw.uppercase()) {
        "SHIELDED" -> AuraClassification.SHIELDED
        "UPCOMING_EVENT" -> AuraClassification.UPCOMING_EVENT
        "DELIVERY" -> AuraClassification.DELIVERY
        "CLIPBOARD_ACTION" -> AuraClassification.CLIPBOARD_ACTION
        else -> AuraClassification.URGENT_REPLY
    }

    private fun parseShieldCategory(raw: String): AuraShieldCategory = when (raw.lowercase()) {
        "political" -> AuraShieldCategory.POLITICAL
        "promo" -> AuraShieldCategory.PROMO
        "cold outreach" -> AuraShieldCategory.COLD_OUTREACH
        else -> AuraShieldCategory.NONE
    }
}
