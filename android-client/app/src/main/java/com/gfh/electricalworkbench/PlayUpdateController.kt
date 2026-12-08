package com.gfh.electricalworkbench

import android.app.AlertDialog
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import com.google.android.play.core.appupdate.AppUpdateInfo
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.InstallStateUpdatedListener
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability

internal fun shouldOfferPlayUpdate(version: Int, lastVersion: Int, lastAt: Long, now: Long,
                                  manual: Boolean): Boolean =
    manual || version != lastVersion || now < lastAt || now - lastAt >= 24L * 60 * 60 * 1000

internal fun playDownloadPercent(downloaded: Long, total: Long): Int? =
    if (total <= 0L || downloaded < 0L) null
    else ((downloaded.coerceAtMost(total).toDouble() / total) * 100).toInt()

internal enum class PlayUpdateStage {
    IDLE, CHECKING, CURRENT, AVAILABLE, STORE_ONLY, PENDING, DOWNLOADING, READY, INSTALLING, ERROR
}

internal data class PlayUpdateUi(
    val stage: PlayUpdateStage = PlayUpdateStage.IDLE,
    val version: Int? = null,
    val percent: Int? = null,
    val message: String = "Updates are checked automatically.",
    val showBanner: Boolean = false
)

/** Google Play owns delivery and signing; never downloads or installs an APK directly. */
internal class PlayUpdateController(private val activity: ComponentActivity) : DefaultLifecycleObserver {
    private val manager = AppUpdateManagerFactory.create(activity)
    private val prefs = activity.getSharedPreferences("play_update_prompt", Context.MODE_PRIVATE)
    private val handler = Handler(Looper.getMainLooper())
    private var checking = false
    private var flowActive = false
    private var installing = false
    private var dialog: AlertDialog? = null
    private var listening = false
    private var revision = 0L
    var ui by mutableStateOf(PlayUpdateUi())
        private set

    private val periodic = object : Runnable {
        override fun run() {
            if (!foreground()) return
            check(manual = false)
            handler.postDelayed(this, 30L * 60 * 1000)
        }
    }

    private val launcher = activity.registerForActivityResult(
        ActivityResultContracts.StartIntentSenderForResult()
    ) { result ->
        flowActive = false
        if (result.resultCode == android.app.Activity.RESULT_OK) {
            if (ui.stage !in setOf(PlayUpdateStage.DOWNLOADING, PlayUpdateStage.READY, PlayUpdateStage.INSTALLING))
                publish(PlayUpdateStage.PENDING, "Google Play is preparing the download.", banner = true)
        } else if (ui.stage !in setOf(PlayUpdateStage.DOWNLOADING, PlayUpdateStage.READY, PlayUpdateStage.INSTALLING)) {
            publish(PlayUpdateStage.AVAILABLE, "Update postponed. You can try again when ready.", banner = true)
        }
        if (foreground()) check(manual = false)
    }

    private val listener = InstallStateUpdatedListener { state ->
        activity.runOnUiThread {
            if (!activity.isDestroyed) applyInstallStatus(
                state.installStatus(), state.bytesDownloaded(), state.totalBytesToDownload(), ui.version
            )
        }
    }

