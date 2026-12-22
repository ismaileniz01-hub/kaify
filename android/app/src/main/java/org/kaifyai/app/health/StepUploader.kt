package org.kaifyai.app.health

import java.net.HttpURLConnection
import java.net.URL
import java.time.ZoneId
import org.json.JSONArray
import org.json.JSONObject

internal object StepUploader {
    /**
     * Fixed host: the device token is only ever sent to Kaify's own API.
     * The source label is set by the server from the token's platform.
     */
    private const val ENDPOINT = "https://kaifyai.org/api/health/steps/background"
    private const val USER_AGENT = "KaifyNative HealthSync/1 (Android)"

    sealed class Result {
        object Ok : Result()
        /** The token was revoked or consent withdrawn: stop for good. */
        object Unauthorized : Result()
        object RetryLater : Result()
    }

    fun upload(token: String, days: List<StepDay>): Result {
        if (days.isEmpty()) return Result.Ok
        val zone = ZoneId.systemDefault().id
        val entries = JSONArray()
        for (day in days) {
            entries.put(
                JSONObject()
                    .put("date", day.date)
                    .put("steps", day.steps)
                    .put("source", "health_connect")
                    .put("timeZone", zone),
            )
        }
        val body = JSONObject().put("entries", entries).toString().toByteArray(Charsets.UTF_8)

        var connection: HttpURLConnection? = null
        return try {
            connection = (URL(ENDPOINT).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 15_000
                readTimeout = 20_000
                doOutput = true
                instanceFollowRedirects = false
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("Accept", "application/json")
                setRequestProperty("User-Agent", USER_AGENT)
                setRequestProperty("Authorization", "Bearer $token")
            }
            connection.outputStream.use { it.write(body) }
            when (val code = connection.responseCode) {
                in 200..299 -> Result.Ok
                401, 403 -> Result.Unauthorized
                else -> if (code in 400..499 && code != 408 && code != 429) Result.Ok else Result.RetryLater
            }
        } catch (_: Exception) {
            Result.RetryLater
        } finally {
            connection?.disconnect()
        }
    }
}
