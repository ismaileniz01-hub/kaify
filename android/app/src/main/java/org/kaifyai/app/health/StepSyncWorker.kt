package org.kaifyai.app.health

import android.content.Context
import android.util.Log
import androidx.health.connect.client.HealthConnectClient
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CancellationException

/**
 * Hourly background step sync (owner's pick 2b). Android decides the exact
 * time, batches it with other work and skips it without a network. Needs the
 * Health Connect background-read permission; without it the worker stops.
 */
class StepSyncWorker(
    appContext: Context,
    params: WorkerParameters,
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val context = applicationContext
        val token = StepSyncStore.token(context) ?: return Result.success()
        if (!StepReader.isAvailable(context)) return Result.success()

        return try {
            val client = HealthConnectClient.getOrCreate(context)
            val granted = client.permissionController.getGrantedPermissions()
            if (!granted.contains(StepReader.READ_STEPS) ||
                !granted.contains(StepReader.READ_IN_BACKGROUND)
            ) {
                return Result.success()
            }
            val days = StepReader.readLastDays(client)
            when (StepUploader.upload(token, days)) {
                StepUploader.Result.Ok -> Result.success()
                StepUploader.Result.Unauthorized -> {
                    StepSyncStore.clear(context)
                    cancel(context)
                    Result.success()
                }
                StepUploader.Result.RetryLater -> Result.retry()
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: SecurityException) {
            Log.w(TAG, "Health Connect permission missing", e)
            Result.success()
        } catch (e: Exception) {
            Log.w(TAG, "Background step sync failed", e)
            Result.retry()
        }
    }

    companion object {
        private const val TAG = "KaifyStepSync"
        private const val WORK_NAME = "kaify-step-sync"

        fun schedule(context: Context) {
            val request = PeriodicWorkRequestBuilder<StepSyncWorker>(1, TimeUnit.HOURS)
                .setConstraints(
                    Constraints.Builder()
                        .setRequiredNetworkType(NetworkType.CONNECTED)
                        .build(),
                )
                .build()
            WorkManager.getInstance(context.applicationContext).enqueueUniquePeriodicWork(
                WORK_NAME,
                ExistingPeriodicWorkPolicy.UPDATE,
                request,
            )
        }

        fun cancel(context: Context) {
            WorkManager.getInstance(context.applicationContext).cancelUniqueWork(WORK_NAME)
        }
    }
}