    private fun foreground() = !activity.isFinishing && !activity.isDestroyed &&
        activity.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)

    override fun onStart(owner: LifecycleOwner) {
        if (!listening) {
            runCatching { manager.registerListener(listener) }
                .onSuccess { listening = true }
        }
    }

    override fun onResume(owner: LifecycleOwner) {
        handler.removeCallbacks(periodic)
        periodic.run()
    }

    override fun onPause(owner: LifecycleOwner) {
        handler.removeCallbacks(periodic)
    }

    override fun onStop(owner: LifecycleOwner) {
        if (listening) {
            runCatching { manager.unregisterListener(listener) }
            listening = false
        }
        dialog?.dismiss()
        dialog = null
    }

    override fun onDestroy(owner: LifecycleOwner) {
        handler.removeCallbacks(periodic)
    }

    private fun publish(stage: PlayUpdateStage, message: String, version: Int? = ui.version,
                        percent: Int? = null, banner: Boolean = false) {
        revision++
        ui = PlayUpdateUi(stage, version, percent, message, banner)
    }

    private fun applyInstallStatus(status: Int, downloaded: Long, total: Long, version: Int?): Boolean {
        when (status) {
            InstallStatus.PENDING -> publish(PlayUpdateStage.PENDING, "Google Play is preparing the download.", version, banner = true)
            InstallStatus.DOWNLOADING -> publish(PlayUpdateStage.DOWNLOADING, "Downloading through Google Play. Keep working.",
                version, playDownloadPercent(downloaded, total), banner = true)
            InstallStatus.DOWNLOADED -> {
                installing = false
                publish(PlayUpdateStage.READY, "Download complete. Save your work and restart when ready.", version, 100, true)
            }
            InstallStatus.INSTALLING -> publish(PlayUpdateStage.INSTALLING, "Installing the update…", version, banner = true)
            InstallStatus.FAILED -> {
                installing = false
                publish(PlayUpdateStage.ERROR, "Update failed. Check again or open Google Play.", version)
            }
            InstallStatus.CANCELED -> {
                installing = false
                publish(PlayUpdateStage.AVAILABLE, "Update canceled. Check again when ready.", version, banner = true)
            }
            InstallStatus.INSTALLED -> {
                installing = false
                publish(PlayUpdateStage.CURRENT, "Update installed.", version = null)
            }
            else -> return false
        }
        return true
    }

    fun check(manual: Boolean) = query(manual, startDownload = false)

    fun requestDownload() = query(manual = true, startDownload = true)

    private fun query(manual: Boolean, startDownload: Boolean) {
        if (!foreground() || checking || flowActive || installing || dialog?.isShowing == true) return
        checking = true
        if (manual && ui.stage !in setOf(PlayUpdateStage.DOWNLOADING, PlayUpdateStage.PENDING, PlayUpdateStage.READY))
            publish(PlayUpdateStage.CHECKING, "Checking Google Play…", version = null)
        val requestRevision = revision
        fun failed() {
            checking = false
            if (foreground() && revision == requestRevision &&
                ui.stage !in setOf(PlayUpdateStage.READY, PlayUpdateStage.DOWNLOADING, PlayUpdateStage.PENDING))
                publish(PlayUpdateStage.ERROR, "Unable to check for updates. Try again or open Google Play.", version = null)
        }
        runCatching {
            manager.appUpdateInfo
                .addOnSuccessListener { info ->
                    checking = false
                    if (!foreground() || revision != requestRevision) return@addOnSuccessListener
                    val version = info.availableVersionCode().takeIf { it > BuildConfig.VERSION_CODE } ?: ui.version
                    val status = info.installStatus()
                    // Failed/canceled attempts may still have a valid new update available.
                    // Retry with this freshly obtained AppUpdateInfo instead of getting stuck in the old status.
                    val retryable = info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE &&
                        status in setOf(InstallStatus.FAILED, InstallStatus.CANCELED)
                    if (!retryable && applyInstallStatus(status, info.bytesDownloaded(), info.totalBytesToDownload(), version))
                        return@addOnSuccessListener
                    when {
                        info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE &&
                            info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE) -> {
                            val v = info.availableVersionCode()
                            val visible = shouldOfferPlayUpdate(v, prefs.getInt("version", -1),
                                prefs.getLong("shown_at", 0L), System.currentTimeMillis(), manual)
                            publish(PlayUpdateStage.AVAILABLE, "A new version is available from Google Play.", v, banner = visible)
                            if (startDownload) launchDownload(info)
                        }
                        info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE -> {
                            val v = info.availableVersionCode()
                            val visible = shouldOfferPlayUpdate(v, prefs.getInt("version", -1),
                                prefs.getLong("shown_at", 0L), System.currentTimeMillis(), manual)
                            publish(PlayUpdateStage.STORE_ONLY, "An update is available. Open Google Play to install it.", v, banner = visible)
                        }
                        info.updateAvailability() == UpdateAvailability.UPDATE_NOT_AVAILABLE ->
                            publish(PlayUpdateStage.CURRENT, "No newer version is offered to this Play account.", version = null)
                        else -> publish(PlayUpdateStage.ERROR, "Google Play could not confirm availability. Check the store.", version = null)
                    }
                }
                .addOnFailureListener { failed() }
        }.onFailure { failed() }
    }

    private fun launchDownload(info: AppUpdateInfo) {
        flowActive = runCatching {
            manager.startUpdateFlowForResult(info, launcher,
                AppUpdateOptions.newBuilder(AppUpdateType.FLEXIBLE).build())
        }.getOrDefault(false)
        if (!flowActive) publish(PlayUpdateStage.ERROR, "Google Play could not start the download. Check again or open Google Play.")
    }

    fun snooze() {
        if (ui.stage != PlayUpdateStage.AVAILABLE && ui.stage != PlayUpdateStage.STORE_ONLY) return
        ui.version?.let { prefs.edit().putInt("version", it).putLong("shown_at", System.currentTimeMillis()).apply() }
        publish(ui.stage, ui.message, ui.version, ui.percent, false)
    }

    fun requestRestart() {
        if (!foreground() || ui.stage != PlayUpdateStage.READY || installing || dialog?.isShowing == true) return
        dialog = AlertDialog.Builder(activity)
            .setTitle("Install Electrical Workbench update?")
            .setMessage("Save unfinished calculations before restarting. The update will be installed by Google Play.")
            .setNegativeButton("Later", null)
            .setPositiveButton("Restart & install") { _, _ ->
                installing = true
                publish(PlayUpdateStage.INSTALLING, "Installing the update…", banner = true)
                fun failed() {
                    installing = false
                    publish(PlayUpdateStage.READY, "Installation did not start. Save your work and try again.", percent = 100, banner = true)
                }
                runCatching { manager.completeUpdate().addOnFailureListener { failed() } }.onFailure { failed() }
            }
            .create()
        dialog?.show()
    }

    fun openStore() {
        val market = Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + activity.packageName))
            .setPackage("com.android.vending")
        if (runCatching { activity.startActivity(market) }.isFailure) {
            val browser = Intent(Intent.ACTION_VIEW,
                Uri.parse("https://play.google.com/store/apps/details?id=" + activity.packageName))
            if (runCatching { activity.startActivity(browser) }.isFailure)
                Toast.makeText(activity, "Google Play could not be opened.", Toast.LENGTH_LONG).show()
        }
    }
}
