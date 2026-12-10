package com.kintolauncher.aura

import android.content.Context
import android.content.pm.PackageManager

/**
 * Tier 1 (Primary) On-Device AI Engine.
 * Runs 100% locally in <3ms with zero network dependency. Produces a calibrated confidence score
 * (0f..1f) so AuraContextIndexer only escalates genuinely ambiguous signals to Tier 2 Cloud AI.
 */
object OnDeviceAuraEngine {

    private val messagingPackages = setOf(
        "com.google.android.apps.messaging",
        "com.samsung.android.messaging",
        "com.whatsapp",
        "org.thoughtcrime.securesms",
        "org.telegram.messenger",
        "com.Slack",
        "com.discord",
        "com.facebook.orca"
    )

    private val courierPackages = setOf(
        "com.amazon.mShop.android.shopping",
        "com.ups.mobile.android",
        "com.fedex.ida.android",
        "com.usps",
        "com.dd.doordash",
        "com.ubercab.eats"
    )

    private val politicalPatterns = listOf(
        "reply stop", "stop to end", "stop to opt out", "pac ", "match deadline",
        "chip in", "donate now", "defend our majority", "congress", "senate fund",
        "500% match", "400% match", "election alert", "paid for by"
    )

    private val promoPatterns = listOf(
        "% off", "flash sale", "limited time offer", "promo code", "use code",
        "free shipping", "claim your reward", "unsubscribe", "act now", "shop now",
        "clearance", "bogo", "deal ends tonight"
    )

    private val coldOutreachPatterns = listOf(
        "all-cash offer", "cash offer", "as-is", "zero closing fees", "drove past your",
        "sell your house", "buy your property", "quick call this week", "recruiting for a role",
        "business funding", "merchant cash advance", "pre-approved loan", "interested in selling"
    )

    private val urgentHumanPatterns = listOf(
        "?", "landing", "landed", "picking me up", "on my way", "omw", "eta",
        "call me", "urgent", "asap", "outside", "here now", "running late",
        "can you", "are you", "where are you", "need help", "airport", "terminal"
    )

    private val eventPatterns = listOf(
        "starts in", "starting in", "in 15", "in 10", "in 5", "meeting",
        "standup", "sync", "review", "zoom.us", "meet.google", "teams.microsoft",
        "calendar", "flight", "boarding", "appointment", "dentist", "doctor"
    )

    private val deliveryPatterns = listOf(
        "out for delivery", "delivered", "arriving today", "arriving tomorrow",
        "tracking", "fedex", "ups", "usps", "amazon", "package", "parcel",
        "courier", "doorstep", "dasher", "driver is approaching"
    )

    private val otpRegex = Regex("""\b(?:code|otp|pin|verification)[^0-9]{0,12}(\d{4,8})\b""", RegexOption.IGNORE_CASE)
    private val urlRegex = Regex("""https?://\S+""", RegexOption.IGNORE_CASE)
    private val addressRegex = Regex("""\b\d{2,5}\s+[A-Za-z0-9.\s]{2,28}\s+(?:St|Ave|Rd|Blvd|Ln|Dr|Way|Ct)\b""", RegexOption.IGNORE_CASE)
    private val shortCodeSenderRegex = Regex("""^\d{4,6}\b""")

    /**
     * Plug-in bridge for your installed Google Gemini Nano / AICore on-device model.
     * Assign [nanoClassifier] in Application.onCreate or MainActivity to run Gemini Nano as Tier 1A
     * before falling back to local heuristic scoring (Tier 1B) or Cloud Gemini (Tier 2).
     */
    fun interface GeminiNanoClassifier {
        suspend fun classifyOnDevice(
            signal: AuraRawSignal,
            proDeepShieldEnabled: Boolean
        ): AuraClassificationResult?
    }

    @Volatile
    var nanoClassifier: GeminiNanoClassifier? = null

    /**
     * Checks whether Google AICore (the system service backing on-device Gemini Nano on
     * supported Pixel / flagship devices) is installed on this phone.
     */
    fun isAiCoreInstalled(context: Context): Boolean {
        return try {
            context.packageManager.getPackageInfo("com.google.android.aicore", 0)
            true
        } catch (_: PackageManager.NameNotFoundException) {
            false
        } catch (_: Exception) {
            false
        }
    }

    /**
     * Tier 1 On-Device Entry Point:
     * Runs Google Gemini Nano first if attached via [nanoClassifier]; otherwise uses the
     * fast local classifier so incoming signals are always triaged offline in milliseconds.
     */
    suspend fun classifyOnDeviceFirst(
        signal: AuraRawSignal,
        proDeepShieldEnabled: Boolean
    ): AuraClassificationResult {
        val nano = nanoClassifier
        if (nano != null) {
            val nanoResult = runCatching { nano.classifyOnDevice(signal, proDeepShieldEnabled) }.getOrNull()
            if (nanoResult != null) {
                return nanoResult.copy(engineUsed = AuraEngineSource.ON_DEVICE_NANO)
            }
        }
        return classifyLocal(signal, proDeepShieldEnabled)
    }

