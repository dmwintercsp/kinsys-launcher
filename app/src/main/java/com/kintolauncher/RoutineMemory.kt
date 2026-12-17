package com.kintolauncher

import android.content.Context
import android.util.AtomicFile
import java.io.File
import java.util.concurrent.Executors

/** One ordered writer for Home and Arc. Never include this history in Android backup. */
internal object RoutineMemory {
    private val writer = Executors.newSingleThreadExecutor()
    private var current: String? = null
    private fun file(context: Context) = AtomicFile(File(context.noBackupFilesDir, "kinto-routine.json"))

    @Synchronized fun read(context: Context): String {
        return current ?: runCatching { file(context).readFully().decodeToString() }
            .getOrDefault("{}").also { current = it }
    }

    @Synchronized fun save(context: Context, json: String) {
        if (json.length > 192_000) return
        val target = file(context)
        current = json
        writer.execute {
            runCatching {
                val stream = target.startWrite()
                try {
                    stream.write(json.encodeToByteArray())
                    target.finishWrite(stream)
                } catch (e: Exception) {
                    target.failWrite(stream)
                    throw e
                }
            }.onFailure { android.util.Log.w("Kinto", "Could not save local preferences") }
        }
    }
}
