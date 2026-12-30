package com.theprobyte.flip

import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Before
import org.junit.Test
import java.io.File
import java.io.IOException
import java.net.InetAddress
import java.net.ServerSocket
import java.security.MessageDigest
import kotlin.concurrent.thread

class UpdateClientTest {
    private val apk = ByteArray(300_000) { (it * 31).toByte() }
    private val sum = MessageDigest.getInstance("SHA-256").digest(apk).joinToString("") { "%02x".format(it) }
    private val pages = mutableMapOf<String, ByteArray>()
    private lateinit var server: ServerSocket
    private lateinit var base: String
    private val target = File.createTempFile("flip", ".apk")

    /** Just enough of a web server: one GET per connection. */
    @Before fun start() {
        server = ServerSocket(0, 50, InetAddress.getLoopbackAddress())
        base = "http://127.0.0.1:${server.localPort}/releases/"
        pages["/releases/latest/download/update.json"] = manifest().toByteArray()
        pages["/releases/download/v0.2.0/flip.apk"] = apk
        thread(isDaemon = true) {
            while (!server.isClosed) runCatching {
                server.accept().use { socket ->
                    val request = socket.getInputStream().bufferedReader()
                    val path = request.readLine().split(" ")[1]
                    while (!request.readLine().isNullOrEmpty()) Unit
                    val body = pages[path]
                    val out = socket.getOutputStream()
                    val status = if (body == null) "404 Not Found" else "200 OK"
                    out.write("HTTP/1.1 $status\r\nContent-Length: ${body?.size ?: 0}\r\nConnection: close\r\n\r\n".toByteArray())
                    body?.let(out::write)
                    out.flush()
                }
            }
        }
    }

    @After fun stop() {
        server.close()
        target.delete()
    }

    private fun manifest(sha: String = sum, url: String = "${base}download/v0.2.0/flip.apk", size: Int = apk.size) =
        """{"versionCode":2,"versionName":"0.2.0","url":"$url","sha256":"$sha","size":$size,"notes":["New sky"]}"""

    @Test fun readsTheLatestRelease() {
        val r = UpdateClient(base).latest()
        assertEquals(2, r.versionCode)
        assertEquals("0.2.0", r.versionName)
        assertEquals(listOf("New sky"), r.notes)
    }

    @Test fun downloadsAndReportsProgress() {
        val client = UpdateClient(base)
        var last = 0f
        client.download(client.latest(), target) { assert(it >= last); last = it }
        assertEquals(1f, last)
        assertArrayEquals(apk, target.readBytes())
    }

    @Test fun throwsAwayADownloadThatDoesNotMatch() {
        val client = UpdateClient(base)
        assertThrows(DamagedDownload::class.java) {
            client.download(client.parse(manifest(sha = "0".repeat(64))), target) {}
        }
        assertFalse(target.exists())
    }

    @Test fun refusesAFileOfTheWrongSize() {
        val client = UpdateClient(base)
        assertThrows(DamagedDownload::class.java) {
            client.download(client.parse(manifest(size = 1000)), target) {}
        }
        assertThrows(IOException::class.java) {
            client.download(client.parse(manifest(size = apk.size + 1)), target) {}
        }
        assertFalse(target.exists())
    }

    @Test fun refusesLinksOutsideOurReleases() {
        for (bad in listOf("https://example.com/flip.apk", "${base}download/../../other/flip.apk")) {
            assertThrows(IOException::class.java) { UpdateClient(base).parse(manifest(url = bad)) }
        }
    }

    @Test fun reportsAMissingReleaseAsAnError() {
        assertThrows(IOException::class.java) { UpdateClient("${base}none/").latest() }
    }
}
