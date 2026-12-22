package org.kaifyai.app.health

import android.content.Context
import android.content.SharedPreferences

/**
 * The background step-sync token. App-private storage (allowBackup is off, so
 * it never leaves the device). The token can only upload step counts for this
 * user and the server revokes it on Disconnect.
 */
internal object StepSyncStore {
    private const val PREFS = "kaify_step_sync"
    private const val KEY_TOKEN = "token"

    private fun prefs(context: Context): SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun token(context: Context): String? = prefs(context).getString(KEY_TOKEN, null)

    fun save(context: Context, token: String) {
        prefs(context).edit().putString(KEY_TOKEN, token).apply()
    }

    fun clear(context: Context) {
        prefs(context).edit().remove(KEY_TOKEN).apply()
    }
}
