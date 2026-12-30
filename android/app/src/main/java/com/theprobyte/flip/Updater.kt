package com.theprobyte.flip

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.util.concurrent.Executors

/**
 * Check, download, verify, install. Reports each step to the game as a small JSON state;
 * see UpdateState in game/src/native.ts for the other half.
 */
object Updater {
    private val worker = Executors.newSingleThreadExecutor()
    private val client = UpdateClient(BuildConfig.UPDATE_BASE)
    private var found: Release? = null
    @Volatile private var busy = false

    /** Set by the screen that is showing. */
    @Volatile var listener: ((String) -> Unit)? = null

    fun check() = run("offline") {
        report("checking")
        val latest = client.latest()
        if (latest.versionCode > BuildConfig.VERSION_CODE) {
            found = latest
            report("available") {
                put("version", latest.versionName)
                put("size", latest.size)
                put("notes", JSONArray(latest.notes))
            }
        } else {
            report("current")
        }
    }

    fun start(context: Context) {
        val app = context.applicationContext
        if (!app.packageManager.canRequestPackageInstalls()) return report("blocked")
        run("download") {
            val release = found ?: client.latest().also { found = it }
            val apk = File(app.cacheDir, "update.apk")
            var shown = -1
            client.download(release, apk) { p ->
                val percent = (p * 100).toInt()
                if (percent != shown) {
                    shown = percent
                    report("downloading") { put("progress", p.toDouble()) }
                }
            }
            report("installing")
            try {
                install(app, apk)
            } catch (e: Exception) {
                fail("install")
            } finally {
                apk.delete()
            }
        }
    }

    /** Android refuses this unless the new APK is signed with the same key as this one. */
    private fun install(context: Context, apk: File) {
        val installer = context.packageManager.packageInstaller
        installer.mySessions.forEach { runCatching { installer.abandonSession(it.sessionId) } }
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
            setAppPackageName(context.packageName)
            setSize(apk.length())
        }
        val id = installer.createSession(params)
        installer.openSession(id).use { session ->
            session.openWrite("flip", 0, apk.length()).use { out ->
                apk.inputStream().use { it.copyTo(out) }
                session.fsync(out)
            }
            // Mutable because Android fills in the result.
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
            val result = PendingIntent.getBroadcast(context, id, Intent(context, InstallReceiver::class.java), flags)
            session.commit(result.intentSender)
        }
    }

    fun fail(reason: String) = report("failed") { put("reason", reason) }

    private fun report(state: String, more: JSONObject.() -> Unit = {}) {
        listener?.invoke(JSONObject().put("state", state).apply(more).toString())
    }

    private fun run(ioReason: String, work: () -> Unit) {
        if (busy) return
        busy = true
        worker.execute {
            try {
                work()
            } catch (e: DamagedDownload) {
                fail("damaged")
            } catch (e: IOException) {
                fail(ioReason)
            } catch (e: Exception) { // a malformed update.json, for one
                fail(ioReason)
            } finally {
                busy = false
            }
        }
    }
}

/** Android's answer to an install request. On success the app has already been replaced. */
class InstallReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                @Suppress("DEPRECATION")
                val confirm = intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT) ?: return Updater.fail("install")
                context.startActivity(confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
            PackageInstaller.STATUS_SUCCESS -> Unit
            PackageInstaller.STATUS_FAILURE_ABORTED -> Updater.fail("cancelled")
            else -> Updater.fail("install")
        }
    }
}
