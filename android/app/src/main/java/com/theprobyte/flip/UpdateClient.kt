package com.theprobyte.flip

import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

data class Release(
    val versionCode: Int,
    val versionName: String,
    val url: String,
    val sha256: String,
    val size: Long,
    val notes: List<String>,
)

class DamagedDownload : IOException("Checksum mismatch")

/** Talks to the releases page. Plain JVM code so it can be tested without a phone. */
class UpdateClient(private val base: String) {

    /** The newest release, which may be the one already installed. */
    fun latest(): Release = parse(open("${base}latest/download/update.json").useText())

    fun parse(text: String): Release {
        val j = JSONObject(text)
        val url = j.getString("url")
        // Never follow a link out of our own releases, whatever the file says.
        if (!url.startsWith("${base}download/") || ".." in url) throw IOException("Unexpected address")
        val notes = j.optJSONArray("notes")
        return Release(
            versionCode = j.getInt("versionCode"),
            versionName = j.getString("versionName"),
            url = url,
            sha256 = j.getString("sha256").lowercase(),
            size = j.getLong("size"),
            notes = List(notes?.length() ?: 0) { notes!!.getString(it) },
        )
    }

    /** Downloads to [target], keeping it only if it is byte for byte what the release promised. */
    fun download(release: Release, target: File, onProgress: (Float) -> Unit) {
        val digest = MessageDigest.getInstance("SHA-256")
        var done = 0L
        try {
            val http = open(release.url)
            try {
                http.inputStream.use { input ->
                    target.outputStream().use { output ->
                        val buffer = ByteArray(64 * 1024)
                        while (true) {
                            val n = input.read(buffer)
                            if (n < 0) break
                            done += n
                            if (done > release.size) throw DamagedDownload()
                            digest.update(buffer, 0, n)
                            output.write(buffer, 0, n)
                            onProgress(done.toFloat() / release.size)
                        }
                    }
                }
            } finally {
                http.disconnect()
            }
            if (done < release.size) throw IOException("Download cut short")
            val sum = digest.digest().joinToString("") { "%02x".format(it) }
            if (sum != release.sha256) throw DamagedDownload()
        } catch (e: IOException) {
            target.delete()
            throw e
        }
    }

    private fun open(url: String): HttpURLConnection {
        val http = URL(url).openConnection() as HttpURLConnection
        http.connectTimeout = 15_000
        http.readTimeout = 20_000
        http.useCaches = false
        if (http.responseCode != 200) {
            http.disconnect()
            throw IOException("HTTP ${http.responseCode}")
        }
        return http
    }

    private fun HttpURLConnection.useText(): String =
        try {
            inputStream.bufferedReader().use { it.readText() }
        } finally {
            disconnect()
        }
}
