package com.kintolauncher

import com.google.mlkit.genai.common.GenAiException
import com.google.mlkit.genai.common.DownloadStatus
import com.google.mlkit.genai.common.FeatureStatus
import com.google.mlkit.genai.prompt.Generation
import com.google.mlkit.genai.prompt.GenerativeModel
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeout

/**
 * On-device AI: Gemini Nano through the ML Kit GenAI Prompt API (AICore).
 * Everything runs on the phone — no network calls, no API key, no account.
 * Availability depends on the device: supported phones report AVAILABLE
 * (or DOWNLOADABLE until the one-time model download finishes).
 */
object KintoAiEngine {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    @Volatile
    private var model: GenerativeModel? = null

    @Volatile
    var downloadInFlight: Boolean = false
        private set

    private val inference = Mutex()

    fun checkAsync(report: (String) -> Unit) {
        scope.launch {
            report(if (downloadInFlight) "downloading" else status())
        }
    }

    @Synchronized private fun client(): GenerativeModel =
        model ?: Generation.getClient().also { model = it }

    /** One of: available | downloadable | downloading | unavailable. */
    suspend fun status(): String = try {
        when (client().checkStatus()) {
            FeatureStatus.AVAILABLE -> "available"
            FeatureStatus.DOWNLOADABLE -> "downloadable"
            FeatureStatus.DOWNLOADING -> "downloading"
            else -> "unavailable"
        }
    } catch (e: Throwable) {
        // Includes linkage errors on devices where AICore is absent —
        // the honest answer there is simply "unavailable".
        "unavailable"
    }

    fun startDownload(onFinished: (Boolean) -> Unit) {
        if (downloadInFlight) return
        downloadInFlight = true
        scope.launch {
            try {
                client().download().collect { status ->
                    when (status) {
                        is DownloadStatus.DownloadCompleted -> {
                            downloadInFlight = false
                            onFinished(true)
                        }
                        is DownloadStatus.DownloadFailed -> {
                            downloadInFlight = false
                            onFinished(false)
                        }
                        else -> {
                            // Started / in progress — keep collecting.
                        }
                    }
                }
            } catch (e: Throwable) {
                downloadInFlight = false
                onFinished(false)
            }
        }
    }

    fun generateAsync(prompt: String, onResult: (Result<String>) -> Unit) {
        scope.launch {
            try {
                val response = inference.withLock { withTimeout(45_000L) { client().generateContent(prompt) } }
                val text = response.candidates.firstNotNullOfOrNull { it.text?.takeIf(String::isNotBlank) }
                    ?: throw IllegalStateException("NANO_EMPTY")
                onResult(Result.success(text))
            } catch (e: Throwable) {
                // Never forward model inputs or exception text containing notification data.
                val code = when (e) {
                    is GenAiException -> "MLKIT ${e.errorCode} AICORE ${e.aiCoreErrorCode}"
                    is kotlinx.coroutines.TimeoutCancellationException -> "NANO_TIMEOUT"
                    is LinkageError -> "NANO_LINK"
                    else -> if (e.message == "NANO_EMPTY") "NANO_EMPTY" else "NANO_FAILED"
                }
                onResult(Result.failure(Exception(code)))
            }
        }
    }
}
