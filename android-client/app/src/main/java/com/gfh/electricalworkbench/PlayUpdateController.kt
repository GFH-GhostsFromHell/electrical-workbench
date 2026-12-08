package com.gfh.electricalworkbench

import android.app.AlertDialog
import android.content.Context
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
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

/** Google Play owns delivery and signing; never downloads or installs an APK directly. */
internal class PlayUpdateController(private val activity: ComponentActivity) : DefaultLifecycleObserver {
    private val manager = AppUpdateManagerFactory.create(activity)
    private val prefs = activity.getSharedPreferences("play_update_prompt", Context.MODE_PRIVATE)
    private var checking = false
    private var flowActive = false
    private var installing = false
    private var restartDeferred = false
    private var dialog: AlertDialog? = null
    private var listening = false

    private val launcher = activity.registerForActivityResult(
        ActivityResultContracts.StartIntentSenderForResult()
    ) { result ->
        flowActive = false
        if (result.resultCode == android.app.Activity.RESULT_OK) {
            message("Google Play is preparing your update. You can keep working.")
        }
        // A declined or failed consent flow must never block the workspace.
    }

    private val listener = InstallStateUpdatedListener { state ->
        if (state.installStatus() == InstallStatus.DOWNLOADED) {
            activity.runOnUiThread { offerRestart() }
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

    override fun onResume(owner: LifecycleOwner) = check(manual = false)

    override fun onStop(owner: LifecycleOwner) {
        if (listening) {
            runCatching { manager.unregisterListener(listener) }
            listening = false
        }
        dialog?.dismiss()
        dialog = null
    }

    fun check(manual: Boolean) {
        if (checking || flowActive || installing || dialog?.isShowing == true) return
        if (manual) restartDeferred = false
        checking = true
        runCatching {
            manager.appUpdateInfo
                .addOnSuccessListener { info ->
                    checking = false
                    if (!foreground()) return@addOnSuccessListener
                    when {
                        info.installStatus() == InstallStatus.DOWNLOADED -> offerRestart()
                        info.installStatus() in setOf(InstallStatus.PENDING, InstallStatus.DOWNLOADING, InstallStatus.INSTALLING) -> {
                            if (manual) message("Google Play is already preparing your update.")
                        }
                        info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE &&
                            info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE) -> {
                            val version = info.availableVersionCode()
                            val now = System.currentTimeMillis()
                            if (shouldOfferPlayUpdate(version, prefs.getInt("version", -1),
                                    prefs.getLong("shown_at", 0L), now, manual)) {
                                offerDownload(info, version, now)
                            }
                        }
                        else -> if (manual) message("No in-app update is available. Check Google Play for other updates.")
                    }
                }
                .addOnFailureListener {
                    checking = false
                    if (manual && foreground()) message("Update check unavailable. Try again later or open Google Play.")
                }
        }.onFailure {
            checking = false
            if (manual && foreground()) message("Update check unavailable. Try again later or open Google Play.")
        }
    }

    private fun offerDownload(info: AppUpdateInfo, version: Int, now: Long) {
        if (!foreground() || dialog?.isShowing == true || flowActive || installing) return
        dialog = AlertDialog.Builder(activity)
            .setTitle("Electrical Workbench update available")
            .setMessage("Download the latest version through Google Play while you continue working. You can restart when you are ready.")
            .setNegativeButton("Later", null)
            .setPositiveButton("Update") { _, _ ->
                flowActive = runCatching {
                    manager.startUpdateFlowForResult(info, launcher,
                        AppUpdateOptions.newBuilder(AppUpdateType.FLEXIBLE).build())
                }.getOrDefault(false)
                if (!flowActive) message("Google Play could not start the update. Try again from app updates.")
            }
            .create()
        dialog?.show()
        prefs.edit().putInt("version", version).putLong("shown_at", now).apply()
    }

    private fun offerRestart() {
        if (!foreground() || restartDeferred || installing || dialog?.isShowing == true) return
        dialog = AlertDialog.Builder(activity)
            .setTitle("Update ready to install")
            .setMessage("Your update has downloaded. Save any unfinished calculations before restarting Electrical Workbench.")
            .setNegativeButton("Later") { _, _ -> restartDeferred = true }
            .setOnCancelListener { restartDeferred = true }
            .setPositiveButton("Restart & install") { _, _ ->
                installing = true
                runCatching {
                    manager.completeUpdate().addOnFailureListener {
                        installing = false
                        message("Could not install the update. Retry from app updates.")
                    }
                }.onFailure {
                    installing = false
                    message("Could not install the update. Retry from app updates.")
                }
            }
            .create()
        dialog?.show()
    }

    private fun message(text: String) {
        if (!activity.isDestroyed) Toast.makeText(activity, text, Toast.LENGTH_LONG).show()
    }
}
