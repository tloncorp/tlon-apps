package io.tlon.landscape

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import io.tlon.landscape.notifications.NotificationPresentationState
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import io.tlon.landscape.storage.ShipProfiles
import io.tlon.landscape.notifications.ShipAlerts
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

class ShipProfilesModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    // Immutable for the life of this bridge. Do not re-read the active selector
    // from an async completion, which may belong to an outgoing runtime.
    private val activation = ShipProfiles.current
    private var pendingSelection: ShipProfiles.Activation? = null
    private val checks = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    init {
        ShipProfiles.cleanRetiredDatabase(context)
    }

    override fun getName() = "ShipProfiles"

    @ReactMethod(isBlockingSynchronousMethod = true)
    fun getProfileId(): String = activation.id

    @ReactMethod(isBlockingSynchronousMethod = true)
    fun getSnapshot(): String = ShipProfiles.snapshot()

    @ReactMethod(isBlockingSynchronousMethod = true)
    fun getSession(): String = ShipProfiles.session(activation.id) ?: ""

    @ReactMethod(isBlockingSynchronousMethod = true)
    fun setSession(value: String): Boolean = ShipProfiles.save(activation, value)

    @ReactMethod(isBlockingSynchronousMethod = true)
    fun refreshCookie(ship: String, url: String, cookie: String): Boolean =
        ShipProfiles.refreshCookie(activation, ship, url, cookie)

    @ReactMethod(isBlockingSynchronousMethod = true)
    fun consumeAlertTap(): Boolean = activation === ShipProfiles.current && ShipAlerts.consumeTap()

    @ReactMethod
    fun notePushRegistration() = ShipProfiles.registered(activation)

    @ReactMethod
    fun checkActivity(notifiedPath: String, allowedPath: String, promise: Promise) {
        checks.launch {
            try {
                if (activation === ShipProfiles.current) {
                    ShipAlerts.check(reactApplicationContext, notifiedPath, allowedPath)
                }
                promise.resolve(null)
            } catch (_: Exception) {
                promise.reject("E_CHECK", "Could not check other ships.")
            }
        }
    }

    override fun invalidate() {
        checks.cancel()
        super.invalidate()
    }

    @ReactMethod
    fun select(target: String, adding: String?, remove: Boolean, dark: Boolean, promise: Promise) {
        val activity = reactApplicationContext.currentActivity as? MainActivity
        if (activity == null || !ShipProfiles.select(activation, target, adding, remove)) {
            promise.reject("E_SELECT", "Could not select this ship. Reopen the list and try again.")
            return
        }
        val next = ShipProfiles.current
        val login = next.login
        val title = when (adding) {
            "self" -> "Connect a ship"
            "hosted" -> "Tlon Hosting"
            else -> login?.cookie?.name?.removePrefix("urbauth-") ?: "Your ships"
        }
        NotificationPresentationState.setActiveChannelId(null)
        ShipAlerts.onSelection(reactApplicationContext, activation.id, adding != null, remove)
        activity.runOnUiThread {
            activity.beginShipSwitch(title, dark)
            pendingSelection = next
            promise.resolve(null)
        }
    }

    @ReactMethod
    fun reloadAfterSelection() {
        reactApplicationContext.runOnUiQueueThread {
            if (pendingSelection !== ShipProfiles.current) return@runOnUiQueueThread
            pendingSelection = null
            // The host's reload invalidates the old modules, including the
            // op-sqlite handles, before creating the next JS runtime.
            (reactApplicationContext.applicationContext as MainApplication).reactHost.reload("switch ship")
        }
    }

    @ReactMethod
    fun finishSwitch() {
        if (activation !== ShipProfiles.current) return
        val activity = reactApplicationContext.currentActivity as? MainActivity ?: return
        activity.runOnUiThread {
            if (activation === ShipProfiles.current) activity.finishShipSwitch()
        }
    }
}
