package org.kaifyai.app.health

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.time.TimeRangeFilter
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime

internal data class StepDay(val date: String, val steps: Long)

/**
 * Reads the last 7 local days from Health Connect, one aggregate per calendar
 * day. Health Connect's aggregate removes duplicates between apps and devices
 * (phone, watch, Samsung Health) by the user's data-source priority, so values
 * are never added across sources. Each day runs from local midnight to the
 * next local midnight, so DST days are 23 or 25 hours, as they should be.
 */
internal object StepReader {
    val READ_STEPS: String = HealthPermission.getReadPermission(StepsRecord::class)
    const val READ_HISTORY = "android.permission.health.READ_HEALTH_DATA_HISTORY"
    const val READ_IN_BACKGROUND = "android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND"
    const val MAX_DAILY_STEPS = 100_000L

    fun isAvailable(context: Context): Boolean =
        HealthConnectClient.getSdkStatus(context) == HealthConnectClient.SDK_AVAILABLE

    suspend fun readLastDays(client: HealthConnectClient, days: Int = 7): List<StepDay> {
        val zone = ZoneId.systemDefault()
        val today = LocalDate.now(zone)
        val out = ArrayList<StepDay>(days)
        for (offset in (days - 1) downTo 0) {
            val day = today.minusDays(offset.toLong())
            val start: ZonedDateTime = day.atStartOfDay(zone)
            val end: ZonedDateTime = day.plusDays(1).atStartOfDay(zone)
            val result = client.aggregate(
                AggregateRequest(
                    metrics = setOf(StepsRecord.COUNT_TOTAL),
                    timeRangeFilter = TimeRangeFilter.between(start.toInstant(), end.toInstant()),
                ),
            )
            val steps = (result[StepsRecord.COUNT_TOTAL] ?: 0L).coerceIn(0L, MAX_DAILY_STEPS)
            out.add(StepDay(day.toString(), steps))
        }
        return out
    }
}
