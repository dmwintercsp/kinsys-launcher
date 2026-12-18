package com.kintolauncher

import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Settings
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.io.InputStream
import java.io.OutputStream
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors
import javax.net.ssl.HttpsURLConnection

private const val ARC_ID = "com.kintolauncher.kinsys.arc"
private const val PREVIEW_ID = "com.kintolauncher.kinsys.preview"
private const val PREVIEW_SIGNER = "f4629c31964e2bb08478325592126f684761ed1afa648eac052e5146ba4919ad"
private fun supported(pkg:String) = pkg==ARC_ID || pkg==PREVIEW_ID
private const val ROOT = "https://raw.githubusercontent.com/dmwintercsp/kinsys-launcher/kinsys-updates/"
private const val PERIOD = 12 * 60 * 60 * 1000L
private const val MAX_SIZE = 96L * 1024 * 1024
private const val SIGNER = "b9aeb68c31d7e24ff244a25b332d9b98d6f60730993b937d2229a8078b78d1c8"

private fun ByteArray.hex() = joinToString("") { "%02x".format(it) }

internal class ArcRelease @JvmOverloads constructor(json: JSONObject, private val expected:String = ARC_ID) {
    val name = json.getString("versionName")
    val code = json.getLong("versionCode")
    val size = json.getLong("size")
    val hash = json.getString("sha256")
    val notes = json.getString("notes")
    val parts = json.getInt("parts")

    init {
        require(supported(expected) && json.getString("package") == expected)
        require(name.matches(Regex("[0-9]{1,6}([.][0-9]{1,6}){2}")))
        require(code in 1..Int.MAX_VALUE && size in 1..MAX_SIZE && parts in 1..128)
        require(hash.matches(Regex("[a-f0-9]{64}")) && notes.length <= 1800)
    }

    fun path(part: Int): String {
        require(part in 1..parts)
        return "builds/$name/KinSys-Arc-$name.apk" +
            if (parts == 1) "" else "." + part.toString().padStart(3, '0')
    }

    fun accepts(packageId: String?, version: String?, build: Long, installed: Long) =
        packageId == expected && version == name && build == code && build > installed

    fun matches(installed: PackageInfo, apk: PackageInfo): Boolean {
        fun signer(info: PackageInfo) = info.signingInfo?.apkContentsSigners?.singleOrNull()
        val cert = signer(installed) ?: return false
        return installed.packageName == expected &&
            accepts(apk.packageName, apk.versionName, apk.longVersionCode, installed.longVersionCode) &&
            cert == signer(apk) && MessageDigest.getInstance("SHA-256").digest(cert.toByteArray()).hex() == (if (expected==PREVIEW_ID) PREVIEW_SIGNER else SIGNER)
    }
}

internal fun copyBounded(input: InputStream, output: OutputStream, limit: Long, progress: (Long) -> Unit) {
    val buf = ByteArray(65536)
    var bytes = 0L
    while (true) {
        val n = input.read(buf)
        if (n < 0) break
        bytes += n
        require(bytes <= limit)
        output.write(buf, 0, n)
        progress(bytes)
    }
}

/** One serial worker shared across Activity recreation. No URLs, files or intents supplied by JS. */
object KintoUpdates {
    private val worker = Executors.newSingleThreadExecutor()
    private val prefsKey = "arc-updates"
    private fun prefs(c: Context) = c.getSharedPreferences(prefsKey, Context.MODE_PRIVATE)
    @Volatile private var phase = "idle"
    @Volatile private var release: ArcRelease? = null
    @Volatile private var current: PackageInfo? = null
    @Volatile private var progress = 0
    @Volatile private var error = ""
    @Volatile private var cancelled = false

    private fun target(c: Context, r: ArcRelease) = File(c.cacheDir, "verified-updates/${r.hash}.apk")
    private fun allowed(c: Context) = runCatching { c.packageManager.canRequestPackageInstalls() }.getOrDefault(false)
    private fun idle() { phase = if (release == null) "idle" else "available" }

    private fun request(path: String, read: (InputStream) -> Unit) {
        val connection = URL(ROOT + (if (current?.packageName==PREVIEW_ID) "preview/" else "") + path).openConnection() as HttpsURLConnection
        try {
            connection.instanceFollowRedirects = false
            connection.connectTimeout = 12000
            connection.readTimeout = 30000
            connection.useCaches = false
            require(connection.responseCode == 200)
            connection.inputStream.buffered().use(read)
        } finally { connection.disconnect() }
    }

    private fun verify(c: Context, r: ArcRelease, file: File) {
        require(file.length() == r.size)
        val digest = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { input ->
            val buf = ByteArray(65536)
            while (true) {
                val n = input.read(buf)
                if (n < 0) break
                digest.update(buf, 0, n)
            }
        }
        require(digest.digest().hex() == r.hash)
        val apk = requireNotNull(c.packageManager.getPackageArchiveInfo(file.path, PackageManager.GET_SIGNING_CERTIFICATES))
        require(r.matches(requireNotNull(current), apk))
    }

