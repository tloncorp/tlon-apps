package io.tlon.landscape.notifications

import android.Manifest
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.util.Log
import androidx.core.app.ActivityCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationCompat.MessagingStyle
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.Person
import com.android.volley.VolleyError
import com.google.firebase.messaging.RemoteMessage
import io.tlon.landscape.MainActivity
import io.tlon.landscape.api.TalkApi
import io.tlon.landscape.api.TalkObjectCallback
import io.tlon.landscape.R
import io.tlon.landscape.storage.SecureStorage
import io.tlon.landscape.utils.UvParser
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import java.util.Date
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlin.coroutines.suspendCoroutine

object NotificationMessagesCache {
    private const val MAX_CACHED_CONVERSATION_LENGTH = 15
    private val cache = HashMap<String, Array<NotificationCompat.MessagingStyle.Message>>()

    // Serialize posting with logout so a late preview cannot refill the cache
    // or post another notification after clearUrbit dismissed the tray.
    @Synchronized
    fun withCurrentAccount(owner: String, action: () -> Unit) {
        if (SecureStorage.getString(SecureStorage.SHIP_NAME_KEY) == owner) action()
    }

    @Synchronized
    fun clear() = cache.clear()

    fun getCachedConversation(groupingKey: String): Array<NotificationCompat.MessagingStyle.Message> =
        cache[groupingKey] ?: emptyArray()

    fun appendMessage(
        preview: ActivityEventPreview,
        /** Bundle to merge into the `MessagingStyle.Message`'s `extras` */
        extras: Bundle
    ) {
        if (preview.groupingKey == null) {
            return
        }
        if (!extras.containsKey("id")) {
            throw Error("Message extras must have an `id` field")
        }

        val person = preview.messagingMetadata?.sender?.person
        val incomingMessage = MessagingStyle.Message(preview.body, Date().time, person)
        incomingMessage.extras.putAll(extras)

        val previousMessages = getCachedConversation(preview.groupingKey)
        var nextCachedList = previousMessages.plus(incomingMessage)
        nextCachedList = nextCachedList.takeLast(MAX_CACHED_CONVERSATION_LENGTH - 1).toTypedArray()
        cache[preview.groupingKey] = nextCachedList
    }

    @Synchronized
    fun clearConversation(groupingKey: String) {
        cache.remove(groupingKey)
    }

    @Synchronized
    fun removeMessageWithId(id: String) {
        cache.forEach { (groupingKey, messages) ->
            val filteredMessages = messages.filter { message ->
                message.extras.getString("id") != id
            }.toTypedArray()

            if (filteredMessages.size != messages.size) {
                cache[groupingKey] = filteredMessages
            }
        }
    }

    @Synchronized
    fun removeMessagesOlderThan(grouping: String, id: String) {
        val messages = cache[grouping]
        if (messages == null) {
            return
        }

        val filteredMessages = messages.filter { message ->
            id < (message.extras.getString("id") ?: "")
        }.toTypedArray()

        if (filteredMessages.size != messages.size) {
            cache[grouping] = filteredMessages
        }
    }
}

private const val NOTIFICATION_MANAGER = "NotificationManager"

// FCM stamps this key on notification intents. expo-notifications (SDK 56+)
// only surfaces a tap to JS when the launch intent carries it
// (ExpoNotificationLifecycleListener.isFCMIntent); our notifications are
// posted natively, so we must stamp it on the tap intent ourselves.
private const val FCM_MESSAGE_ID_KEY = "google.message_id"

private fun getNotificationId(identifier: String): Int {
    return if (identifier.startsWith("0v")) {
        try {
            UvParser.getIntCompatibleFromUv(identifier)
        } catch (e: Exception) {
            identifier.hashCode()
        }
    } else {
        identifier.hashCode()
    }
}

