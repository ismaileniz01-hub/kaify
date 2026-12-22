package org.kaifyai.app.health

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Log
import androidx.activity.result.ActivityResult
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/**
 * KaifyHealthSync (Android): one Health Connect sheet for steps, step history
 * and background reads, and the hourly background sync (StepSyncWorker).
 * Reading in the open app still goes through @capgo/capacitor-health.
 */
@CapacitorPlugin(name = "KaifyHealthSync")
class HealthSyncPlugin : Plugin() {
    private val scope = CoroutineScope(
        SupervisorJob() + Dispatchers.Main.immediate +
            CoroutineExceptionHandler { _, throwable ->
                Log.e(TAG, "Unhandled coroutine failure", throwable)
            },
    )
    private val permissionContract = PermissionController.createRequestPermissionResultContract()

    private fun PluginCall.launchSafely(block: suspend PluginCall.() -> Unit) {
        val call = this
        scope.launch {
            try {
                call.block()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                Log.e(TAG, "Health Connect call failed", e)
                call.reject(e.message ?: "Health Connect call failed")
            }
        }
    }

    override fun handleOnDestroy() {
        super.handleOnDestroy()
        scope.cancel()
    }

    private fun wantedPermissions(): Set<String> = setOf(
        StepReader.READ_STEPS,
        StepReader.READ_HISTORY,
        StepReader.READ_IN_BACKGROUND,
    )

    private suspend fun permissionPayload(): JSObject {
        val payload = JSObject()
        if (!StepReader.isAvailable(context)) {
            payload.put("steps", false)
            payload.put("history", false)
            payload.put("background", false)
            return payload
        }
        val granted = HealthConnectClient.getOrCreate(context).permissionController.getGrantedPermissions()
        payload.put("steps", granted.contains(StepReader.READ_STEPS))
        payload.put("history", granted.contains(StepReader.READ_HISTORY))
        payload.put("background", granted.contains(StepReader.READ_IN_BACKGROUND))
        return payload
    }

    @PluginMethod
    fun permissionStatus(call: PluginCall) {
        call.launchSafely { resolve(permissionPayload()) }
    }

    @PluginMethod
    fun requestStepPermissions(call: PluginCall) {
        if (!StepReader.isAvailable(context)) {
            call.reject("Health Connect is not available.", "unavailable")
            return
        }
        call.launchSafely {
            val client = HealthConnectClient.getOrCreate(context)
            val granted = client.permissionController.getGrantedPermissions()
            if (granted.containsAll(wantedPermissions())) {
                resolve(permissionPayload())
                return@launchSafely
            }
            // Older Health Connect builds do not know history or background
            // reads; they simply leave those ungranted, steps still work.
            val intent = permissionContract.createIntent(context, wantedPermissions())
            try {
                startActivityForResult(this, intent, "onPermissionResult")
            } catch (e: Exception) {
                reject("Could not open the Health Connect permission screen.")
            }
        }
    }

    @ActivityCallback
    private fun onPermissionResult(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        call.launchSafely {
            val payload = permissionPayload()
            if (payload.getBoolean("steps", false) == true && StepSyncStore.token(context) != null) {
                StepSyncWorker.schedule(context)
            }
            resolve(payload)
        }
    }

    @PluginMethod
    fun configure(call: PluginCall) {
        val token = call.getString("token")
        if (token.isNullOrBlank() || !TOKEN_PATTERN.matches(token)) {
            call.reject("Invalid token")
            return
        }
        StepSyncStore.save(context, token)
        call.launchSafely {
            val payload = permissionPayload()
            val background = payload.getBoolean("background", false) == true
            if (payload.getBoolean("steps", false) == true) StepSyncWorker.schedule(context)
            val out = JSObject()
            out.put("background", background)
            resolve(out)
        }
    }

    @PluginMethod
    fun disable(call: PluginCall) {
        StepSyncStore.clear(context)
        StepSyncWorker.cancel(context)
        call.resolve()
    }

    @PluginMethod
    fun status(call: PluginCall) {
        call.launchSafely {
            val out = JSObject()
            out.put("configured", StepSyncStore.token(context) != null)
            out.put("background", permissionPayload().getBoolean("background", false) == true)
            resolve(out)
        }
    }

    @PluginMethod
    fun openSettings(call: PluginCall) {
        val packageName = context.packageName
        val intents = buildList {
            if (Build.VERSION.SDK_INT >= 34) {
                add(
                    Intent("android.health.connect.action.MANAGE_HEALTH_PERMISSIONS")
                        .putExtra(Intent.EXTRA_PACKAGE_NAME, packageName),
                )
            }
            add(Intent("androidx.health.ACTION_HEALTH_CONNECT_SETTINGS"))
            add(
                Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
                    .setData(Uri.fromParts("package", packageName, null)),
            )
        }
        for (intent in intents) {
            try {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(intent)
                call.resolve()
                return
            } catch (_: ActivityNotFoundException) {
                // Try the next screen.
            } catch (_: SecurityException) {
                // Try the next screen.
            }
        }
        call.reject("No settings screen found")
    }

    @PluginMethod
    fun openInstall(call: PluginCall) {
        val market = Intent(
            Intent.ACTION_VIEW,
            Uri.parse("market://details?id=$HEALTH_CONNECT_PACKAGE&url=healthconnect%3A%2F%2Fonboarding"),
        ).setPackage("com.android.vending").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        val web = Intent(
            Intent.ACTION_VIEW,
            Uri.parse("https://play.google.com/store/apps/details?id=$HEALTH_CONNECT_PACKAGE"),
        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        for (intent in listOf(market, web)) {
            try {
                context.startActivity(intent)
                call.resolve()
                return
            } catch (_: ActivityNotFoundException) {
                // Try the web link.
            }
        }
        call.reject("Google Play is not available")
    }

    companion object {
        private const val TAG = "KaifyHealthSync"
        private const val HEALTH_CONNECT_PACKAGE = "com.google.android.apps.healthdata"
        private val TOKEN_PATTERN = Regex("^khs_[A-Za-z0-9_-]{43}$")
    }
}