    fun resume(c: Context, refresh: () -> Unit) {
        if (!supported(c.packageName)) return
        worker.execute {
            val p = prefs(c)
            if (current == null) {
                current = c.packageManager.getPackageInfo(c.packageName, PackageManager.GET_SIGNING_CERTIFICATES)
                val cached = runCatching { ArcRelease(JSONObject(p.getString("release", "")!!),c.packageName) }.getOrNull()
                release = cached?.takeIf { it.code > current!!.longVersionCode }
                val keep = release?.let { target(c, it) }
                File(c.cacheDir, "verified-updates").listFiles()?.filter { it != keep }?.forEach { it.delete() }
                File(c.cacheDir, "arc.part.apk").delete()
                idle()
                if (keep?.exists() == true) {
                    if (runCatching { verify(c, release!!, keep) }.isSuccess) phase = "ready"
                    else keep.delete()
                }
            }
            if (phase == "ready" && release?.let { !target(c, it).exists() } == true) idle()
            if (p.getBoolean("auto", true) && phase != "ready" &&
                System.currentTimeMillis() - p.getLong("attempt", 0) !in 0 until PERIOD) check(c)
            if (release != null) refresh()
        }
    }

    fun state(c: Context): String {
        if (!supported(c.packageName)) return "{}"
        val p = prefs(c)
        val r = release
        return JSONObject().put("version", current?.versionName).put("phase", phase)
            .put("auto", p.getBoolean("auto", true)).put("checked", p.getLong("checked", 0))
            .put("allowed", phase == "ready" && allowed(c)).put("progress", progress)
            .put("error", error).put("next", r?.name).put("bytes", r?.size).put("notes", r?.notes).toString()
    }

    private fun check(c: Context) {
        val p = prefs(c)
        p.edit().putLong("attempt", System.currentTimeMillis()).apply()
        val previous = phase
        phase = "checking"
        error = ""
        try {
            val data = java.io.ByteArrayOutputStream()
            request("arc.json") { copyBounded(it, data, 16384) {} }
            val raw = data.toString("UTF-8")
            val r = ArcRelease(JSONObject(raw),c.packageName)
            val old = release
            val installed = requireNotNull(current).longVersionCode
            require(r.code >= installed && r.code >= (old?.code ?: 0))
            require(r.code != installed || r.name == current?.versionName)
            require(old == null || old.code != r.code || old.hash == r.hash)
            release = r.takeIf { it.code > installed }
            p.edit().putString("release", raw).putLong("checked", System.currentTimeMillis()).apply()
            if (old != null && old.hash != r.hash) target(c, old).delete()
            if (previous == "ready" && old?.hash == r.hash) phase = "ready" else idle()
        } catch (_: Exception) {
            error = "Couldn’t confirm the latest build. Check your connection and try again."
            phase = previous
        }
    }

    private fun download(c: Context, r: ArcRelease) {
        val temp = File(c.cacheDir, "arc.part.apk")
        val output = target(c, r)
        progress = 0
        error = ""
        phase = "downloading"
        try {
            temp.outputStream().use { stream ->
                for (part in 1..r.parts) {
                    check(!cancelled)
                    val start = stream.channel.position()
                    request(r.path(part)) { input ->
                        copyBounded(input, stream, r.size - start) {
                            check(!cancelled)
                            progress = ((it + start) * 100 / r.size).toInt()
                        }
                    }
                }
                stream.fd.sync()
            }
            phase = "verifying"
            verify(c, r, temp)
            output.parentFile!!.mkdirs()
            check(!cancelled && temp.renameTo(output))
            phase = "ready"
        } catch (_: Exception) {
            error = when {
                cancelled -> ""
                phase == "verifying" -> "Verification failed. The file was discarded."
                else -> "Download interrupted. Check your connection and free space, then retry."
            }
            idle()
        } finally { temp.delete() }
    }

    fun action(a: MainActivity, action: String) {
        if (!supported(a.packageName)) return
        val c = a.applicationContext
        when (action) {
            "autoOn", "autoOff" -> prefs(c).edit().putBoolean("auto", action == "autoOn").apply()
            "cancel" -> if (phase == "downloading") cancelled = true
            "check" -> if (phase in listOf("idle","available","ready")) worker.execute { check(c) }
            "download" -> if (phase == "available") {
                cancelled = false
                worker.execute { if (phase == "available") release?.let { download(c, it) } }
            }
            "permission", "install" -> if (phase == "ready") worker.execute {
                val r = release ?: return@execute
                if (phase != "ready") return@execute
                error = ""
                val file = target(c, r)
                if (action == "install") {
                    phase = "verifying"
                    try { verify(c, r, file) } catch (_: Exception) {
                        file.delete()
                        error = "The verified file is missing or changed. Download it again."
                        idle()
                        return@execute
                    }
                }
                a.runOnUiThread {
                    try {
                        check(a.hasWindowFocus() && !a.isFinishing && !a.isDestroyed)
                        if (!allowed(a)) {
                            a.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${a.packageName}")))
                        } else if (action == "install") {
                            val uri = FileProvider.getUriForFile(a, "${a.packageName}.updates", file)
                            a.startActivity(Intent(Intent.ACTION_VIEW)
                                .setDataAndType(uri, "application/vnd.android.package-archive")
                                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
                        }
                    } catch (_: Exception) {
                        error = "Android couldn’t open this step. Check device restrictions and retry."
                    } finally { phase = "ready" }
                }
            }
        }
    }
}