    fun classifyLocal(
        signal: AuraRawSignal,
        proDeepShieldEnabled: Boolean
    ): AuraClassificationResult {
        val startNs = System.nanoTime()
        val combined = listOf(signal.title, signal.text)
            .filter { it.isNotBlank() }
            .joinToString(" — ")
            .trim()
        val lower = combined.lowercase()
        val senderClean = signal.sender.trim().ifBlank { "Incoming" }
        val firstName = senderClean.split(" ", "·", "(", "-").firstOrNull { it.isNotBlank() } ?: senderClean

        // 1. Political Spam Shield (High confidence local)
        val politicalHits = politicalPatterns.count { lower.contains(it) }
        val isShortCode = shortCodeSenderRegex.containsMatchIn(senderClean)
        if (politicalHits >= 2 || (politicalHits == 1 && isShortCode)) {
            return buildResult(
                classification = AuraClassification.SHIELDED,
                shieldCategory = AuraShieldCategory.POLITICAL,
                priorityScore = 4,
                actionLabel = "Shielded Political Blast",
                headline = "Silenced political text",
                summary = combined.take(96),
                emoji = "🛡️",
                suggestedAppKey = "messages",
                sender = senderClean,
                timeLabel = "Just now",
                reason = "On-device shield matched political fundraising markers.",
                confidence = if (politicalHits >= 2) 0.96f else 0.88f,
                startNs = startNs
            )
        }

        // 2. Promo Blast Shield (High confidence local)
        val promoHits = promoPatterns.count { lower.contains(it) }
        if (promoHits >= 2 || (promoHits == 1 && isShortCode)) {
            return buildResult(
                classification = AuraClassification.SHIELDED,
                shieldCategory = AuraShieldCategory.PROMO,
                priorityScore = 6,
                actionLabel = "Shielded Promo Blast",
                headline = "Silenced promo message",
                summary = combined.take(96),
                emoji = "🛡️",
                suggestedAppKey = "messages",
                sender = senderClean,
                timeLabel = "Just now",
                reason = "On-device shield matched commercial promo patterns.",
                confidence = if (promoHits >= 2) 0.94f else 0.86f,
                startNs = startNs
            )
        }

        // 3. Subtle Cold Outreach (Real-estate cash offers, B2B sales, recruiters)
        val coldHits = coldOutreachPatterns.count { lower.contains(it) }
        if (coldHits >= 1) {
            return if (proDeepShieldEnabled) {
                buildResult(
                    classification = AuraClassification.SHIELDED,
                    shieldCategory = AuraShieldCategory.COLD_OUTREACH,
                    priorityScore = 8,
                    actionLabel = "Shielded Cold Outreach",
                    headline = "Deep Shield silenced outreach",
                    summary = combined.take(96),
                    emoji = "🛡️",
                    suggestedAppKey = "messages",
                    sender = senderClean,
                    timeLabel = "Just now",
                    reason = "Pro Deep Shield flagged unsolicited outreach locally.",
                    confidence = if (coldHits >= 2) 0.91f else 0.72f,
                    startNs = startNs
                )
            } else {
                buildResult(
                    classification = AuraClassification.URGENT_REPLY,
                    shieldCategory = AuraShieldCategory.NONE,
                    priorityScore = 42,
                    actionLabel = "Review Unknown Text",
                    headline = "Possible outreach from $firstName",
                    summary = combined.take(96),
                    emoji = "💬",
                    suggestedAppKey = "messages",
                    sender = senderClean,
                    timeLabel = "Just now",
                    reason = "Enable Pro Deep Shield in AURA settings to silence cold outreach.",
                    confidence = 0.68f,
                    startNs = startNs
                )
            }
        }

        // 4. Calendar / Imminent Event
        val eventHits = eventPatterns.count { lower.contains(it) }
        if (signal.source == AuraSignalSource.CALENDAR || eventHits >= 2) {
            val shortTitle = signal.title.ifBlank { "Upcoming Event" }.take(28)
            val labelWords = ("Join " + shortTitle).split(Regex("\\s+")).take(3).joinToString(" ")
            return buildResult(
                classification = AuraClassification.UPCOMING_EVENT,
                shieldCategory = AuraShieldCategory.NONE,
                priorityScore = if (signal.source == AuraSignalSource.CALENDAR) 95 else 91,
                actionLabel = labelWords,
                headline = "$shortTitle · Soon",
                summary = combined.take(96),
                emoji = "📅",
                suggestedAppKey = "calendar",
                sender = senderClean,
                timeLabel = if (lower.contains("15")) "In 15m" else "Soon",
                reason = "On-device indexer prioritized imminent schedule event.",
                confidence = if (signal.source == AuraSignalSource.CALENDAR) 0.95f else 0.85f,
                startNs = startNs
            )
        }

        // 5. Clipboard Action (OTP, Address, Link, Note)
        if (signal.source == AuraSignalSource.CLIPBOARD || otpRegex.containsMatchIn(combined)) {
            val otpMatch = otpRegex.find(combined)
            val isUrl = urlRegex.containsMatchIn(combined)
            val isAddress = addressRegex.containsMatchIn(combined)
            val (action, headline, emoji, appKey, conf) = when {
                otpMatch != null -> Quint("Copy Code ${otpMatch.groupValues[1]}", "Auth code ${otpMatch.groupValues[1]}", "🔑", "messages", 0.94f)
                isAddress -> Quint("Map Copied Address", "Copied street address", "📍", "maps", 0.89f)
                isUrl -> Quint("Open Copied Link", "Saved clipboard URL", "🔗", "chrome", 0.90f)
                else -> Quint("Save Smart Note", "Copied clipboard snippet", "📋", "notes", 0.72f)
            }
            return buildResult(
                classification = AuraClassification.CLIPBOARD_ACTION,
                shieldCategory = AuraShieldCategory.NONE,
                priorityScore = if (otpMatch != null) 88 else 72,
                actionLabel = action,
                headline = headline,
                summary = combined.take(96),
                emoji = emoji,
                suggestedAppKey = appKey,
                sender = "Clipboard",
                timeLabel = "Copied",
                reason = "On-device clipboard parser extracted actionable item.",
                confidence = conf,
                startNs = startNs
            )
        }

        // 6. Delivery / Package Tracking
        val deliveryHits = deliveryPatterns.count { lower.contains(it) }
        val isCourierApp = signal.packageName != null && courierPackages.contains(signal.packageName)
        if (deliveryHits >= 2 || (deliveryHits >= 1 && isCourierApp)) {
            return buildResult(
                classification = AuraClassification.DELIVERY,
                shieldCategory = AuraShieldCategory.NONE,
                priorityScore = if (lower.contains("delivered") || lower.contains("approaching")) 86 else 77,
                actionLabel = "Track Incoming Package",
                headline = "Delivery update · $firstName",
                summary = combined.take(96),
                emoji = "📦",
                suggestedAppKey = "mail",
                sender = senderClean,
                timeLabel = "Live",
                reason = "On-device parser detected courier/delivery update.",
                confidence = 0.89f,
                startNs = startNs
            )
        }

        // 7. Urgent Human Message / Ambiguous Signal (eligible for Cloud AI escalation)
        val urgentHits = urgentHumanPatterns.count { lower.contains(it) }
        val isMessagingApp = signal.packageName != null && messagingPackages.contains(signal.packageName)
        val highConfidenceUrgent = urgentHits >= 2 || (urgentHits >= 1 && (isMessagingApp || signal.source == AuraSignalSource.SMS))
        val confidence = when {
            highConfidenceUrgent -> 0.86f
            urgentHits >= 1 -> 0.68f
            else -> 0.54f
        }

        return buildResult(
            classification = AuraClassification.URGENT_REPLY,
            shieldCategory = AuraShieldCategory.NONE,
            priorityScore = if (highConfidenceUrgent) 92 else 66,
            actionLabel = "Reply to $firstName".split(Regex("\\s+")).take(3).joinToString(" "),
            headline = if (highConfidenceUrgent) "Urgent from $firstName" else "Update from $firstName",
            summary = combined.take(96),
            emoji = "💬",
            suggestedAppKey = "messages",
            sender = senderClean,
            timeLabel = "Now",
            reason = if (highConfidenceUrgent) {
                "On-device classifier prioritized direct human message."
            } else {
                "Ambiguous notification scored locally (eligible for Cloud AI refinement)."
            },
            confidence = confidence,
            startNs = startNs
        )
    }

    private data class Quint(
        val a: String,
        val b: String,
        val c: String,
        val d: String,
        val e: Float
    )

    private fun buildResult(
        classification: AuraClassification,
        shieldCategory: AuraShieldCategory,
        priorityScore: Int,
        actionLabel: String,
        headline: String,
        summary: String,
        emoji: String,
        suggestedAppKey: String,
        sender: String,
        timeLabel: String,
        reason: String,
        confidence: Float,
        startNs: Long
    ): AuraClassificationResult {
        val elapsedMs = ((System.nanoTime() - startNs) / 1_000_000L).coerceAtLeast(1L)
        return AuraClassificationResult(
            classification = classification,
            shieldCategory = shieldCategory,
            priorityScore = priorityScore,
            actionLabel = actionLabel,
            headline = headline,
            summary = summary,
            emoji = emoji,
            suggestedAppKey = suggestedAppKey,
            sender = sender,
            timeLabel = timeLabel,
            reason = reason,
            confidence = confidence,
            engineUsed = AuraEngineSource.ON_DEVICE_LOCAL,
            latencyMs = elapsedMs
        )
    }
}