private suspend fun processNotification(context: Context, uid: String, id: String, owner: String) {
    val api = TalkApi(context)
    var activityEvent: JSONObject? = null

    try {
        activityEvent = suspendCoroutine { cnt ->
            api.fetchActivityEvent(uid, object: TalkObjectCallback {
                override fun onComplete(response: JSONObject?) = cnt.resume(response)
                override fun onError(error: VolleyError?) = cnt.resumeWithException(error ?: Error("Unknown error"))
            })
        }
    } catch (e: Exception) {
        throw ActivityEventFetchFailed(uid, e);
    }

    if (activityEvent == null) {
        throw ActivityEventMissing(uid);
    }

    val activityEventJSON = activityEvent.toString()
    val preview = try {
        renderPreview(context, activityEventJSON)
    } catch (e: Exception) {
        throw PreviewRenderFailed(uid, activityEventJSON, e)
    }

    if (preview == null) {
        throw PreviewEmpty(uid, activityEventJSON)
    }

    if (NotificationPresentationState.shouldSuppress(preview.groupingKey)) {
        Log.d(
            NOTIFICATION_MANAGER,
            "Suppressing foreground notification for active channel: ${preview.groupingKey}"
        )
        return
    }

    try {
        // Proceed with rich notification
        val extras = Bundle()
        extras.putString("id", id)
        extras.putString("uid", uid)
        extras.putString("activityEventJsonString", activityEventJSON)

        NotificationMessagesCache.withCurrentAccount(owner) {
            showRichNotification(context, uid, preview, extras)
            NotificationLogger.logDelivery(mapOf("uid" to uid, "message" to "Rich notification delivered successfully"))
        }
    } catch (e: Exception) {
        throw RichNotificationDisplayFailed(uid, activityEventJSON, e);
    }
}

private fun showRichNotification(context: Context, uid: String, preview: ActivityEventPreview, extras: Bundle) {
    val id = UvParser.getIntCompatibleFromUv(uid)
    // Check permissions
    if (ActivityCompat.checkSelfPermission(
            context,
            Manifest.permission.POST_NOTIFICATIONS
        ) != PackageManager.PERMISSION_GRANTED
    ) {
        NotificationLogger.logError(NotificationPermissionMissing(uid))
        Log.w(NOTIFICATION_MANAGER, "Cannot show notification - no permission")
        return
    }

    // notifications for the same conversation share a slot, so newer ones
    // replace older ones rather than stacking
    val notificationId = preview.groupingKey?.hashCode() ?: id

    val builder: NotificationCompat.Builder = NotificationCompat.Builder(context, TalkNotificationManager.CHANNEL_ID)
        .buildMessagingTappable(context, id, extras)

    val person = preview.messagingMetadata?.sender?.person
    val title = preview.title
    val text = preview.body
    val isGroupConversation = preview.messagingMetadata?.isGroupConversation ?: false

    Log.d(NOTIFICATION_MANAGER, "sendNotification: $id $title $text $isGroupConversation")

    val user = Person.Builder().setName(SecureStorage.getString(SecureStorage.SHIP_NAME_KEY)).build()

    if (person != null) {
        val notifStyle = NotificationCompat.MessagingStyle(user)
            .setGroupConversation(isGroupConversation)
            .setConversationTitle(if (isGroupConversation) title else null)

        // If the message has a grouping key, attempt to construct a thread view on the notification
        if (preview.groupingKey != null) {
            // Add new message to cached conversation
            NotificationMessagesCache.appendMessage(preview, extras)

            // Attach cached conversation to notification thread, including current message
            val previousMessages = NotificationMessagesCache.getCachedConversation(preview.groupingKey)
            for (message in previousMessages) {
                notifStyle.addMessage(message)
            }
        }

        builder.setStyle(notifStyle)
    }

    builder
        .setContentTitle(title)
        .setContentText(text)
        .setGroup(preview.groupingKey)

    // events with no source of their own (contact updates) have nothing to
    // read, so they get no action rather than one that silently does nothing
    preview.readSource?.let { readSource ->
        builder.addAction(
            R.drawable.ic_mark_as_read,
            context.getString(R.string.landscape_notification_mark_as_read),
            buildMarkAsReadIntent(context, notificationId, readSource, preview.groupingKey)
        )
    }

    NotificationManagerCompat.from(context).notify(notificationId, builder.build())
}

private fun buildMarkAsReadIntent(
    context: Context,
    notificationId: Int,
    readSource: String,
    groupingKey: String?
): PendingIntent {
    val intent = Intent(context, TalkBroadcastReceiver::class.java)
    intent.action = TalkBroadcastReceiver.MARK_AS_READ_ACTION
    intent.putExtra("readSource", readSource)
    intent.putExtra("notificationId", notificationId)
    intent.putExtra("groupingKey", groupingKey)
    // keyed by notification slot, so FLAG_UPDATE_CURRENT refreshes the extras
    // of whichever notification is currently showing for this conversation
    return PendingIntent.getBroadcast(
        context,
        notificationId,
        intent,
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )
}

