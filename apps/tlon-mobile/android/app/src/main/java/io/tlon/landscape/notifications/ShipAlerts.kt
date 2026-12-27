package io.tlon.landscape.notifications

import android.Manifest
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.SystemClock
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import io.tlon.landscape.MainActivity
import io.tlon.landscape.MainApplication
import io.tlon.landscape.R
import io.tlon.landscape.storage.ShipLogin
import io.tlon.landscape.storage.ShipProfiles
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import okhttp3.ConnectionPool
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

// The push provider can deliver a UID without a recipient. Never look that
// UID up on the selected ship, or use it to route a tap or a mark-read action.
internal object ShipAlerts {
    private const val ACTION = "io.tlon.landscape.OPEN_SHIPS"
    private const val ALERT_ID = 25432
    private const val PUSH = "provider"
    private val tapped = AtomicBoolean()
    private val polling = AtomicBoolean()
    private val permits = Semaphore(3)
    @Volatile private var lastCheck = -60_000L

    private val client by lazy {
        OkHttpClient.Builder()
            .callTimeout(5, TimeUnit.SECONDS)
            // Reuse the connection for the permission lookup, but retire
            // idle sockets before the next check. OkHttp may retry a stale
            // connection inside the original five-second GET deadline.
            .connectionPool(ConnectionPool(3, 30, TimeUnit.SECONDS))
            .followRedirects(false)
            .build()
    }

    fun handleTap(activity: MainActivity, intent: Intent?) {
        if (intent?.action != ACTION) return
        intent.action = null
        tapped.set(true)
        (activity.application as MainApplication).reactHost.currentReactContext
            ?.emitDeviceEvent("OpenShipPicker", null)
    }

    fun consumeTap() = tapped.getAndSet(false)

    fun onSelection(context: Context, from: String, adding: Boolean, remove: Boolean) {
        val manager = NotificationManagerCompat.from(context)
        if ((adding || remove) && ShipProfiles.profileCount <= 1) {
            // Clear legacy rich notifications and their mark-read buttons.
            manager.cancelAll()
            NotificationMessagesCache.clear()
        }
        if (remove) manager.cancel(from, ALERT_ID)
        manager.cancel(ShipProfiles.current.id, ALERT_ID)
    }

    fun push(context: Context, action: String?) {
        if (ShipProfiles.owner != null && (action == "notify" || action == "message")) {
            show(context, PUSH, "New activity")
        }
    }

    private fun enabled(context: Context) =
        NotificationManagerCompat.from(context).areNotificationsEnabled() &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
                PackageManager.PERMISSION_GRANTED

    private fun show(context: Context, tag: String, title: String) {
        if (!enabled(context)) return
        val intent = Intent(context, MainActivity::class.java)
            .setAction(ACTION)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        val pending = PendingIntent.getActivity(context, ALERT_ID, intent, PendingIntent.FLAG_IMMUTABLE)
        val alert = NotificationCompat.Builder(context, TalkNotificationManager.CHANNEL_ID)
            .setSmallIcon(R.drawable.notification_icon)
            .setContentTitle(title)
            .setContentText("Tap to view your ships")
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setContentIntent(pending)
            .setAutoCancel(true)
            .build()
        try {
            NotificationManagerCompat.from(context).notify(tag, ALERT_ID, alert)
        } catch (_: SecurityException) {
            // Permission can be revoked between the check and delivery.
        }
    }

    // Dedicated transport. Never use the active React client's jar, follow
    // redirects with the session header, refresh credentials or wake Hosting.
    private fun read(login: ShipLogin, path: String, limit: Long): String? {
        val url = login.origin.newBuilder()
            .encodedPath("/~/scry/activity${path}.json")
            .query(null).fragment(null).build()
        val request = Request.Builder().url(url)
            .header("Cookie", "${login.cookie.name}=${login.cookie.value}").build()
        client.newCall(request).execute().use { response ->
            if (!response.isSuccessful) return null
            val source = response.body?.source() ?: return null
            if (source.request(limit + 1)) return null
            return source.readUtf8()
        }
    }

    // Paths come from the same desk request registry used by foreground sync.
    suspend fun check(context: Context, notifiedPath: String, allowedPath: String) {
        if (!ShipProfiles.separateAlerts() || !enabled(context)) return
        if (SystemClock.elapsedRealtime() - lastCheck < 45_000 || !polling.compareAndSet(false, true)) return
        try {
            val targets = ShipProfiles.alertTargets(!NotificationPresentationState.isForeground())
            if (targets.isEmpty()) return
            lastCheck = SystemClock.elapsedRealtime()
            coroutineScope {
                targets.map { target ->
                    async(Dispatchers.IO) {
                        permits.withPermit {
                            try {
                                val pairs = read(target.login, notifiedPath, 512 * 1024L) ?: return@withPermit
                                val summary = notificationSummary(JSONArray(pairs))
                                // "some" requires knowing the event kind. A summary
                                // cannot prove that it passed that filter.
                                if (summary.total > 0 && read(target.login, allowedPath, 32)?.trim() != "\"all\"") {
                                    return@withPermit
                                }
                                ShipProfiles.updateActivity(target, summary.newest, summary.total,
                                    !NotificationPresentationState.isForeground()) { alert ->
                                    if (alert) {
                                        val ship = target.login.cookie.name.removePrefix("urbauth-")
                                        show(context, target.id, "New activity on $ship")
                                    } else {
                                        NotificationManagerCompat.from(context).cancel(target.id, ALERT_ID)
                                    }
                                }
                            } catch (_: Exception) {
                                // A sleeping, incompatible or expired ship cannot block its peers.
                                Log.d("ShipAlerts", "Skipped an unavailable ship")
                            }
                        }
                    }
                }.awaitAll()
            }
        } finally {
            polling.set(false)
        }
    }
}

internal data class ActivitySummary(val newest: Long, val total: Int)

internal fun notificationSummary(pairs: JSONArray): ActivitySummary {
    for (i in 0 until pairs.length()) {
        val pair = pairs.getJSONObject(i)
        if (!pair.getJSONObject("source").has("base")) continue
        val activity = pair.getJSONObject("activity")
        if (activity.getBoolean("notify")) {
            return ActivitySummary(activity.getLong("recency"), activity.getInt("notify-count"))
        }
    }
    return ActivitySummary(0, 0)
}