fun showGenericNotification(
    context: Context,
    identifier: String,
    title: String,
    message: String,
    extras: Bundle
) {
    val id = getNotificationId(identifier)
    if (ActivityCompat.checkSelfPermission(
            context,
            Manifest.permission.POST_NOTIFICATIONS
        ) != PackageManager.PERMISSION_GRANTED
    ) {
        NotificationLogger.logError(NotificationPermissionMissing(identifier))
        Log.w(NOTIFICATION_MANAGER, "Cannot show notification - no permission")
        return
    }

    if (!extras.containsKey("id")) {
        extras.putString("id", identifier)
    }
    extras.putString("genericMessage", message)

    val builder = NotificationCompat.Builder(context, TalkNotificationManager.CHANNEL_ID)
        .buildMessagingTappable(context, id, extras)
        .setContentTitle(title)
        .setContentText(message)
        .setStyle(NotificationCompat.BigTextStyle().bigText(message))

    NotificationManagerCompat.from(context).notify(id, builder.build())
    NotificationLogger.logDelivery(mapOf(
        "uid" to identifier,
        "message" to "Generic notification delivered successfully"
    ))
}

fun RemoteMessage.toBasicBundle(): Bundle {
    val bundle = Bundle()

    // Prioritize notification fields, fall back to data fields
    val title = notification?.title ?: data["title"]
    val body = notification?.body ?: data["body"] ?: data["message"]

    title?.let { bundle.putString("title", it) }
    body?.let { bundle.putString("body", it) }

    // Add essential identifiers
    messageId?.let { bundle.putString("message_id", it) }

    // Add any custom data that might be needed for processing
    data.forEach { (key, value) ->
        bundle.putString(key, value)
    }

    return bundle
}

fun NotificationCompat.Builder.buildMessagingTappable(context: Context, id: Int, extras: Bundle): NotificationCompat.Builder {
    val tapIntent = Intent(context, MainActivity::class.java)
    tapIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    tapIntent.replaceExtras(extras)
    if (!extras.containsKey(FCM_MESSAGE_ID_KEY)) {
        val messageId = extras.getString("uid") ?: extras.getString("id") ?: id.toString()
        tapIntent.putExtra(FCM_MESSAGE_ID_KEY, messageId)
    }
    val tapPendingIntent =  PendingIntent.getActivity(
        context,
        id,
        tapIntent,
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )

    val builder =  this
            .setSmallIcon(R.drawable.notification_icon)
            .addExtras(extras)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setContentIntent(tapPendingIntent)
            .setAutoCancel(true)

    return builder
}

fun processNotificationBlocking(context: Context, uid: String, id: String, owner: String) =
    runBlocking { processNotification(context, uid, id, owner) }

/**
 * Constructed only through the subclasses below: `message` and `uid` are both
 * strings, and passing them the wrong way round silently reports a uid-shaped
 * `message` and a message-shaped `uid` to PostHog, which is invisible in any
 * query grouped by `message`.
 */
open class NotificationException protected constructor(
    message: String,
    val uid: String,
    val activityEvent: String? = null,
    cause: Throwable? = null
): Exception(message, cause)

class ActivityEventFetchFailed(
    uid: String,
    cause: Throwable? = null
): NotificationException("Activity event fetch failed", uid, null, cause)

class ActivityEventMissing(
    uid: String,
    cause: Throwable? = null
): NotificationException("Activity event is missing", uid, null, cause)

class PreviewRenderFailed(
    uid: String,
    activityEvent: String,
    cause: Throwable? = null
): NotificationException("Preview render failed", uid, activityEvent, cause)

class PreviewEmpty(
    uid: String,
    activityEvent: String,
): NotificationException("Preview is null", uid, activityEvent)

class RichNotificationDisplayFailed(
    uid: String,
    activityEvent: String,
    cause: Throwable? = null
): NotificationException("Notification display failed", uid, activityEvent, cause)

class FallbackNotificationDisplayFailed(
    uid: String,
    cause: Throwable? = null
): NotificationException("Failed to display fallback notification", uid, null, cause)

class NotificationPermissionMissing(
    uid: String
): NotificationException("Lacking notification permissions", uid)

class DismissSourceMissing(
    uid: String,
    cause: Throwable? = null
): NotificationException("Dismiss source missing", uid, null, cause)
